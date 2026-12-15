import { ApiError } from "@undugu/api";
import type { GrowContributionMandateView, GrowProgramCatalogueView, GrowProgramEnrollmentView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { formatGrowKes } from "./grow-money";
import { createMobileIdempotencyKey } from "./idempotency";
import { OnboardingCheckbox } from "./onboarding-chrome";
import { useMobileSession } from "./session";
import { SessionPasswordField as PasswordField, SessionTOTPInput as TOTPInput } from "./session-activity";

type Entry = { programId: string; listing?: GrowProgramCatalogueView; registration?: GrowProgramEnrollmentView };
type Action = { message: string; submit: (key: string, walletPin: string) => Promise<unknown>; proof?: "totp" | "wallet"; done?: () => void };

export function ClientGrowCatalogue() {
  const { audience, state } = useMobileSession();
  const session = state.kind === "business" ? state.session : null;
  if (audience !== "client" || !session?.membership_id) return null;
  return <ProgrammeAccess key={`${session.session_id}:${session.membership_id}`} />;
}

function ProgrammeAccess() {
  const { services, readFinance, proveBusinessTotp } = useMobileSession();
  const api = services.growPrograms;
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Entry[]>([]);
  const [selection, setSelection] = useState<string>();
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [mandate, setMandate] = useState<GrowContributionMandateView>();
  const [mandateError, setMandateError] = useState(false);
  const [accepted, setAccepted] = useState<string[]>([]);
  const [pending, setPending] = useState<{ action: Action; key: string }>();
  const [confirmed, setConfirmed] = useState(false);
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    void Promise.all([api.readCatalogue(controller.signal), api.readEnrollments(controller.signal)]).then(([catalogue, own]) => {
      if (controller.signal.aborted) return;
      const programs = new Map<string, Entry>(catalogue.items.map((listing) => [listing.program_id, { programId: listing.program_id, listing }]));
      for (const registration of own.items) programs.set(registration.program_id, { ...programs.get(registration.program_id), programId: registration.program_id, registration });
      setList(Array.from(programs.values()));
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [api, open, reload]);

  const entry = list.find((item) => item.programId === selection);
  const registration = entry?.registration;
  const listing = entry?.listing;
  const displayedTerms = registration?.terms ?? listing?.terms;
  const recurrence = registration?.recurring_contribution;
  useEffect(() => {
    setMandate(undefined);
    setMandateError(false);
    if (!open || !entry?.programId || registration?.state !== "enrolled" || !recurrence) return;
    const controller = new AbortController();
    void api.readMandate(entry.programId, controller.signal).then((current) => {
      if (!controller.signal.aborted) setMandate(current);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted && !(failure instanceof ApiError && failure.code === "grow_program_contribution_mandate_not_found")) setMandateError(true);
    });
    return () => controller.abort();
  }, [api, entry?.programId, open, recurrence, registration?.state, reload]);

  function resetReview() {
    setPending(undefined);
    setConfirmed(false);
    setPin("");
    setCode("");
    setUncertain(false);
    setError(undefined);
  }

  function begin(action: Action) {
    resetReview();
    setNotice(undefined);
    setPending({ action, key: createMobileIdempotencyKey() });
  }

  function back() {
    if (busy || uncertain) return;
    if (pending) resetReview();
    else if (selection) { setSelection(undefined); setNotice(undefined); setError(undefined); }
    else setOpen(false);
  }

  async function authorize(enrollment: GrowProgramEnrollmentView) {
    if (busy || !enrollment.recurring_contribution) return;
    setBusy(true);
    setError(undefined);
    try {
      const overview = await readFinance();
      if (overview?.wallet.owner_kind !== "personal") {
        setError("Your personal wallet is unavailable.");
        return;
      }
      const walletId = overview.wallet.wallet_id;
      const contribution = enrollment.recurring_contribution;
      begin({
        message: `Authorize up to ${contribution.installments} ${contribution.frequency} contributions of ${formatGrowKes(contribution.amount_minor)} from your own wallet, starting ${new Date(contribution.first_due_at).toLocaleDateString()}.`,
        proof: "wallet",
        submit: (key, wallet_pin) => api.authorizeMandate(enrollment.program_id, {
          authorize_recurring_debit: true, version_id: enrollment.version_id,
          terms_sha256: enrollment.terms_sha256, wallet_id: walletId, wallet_pin,
        }, key),
      });
    } catch {
      setError("Your personal wallet is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!pending || !confirmed || busy) return;
    const { action, key } = pending;
    setBusy(true);
    setError(undefined);
    let requested = false;
    try {
      if (action.proof && !await proveBusinessTotp(code)) {
        setError("Authenticator verification could not be completed.");
        return;
      }
      requested = true;
      await action.submit(key, pin);
      action.done?.();
      setNotice("Your decision was recorded.");
      resetReview();
      setReload((value) => value + 1);
    } catch (failure) {
      if (!requested) setError("Authenticator verification could not be completed.");
      else if (uncertain || !(failure instanceof ApiError) || failure.status >= 500 || failure.status === 408) {
        setUncertain(true);
        setError("The outcome could not be confirmed. Retry this exact decision.");
      } else if (failure.code === "wallet_pin_invalid") setError("Check your Wallet PIN.");
      else setError("This action is unavailable for the current enrollment or terms. Refresh the catalogue and review your current status.");
    } finally {
      setBusy(false);
      setPin("");
      setCode("");
    }
  }

  const canJoin = listing?.state === "published" && listing.member_eligible !== false &&
    Date.parse(listing.enrollment_opens_at) <= Date.now() && Date.parse(listing.enrollment_closes_at) > Date.now() &&
    ((!registration && listing.enrollment_mode !== "invitation") || registration?.state === "invited");

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="subtitle">Published Grow programmes</NKText>
      <Button variant="secondary" onPress={() => setOpen(true)}>Browse programmes</Button>
      {open ? (
        <BottomSheet visible size="full" title={registration?.title ?? listing?.title ?? "Grow programmes"}
          onClose={back} dismissible={!busy && !uncertain}
          footer={(
            <View style={{ gap: 8 }}>
              {pending ? <Button loading={busy} disabled={busy || !confirmed || (pending.action.proof && code.length !== 6) || (pending.action.proof === "wallet" && pin.length !== 6)}
                onPress={() => void submit()}>{uncertain ? "Retry this decision" : "Confirm"}</Button> : null}
              <Button variant="secondary" disabled={busy || uncertain} onPress={back}>{selection || pending ? "Back" : "Close"}</Button>
            </View>
          )}>
          <View style={{ gap: 12 }}>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {notice ? <InlineAlert tone="success" message={notice} /> : null}
            {loading ? <StateCard state="loading" title="Loading scoped programmes" /> : null}
            {loadError ? <StateCard state="error" title="Programmes unavailable" actionLabel="Retry" onAction={() => setReload((value) => value + 1)} /> : null}
            {pending ? (
              <>
                <NKText>{pending.action.message}</NKText>
                <OnboardingCheckbox checked={confirmed} onChange={setConfirmed} disabled={busy || uncertain} label="I confirm this exact action" />
                {pending.action.proof === "wallet" ? <PasswordField label="Wallet PIN" value={pin} maxLength={6}
                  autoComplete="off" keyboardType="number-pad" editable={!busy} onChangeText={(value) => setPin(value.replace(/\D/g, "").slice(0, 6))} /> : null}
                {pending.action.proof ? <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} /> : null}
              </>
            ) : entry && !loadError ? (
              <>
                {listing ? <><NKText>{listing.objective}</NKText><NKText>{listing.sponsor} · {listing.enrollment_mode}</NKText><NKText>{listing.eligibility}</NKText></> : null}
                {registration ? <NKText variant="label">Enrollment · {registration.state}</NKText> : null}
                {displayedTerms ? <><NKText variant="label">Programme terms</NKText><NKText>{displayedTerms}</NKText></> : null}
                {canJoin && !loading ? <Button onPress={() => begin({
                  message: `Submit your ${listing.enrollment_mode === "approval" ? "request to join" : "enrollment"} for ${listing.title}.`,
                  submit: (key) => api.enroll(entry.programId, key),
                })}>Review enrollment</Button> : null}
                {registration?.state === "invited" ? <Button variant="secondary" onPress={() => begin({
                  message: "Decline this invitation to join the programme.", submit: (key) => api.declineInvitation(entry.programId, key),
                })}>Decline invitation</Button> : null}
                {registration?.state === "enrolled" && !accepted.includes(registration.version_id) ? <Button variant="secondary" onPress={() => begin({
                  message: `Accept these exact programme terms for version ${registration.catalogue_version}. A separate authorization is required for recurring payments.`,
                  submit: (key) => api.acceptTerms(entry.programId, { accepted: true, version_id: registration.version_id, terms_sha256: registration.terms_sha256 }, key),
                  done: () => setAccepted((versions) => [...versions, registration.version_id]),
                })}>Review terms acceptance</Button> : null}
                {recurrence && registration?.state === "enrolled" ? (
                  <Surface style={{ gap: 6 }}>
                    <NKText variant="label">Recurring savings contribution</NKText>
                    <NKText>{recurrence.installments} {recurrence.frequency} contributions of {formatGrowKes(recurrence.amount_minor)}</NKText>
                    {mandate?.state === "authorized" ? <Button variant="secondary" onPress={() => begin({
                      message: "Revoke the recurring payment authorization for this programme.", proof: "totp",
                      submit: () => api.revokeMandate(entry.programId, mandate.mandate_id),
                    })}>Review revocation</Button> : null}
                    {!mandateError && mandate?.state !== "authorized" && recurrence.purpose === "program_savings" ? <Button variant="secondary" disabled={busy}
                      onPress={() => void authorize(registration)}>Review separate payment authorization</Button> : null}
                    {mandateError ? <InlineAlert tone="warning" message="The current payment authorization could not be checked." /> : null}
                  </Surface>
                ) : null}
              </>
            ) : !loadError && !loading ? list.length ? list.map((item) => (
              <Surface key={item.programId} style={{ gap: 6 }}>
                <NKText variant="label">{item.registration?.title ?? item.listing?.title}</NKText>
                <Button variant="secondary" onPress={() => { setSelection(item.programId); setError(undefined); }}>View programme</Button>
              </Surface>
            )) : <StateCard state="empty" title="No programmes available" /> : null}
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
