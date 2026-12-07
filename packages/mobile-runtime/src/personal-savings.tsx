import { ApiError } from "@undugu/api";
import type { PersonalSavingsMovementView, PersonalSavingsStatementView, SavingsMovement } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

type SavingsProps = {
  format: (minor: string) => string;
  parse: (amount: string) => number | null;
  onFunded: () => void;
};

const MOVEMENT_ERRORS: Record<string, string> = {
  wallet_pin_invalid: "Check your Wallet PIN.",
  finance_insufficient_available_funds: "Your personal wallet has insufficient available funds.",
  finance_wallet_unavailable: "Your personal wallet is unavailable.",
  finance_member_restricted: "Complete your outstanding membership requirements before funding savings.",
  finance_debit_transaction_limit_exceeded: "This amount exceeds your per-transaction wallet limit.",
  finance_debit_daily_limit_exceeded: "This amount exceeds your remaining daily wallet limit.",
  finance_debit_monthly_limit_exceeded: "This amount exceeds your remaining monthly wallet limit.",
  finance_savings_account_unavailable: "Your savings account is unavailable for this movement.",
  finance_savings_insufficient_available_principal: "Your savings account has insufficient available principal.",
  finance_personal_savings_reconciliation_required: "Your savings record needs reconciliation.",
};

export function PersonalSavings(props: SavingsProps) {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "client" || !selected?.membership_id) return null;
  return <SavingsAccess key={selected.session_id} {...props} />;
}

function SavingsAccess(props: SavingsProps) {
  const [open, setOpen] = useState(false);
  const [accessed, setAccessed] = useState(false);
  return (
    <Surface style={{ gap: 10 }}>
      <NKText variant="label">Personal savings</NKText>
      <Button variant="secondary" onPress={() => { setAccessed(true); setOpen(true); }}>View personal savings</Button>
      {accessed ? <SavingsStatement visible={open} close={() => setOpen(false)} {...props} /> : null}
    </Surface>
  );
}

