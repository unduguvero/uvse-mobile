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
};
const MAX_QUOTE_REQUESTS = 3;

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
    ["pending_review", "approved_awaiting_settlement", "declined", "superseded", "settled", "needs_reconciliation", "failed_hold_released"].includes(String(payout.state))
  );
}

function payoutMatchesQuote(payout: FormerMemberLatePayoutView, quote: FormerMemberLatePayoutQuote) {
  return payout.credit_entry_id === quote.credit_entry_id &&
    payout.gross_minor === quote.gross_minor &&
    payout.principal_minor === quote.principal_minor &&
    payout.fee_minor === quote.fee_minor &&
    payout.destination_last_four === quote.destination_last_four &&
    payout.terms_sha256 === quote.terms_sha256;
}

function payoutState(state: FormerMemberLatePayoutView["state"]) {
  switch (state) {
    case "pending_review": return "Pending independent Branch Admin review";
    case "approved_awaiting_settlement": return "Approved, awaiting settlement";
    case "declined": return "Declined";
    case "superseded": return "Superseded by updated terms";
    case "settled": return "Settled";
    case "needs_reconciliation": return "Held for reconciliation";
    case "failed_hold_released": return "Payout failed; original credit remains in wallet";
  }
}

function payoutNotice(payout: FormerMemberLatePayoutView) {
  switch (payout.state) {
    case "pending_review": return "Request recorded and awaiting independent review. No payout has been sent.";
    case "approved_awaiting_settlement": return "Independent approval is recorded. The credit is awaiting settlement; no payout was sent.";
    case "declined": return "The request was declined. No payout was sent.";
    case "superseded": return "The request terms were superseded. Check the current status before continuing.";
    case "settled": return `The exact approved payout principal of ${money(payout.principal_minor)} was paid from this ${money(payout.gross_minor)} credit after the disclosed ${money(payout.fee_minor)} fee.`;
    case "needs_reconciliation": return "The approved payout is held while settlement is reconciled and remains under review. Do not submit another request.";
    case "failed_hold_released": return "The payout failed. The approved credit remains in the original wallet.";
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
      ) : payout.state === "settled" ? (
        <InlineAlert message={`The exact approved payout principal of ${money(payout.principal_minor)} was paid from this ${money(payout.gross_minor)} credit after the disclosed ${money(payout.fee_minor)} fee.`} title="Payout settled" tone="success" />
      ) : payout.state === "needs_reconciliation" ? (
        <InlineAlert message="The approved payout is held while settlement is reconciled and remains under review. Do not submit another request." title="Under reconciliation review" tone="warning" />
      ) : payout.state === "failed_hold_released" ? (
        <InlineAlert message="The payout failed. The approved credit remains in the original wallet." title="Payout failed" tone="warning" />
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
  isLiveSession,
}: {
  item: FinanceStatementItem;
  accessToken: string;
  proofExpiresAt: number;
  onReauthenticate: () => void;
  isLiveSession: (token: string) => boolean;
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
  const [quoteStale, setQuoteStale] = useState(false);
  const [proofFresh, setProofFresh] = useState(Date.now() < proofExpiresAt);
  const retryTerms = useRef<LatePayoutSubmission[]>([]);
  const quoteRequests = useRef(0);
  const sessionToken = useRef(accessToken);
  const isLive = (token = accessToken) => isLiveSession(token);

  function rememberRetryTerms(value: LatePayoutSubmission) {
    if (retryTerms.current.some((item) => item.previously_verified_phone === value.previously_verified_phone && item.terms_sha256 === value.terms_sha256)) return;
    retryTerms.current = [...retryTerms.current.slice(-(MAX_QUOTE_REQUESTS - 1)), value];
  }

  function hasRetryForTerms(value: LatePayoutSubmission) {
    return retryTerms.current.some((item) => item.previously_verified_phone === value.previously_verified_phone && item.terms_sha256 === value.terms_sha256);
  }

  function sameAsPendingTerms(value: FormerMemberLatePayoutQuote) {
    return payout?.state === "pending_review" && payoutMatchesQuote(payout, value);
  }

  useEffect(() => {
    setProofFresh(Date.now() < proofExpiresAt);
    const delay = proofExpiresAt - Date.now();
    if (delay <= 0) return;
    const timer = setTimeout(() => {
      if (!isLive()) return;
      setProofFresh(false);
      setPin("");
    }, delay);
    return () => clearTimeout(timer);
  }, [proofExpiresAt]);

  useEffect(() => {
    if (sessionToken.current === accessToken) return;
    sessionToken.current = accessToken;
    retryTerms.current = [];
    quoteRequests.current = 0;
    setPhone("");
    setQuotePhone("");
    setQuote(null);
    setPayout(null);
    setPin("");
    setConfirmed(false);
    setBusy(false);
    setChecking(false);
    setUncertain(false);
    setQuoteStale(false);
    setError(null);
    setNotice(null);
  }, [accessToken]);

  useEffect(() => () => {
    retryTerms.current = [];
  }, []);

  const eligible = audience === "client" &&
    item.direction === "credit" &&
    ELIGIBLE_CREDIT_OPERATIONS.has(item.operation) &&
    isMoney(item.amount_minor) &&
    UUID.test(item.entry_id) &&
    process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT === "1";
  if (!eligible) return null;

  async function checkStatus() {
    if (busy || checking || !isLive()) return;
    const token = accessToken;
    setChecking(true);
    setError(null);
    try {
      const result = await api.read(token, item.entry_id);
      if (!isLive(token)) return;
      if (!isPayoutView(result, item.entry_id)) {
        setError("The request status did not match this receipt. Refresh the receipt before continuing.");
        return;
      }
      if (quote && payoutMatchesQuote(result, quote) && result.state !== "superseded") {
        setPayout(result);
        setQuote(null);
        setPhone("");
        setQuotePhone("");
        setPin("");
        setConfirmed(false);
        retryTerms.current = [];
        setUncertain(false);
          setNotice(payoutNotice(result));
      } else {
        setPayout(result);
        setPin("");
        setConfirmed(false);
        if (quote && !payoutMatchesQuote(result, quote)) {
          setQuoteStale(true);
          setUncertain(true);
          setNotice("The recorded case has different terms from this quote. Its exact retry details are retained; review a fresh quote before starting any replacement.");
        } else if (quote && result.state === "superseded") {
          setQuoteStale(true);
          setUncertain(true);
          setNotice("This exact quote is now superseded. Its retry details are retained while you review the current request status.");
        } else {
          setQuote(null);
          setPhone("");
          setQuotePhone("");
          setUncertain(false);
          setNotice(null);
        }
      }
    } catch (failure) {
      if (!isLive(token)) return;
      if (failure instanceof ApiError && failure.status === 401) {
        setPin("");
        onReauthenticate();
        return;
      }
      setError(statusError(failure));
    } finally {
      if (isLive(token)) setChecking(false);
    }
  }

  async function getQuote() {
    if (busy || checking || quoteRequests.current >= MAX_QUOTE_REQUESTS || !/^\+254[17][0-9]{8}$/.test(phone) || !isLive()) return;
    const token = accessToken;
    quoteRequests.current += 1;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.quote(token, item.entry_id, { previously_verified_phone: phone });
      if (!isLive(token)) return;
      if (!isPayoutQuote(result, item.entry_id, phone) || result.gross_minor !== item.amount_minor) {
        setQuote(null);
        setError("The quote did not match this receipt and destination. Refresh the receipt before continuing.");
        return;
      }
      setQuote(result);
      setQuoteStale(false);
      setQuotePhone(phone);
      setPin("");
      setConfirmed(false);
      setUncertain(false);
      if (sameAsPendingTerms(result)) {
        setNotice("The quote matches the request already awaiting review. No replacement request is needed.");
      } else {
        setNotice(null);
      }
    } catch (failure) {
      if (!isLive(token)) return;
      if (failure instanceof ApiError && failure.status === 401) {
        setPin("");
        onReauthenticate();
        return;
      }
      setError(requestError(failure));
    } finally {
      if (isLive(token)) setBusy(false);
    }
  }

  async function retryOrSubmit() {
    if (busy || checking || !quote || quoteStale || sameAsPendingTerms(quote) || !confirmed || !proofFresh || !/^\d{6}$/.test(pin) || !isLive()) return;
    const token = accessToken;
    if (proofExpiresAt <= Date.now()) {
      setProofFresh(false);
      setPin("");
      onReauthenticate();
      return;
    }
    const terms = {
      previously_verified_phone: quotePhone,
      terms_sha256: quote.terms_sha256,
    };
    if (uncertain && !hasRetryForTerms(terms)) {
      setError("This screen no longer holds the exact terms needed for a safe retry. Check status and request a fresh quote.");
      return;
    }
    let body: { previously_verified_phone: string; terms_sha256: string; wallet_pin: string } | null = {
      ...terms,
      wallet_pin: pin,
    };
    rememberRetryTerms(terms);
    setPin("");
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.request(token, item.entry_id, body);
      body = null;
      if (!isLive(token)) return;
      if (!isPayoutView(result, item.entry_id) || !payoutMatchesQuote(result, quote) || result.state === "superseded") {
        if (isPayoutView(result, item.entry_id)) setPayout(result);
        setQuoteStale(true);
        setUncertain(true);
        setError("The returned case did not match every quoted amount, destination and term. Check status before retrying or replacing it.");
        return;
      }
      setPayout(result);
      setQuote(null);
      setPhone("");
      setQuotePhone("");
      setPin("");
      setConfirmed(false);
      retryTerms.current = [];
      setUncertain(false);
      setQuoteStale(false);
      setNotice(payoutNotice(result));
    } catch (failure) {
      body = null;
      if (!isLive(token)) return;
      if (failure instanceof ApiError && failure.status === 409 && failure.code === "finance_exit_payout_terms_changed") {
        setPin("");
        setConfirmed(false);
        setQuoteStale(true);
        setUncertain(true);
        setError(requestError(failure));
        return;
      }
      if (failure instanceof ApiError && failure.status === 401) {
        setPin("");
        onReauthenticate();
        return;
      }
      if (failure instanceof ApiError && failure.status === 422 && failure.code === "wallet_pin_invalid") {
        setPin("");
        setUncertain(false);
        setError(requestError(failure));
        return;
      }
      if (failure instanceof ApiError && failure.status === 403 && failure.code === "former_member_mfa_recent_proof_required") {
        setPin("");
        setProofFresh(false);
        setError(requestError(failure));
        return;
      }
      if (failure instanceof ApiError && (failure.status === 403 || failure.status === 404 || failure.status === 422)) {
        setPin("");
        setConfirmed(false);
        setError(requestError(failure));
        return;
      }
      setUncertain(true);
      setError(requestError(failure));
      try {
        const current = await api.read(token, item.entry_id);
        if (!isLive(token)) return;
        if (isPayoutView(current, item.entry_id) && payoutMatchesQuote(current, quote) && current.state !== "superseded") {
          setPayout(current);
          setQuote(null);
          setPhone("");
          setQuotePhone("");
          setPin("");
          setConfirmed(false);
          retryTerms.current = [];
          setUncertain(false);
          setQuoteStale(false);
          setError(null);
          setNotice(payoutNotice(current));
        } else if (isPayoutView(current, item.entry_id)) {
          setPayout(current);
          setQuoteStale(true);
          setUncertain(true);
          setError("Status returned a case with different terms. The exact retry details are retained; review a fresh quote before any replacement.");
        }
      } catch (readFailure) {
        if (isLive(token) && readFailure instanceof ApiError && readFailure.status === 401) {
          setPin("");
          onReauthenticate();
        }
        // Only the phone and term digest are retained; the Wallet PIN must be entered again.
      }
    } finally {
      body = null;
      if (isLive(token)) setBusy(false);
    }
  }

  function restartQuote() {
    if (busy || checking || quoteRequests.current >= MAX_QUOTE_REQUESTS || payout?.state === "settled" || payout?.state === "needs_reconciliation" || payout?.state === "failed_hold_released" || (uncertain && payout?.state !== "pending_review" && !quoteStale) || !isLive()) return;
    if (payout?.state !== "pending_review") setPayout(null);
    setQuote(null);
    setPhone("");
    setQuotePhone("");
    setPin("");
    setConfirmed(false);
    setUncertain(false);
    setQuoteStale(false);
    setError(null);
    setNotice(null);
  }

  const payoutIsClosed = payout?.state === "settled" || payout?.state === "needs_reconciliation" || payout?.state === "failed_hold_released";
  const payoutDoesNotAcceptNewTerms = payoutIsClosed || payout?.state === "approved_awaiting_settlement";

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
            {payoutDoesNotAcceptNewTerms ? null : (
              <>
                {!quote ? (
                  <View style={{ gap: 10 }}>
                    {payout?.state === "pending_review" ? <InlineAlert message="This request is still awaiting review. A fresh quote can start a replacement only if the policy or verified destination changes; the API must confirm the prior terms are superseded." title="Review updated terms" tone="info" /> : null}
                    <NKText tone="muted">Enter the same phone number that was verified for this original wallet before exit. Only its last four digits will appear in the quote.</NKText>
                    <PayoutField
                      label="Previously verified destination number"
                      keyboardType="phone-pad"
                      maxLength={13}
                      editable={!busy && !checking && (!uncertain || payout?.state === "pending_review")}
                      onChangeText={(value) => setPhone(value.replace(/[^+0-9]/g, "").slice(0, 13))}
                      placeholder="+2547XXXXXXXX"
                      value={phone}
                    />
                    <Button accessibilityLabel={payout?.state === "pending_review" ? "Get updated late-credit payout quote" : "Get exact late-credit payout quote"} disabled={busy || checking || uncertain && payout?.state !== "pending_review" || quoteRequests.current >= MAX_QUOTE_REQUESTS || !/^\+254[17][0-9]{8}$/.test(phone)} fullWidth loading={busy} onPress={() => void getQuote()}>{payout?.state === "pending_review" ? "Review updated payout terms" : "Review exact payout amount"}</Button>
                    {quoteRequests.current >= MAX_QUOTE_REQUESTS ? <InlineAlert message="The limited quote refresh allowance for this screen has been used. Check request status or sign in again to continue." tone="warning" /> : null}
                  </View>
                ) : (
                  <View style={{ gap: 9 }}>
                    <NKText accessibilityRole="header" variant="heading">{payout?.state === "pending_review" ? "Review updated request terms" : "Confirm the exact request"}</NKText>
                    {payout?.state === "pending_review" ? <InlineAlert message="The earlier request remains pending. Only a quote with changed terms can replace it, and the API must confirm the old terms are superseded." title="Existing request remains open" tone="warning" /> : null}
                    <NKText>Original credit: {money(quote.gross_minor)}</NKText>
                    <NKText>Payout principal: {money(quote.principal_minor)}</NKText>
                    <NKText>Disclosed fee: {money(quote.fee_minor)}</NKText>
                    <NKText>Verified destination ending {quote.destination_last_four}</NKText>
                    <NKText selectable tone="muted">Terms fingerprint: {quote.terms_sha256}</NKText>
                    {quoteStale ? (
                      <InlineAlert message="This quote was returned against a different or superseded case. Its exact retry proof is retained, but this quote cannot be submitted again. Review a fresh quote first." title="Refresh required" tone="warning" />
                    ) : sameAsPendingTerms(quote) ? (
                      <InlineAlert message="These terms exactly match the request already awaiting review. No second request will be sent." title="Existing request unchanged" tone="info" />
                    ) : (
                      <>
                        <InlineAlert message="This uses only this approved credit for principal and the disclosed fee. A Branch Admin must independently review it. Approval remains awaiting settlement and sends no funds." title="No immediate payout" tone="info" />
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
                          editable={!busy}
                          onChangeText={(value) => setPin(value.replace(/\D/g, "").slice(0, 6))}
                          placeholder="Six digits"
                          secureTextEntry
                          value={pin}
                        />
                        {uncertain ? <InlineAlert message="The response is uncertain. Check status first. To retry the exact terms, enter the Wallet PIN again; the PIN is cleared after each attempt." title="Submission response unknown" tone="warning" /> : null}
                        <Button accessibilityLabel={uncertain ? "Retry exact late-credit request" : "Submit exact late-credit request"} disabled={busy || checking || !confirmed || !proofFresh || !/^\d{6}$/.test(pin)} fullWidth loading={busy} onPress={() => void retryOrSubmit()}>
                          {uncertain ? "Retry exact request" : "Submit request for review"}
                        </Button>
                      </>
                    )}
                    <Button disabled={busy || checking || quoteRequests.current >= MAX_QUOTE_REQUESTS || (uncertain && payout?.state !== "pending_review" && !quoteStale)} fullWidth onPress={restartQuote} tone="neutral" variant="outline">{payout?.state === "pending_review" ? "Review another updated quote" : "Review a different destination"}</Button>
                  </View>
                )}
              </>
            )}
            {payout?.state === "superseded" || payout?.state === "declined" ? (
              <Button disabled={busy || checking || quoteRequests.current >= MAX_QUOTE_REQUESTS || uncertain} fullWidth onPress={restartQuote} tone="neutral" variant="outline">Refresh exact terms</Button>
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
