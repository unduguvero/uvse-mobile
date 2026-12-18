import { ApiError, type FormerMemberLatePayoutQuote, type FormerMemberLatePayoutView } from "@undugu/api";
import type { FinanceStatementItem } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { Card, NKText } from "@uvse/nativekit/components/layouts";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useEffect, useRef, useState } from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import { OnboardingCheckbox } from "./onboarding-chrome";
import { formatGrowKes } from "./grow-money";
import { useMobileSession } from "./session";

const ELIGIBLE_CREDIT_OPERATIONS = new Set([
  "finance.transfer.dispute_compensated",
  "finance.withdrawal.duplicate_correction",
  "finance.withdrawal.reversal",
]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DIGEST = /^[0-9a-f]{64}$/;
const RECENT_TOTP_MS = 5 * 60 * 1000;

type LatePayoutSubmission = {
  previously_verified_phone: string;
  terms_sha256: string;
  wallet_pin: string;
};

function isMoney(value: unknown, allowZero = false): value is string {
  return typeof value === "string" && (allowZero ? /^(0|[1-9][0-9]{0,18})$/ : /^[1-9][0-9]{0,18}$/).test(value);
}

function isPayoutQuote(value: unknown, entryId: string, phone: string): value is FormerMemberLatePayoutQuote {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const quote = value as Record<string, unknown>;
  if (
    quote.credit_entry_id !== entryId ||
    quote.currency !== "KES" ||
    !isMoney(quote.gross_minor) ||
    !isMoney(quote.principal_minor) ||
    !isMoney(quote.fee_minor, true) ||
    quote.destination_last_four !== phone.slice(-4) ||
    typeof quote.terms_sha256 !== "string" ||
    !DIGEST.test(quote.terms_sha256)
  ) return false;
  return BigInt(quote.principal_minor) + BigInt(quote.fee_minor) === BigInt(quote.gross_minor);
}

function isPayoutView(value: unknown, entryId: string): value is FormerMemberLatePayoutView {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const payout = value as Record<string, unknown>;
  return (
    payout.credit_entry_id === entryId &&
    typeof payout.case_id === "string" && UUID.test(payout.case_id) &&
    payout.currency === "KES" &&
    isMoney(payout.gross_minor) &&
    isMoney(payout.principal_minor) &&
    isMoney(payout.fee_minor, true) &&
    typeof payout.destination_last_four === "string" && /^[0-9]{4}$/.test(payout.destination_last_four) &&
    typeof payout.terms_sha256 === "string" && DIGEST.test(payout.terms_sha256) &&
    typeof payout.requested_at === "string" && Number.isFinite(Date.parse(payout.requested_at)) &&
    ["pending_review", "approved_awaiting_settlement", "declined", "superseded"].includes(String(payout.state))
  );
}

function payoutState(state: FormerMemberLatePayoutView["state"]) {
  switch (state) {
    case "pending_review": return "Pending independent Branch Admin review";
    case "approved_awaiting_settlement": return "Approved, awaiting settlement";
    case "declined": return "Declined";
    case "superseded": return "Superseded by updated terms";
  }
}

function requestError(failure: unknown) {
  if (!(failure instanceof ApiError)) return "The request response is uncertain. Check status before retrying.";
  if (failure.status === 401) return "Your restricted receipt session expired. Sign in again to continue.";
  if (failure.status === 403 && failure.code === "former_member_mfa_recent_proof_required")
    return "The sign-in authenticator check is older than five minutes. Sign in again, then refresh this quote.";
  if (failure.status === 409 && failure.code === "finance_exit_payout_terms_changed")
    return "The destination or fee terms changed. Refresh the quote before continuing.";
  if (failure.status === 409 && failure.code === "finance_exit_payout_case_superseded")
    return "This request was replaced by newer terms. Check its status before starting a new quote.";
  if (failure.status === 409 || failure.status === 404)
    return "This credit or destination is not eligible for this request.";
  if (failure.status === 422 && failure.code === "wallet_pin_invalid")
    return "The Wallet PIN could not be verified. Re-enter it and retry the same quote.";
  return "The request could not be confirmed. Check status before retrying.";
}

function statusError(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
    ? "No request is recorded yet for this receipt."
    : "Request status could not be checked. Retry the status check before submitting again.";
}

function money(minor: string) {
  return formatGrowKes(minor);
}

function PayoutState({ payout }: { payout: FormerMemberLatePayoutView }) {
  return (
    <View accessibilityLabel="Late-credit payout request status" style={{ gap: 6 }}>
      <NKText variant="label">{payoutState(payout.state)}</NKText>
      <NKText>Credit: {money(payout.gross_minor)}</NKText>
      <NKText>Requested principal: {money(payout.principal_minor)}</NKText>
      <NKText>Disclosed fee: {money(payout.fee_minor)}</NKText>
      <NKText>Verified destination ending {payout.destination_last_four}</NKText>
      <NKText selectable tone="muted">Private case reference: {payout.case_id}</NKText>
      {payout.state === "approved_awaiting_settlement" ? (
        <InlineAlert message="Approval is recorded. No payout has been sent; settlement remains pending." title="Awaiting settlement" tone="info" />
      ) : payout.state === "pending_review" ? (
        <InlineAlert message="The exact credit, fee, principal and destination are awaiting independent Branch Admin review. No money has been sent." tone="info" />
      ) : payout.state === "declined" ? (
        <InlineAlert message="The request was declined. No payout was sent." tone="warning" />
      ) : (
        <InlineAlert message="The prior terms are no longer current. Review the latest request status before creating a new quote." tone="warning" />
      )}
    </View>
  );
}

/** A constrained post-exit payout case, available only for supported historical credits. */
export function FormerMemberLatePayoutCard({
  item,
  accessToken,
  proofExpiresAt,
  onReauthenticate,
}: {
  item: FinanceStatementItem;
  accessToken: string;
  proofExpiresAt: number;
  onReauthenticate: () => void;
}) {
  const { audience, services } = useMobileSession();
  const theme = useNativeKitTheme();
  const api = services.formerMemberLatePayouts;
  const [expanded, setExpanded] = useState(false);
  const [phone, setPhone] = useState("");
  const [quotePhone, setQuotePhone] = useState("");
  const [quote, setQuote] = useState<FormerMemberLatePayoutQuote | null>(null);
  const [payout, setPayout] = useState<FormerMemberLatePayoutView | null>(null);
  const [pin, setPin] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [proofFresh, setProofFresh] = useState(Date.now() < proofExpiresAt);
  const retryBody = useRef<LatePayoutSubmission | null>(null);

  useEffect(() => {
    setProofFresh(Date.now() < proofExpiresAt);
    const delay = proofExpiresAt - Date.now();
    if (delay <= 0) return;
    const timer = setTimeout(() => setProofFresh(false), delay);
    return () => clearTimeout(timer);
  }, [proofExpiresAt]);

  useEffect(() => () => {
    retryBody.current = null;
  }, []);

  const eligible = audience === "client" &&
    item.direction === "credit" &&
    ELIGIBLE_CREDIT_OPERATIONS.has(item.operation) &&
    isMoney(item.amount_minor) &&
    UUID.test(item.entry_id) &&
    process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT === "1";
  if (!eligible) return null;

  async function checkStatus() {
    if (busy || checking) return;
    setChecking(true);
    setError(null);
    try {
      const result = await api.read(accessToken, item.entry_id);
      if (!isPayoutView(result, item.entry_id)) {
        setError("The request status did not match this receipt. Refresh the receipt before continuing.");
        return;
      }
      setPayout(result);
      setQuote(null);
      setPhone("");
      setQuotePhone("");
      setPin("");
      setConfirmed(false);
      retryBody.current = null;
      setUncertain(false);
      setNotice(null);
    } catch (failure) {
      setError(statusError(failure));
    } finally {
      setChecking(false);
    }
  }

  async function getQuote() {
    if (busy || checking || !/^\+254[17][0-9]{8}$/.test(phone)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.quote(accessToken, item.entry_id, { previously_verified_phone: phone });
      if (!isPayoutQuote(result, item.entry_id, phone) || result.gross_minor !== item.amount_minor) {
        setQuote(null);
        setError("The quote did not match this receipt and destination. Refresh the receipt before continuing.");
        return;
      }
      setQuote(result);
      setQuotePhone(phone);
      setPin("");
      setConfirmed(false);
      setPayout(null);
      retryBody.current = null;
      setUncertain(false);
    } catch (failure) {
      setError(requestError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function retryOrSubmit() {
    if (busy || checking || !quote || !confirmed || !proofFresh) return;
    if (proofExpiresAt <= Date.now()) {
      setProofFresh(false);
      onReauthenticate();
      return;
    }
    if (!retryBody.current && !/^\d{6}$/.test(pin)) return;
    const body = retryBody.current ?? {
      previously_verified_phone: quotePhone,
      terms_sha256: quote.terms_sha256,
      wallet_pin: pin,
    };
    retryBody.current = body;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.request(accessToken, item.entry_id, body);
      if (!isPayoutView(result, item.entry_id) || result.terms_sha256 !== quote.terms_sha256) {
        setUncertain(true);
        setError("The response did not match the confirmed quote. Check request status before continuing.");
        return;
      }
      setPayout(result);
      setQuote(null);
      setPhone("");
      setQuotePhone("");
      setPin("");
      setConfirmed(false);
      retryBody.current = null;
      setUncertain(false);
      setNotice("Request recorded. It is not a payout receipt.");
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409 && failure.code === "finance_exit_payout_terms_changed") {
        retryBody.current = null;
        setPin("");
        setQuote(null);
        setConfirmed(false);
        setUncertain(false);
        setError(requestError(failure));
        return;
      }
      if (failure instanceof ApiError && failure.status === 401) {
        retryBody.current = null;
        setPin("");
        onReauthenticate();
        return;
      }
      if (failure instanceof ApiError && failure.status === 422 && failure.code === "wallet_pin_invalid") {
        retryBody.current = null;
        setPin("");
        setUncertain(false);
        setError(requestError(failure));
        return;
      }
      if (failure instanceof ApiError && failure.status === 403 && failure.code === "former_member_mfa_recent_proof_required") {
        retryBody.current = null;
        setPin("");
        setProofFresh(false);
        setError(requestError(failure));
        return;
      }
      if (failure instanceof ApiError && (failure.status === 403 || failure.status === 404 || failure.status === 422)) {
        retryBody.current = null;
        setPin("");
        setQuote(null);
        setQuotePhone("");
        setPhone("");
        setConfirmed(false);
        setUncertain(false);
        setError(requestError(failure));
        return;
      }
      setUncertain(true);
      setError(requestError(failure));
      try {
        const current = await api.read(accessToken, item.entry_id);
        if (isPayoutView(current, item.entry_id) && current.terms_sha256 === quote.terms_sha256) {
          setPayout(current);
          setQuote(null);
          setPhone("");
          setQuotePhone("");
          setPin("");
          setConfirmed(false);
          retryBody.current = null;
          setUncertain(false);
          setError(null);
          setNotice("Request status was confirmed. No payout has been sent.");
        }
      } catch {
        // The same in-memory request is retained so retry cannot change the amount or destination.
      }
    } finally {
      setBusy(false);
    }
  }

  function restartQuote() {
    if (busy || checking) return;
    retryBody.current = null;
    setPayout(null);
    setQuote(null);
    setPhone("");
    setQuotePhone("");
    setPin("");
    setConfirmed(false);
    setUncertain(false);
    setError(null);
    setNotice(null);
  }

  return (
    <Card>
      <View style={{ gap: 10 }}>
        <NKText variant="label">Late credit · {money(item.amount_minor)}</NKText>
        <NKText tone="muted">This credit may be eligible for a case-specific payout to the verified destination already on your account. Review and approval are required. No funds are sent by this request.</NKText>
        {!expanded ? (
          <Button accessibilityLabel="Open late-credit payout options" fullWidth onPress={() => setExpanded(true)} tone="neutral" variant="outline">Review payout options</Button>
        ) : null}
        {expanded ? (
          <View style={{ gap: 10 }}>
            {error ? <InlineAlert message={error} title="Payout request unavailable" tone="warning" /> : null}
            {notice ? <InlineAlert message={notice} title="Request status" tone="info" /> : null}
            <Button accessibilityLabel="Check late-credit payout status" disabled={checking || busy} fullWidth loading={checking} onPress={() => void checkStatus()} tone="neutral" variant="outline">Check request status</Button>
            {payout ? <PayoutState payout={payout} /> : null}
            {payout?.state === "pending_review" || payout?.state === "approved_awaiting_settlement" ? null : (
              <>
                {!quote ? (
                  <View style={{ gap: 10 }}>
                    <NKText tone="muted">Enter the same phone number that was verified for this original wallet before exit. Only its last four digits will appear in the quote.</NKText>
                    <PayoutField
                      label="Previously verified destination number"
                      keyboardType="phone-pad"
                      maxLength={13}
                      editable={!busy && !checking && !uncertain}
                      onChangeText={(value) => setPhone(value.replace(/[^+0-9]/g, "").slice(0, 13))}
                      placeholder="+2547XXXXXXXX"
                      value={phone}
                    />
                    <Button accessibilityLabel="Get exact late-credit payout quote" disabled={busy || checking || uncertain || !/^\+254[17][0-9]{8}$/.test(phone)} fullWidth loading={busy} onPress={() => void getQuote()}>Review exact payout amount</Button>
                  </View>
                ) : (
                  <View style={{ gap: 9 }}>
                    <NKText accessibilityRole="header" variant="heading">Confirm the exact request</NKText>
                    <NKText>Original credit: {money(quote.gross_minor)}</NKText>
                    <NKText>Payout principal: {money(quote.principal_minor)}</NKText>
                    <NKText>Disclosed fee: {money(quote.fee_minor)}</NKText>
                    <NKText>Verified destination ending {quote.destination_last_four}</NKText>
                    <NKText selectable tone="muted">Terms fingerprint: {quote.terms_sha256}</NKText>
                    <InlineAlert message="This uses only this approved credit for principal and the disclosed fee. A Branch Admin must independently review it. Even after approval, settlement is still pending." title="No immediate payout" tone="info" />
                    <OnboardingCheckbox
                      checked={confirmed}
                      disabled={busy}
                      label="I confirm these exact terms for this former-member credit."
                      onChange={setConfirmed}
                    />
                    {!proofFresh ? (
                      <InlineAlert message="The authenticator proof from restricted sign-in is older than five minutes. Sign in again and request a fresh quote." title="Fresh sign-in required" tone="warning" />
                    ) : (
                      <NKText tone="muted">Your authenticator check from restricted sign-in is valid for this request for five minutes.</NKText>
                    )}
                    <PayoutField
                      label="Wallet PIN"
                      keyboardType="number-pad"
                      maxLength={6}
                      editable={!busy && !uncertain}
                      onChangeText={(value) => setPin(value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="Six digits"
                      secureTextEntry
                      value={pin}
                    />
                    {uncertain ? <InlineAlert message="The exact submission is retained in this screen's memory. Check status first; a retry keeps the original amount and destination." title="Submission response unknown" tone="warning" /> : null}
                    <Button accessibilityLabel={uncertain ? "Retry exact late-credit request" : "Submit exact late-credit request"} disabled={busy || checking || !confirmed || !proofFresh || (!uncertain && !/^\d{6}$/.test(pin))} fullWidth loading={busy} onPress={() => void retryOrSubmit()}>
                      {uncertain ? "Retry exact request" : "Submit request for review"}
                    </Button>
                    <Button disabled={busy || checking || uncertain} fullWidth onPress={restartQuote} tone="neutral" variant="outline">Review a different destination</Button>
                  </View>
                )}
              </>
            )}
            {payout?.state === "superseded" || payout?.state === "declined" ? (
              <Button disabled={busy || checking || uncertain} fullWidth onPress={restartQuote} tone="neutral" variant="outline">Refresh exact terms</Button>
            ) : null}
          </View>
        ) : null}
      </View>
    </Card>
  );
}

function PayoutField({ label, ...props }: TextInputProps & { label: string }) {
  const theme = useNativeKitTheme();
  return (
    <View style={{ gap: 6 }}>
      <NKText variant="label">{label}</NKText>
      <TextInput
        {...props}
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        placeholderTextColor={theme.colors.muted}
        style={{
          minHeight: 48,
          paddingHorizontal: 14,
          borderWidth: 1,
          borderRadius: 12,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
          color: theme.colors.foreground,
          fontFamily: theme.typography.body,
          fontSize: 15,
        }}
      />
    </View>
  );
}