function SavingsStatement({ format, parse, onFunded, close, visible }: SavingsProps & {
  close: () => void;
  visible: boolean;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [page, setPage] = useState<PersonalSavingsStatementView>();
  const [cursor, setCursor] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [retry, setRetry] = useState(0);
  const [amount, setAmount] = useState("");
  const [review, setReview] = useState<{ amountMinor: number; key: string; movement: SavingsMovement }>();
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [checkingStatement, setCheckingStatement] = useState(false);
  const [fundingError, setFundingError] = useState<string>();
  const [receipt, setReceipt] = useState<PersonalSavingsMovementView>();

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setLoading(true);
    setLoadError(undefined);
    void services.finance.readPersonalSavings(cursor).then((result) => {
      if (active) setPage((current) => cursor && current
        ? { ...result, items: [...current.items, ...result.items] } : result);
    }).catch((error: unknown) => {
      if (!active) return;
      const message = error instanceof ApiError && error.code === "finance_personal_savings_sandbox_unavailable"
        ? "Personal savings is unavailable for this environment."
        : "Your savings statement could not be loaded.";
      setLoadError(message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [cursor, retry, services, visible]);

  const minor = parse(amount);
  const reviewVisible = checkingStatement ? undefined : review;
  const canMove = !review && !loading && !loadError && (page?.state === "active" || page?.state === "not_opened");
  const canWithdraw = page?.state === "active" && BigInt(page.principal_minor) > 0n;
  const validAmount = minor !== null && minor > 0;
  const ready = /^\d{6}$/.test(pin) && /^\d{6}$/.test(code);

  function beginReview(movement: SavingsMovement) {
    if (validAmount) setReview({ movement, amountMinor: minor, key: createMobileIdempotencyKey() });
  }

  function closeStatement() {
    setCursor(undefined);
    close();
  }

  function resetReview() {
    setReview(undefined);
    setFundingError(undefined);
    setUncertain(false);
    setCheckingStatement(false);
    setPin("");
    setCode("");
  }

  async function submit() {
    if (!review || busy || !ready) return;
    setBusy(true);
    setFundingError(undefined);
    let proved = false;
    try {
      await proveBusinessTotp(code);
      proved = true;
      const result = await services.finance.movePersonalSavings(review.movement, review.amountMinor, pin, review.key);
      resetReview();
      setAmount("");
      setReceipt(result);
      setCursor(undefined);
      setRetry((value) => value + 1);
      onFunded();
    } catch (error) {
      if (!proved) {
        setFundingError("Authenticator verification could not be completed.");
      } else if (error instanceof ApiError && Object.hasOwn(MOVEMENT_ERRORS, error.code)) {
        setFundingError(MOVEMENT_ERRORS[error.code]);
      } else {
        setUncertain(true);
        setFundingError(`${review.movement === "funding" ? "Funding" : "Withdrawal"} outcome is uncertain. Retry this review with a current authenticator code to confirm your receipt.`);
      }
    } finally {
      setPin("");
      setCode("");
      setBusy(false);
    }
  }

  if (!visible) return null;

  return (
    <BottomSheet visible size="large"
      title={receipt ? `Savings ${receipt.movement} receipt` : reviewVisible ? `Review savings ${reviewVisible.movement}` : "Personal savings statement"}
      dismissible={!busy && (!reviewVisible || !uncertain)} onClose={() => {
        if (busy || (reviewVisible && uncertain)) return;
        if (receipt) setReceipt(undefined);
        else if (reviewVisible) resetReview();
        else closeStatement();
      }}
      footer={receipt ? (
        <Button variant="secondary" onPress={() => setReceipt(undefined)}>Back to savings</Button>
      ) : reviewVisible ? (
        <Button loading={busy} disabled={busy || !ready} onPress={() => void submit()}>{`Confirm savings ${reviewVisible.movement}`}</Button>
      ) : (
        <Button variant="secondary" onPress={closeStatement}>Close savings statement</Button>
      )}
    >
      {receipt ? (
        <View style={{ gap: 10 }}>
          <StateCard state="success" title={`Savings ${receipt.movement} posted`} message={format(receipt.amount_minor)} />
          <NKText>Principal after {receipt.movement} · {format(receipt.principal_minor)}</NKText>
          <NKText variant="caption">Journal reference · {receipt.journal_batch_id}</NKText>
        </View>
      ) : reviewVisible ? (
        <View style={{ gap: 10 }}>
          <NKText>{reviewVisible.movement === "funding"
            ? `Move ${format(String(reviewVisible.amountMinor))} from your personal wallet to savings.`
            : `Return ${format(String(reviewVisible.amountMinor))} from savings to your personal wallet.`}
          </NKText>
          <PasswordField label={`Savings ${reviewVisible.movement} Wallet PIN`}
            aria-label={`Savings ${reviewVisible.movement} Wallet PIN`}
            value={pin} onChangeText={(value) => setPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
            keyboardType="number-pad" maxLength={6} autoComplete="off" editable={!busy}
          />
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          {fundingError ? <InlineAlert tone="danger" message={fundingError} /> : null}
          {uncertain ? (
            <Button variant="secondary" disabled={busy} onPress={() => {
              setCheckingStatement(true);
              setCursor(undefined);
              setRetry((value) => value + 1);
            }}>Check savings statement</Button>
          ) : <Button variant="secondary" disabled={busy} onPress={resetReview}>Back to statement</Button>}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {loading && !page ? <NKText tone="muted">Loading your savings…</NKText> : null}
          {loadError ? (
            <View style={{ gap: 6 }}>
              <InlineAlert tone="danger" message={loadError} />
              <Button variant="secondary" disabled={loading} onPress={() => setRetry((value) => value + 1)}>Retry statement</Button>
            </View>
          ) : null}
          {checkingStatement && review ? (
            <Button variant="secondary" onPress={() => setCheckingStatement(false)}>{`Resume ${review.movement} review`}</Button>
          ) : null}
          {page ? (
            <>
              <NKText variant="label">Savings principal · {format(page.principal_minor)}</NKText>
              {page.state === "frozen" || page.state === "closed" ? (
                <NKText tone="muted">{page.state === "frozen" ? "Funding is frozen." : "This account is closed."}</NKText>
              ) : null}
              {canMove ? (
                <View style={{ gap: 8 }}>
                  <TextField label="Savings amount" aria-label="Savings amount"
                    placeholder="Amount in KES" keyboardType="decimal-pad" value={amount}
                    onChangeText={setAmount} maxLength={15}
                  />
                  <Button disabled={!validAmount} onPress={() => beginReview("funding")}>Review savings funding</Button>
                  {canWithdraw ? (
                    <Button variant="secondary"
                      disabled={!validAmount || BigInt(minor) > BigInt(page.principal_minor)}
                      onPress={() => beginReview("withdrawal")}
                    >Review savings withdrawal</Button>
                  ) : null}
                </View>
              ) : null}
              {page.items.length ? <NKText variant="label">Savings activity</NKText> : <NKText tone="muted">No savings activity yet.</NKText>}
              {page.items.map((entry) => (
                <View key={entry.journal_batch_id} style={{ gap: 4 }}>
                  <NKText>{format(entry.amount_minor)} · {entry.movement === "funding" ? "Wallet funding" : "Returned to your wallet"}</NKText>
                  <NKText variant="caption">{new Date(entry.posted_at).toLocaleDateString()}</NKText>
                </View>
              ))}
              {page.next_before && !loadError ? (
                <Button variant="secondary" disabled={loading} onPress={() => setCursor(page.next_before ?? undefined)}>Load earlier activity</Button>
              ) : null}
            </>
          ) : null}
        </View>
      )}
    </BottomSheet>
  );
}
