import type {
  ProviderCorrection, ProviderCorrectionAction, ProviderCorrectionPage, ProviderCorrectionState,
} from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { formatGrowKes } from "./grow-money";
import { ConfirmGovernance, type GovernanceReview } from "./mgr-governance";
import { useMobileSession } from "./session";
import { SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

const names: Record<ProviderCorrection["kind"], string> = {
  payout_reversal: "Payout reversal",
  terminal_failure_hold_release: "Failed payout hold release",
  duplicate_internal_posting: "Duplicate internal posting correction",
};
const states: Record<ProviderCorrectionState, string> = {
  ready: "Ready to propose",
  proposed: "Awaiting independent review",
  applied: "Applied",
  rejected: "Rejected",
};
const actions: Record<ProviderCorrectionAction, string> = {
  propose: "Propose correction",
  approve: "Approve exact correction",
  reject: "Reject proposal",
};
const filters: ProviderCorrectionState[] = ["ready", "proposed", "applied", "rejected"];
const unavailableLabels = {
  duplicate_internal_posting: "Duplicate posting corrections await verified posting evidence.",
  provider_charge_correction: "Provider charge corrections await verified charge reversal evidence.",
};
const withdrawalRequestIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function ProviderCorrections({ userId }: { userId: string }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const api = services.providerCorrections;
  const [open, setOpen] = useState(false);
  const [verified, setVerified] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [filter, setFilter] = useState<ProviderCorrectionState>("ready");
  const [cursor, setCursor] = useState<string>();
  const [page, setPage] = useState<ProviderCorrectionPage>();
  const [selected, setSelected] = useState<ProviderCorrection>();
  const [receipt, setReceipt] = useState<ProviderCorrection>();
  const [generation, setGeneration] = useState(0);
  const [review, setReview] = useState<GovernanceReview>();
  const [withdrawalRequestId, setWithdrawalRequestId] = useState("");
  const [evidenceKey, setEvidenceKey] = useState<string>();
  const [deriving, setDeriving] = useState(false);

  useEffect(() => {
    if (!verified || selected) return;
    const controller = new AbortController();
    setPage(undefined);
    void api.list(filter, cursor, controller.signal).then((result) => {
      if (!controller.signal.aborted) setPage(result);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setError("The correction queue could not be confirmed. Verify again to refresh it.");
        setCursor(undefined);
        setVerified(false);
      }
    });
    return () => controller.abort();
  }, [api, cursor, filter, generation, selected, verified]);

  async function verify() {
    if (busy || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) throw new Error("Authenticator failed");
      setVerified(true);
    } catch {
      setError("Authenticator verification could not be completed.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  async function deriveDuplicateEvidence() {
    const requestId = withdrawalRequestId.trim();
    if (
      !verified ||
      deriving ||
      !withdrawalRequestIdPattern.test(requestId)
    ) {
      setError("Enter a valid withdrawal request UUID.");
      return;
    }
    setDeriving(true);
    setError(undefined);
    const key = evidenceKey ?? createMobileIdempotencyKey();
    setEvidenceKey(key);
    try {
      const candidate = await api.deriveDuplicateWithdrawalEvidence(requestId, key);
      setSelected(candidate);
      setWithdrawalRequestId("");
      setEvidenceKey(undefined);
    } catch {
      setError("Verified duplicate posting evidence could not be derived. Check the request ID and retry.");
    } finally {
      setDeriving(false);
    }
  }

  function changeFilter(value: ProviderCorrectionState) {
    setFilter(value);
    setCursor(undefined);
    setReceipt(undefined);
  }

  function prepare(operation: ProviderCorrectionAction, item: ProviderCorrection) {
    setReview({
      title: actions[operation],
      description: `${actions[operation]} for ${formatGrowKes(item.amount_minor)} using the reviewed evidence and terms.`,
      submit: async (key) => {
        setReceipt(await api.decide(item, operation, key));
        setSelected(undefined);
        setCursor(undefined);
        setGeneration((value) => value + 1);
      },
    });
  }

  if (!open) return <Button variant="secondary" onPress={() => setOpen(true)}>Review provider corrections</Button>;

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Provider corrections</NKText>
      {!verified ? (
        <>
          <TOTPInput label="Authenticator code for provider corrections" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button disabled={busy || code.length !== 6} loading={busy} onPress={() => void verify()}>Verify and load corrections</Button>
        </>
      ) : null}
      {error ? <InlineAlert tone="warning" message={error} /> : null}
      {verified && !selected ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {filters.map((value) => (
              <Button key={value} variant={filter === value ? "primary" : "secondary"}
                onPress={() => changeFilter(value)}>{states[value]}</Button>
            ))}
          </View>
          <View style={{ gap: 6 }}>
            <NKText variant="caption">Find duplicate posting evidence by withdrawal request ID.</NKText>
            <TextField
              accessibilityLabel="Withdrawal request UUID"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!deriving}
              label="Withdrawal request UUID"
              onChangeText={(value) => {
                setWithdrawalRequestId(value);
                setEvidenceKey(undefined);
              }}
              placeholder="Withdrawal request UUID"
              value={withdrawalRequestId}
            />
            <Button
              variant="secondary"
              disabled={deriving || !withdrawalRequestIdPattern.test(withdrawalRequestId.trim())}
              loading={deriving}
              onPress={() => void deriveDuplicateEvidence()}
            >Derive duplicate posting candidate</Button>
          </View>
          {!page ? <StateCard state="loading" title="Loading verified provider cases" /> : null}
          {receipt ? (
            <InlineAlert tone="success" message={`${names[receipt.kind]} · ${formatGrowKes(receipt.amount_minor)} · ${states[receipt.state]}`} />
          ) : null}
          {page?.items.length === 0 ? <StateCard state="empty" title="No provider corrections in this state" /> : null}
          {page?.items.map((item) => (
            <Surface style={{ gap: 6 }} key={item.correction_id}>
              <NKText>{names[item.kind]} · {formatGrowKes(item.amount_minor)}</NKText>
              <Button variant="secondary" onPress={() => { setReceipt(undefined); setSelected(item); }}>
                Review correction {item.correction_id.slice(-8)}
              </Button>
            </Surface>
          ))}
          {page?.next_before ? (
            <Button variant="secondary" onPress={() => setCursor(page.next_before ?? undefined)}>More provider corrections</Button>
          ) : null}
          {page?.evidence_unavailable.map((item) => (
            <NKText key={item.kind} variant="caption">{unavailableLabels[item.kind]}</NKText>
          ))}
        </>
      ) : null}
      {selected ? (
        <Surface style={{ gap: 6 }}>
          <NKText variant="label">{names[selected.kind]}</NKText>
          <NKText>{formatGrowKes(selected.amount_minor)} · {states[selected.state]}</NKText>
          {selected.kind === "payout_reversal" ? (
            <NKText>Original platform fee {formatGrowKes(selected.platform_fee_minor)}</NKText>
          ) : null}
          <NKText selectable variant="caption">Payment request {selected.request_id}</NKText>
          <NKText selectable variant="caption">Evidence SHA-256 {selected.evidence_sha256}</NKText>
          <NKText selectable variant="caption">Terms SHA-256 {selected.terms_sha256}</NKText>
          <NKText selectable>Original wallet account {selected.wallet_account_id}</NKText>
          {selected.journal_lines.map((line) => (
            <NKText key={`${line.account_id}:${line.direction}`} selectable>
              {line.direction === "debit" ? "Debit" : "Credit"} {formatGrowKes(line.amount_minor)} · {line.account_id}
            </NKText>
          ))}
          {selected.hold_id ? <NKText selectable>Original hold {selected.hold_id}</NKText> : null}
          {selected.journal_batch_id ? <NKText selectable>Journal {selected.journal_batch_id}</NKText> : null}
          {selected.state === "ready" ? (
            <Button variant="secondary" onPress={() => prepare("propose", selected)}>{actions.propose}</Button>
          ) : null}
          {selected.state === "proposed" && selected.proposed_by_id && selected.proposed_by_id !== userId ? (
            <>
              <Button variant="secondary" onPress={() => prepare("approve", selected)}>{actions.approve}</Button>
              <Button variant="secondary" onPress={() => prepare("reject", selected)}>{actions.reject}</Button>
            </>
          ) : null}
          <Button variant="secondary" onPress={() => { setCursor(undefined); setSelected(undefined); }}>Back to corrections</Button>
        </Surface>
      ) : null}
      {review ? <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={() => setReview(undefined)} /> : null}
    </Surface>
  );
}
