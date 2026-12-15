import { ApiError } from "@undugu/api";
import type { GuaranteeView, RepaymentInstallment, RepaymentPlan, RepaymentReceipt } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { formatGrowKes } from "./grow-money";
import { createMobileIdempotencyKey } from "./idempotency";
import { MgrGuaranteeAgreement } from "./mgr-guarantee-agreement";
import { MgrGuaranteeProposal } from "./mgr-guarantee-proposal";
import { useMobileSession } from "./session";
import { SessionPasswordField as PasswordField, SessionTOTPInput as TOTPInput } from "./session-activity";

const guaranteeStatus: Record<GuaranteeView["state"], string> = {
  pending_votes: "Waiting for independent CBO executive approvals",
  declined: "Declined by the CBO",
  awaiting_member: "Waiting for your acceptance",
  member_declined: "Declined by you",
  ready_for_admin: "Waiting for independent CBO Admin review",
  held_for_review: "Held for review",
  superseded: "Replaced",
  used: "The CBO funded this contribution",
};

export function MgrGuaranteeRepayment({ obligationId, outstanding }: { obligationId: string; outstanding: string | null }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const api = services.mgrGuarantee;
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reload, setReload] = useState(0);
  const [guarantee, setGuarantee] = useState<GuaranteeView>();
  const [plan, setPlan] = useState<RepaymentPlan>();
  const [loadError, setLoadError] = useState<string>();
  const [missing, setMissing] = useState(false);
  const [review, setReview] = useState<{ plan: RepaymentPlan; installment: RepaymentInstallment; key: string }>();
  const [receipt, setReceipt] = useState<RepaymentReceipt>();
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError(undefined);
    setMissing(false);
    void api.readForObligation(obligationId, controller.signal).then(async (item) => {
      if (controller.signal.aborted) return;
      setGuarantee(item);
      setPlan(undefined);
      if (item.state === "used") {
        const schedule = await api.readRepayments(item.commitment_id, controller.signal);
        if (!controller.signal.aborted) setPlan(schedule);
      }
    }).catch((failure: unknown) => {
      if (controller.signal.aborted) return;
      const notFound = failure instanceof ApiError && failure.status === 404;
      setMissing(notFound);
      setLoadError(notFound
        ? "There is no guarantee available for this obligation."
        : "The guarantee status could not be loaded.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [api, obligationId, open, reload]);

  async function pay() {
    if (!review || busy || !/^\d{6}$/.test(pin) || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(undefined);
    let requested = false;
    try {
      if (!await proveBusinessTotp(code)) {
        setError("Authenticator verification could not be completed.");
        return;
      }
      requested = true;
      const result = await api.payInstallment(review.plan.commitment_id, review.installment.ordinal, {
        terms_sha256: review.plan.terms_sha256, amount_minor: review.installment.amount_minor,
        confirm_repayment: true, wallet_pin: pin,
      }, review.key);
      setReceipt(result);
      setReview(undefined);
      setUncertain(false);
      setReload((value) => value + 1);
    } catch (failure) {
      if (!requested) setError("Authenticator verification could not be completed.");
      else if (uncertain || !(failure instanceof ApiError) || failure.status >= 500 || failure.status === 408) {
        setUncertain(true);
        setError("The payment outcome is uncertain. Retry this same installment to recover its receipt.");
      } else if (failure.code === "wallet_pin_invalid") setError("Check your Wallet PIN.");
      else setError("This installment could not be paid. Reload the repayment schedule before trying again.");
    } finally {
      setPin("");
      setCode("");
      setBusy(false);
    }
  }

  const next = plan?.state === "repayable" ? plan.installments.find((item) => item.ordinal === plan.next_ordinal && !item.receipt) : undefined;
  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">CBO guarantee</NKText>
      {!open ? <Button variant="secondary" onPress={() => setOpen(true)}>Check your guarantee</Button> : null}
      {open && loading ? <NKText tone="muted">Loading guarantee details…</NKText> : null}
      {loadError ? <InlineAlert tone="warning" message={loadError} /> : null}
      {open && !review ? <Button variant="secondary" disabled={loading} onPress={() => setReload((value) => value + 1)}>Refresh guarantee</Button> : null}
      {!loadError && guarantee ? <NKText>{guaranteeStatus[guarantee.state]}</NKText> : null}
      {!loading && open && outstanding && BigInt(outstanding) > 0n &&
        (missing || guarantee?.state === "declined" || guarantee?.state === "member_declined") ? (
          <MgrGuaranteeProposal key={`${obligationId}:${missing ? 0 : guarantee?.revision ?? 0}`}
            obligationId={obligationId} revision={missing ? 0 : guarantee?.revision ?? 0} outstanding={outstanding}
            onSubmitted={(item) => { setGuarantee(item); setMissing(false); setLoadError(undefined); }} />
        ) : null}
      {!loading && !loadError && guarantee?.state === "awaiting_member" ? (
        <Surface style={{ gap: 6 }}>
          <NKText variant="label">Proposed repayment schedule</NKText>
          <NKText>Principal · {formatGrowKes(guarantee.principal_minor)}</NKText>
          {guarantee.installments.map((installment) => (
            <NKText key={installment.due_date}>{installment.due_date} · {formatGrowKes(installment.amount_minor)}</NKText>
          ))}
          <NKText>Interest · {formatGrowKes(String(guarantee.interest_minor ?? 0))} · Fees · {formatGrowKes(String(guarantee.fees_minor ?? 0))}</NKText>
          <NKText tone="muted">Installment payments use your manual authorization. Read the approved written agreement before accepting.</NKText>
          <MgrGuaranteeAgreement
            key={`${guarantee.commitment_id}:${guarantee.terms_sha256}:${guarantee.agreement_sha256}`}
            guarantee={guarantee}
            onRecorded={(updated) => {
              setGuarantee(updated);
              setReload((value) => value + 1);
            }}
          />
        </Surface>
      ) : null}
      {receipt ? <InlineAlert tone="success" message={`Installment paid · ${formatGrowKes(receipt.amount_minor)}`} /> : null}
      {!loadError && plan ? (
        <>
          <NKText>Outstanding principal · {formatGrowKes(plan.remaining_minor)}</NKText>
          <NKText tone="muted">Payments come from your own wallet when you confirm each installment.</NKText>
          {plan.installments.map((item) => (
            <NKText key={item.ordinal}>{item.due_date} · {formatGrowKes(item.amount_minor)}{item.receipt ? " · Paid" : ""}</NKText>
          ))}
          {next && !loading && !review ? <Button variant="secondary" onPress={() => setReview({
            plan, installment: next, key: createMobileIdempotencyKey(),
          })}>Review next installment</Button> : null}
        </>
      ) : null}
      {review ? (
        <View style={{ gap: 8 }}>
          <NKText>Pay {formatGrowKes(review.installment.amount_minor)} to the original CBO from your wallet.</NKText>
          <PasswordField label="Wallet PIN" value={pin} maxLength={6} keyboardType="number-pad" autoComplete="off"
            editable={!busy} onChangeText={(value) => setPin(value.replace(/\D/g, "").slice(0, 6))} />
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          {error ? <InlineAlert tone="danger" message={error} /> : null}
          <Button loading={busy} disabled={busy || pin.length !== 6 || code.length !== 6}
            onPress={() => void pay()}>{uncertain ? "Retry this payment" : "Confirm installment payment"}</Button>
          <Button variant="secondary" disabled={busy || uncertain} onPress={() => { setReview(undefined); setPin(""); setCode(""); }}>Back</Button>
        </View>
      ) : null}
    </Surface>
  );
}
