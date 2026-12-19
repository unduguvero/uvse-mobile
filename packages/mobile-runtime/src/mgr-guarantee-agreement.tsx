import { ApiError } from "@undugu/api";
import type { GuaranteeAgreementDelivery, GuaranteeAssent, GuaranteeView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { CheckboxField } from "@uvse/nativekit/components/inputs";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { useMobileSession } from "./session";
import { SessionPasswordField as PasswordField, SessionTOTPInput as TOTPInput } from "./session-activity";

export function MgrGuaranteeAgreement({
  guarantee, onRecorded,
}: {
  guarantee: GuaranteeView;
  onRecorded: (updated: GuaranteeView) => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [agreement, setAgreement] = useState<GuaranteeAgreementDelivery>();
  const [confirmed, setConfirmed] = useState(false);
  const [decision, setDecision] = useState<GuaranteeAssent["decision"]>("accepted");
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const activeRequest = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => activeRequest.current?.abort(), []);

  async function openAgreement() {
    if (activeRequest.current || !/^\d{6}$/.test(code)) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) {
        if (!controller.signal.aborted) setError("Authenticator verification could not be completed.");
        return;
      }
      const document = await services.mgrGuarantee.openAgreement(guarantee.commitment_id, controller.signal);
      if (controller.signal.aborted) return;
      if (document.commitment_id !== guarantee.commitment_id || document.terms_sha256 !== guarantee.terms_sha256 ||
          document.agreement_sha256 !== guarantee.agreement_sha256) {
        setError("The commitment changed. Refresh the guarantee to review the current agreement.");
        return;
      }
      setAgreement(document);
    } catch {
      if (!controller.signal.aborted) {
        setError("The written agreement could not be opened. Refresh the guarantee before trying again.");
      }
    } finally {
      if (!controller.signal.aborted) {
        activeRequest.current = undefined;
        setCode("");
        setBusy(false);
      }
    }
  }

  async function recordDecision() {
    if (activeRequest.current || !agreement || !confirmed || !/^\d{6}$/.test(pin)) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      const updated = await services.mgrGuarantee.recordAssent(agreement.commitment_id, {
        decision, terms_sha256: agreement.terms_sha256, agreement_sha256: agreement.agreement_sha256,
        wallet_pin: pin,
      }, controller.signal);
      if (controller.signal.aborted) return;
      if (
        updated.commitment_id !== agreement.commitment_id ||
        updated.terms_sha256 !== agreement.terms_sha256 ||
        updated.agreement_sha256 !== agreement.agreement_sha256 ||
        (decision === "accepted" && !["ready_for_admin", "held_for_review", "used", "superseded"].includes(updated.state)) ||
        (decision === "declined" && updated.state !== "member_declined")
      ) {
        setError("Your decision could not be confirmed. Refresh the guarantee to check its current status.");
        return;
      }
      onRecorded(updated);
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure instanceof ApiError && failure.code === "wallet_pin_invalid") {
        setError("Check your Wallet PIN.");
      } else {
        setConfirmed(false);
        setError("Your decision could not be confirmed. Refresh the guarantee or reopen the same agreement to retry.");
      }
    } finally {
      if (!controller.signal.aborted) {
        activeRequest.current = undefined;
        setPin("");
        setBusy(false);
      }
    }
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Written repayment agreement</NKText>
      {agreement ? (
        <>
          <NKText selectable>{agreement.agreement_text}</NKText>
          <Button variant="secondary" disabled={busy} onPress={() => {
            setDecision(decision === "accepted" ? "declined" : "accepted");
            setConfirmed(false);
            setPin("");
            setError(undefined);
          }}>{decision === "accepted" ? "Choose to decline" : "Choose to accept"}</Button>
          <CheckboxField
            checked={confirmed}
            disabled={busy}
            label={decision === "accepted" ? "I accept this written repayment agreement" : "I decline this written repayment agreement"}
            onChange={setConfirmed}
          />
          <PasswordField label="Wallet PIN" value={pin} maxLength={6} keyboardType="number-pad"
            autoComplete="off" editable={!busy} onChangeText={(value) => setPin(value.replace(/\D/g, "").slice(0, 6))} />
          <Button loading={busy} disabled={busy || !confirmed || pin.length !== 6} onPress={() => void recordDecision()}>
            {decision === "accepted" ? "Confirm agreement acceptance" : "Confirm agreement decline"}
          </Button>
          <Button variant="secondary" disabled={busy} onPress={() => {
            setAgreement(undefined);
            setConfirmed(false);
            setPin("");
            setError(undefined);
          }}>Reopen written agreement</Button>
        </>
      ) : (
        <>
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button variant="secondary" loading={busy} disabled={busy || code.length !== 6} onPress={() => void openAgreement()}>
            Open written agreement
          </Button>
        </>
      )}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
    </Surface>
  );
}
