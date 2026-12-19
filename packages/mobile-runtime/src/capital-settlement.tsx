import { ApiError } from "@undugu/api";
import type { DividendPaymentPage, IssuanceHistory, IssuanceView, RedemptionQuoteRequest, RedemptionQuoteView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { OnboardingCheckbox } from "./onboarding-chrome";
import { useMobileSession } from "./session";
import { SessionPasswordField as PasswordField, SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

type Format = (minor: string) => string;
const redemptionStatus: Record<RedemptionQuoteView["state"], string> = {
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
  const [mode, setMode] = useState<"holding" | "dividends">();
  const [holdings, setHoldings] = useState<IssuanceHistory>();
  const [dividends, setDividends] = useState<DividendPaymentPage>();
  const [cursor, setCursor] = useState<string>();
  const [reload, setReload] = useState(0);
  const [selection, setSelection] = useState<IssuanceView>();
  const [units, setUnits] = useState("");
  const [quote, setQuote] = useState<RedemptionQuoteView>();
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
      : capital.listOwnDividends(cursor, controller.signal).then((next) => {
        if (!controller.signal.aborted) setDividends((current) => current && cursor ? { ...next, items: [...current.items, ...next.items] } : next);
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

  function open(next: "holding" | "dividends") {
    setCursor(undefined);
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
      if (!retryOnly && failure instanceof ApiError && failure.status < 500 && failure.status !== 408) {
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
      else if (accept && (retryOnly || !(failure instanceof ApiError) || failure.status >= 500 || failure.status === 408)) {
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
  const nextCursor = mode === "holding" ? holdings?.next_after : dividends?.next_after;
  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="subtitle">Share settlements</NKText>
      <Button variant="secondary" onPress={() => open("holding")}>Review redemption</Button>
      <Button variant="secondary" onPress={() => open("dividends")}>Dividend receipts</Button>
      {mode ? (
        <BottomSheet visible size="large" title={mode === "holding" ? "Share redemption" : "Dividend receipts"}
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
            ) : quote ? (
              <>
                <NKText variant="label">{redemptionStatus[quote.state]}</NKText>
                <NKText>{quote.units} shares · {format(quote.price_minor)} per share</NKText>
                <NKText>Net payable · {format(quote.net_minor)}</NKText>
                {quote.state === "quoted" ? (
                  <>
                    <NKText variant="caption">Quote expires {new Date(quote.expires_at).toLocaleString()}</NKText>
                    <OnboardingCheckbox checked={confirmed} onChange={setConfirmed} disabled={busy || retryOnly} label="Accept this exact redemption quote" />
                    <PasswordField label="Wallet PIN" value={pin} maxLength={6} keyboardType="number-pad" autoComplete="off" editable={!busy}
                      onChangeText={(value) => setPin(value.replace(/\D/g, "").slice(0, 6))} />
                    <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
                    <Button loading={busy} disabled={busy || !confirmed || pin.length !== 6 || code.length !== 6}
                      onPress={() => void updateQuote(true)}>{retryOnly ? "Retry acceptance" : "Submit for review"}</Button>
                  </>
                ) : null}
                <Button variant="secondary" disabled={busy} onPress={() => void updateQuote(false)}>Check status</Button>
                {["expired", "rejected", "settled"].includes(quote.state) ? (
                  <Button variant="secondary" disabled={busy} onPress={() => setQuote(undefined)}>Back to share holdings</Button>
                ) : null}
              </>
            ) : selection ? (
              <>
                <NKText>Share class · {selection.class_code}</NKText>
                <TextField label="Whole shares to redeem" value={units} keyboardType="number-pad" editable={!busy && !retryOnly}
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
