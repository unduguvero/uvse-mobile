import { ApiError } from "@undugu/api";
import type {
  DividendPaymentPage,
  IssuanceHistory,
  IssuanceView,
  MemberRedemptionHistory,
  MemberRedemptionQuoteView,
  RedemptionQuoteRequest,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { OnboardingCheckbox } from "./onboarding-chrome";
import { isSuccessfulInvalidResponse } from "./capital-settlement-response";
import { useMobileSession } from "./session";
import { SessionPasswordField as PasswordField, SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

type Format = (minor: string) => string;
type SettlementMode = "holding" | "dividends" | "redemptions";

const redemptionStatus: Record<MemberRedemptionQuoteView["state"], string> = {
  quoted: "Ready for your confirmation",
  branch_review: "Awaiting independent Branch review",
  foundation_review: "Awaiting independent Foundation review",
  funding_pending: "Awaiting issuer funding",
  rejected: "Declined",
  expired: "Expired",
  settled: "Paid",
};

export function ClientCapitalSettlement({ format }: { format: Format }) {
  const { audience, state } = useMobileSession();
  const session = state.kind === "business" ? state.session : null;
  if (audience !== "client" || !session?.membership_id) return null;
  return <CapitalAccess key={`${session.session_id}:${session.membership_id}`} format={format} />;
}

function CapitalAccess({ format }: { format: Format }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const capital = services.capitalSettlement;
  const [mode, setMode] = useState<SettlementMode>();
  const [holdings, setHoldings] = useState<IssuanceHistory>();
  const [dividends, setDividends] = useState<DividendPaymentPage>();
  const [redemptions, setRedemptions] = useState<MemberRedemptionHistory>();
  const [cursor, setCursor] = useState<string>();
  const [reload, setReload] = useState(0);
  const [selection, setSelection] = useState<IssuanceView>();
  const [units, setUnits] = useState("");
  const [quote, setQuote] = useState<MemberRedemptionQuoteView>();
  const [quoteRequest, setQuoteRequest] = useState<{ key: string; body: RedemptionQuoteRequest }>();
  const [acceptKey, setAcceptKey] = useState<string>();
  const [confirmed, setConfirmed] = useState(false);
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState<string>();
  const [error, setError] = useState<string>();
  const [retryOnly, setRetryOnly] = useState(false);

  useEffect(() => {
    if (!mode) return;
    const controller = new AbortController();
    setLoading(true);
    setUnavailable(undefined);
    const request = mode === "holding"
      ? capital.listOwnIssuances(cursor, controller.signal).then((next) => {
        if (!controller.signal.aborted) setHoldings((current) => current && cursor ? { ...next, items: [...current.items, ...next.items] } : next);
      })
      : mode === "dividends"
        ? capital.listOwnDividends(cursor, controller.signal).then((next) => {
        if (!controller.signal.aborted) setDividends((current) => current && cursor ? { ...next, items: [...current.items, ...next.items] } : next);
        })
        : capital.listOwnRedemptions(cursor, controller.signal).then((next) => {
          if (!controller.signal.aborted) setRedemptions((current) => current && cursor
            ? { ...next, items: [...current.items, ...next.items] }
            : next);
        });
    void request.catch((failure: unknown) => {
      if (!controller.signal.aborted) setUnavailable(failure instanceof ApiError && failure.code === "capital_issuer_terms_sandbox_required"
        ? "Capital settlements are available in the sandbox."
        : "Your capital records could not be loaded.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [capital, cursor, mode, reload]);

  const selectedUnits = /^[1-9]\d*$/.test(units) ? Number(units) : 0;

  function open(next: SettlementMode) {
    setCursor(undefined);
    setQuote(undefined);
    setSelection(undefined);
    if (next === "redemptions") setRedemptions(undefined);
    setQuoteRequest(undefined);
    setAcceptKey(undefined);
    setConfirmed(false);
    setPin("");
    setCode("");
    setRetryOnly(false);
    setMode(next);
    setError(undefined);
  }

  function close() {
    if (busy || retryOnly) return;
    if (selection && !quote) setSelection(undefined);
    else setMode(undefined);
    setPin("");
    setCode("");
  }

  function clearQuoteInput() {
    setConfirmed(false);
    setPin("");
    setCode("");
    setAcceptKey(undefined);
  }

  function backToRedemptions() {
    setQuote(undefined);
    setSelection(undefined);
    setCursor(undefined);
    setRedemptions(undefined);
    setRetryOnly(false);
    setError(undefined);
    clearQuoteInput();
    setReload((value) => value + 1);
  }

  async function createQuote() {
    if (!selection || busy || !Number.isSafeInteger(selectedUnits) || selectedUnits < 1) return;
    const request = quoteRequest ?? { key: createMobileIdempotencyKey(), body: {
      custody_branch_id: selection.custody_branch_id, class_code: selection.class_code, units: selectedUnits,
    } };
    setQuoteRequest(request);
    setBusy(true);
    setError(undefined);
    try {
      const result = await capital.quoteRedemption(request.body, request.key);
      setQuote(result);
      setSelection(undefined);
      setQuoteRequest(undefined);
      setRetryOnly(false);
      setConfirmed(false);
      setAcceptKey(undefined);
    } catch (failure) {
      if (!retryOnly && failure instanceof ApiError && failure.status < 500 && failure.status !== 408
        && !isSuccessfulInvalidResponse(failure)) {
        setQuoteRequest(undefined);
        setError("There is no redemption quote for these holdings and units. Check the units and issuer terms.");
      } else {
        setRetryOnly(true);
        setError("The quote could not be confirmed. Retry these exact details.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function updateQuote(accept: boolean) {
    if (!quote || busy) return;
    setBusy(true);
    setError(undefined);
    let requested = false;
    try {
      if (accept) {
        const key = acceptKey ?? createMobileIdempotencyKey();
        setAcceptKey(key);
        await proveBusinessTotp(code);
        requested = true;
        setQuote(await capital.acceptRedemption(quote.quote_id, {
          quote_sha256: quote.quote_sha256, confirm_redemption: true, wallet_pin: pin,
        }, key));
        setRetryOnly(false);
      } else {
        const current = await capital.readRedemption(quote.quote_id);
        setQuote(current);
        if (current.state !== "quoted") setRetryOnly(false);
      }
    } catch (failure) {
      if (accept && !requested) setError("Enter a current authenticator code.");
      else if (accept && (retryOnly || !(failure instanceof ApiError) || failure.status >= 500
        || failure.status === 408 || isSuccessfulInvalidResponse(failure))) {
        setRetryOnly(true);
        setError("Acceptance could not be confirmed. Retry with the same quote or check its status.");
      } else if (failure instanceof ApiError && failure.code === "wallet_pin_invalid") setError("Check your Wallet PIN.");
      else setError("The current quote could not be updated. Check its status before starting another request.");
    } finally {
      setBusy(false);
      setCode("");
      setPin("");
    }
  }

  const available = [...new Map((holdings?.items ?? []).filter((item) => item.state === "confirmed")
    .map((item) => [`${item.custody_branch_id}:${item.class_code}`, item] as const)).values()];
  const nextCursor = mode === "holding"
    ? holdings?.next_after
    : mode === "dividends"
      ? dividends?.next_after
      : redemptions?.next_after;
  const sheetTitle = mode === "holding"
    ? "Share redemption"
    : mode === "dividends"
      ? "Dividend receipts"
      : "Redemption requests";
  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="subtitle">Share settlements</NKText>
      <Button variant="secondary" onPress={() => open("holding")}>Review redemption</Button>
      <Button variant="secondary" onPress={() => open("redemptions")}>Redemption requests</Button>
      <Button variant="secondary" onPress={() => open("dividends")}>Dividend receipts</Button>
      {mode ? (
        <BottomSheet visible size="large" title={sheetTitle}
          onClose={close} dismissible={!busy && !retryOnly}
          footer={<Button variant="secondary" disabled={busy || retryOnly} onPress={close}>{selection && !quote ? "Back" : "Close"}</Button>}>
          <View style={{ gap: 10 }}>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {unavailable ? <InlineAlert tone="danger" message={unavailable} /> : null}
            {unavailable ? <Button variant="secondary" onPress={() => setReload((value) => value + 1)}>Retry records</Button> : null}
            {loading ? <StateCard state="loading" title="Loading capital records" /> : null}
            {mode === "dividends" ? (
              <>
                {dividends?.items.length === 0 ? <StateCard state="empty" title="No dividend receipts" /> : null}
                {dividends?.items.map((item) => <Surface key={item.entitlement_id} style={{ gap: 5 }}>
                  <NKText variant="label">Paid · {format(item.net_minor)}</NKText>
                  <NKText>Gross {format(item.gross_minor)} · Withheld {format(item.withholding_minor)}</NKText>
                  <NKText variant="caption">{new Date(item.paid_at).toLocaleDateString()}</NKText>
                </Surface>)}
              </>
            ) : mode === "redemptions" && !quote ? (
              <>
                {redemptions && redemptions.items.length === 0
                  ? <StateCard state="empty" title="No redemption requests" />
                  : null}
                {redemptions?.items.map((item) => (
                  <Surface key={item.quote_id} style={{ gap: 5 }}>
                    <NKText variant="label">{redemptionStatus[item.state]}</NKText>
                    <NKText>{item.issuer_name} · {item.units} {item.units === 1 ? "share" : "shares"}</NKText>
                    <NKText tone="muted">Net payable · {format(item.net_minor)}</NKText>
                    <Button variant="secondary" accessibilityLabel={`Open ${redemptionStatus[item.state].toLowerCase()} redemption for ${format(item.net_minor)}`}
                      onPress={() => {
                        clearQuoteInput();
                        setError(undefined);
                        setQuote(item);
                        setRetryOnly(false);
                      }}>
                      View details
                    </Button>
                  </Surface>
                ))}
              </>
            ) : quote ? (
              <>
                <NKText variant="label">{redemptionStatus[quote.state]}</NKText>
                <NKText variant="label">Issuer · {quote.issuer_name}</NKText>
                <NKText>Share class · {quote.class_code}</NKText>
                <NKText>{quote.units} {quote.units === 1 ? "share" : "shares"}</NKText>
                <NKText>Unit price · {format(quote.price_minor)}</NKText>
                <NKText>Gross · {format(quote.gross_minor)}</NKText>
                <NKText>Deductions · {format(quote.deductions_minor ?? "0")}</NKText>
                <NKText variant="label">Net payable · {format(quote.net_minor)}</NKText>
                {quote.state === "quoted" ? (
                  <>
                    <NKText variant="caption">Quote expires {new Date(quote.expires_at).toLocaleString()}</NKText>
                    <OnboardingCheckbox checked={confirmed} onChange={setConfirmed} disabled={busy || retryOnly} label="Accept this exact redemption quote" />
                    <PasswordField label="Wallet PIN" aria-label="Wallet PIN" value={pin}
                      maxLength={6} keyboardType="number-pad" autoComplete="off" editable={!busy}
                      onChangeText={(value) => setPin(value.replace(/\D/g, "").slice(0, 6))} />
                    <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
                    <Button loading={busy} disabled={busy || !confirmed || pin.length !== 6 || code.length !== 6}
                      onPress={() => void updateQuote(true)}>{retryOnly ? "Retry acceptance" : "Submit for review"}</Button>
                  </>
                ) : null}
                {!["expired", "rejected", "settled"].includes(quote.state) ? (
                  <Button variant="secondary" disabled={busy} onPress={() => void updateQuote(false)}>Check status</Button>
                ) : null}
                {quote.settled_at ? <NKText variant="caption">Paid · {new Date(quote.settled_at).toLocaleString()}</NKText> : null}
                {mode === "redemptions" ? (
                  <Button variant="secondary" disabled={busy || retryOnly} onPress={backToRedemptions}>
                    Back to redemption requests
                  </Button>
                ) : ["expired", "rejected", "settled"].includes(quote.state) ? (
                  <Button variant="secondary" disabled={busy} onPress={() => {
                    setQuote(undefined);
                    setReload((value) => value + 1);
                  }}>
                    Back to share holdings
                  </Button>
                ) : null}
              </>
            ) : selection ? (
              <>
                <NKText>Share class · {selection.class_code}</NKText>
                <TextField label="Whole shares to redeem" aria-label="Whole shares to redeem"
                  value={units} keyboardType="number-pad" editable={!busy && !retryOnly}
                  onChangeText={(value) => setUnits(value.replace(/\D/g, ""))} />
                <Button loading={busy} disabled={busy || !Number.isSafeInteger(selectedUnits) || selectedUnits < 1}
                  onPress={() => void createQuote()}>{retryOnly ? "Retry quote" : "Request quote"}</Button>
              </>
            ) : (
              <>
                {holdings && available.length === 0 ? <StateCard state="empty" title="No confirmed issuances on this page" /> : null}
                {available.map((item) => <Surface key={item.purchase_id} style={{ gap: 5 }}>
                  <NKText variant="label">Share class · {item.class_code}</NKText>
                  <NKText variant="caption">Issued {new Date(item.issued_at).toLocaleDateString()} · Custody reference {item.custody_branch_id.slice(-8)}</NKText>
                  <Button variant="secondary" onPress={() => { setSelection(item); setUnits(""); }}>Choose share class</Button>
                </Surface>)}
              </>
            )}
            {nextCursor && !quote && !selection && !unavailable ? <Button variant="secondary" loading={loading} disabled={loading}
              onPress={() => setCursor(nextCursor)}>Load more</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
