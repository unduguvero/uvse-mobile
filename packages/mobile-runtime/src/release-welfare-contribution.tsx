import { ApiError } from "@undugu/api";
import type { WelfareContributionReceipt } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { parseGrowKesMinor } from "./grow-money";
import { createMobileIdempotencyKey } from "./idempotency";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { useMobileSession } from "./session";

export function WelfareContribution({
  fundId,
  purpose,
  disclosureDigest,
  format,
  onPendingChange,
  onPosted,
}: {
  fundId: string;
  purpose: string;
  disclosureDigest: string;
  format: (minor: string) => string;
  onPendingChange: (pending: boolean) => void;
  onPosted: () => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [amount, setAmount] = useState("");
  const [review, setReview] = useState<{ amount: number; digest: string; key: string }>();
  const [receipt, setReceipt] = useState<WelfareContributionReceipt>();
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const active = useRef(true);
  const minor = parseGrowKesMinor(amount);

  useEffect(() => {
    mounted.current = true;
    const listener = AppState.addEventListener("change", (state) => {
      active.current = state === "active";
      if (!active.current) {
        setPin("");
        setCode("");
      }
    });
    return () => {
      mounted.current = false;
      listener.remove();
    };
  }, []);

  function openReview() {
    if (!minor || inFlight.current) return;
    setReview({ amount: Number(minor), digest: disclosureDigest, key: createMobileIdempotencyKey() });
    setError(undefined);
  }

  async function send() {
    if (!review || inFlight.current || !active.current || !/^\d{6}$/.test(pin) || !/^\d{6}$/.test(code)) return;
    inFlight.current = true;
    onPendingChange(true);
    setBusy(true);
    setError(undefined);
    let dispatched = false;
    let keepPending = uncertain;
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) {
        if (mounted.current) setError("Authenticator verification could not be completed.");
        return;
      }
      if (!mounted.current || !active.current) return;
      dispatched = true;
      const result = await services.welfareDiscovery.contribute(
        fundId,
        { amount_minor: review.amount, disclosure_sha256: review.digest, wallet_pin: pin },
        review.key,
      );
      if (!mounted.current) return;
      setReceipt(result);
      setReview(undefined);
      setAmount("");
      keepPending = false;
      onPosted();
    } catch (failure) {
      if (!mounted.current) return;
      if (dispatched && (uncertain || !(failure instanceof ApiError)
        || failure.status >= 500 || failure.status === 408 || failure.code === "response_invalid")) {
        keepPending = true;
        setError("The contribution outcome could not be confirmed. Retry this same contribution with a current code.");
      } else if (failure instanceof ApiError && failure.code === "wallet_pin_invalid") {
        setError("Check your Wallet PIN and try again.");
      } else if (failure instanceof ApiError &&
        ["finance_welfare_disclosure_conflict", "finance_welfare_fund_closed"].includes(failure.code)) {
        setReview(undefined);
        setError("The fund changed. Return to the fund list and read its terms again.");
      } else {
        setError(dispatched ? "The contribution could not be posted. Check your available funds and eligibility."
          : "Authenticator verification could not be completed.");
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        setBusy(false);
        setPin("");
        setCode("");
        setUncertain(keepPending);
        onPendingChange(keepPending);
      }
    }
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Contribute from your wallet</NKText>
      {receipt ? (
        <>
          <InlineAlert tone="success" message={`${format(receipt.amount_minor)} posted to this welfare fund.`} />
          <NKText variant="caption">Private receipt · {receipt.contribution_id}</NKText>
          <Button variant="secondary" onPress={() => setReceipt(undefined)}>Make another contribution</Button>
        </>
      ) : review ? (
        <>
          <NKText>{format(String(review.amount))} will move from your wallet to the designated {purpose.toLowerCase()} welfare fund.</NKText>
          <NKText tone="muted">Each payout requires independent CBO and Branch approval. The fund keeps any remaining balance for a decision under its disclosed terms.</NKText>
          <PasswordField label="Wallet PIN" aria-label="Wallet PIN" value={pin} maxLength={6} keyboardType="number-pad" autoComplete="off"
            editable={!busy} onChangeText={(value) => setPin(value.replace(/\D/g, "").slice(0, 6))} />
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button loading={busy} disabled={busy || pin.length !== 6 || code.length !== 6}
            onPress={() => void send()}>{uncertain ? "Retry this contribution" : "Confirm welfare contribution"}</Button>
          {!uncertain ? <Button variant="secondary" disabled={busy}
            onPress={() => { setReview(undefined); setPin(""); setCode(""); setError(undefined); }}>Back to amount</Button> : null}
        </>
      ) : (
        <>
          <TextField label="Contribution in KES" aria-label="Contribution in KES" value={amount} keyboardType="decimal-pad" onChangeText={setAmount} />
          <Button disabled={!minor} onPress={openReview}>Review welfare contribution</Button>
        </>
      )}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
    </Surface>
  );
}
