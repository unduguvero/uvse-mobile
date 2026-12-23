import type { MatchingSponsorClaimPage } from "@undugu/api";
import type { MatchingGrantOfferView, MatchingGrantView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { CheckboxField } from "@uvse/nativekit/components/inputs";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";
import { useMobileSession } from "./session";
import { SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

type ClaimRow = MatchingSponsorClaimPage["items"][number];

export function GrowMatchingSponsorGrant({
  claim, onPaid,
}: {
  claim: ClaimRow;
  onPaid: (result: MatchingGrantView) => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const api = services.matchingSponsor;
  const [offer, setOffer] = useState<MatchingGrantOfferView>();
  const [amount, setAmount] = useState("");
  const [approved, setApproved] = useState<MatchingGrantView>();
  const [confirm, setConfirm] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const minor = parseGrowKesMinor(amount);
  const maximum = offer?.maximum_match_minor ?? "0";
  const available = offer?.available_budget_minor ?? "0";
  const amountValid = minor !== null && BigInt(minor) <= BigInt(maximum) && BigInt(minor) <= BigInt(available);
  const existingDigest = claim.settlement_ready && claim.can_settle_with_selected_assignment ? claim.approval_sha256 : null;
  const payableDigest = approved?.state === "approved" ? approved.approval_sha256 : existingDigest;
  const payableAmount = approved?.state === "approved" ? approved.amount_minor : claim.approved_amount_minor;

  async function run(action: (signal: AbortSignal) => Promise<void>, failure: string) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      await action(controller.signal);
    } catch {
      if (!controller.signal.aborted) setError(failure);
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  function loadOffer() {
    void run(async (signal) => {
      const value = await api.readOffer(claim.program_id, claim.claim_id, signal);
      if (signal.aborted) return;
      if (value.claim_id !== claim.claim_id || value.claim_sha256 !== claim.claim_sha256 ||
          value.verification_audit_id !== claim.verification_audit_id ||
          (claim.grant_state === "expired" && !value.renewable_approval_sha256)) {
        throw new Error("Verified claim changed");
      }
      setOffer(value);
    }, "The exact grant offer could not be confirmed. Refresh the claims to review current terms.");
  }

  function approveGrant() {
    if (!offer || !amountValid || !minor || !confirm || !/^\d{6}$/.test(code)) return;
    void run(async (signal) => {
      setCode("");
      if ((await proveBusinessTotp(code))?.verified !== true) {
        if (!signal.aborted) setError("Authenticator verification could not be completed.");
        return;
      }
      if (signal.aborted) return;
      const result = await api.approve(claim.program_id, claim.claim_id, {
        claim_sha256: offer.claim_sha256, verification_audit_id: offer.verification_audit_id,
        amount_minor: Number(minor), renew_expired_approval_sha256: offer.renewable_approval_sha256,
      }, signal);
      if (signal.aborted) return;
      if (result.state === "posted") { onPaid(result); return; }
      setConfirm(false);
      setApproved(result);
      setOffer(undefined);
    }, "Approval could not be confirmed. Retry these exact terms or reload the claim.");
  }

  function settleGrant() {
    if (!payableDigest || !payableAmount || !confirm || !/^\d{6}$/.test(code)) return;
    void run(async (signal) => {
      setCode("");
      if ((await proveBusinessTotp(code))?.verified !== true) {
        if (!signal.aborted) setError("Authenticator verification could not be completed.");
        return;
      }
      if (signal.aborted) return;
      const result = await api.settle(claim.program_id, claim.claim_id, payableDigest, signal);
      if (signal.aborted) return;
      if (result.amount_minor !== payableAmount) throw new Error("Posted grant amount changed");
      onPaid(result);
    }, "Payment could not be confirmed. Retry this exact approval to recover its outcome.");
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Claim · {claim.claim_id.slice(-8)}</NKText>
      <NKText>Verified expenses · {formatGrowKes(claim.eligible_minor)}</NKText>
      <NKText>Maximum match · {formatGrowKes(claim.maximum_match_minor)}</NKText>
      <NKText>{claim.available_budget_minor === null
        ? "Matching budget is awaiting setup."
        : `Available matching budget · ${formatGrowKes(claim.available_budget_minor)}`}</NKText>
      {claim.grant_state !== "approved" && claim.budget_state === "funded" &&
          BigInt(claim.available_budget_minor ?? "0") > 0n && !offer && !approved ? (
        <Button variant="secondary" loading={busy} disabled={busy} onPress={loadOffer}>Review grant approval</Button>
      ) : null}
      {offer ? (
        <>
          <TextField label="Approved grant in KES" accessibilityLabel="Approved grant in KES" value={amount} onChangeText={(value) => {
            setAmount(value);
            setConfirm(false);
          }} keyboardType="decimal-pad" editable={!busy} />
          <CheckboxField checked={confirm} disabled={busy || !amountValid} onChange={setConfirm}
            label="Approve this exact grant from the restricted sponsor budget" />
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button loading={busy} disabled={busy || !confirm || !amountValid || code.length !== 6} onPress={approveGrant}>Confirm grant approval</Button>
        </>
      ) : null}
      {payableDigest && payableAmount ? (
        <>
          <NKText>Approved payment · {formatGrowKes(payableAmount)}</NKText>
          <CheckboxField checked={confirm} disabled={busy} onChange={setConfirm}
            label="Pay this exact grant to the verified member" />
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button loading={busy} disabled={busy || !confirm || code.length !== 6} onPress={settleGrant}>Confirm grant payment</Button>
        </>
      ) : claim.grant_state === "approved" ? (
        <NKText>Payment is pending for the approving sponsorship assignment.</NKText>
      ) : null}
      {approved?.state === "expired" ? <NKText>The approval expired. Reload the claim to review renewal.</NKText> : null}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
    </Surface>
  );
}
