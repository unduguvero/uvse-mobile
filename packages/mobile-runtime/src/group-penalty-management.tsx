import { ApiError } from "@undugu/api";
import type { GroupPenaltyPage, GroupPenaltyView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import {
  SessionPasswordField as PasswordField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

type FormatMinor = (minor: string) => string;

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "wallet_pin_invalid":
        return "Check your wallet PIN and try again with a current authenticator code.";
      case "finance_member_restricted":
        return "Your wallet is restricted. Check your account requirements before paying.";
      case "finance_insufficient_available_funds":
        return "Your personal wallet has insufficient available funds.";
      case "finance_debit_transaction_limit_exceeded":
      case "finance_debit_daily_limit_exceeded":
      case "finance_debit_monthly_limit_exceeded":
        return "This payment exceeds your current wallet limit.";
    }
  }
  return "The payment could not be confirmed. Keep this review open to retry safely.";
}

export function GroupPenaltyManagement({ format, onPaid }: { format: FormatMinor; onPaid: () => void }) {
  const session = useMobileSession();
  const selected = session.state.kind === "business" ? session.state.session : null;
  if (!selected) return null;
  const memberId = session.audience === "client" && selected.membership_id ? selected.user_id : null;
  const groupId = session.audience === "admin" && selected.role === "group_leader" &&
    selected.capabilities.includes("finance.contribution.read") ? selected.organization_id : null;
  if (!memberId && !groupId) return null;
  return <GroupPenalties key={selected.session_id} memberId={memberId} groupId={groupId} format={format} onPaid={onPaid} />;
}

function GroupPenalties({ memberId, groupId, format, onPaid }: {
  memberId: string | null;
  groupId: string | null;
  format: FormatMinor;
  onPaid: () => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [page, setPage] = useState<GroupPenaltyPage | null>(null);
  const [cursor, setCursor] = useState<string | undefined>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [review, setReview] = useState<{ assessment: GroupPenaltyView; key: string } | null>(null);
  const [receipt, setReceipt] = useState<GroupPenaltyView | null>(null);
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    const pending = memberId ? services.finance.readMemberGroupPenalties(memberId, cursor)
      : groupId ? services.finance.readAdminGroupPenalties(groupId, cursor) : null;
    void pending?.then((next) => {
      if (active) setPage((previous) => cursor && previous ? { ...next, items: [...previous.items, ...next.items] } : next);
    }).catch(() => {
      if (active) setLoadFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [cursor, groupId, memberId, refresh, services]);

  const ready = /^\d{6}$/.test(pin) && /^\d{6}$/.test(code);

  function reviewPayment(assessment: GroupPenaltyView) {
    setReview({ assessment, key: createMobileIdempotencyKey() });
    setError(null);
    setPin("");
    setCode("");
  }

  function closeReview() {
    if (busy) return;
    setReview(null);
    setPin("");
    setCode("");
    setError(null);
  }

  async function pay() {
    if (!memberId || !review || !ready || busy) return;
    setBusy(true);
    setError(null);
    let authorized = false;
    try {
      await proveBusinessTotp(code);
      authorized = true;
      const paid = await services.finance.payGroupPenalty(review.assessment.assessment_id, memberId, pin, review.key);
      setReceipt(paid);
      setReview(null);
      onPaid();
      setCursor(undefined);
      setRefresh((value) => value + 1);
    } catch (failure) {
      setError(authorized ? errorMessage(failure) : "Authenticator verification could not be completed.");
    } finally {
      setPin("");
      setCode("");
      setBusy(false);
    }
  }

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">Group penalties</NKText>
      <Button variant="secondary" disabled={loading} onPress={() => {
        if (!loadFailed) setCursor(undefined);
        setRefresh((value) => value + 1);
      }}>{loadFailed ? "Retry penalties" : "Refresh penalties"}</Button>
      {loading ? <NKText tone="muted">Loading penalties…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="Penalty history could not be loaded." /> : null}
      {page && page.items.length === 0 ? (
        <StateCard state="empty" title="No penalty assessments" message="Assessments for overdue Group rotation contributions appear here." />
      ) : null}
      {page?.items.map((row) => (
        <Surface key={row.assessment_id} style={{ gap: 6 }}>
          <NKText variant="label">{format(row.amount_minor)} · {row.paid_at ? "Paid" : "Assessed"}</NKText>
          {groupId ? <NKText variant="caption">Member ID ending in {row.member_id.slice(-8)}</NKText> : null}
          <NKText variant="caption">Contribution due {new Date(row.due_at).toLocaleDateString()}</NKText>
          <NKText variant="caption">Outstanding at the deadline · {format(row.outstanding_at_due_minor)}</NKText>
          {row.paid_at ? (
            <Button variant="secondary" onPress={() => setReceipt(row)}>View penalty receipt</Button>
          ) : memberId ? (
            <Button onPress={() => reviewPayment(row)}>Review penalty payment</Button>
          ) : null}
        </Surface>
      ))}
      {page?.next_before && !loadFailed ? (
        <Button variant="secondary" disabled={loading} onPress={() => setCursor(page.next_before ?? undefined)}>
          Load earlier penalties
        </Button>
      ) : null}
      {review ? (
        <BottomSheet
          visible title="Review penalty payment" size="large" dismissible={!busy}
          onClose={closeReview}
          footer={<Button loading={busy} disabled={!ready || busy} onPress={() => void pay()}>Pay penalty</Button>}
        >
          <View style={{ gap: 12 }}>
            <NKText variant="label">{format(review.assessment.amount_minor)}</NKText>
            <NKText>From your personal wallet to Group General Funds</NKText>
            <PasswordField
              label="Wallet PIN" aria-label="Wallet PIN" value={pin}
              onChangeText={(value) => setPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
              keyboardType="number-pad" maxLength={6} autoComplete="off" editable={!busy}
            />
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
          </View>
        </BottomSheet>
      ) : null}
      {receipt ? (
        <BottomSheet visible title="Penalty receipt" size="large" onClose={() => setReceipt(null)}
          footer={<Button variant="secondary" onPress={() => setReceipt(null)}>Close receipt</Button>}
        >
          <View style={{ gap: 10 }}>
            <StateCard state="success" title="Penalty paid" message={format(receipt.amount_minor)} />
            {receipt.paid_at ? <NKText>Paid {new Date(receipt.paid_at).toLocaleString()}</NKText> : null}
            <NKText variant="caption">Journal reference · {receipt.journal_batch_id}</NKText>
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
