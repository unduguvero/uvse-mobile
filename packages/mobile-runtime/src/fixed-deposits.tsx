import { ApiError } from "@undugu/api";
import type { FixedDepositPage, FixedDepositTermsView, FixedDepositView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

type Props = {
  format: (minor: string) => string;
  parse: (amount: string) => number | null;
  onPosted: () => void;
};

const DEPOSIT_ERRORS: Record<string, string> = {
  finance_fixed_deposit_principal_invalid: "Enter a deposit amount of at least KES 1,000.",
  finance_fixed_deposit_terms_changed: "The terms changed. Request a new quote before funding.",
  finance_member_restricted: "Complete your membership requirements before funding a fixed deposit.",
  finance_debit_transaction_limit_exceeded: "This amount exceeds your per-transaction wallet limit.",
  finance_debit_daily_limit_exceeded: "This amount exceeds your remaining daily wallet limit.",
  finance_debit_monthly_limit_exceeded: "This amount exceeds your remaining monthly wallet limit.",
  finance_insufficient_available_funds: "Your personal wallet has insufficient available funds.",
  finance_wallet_unavailable: "Your personal wallet is unavailable.",
  wallet_pin_invalid: "Check your Wallet PIN.",
};

export function FixedDeposits(props: Props) {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "client" || !selected?.membership_id) return null;
  return <DepositAccess key={selected.session_id} {...props} />;
}

function DepositAccess(props: Props) {
  const [open, setOpen] = useState(false);
  const [accessed, setAccessed] = useState(false);
  return (
    <Surface style={{ gap: 10 }}>
      <NKText variant="label">Fixed deposits</NKText>
      <Button variant="secondary" onPress={() => { setAccessed(true); setOpen(true); }}>View fixed deposits</Button>
      {accessed ? <DepositSheet {...props} visible={open} close={() => setOpen(false)} /> : null}
    </Surface>
  );
}

function DepositTerms({ terms, format }: { terms: FixedDepositTermsView; format: Props["format"] }) {
  return (
    <View style={{ gap: 6 }}>
      <NKText variant="label">Deposit principal · {format(terms.principal_minor)}</NKText>
      <NKText>{terms.term_days} days at {terms.annual_rate_basis_points / 100}% annual simple interest</NKText>
      <NKText>Interest at maturity · {format(terms.interest_minor)}</NKText>
      <NKText>Maturity payout · {format(terms.maturity_amount_minor)}</NKText>
      <NKText tone="muted">Funds stay locked during the term. The payout returns to your original wallet at maturity.</NKText>
    </View>
  );
}

function DepositSheet({ format, parse, onPosted, close, visible }: Props & {
  close: () => void;
  visible: boolean;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [page, setPage] = useState<FixedDepositPage>();
  const [cursor, setCursor] = useState<string>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [amount, setAmount] = useState("");
  const [quoting, setQuoting] = useState(false);
  const [review, setReview] = useState<{ terms: FixedDepositTermsView; key: string }>();
  const [receipt, setReceipt] = useState<FixedDepositView>();
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [stale, setStale] = useState(false);
  const [checkingHistory, setCheckingHistory] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setLoading(true);
    setLoadError(false);
    setUnavailable(false);
    void services.finance.readFixedDeposits(cursor).then((next) => {
      if (active) setPage((previous) => cursor && previous
        ? { ...next, items: [...previous.items, ...next.items] } : next);
    }).catch((failure: unknown) => {
      if (!active) return;
      if (failure instanceof ApiError && failure.code === "finance_fixed_deposit_sandbox_unavailable") {
        setUnavailable(true);
      } else {
        setLoadError(true);
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [cursor, refresh, services, visible]);

  const minor = parse(amount);
  const visibleReview = checkingHistory ? undefined : review;
  const canQuote = !review && minor !== null && minor > 0 && !quoting && !loading && !loadError && !unavailable;
  const canFund = /^\d{6}$/.test(pin) && /^\d{6}$/.test(code) && !busy && !stale;

  async function quote() {
    if (!canQuote) return;
    setQuoting(true);
    setError("");
    try {
      const terms = await services.finance.quoteFixedDeposit(minor);
      setReview({ terms, key: createMobileIdempotencyKey() });
    } catch (failure) {
      setError(failure instanceof ApiError && Object.hasOwn(DEPOSIT_ERRORS, failure.code)
        ? DEPOSIT_ERRORS[failure.code] ?? "The deposit quote could not be loaded."
        : "The deposit quote could not be loaded.");
    } finally {
      setQuoting(false);
    }
  }

  function resetReview() {
    setReview(undefined);
    setUncertain(false);
    setStale(false);
    setCheckingHistory(false);
    setError("");
    setPin("");
    setCode("");
  }

  async function fund() {
    if (!review || !canFund) return;
    setBusy(true);
    setError("");
    let proved = false;
    try {
      await proveBusinessTotp(code);
      proved = true;
      const result = await services.finance.fundFixedDeposit(review.terms, pin, review.key);
      resetReview();
      setReceipt(result);
      setAmount("");
      setCursor(undefined);
      setRefresh((value) => value + 1);
      onPosted();
    } catch (failure) {
      if (!proved) {
        setError("Authenticator verification could not be completed.");
      } else if (failure instanceof ApiError && Object.hasOwn(DEPOSIT_ERRORS, failure.code)) {
        setError(DEPOSIT_ERRORS[failure.code] ?? "The fixed deposit could not be funded.");
        if (failure.code === "finance_fixed_deposit_terms_changed") {
          setUncertain(false);
          setStale(true);
        }
      } else {
        setUncertain(true);
        setError("Funding outcome is uncertain. Retry this review with a current authenticator code to recover the receipt.");
      }
    } finally {
      setPin("");
      setCode("");
      setBusy(false);
    }
  }

  function closeDeposits() {
    setCursor(undefined);
    close();
  }

  if (!visible) return null;

  return (
    <BottomSheet visible size="large"
      title={receipt ? "Fixed deposit receipt" : visibleReview ? "Review fixed deposit" : "Your fixed deposits"}
      dismissible={!busy && (!visibleReview || !uncertain) && !quoting}
      onClose={() => {
        if (busy || (visibleReview && uncertain) || quoting) return;
        if (receipt) setReceipt(undefined);
        else if (visibleReview) resetReview();
        else closeDeposits();
      }}
      footer={receipt ? (
        <Button variant="secondary" onPress={() => setReceipt(undefined)}>Back to fixed deposits</Button>
      ) : visibleReview ? (
        <Button loading={busy} disabled={!canFund} onPress={() => void fund()}>Fund fixed deposit</Button>
      ) : (
        <Button variant="secondary" disabled={quoting} onPress={closeDeposits}>Close fixed deposits</Button>
      )}
    >
      <View style={{ gap: 12 }}>
        {receipt ? (
          <>
            <StateCard state="success" title="Fixed deposit funded" message={format(receipt.principal_minor)} />
            <NKText>Matures {new Date(receipt.matures_at).toLocaleDateString()}</NKText>
            <DepositTerms terms={receipt} format={format} />
            <NKText variant="caption">Journal reference · {receipt.funding_journal_id}</NKText>
          </>
        ) : visibleReview ? (
          <>
            <DepositTerms terms={visibleReview.terms} format={format} />
            <PasswordField label="Fixed deposit Wallet PIN" aria-label="Fixed deposit Wallet PIN"
              value={pin} onChangeText={(value) => setPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
              keyboardType="number-pad" maxLength={6} autoComplete="off" editable={!busy && !stale}
            />
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || stale} />
            {uncertain ? (
              <Button variant="secondary" disabled={busy} onPress={() => {
                setCheckingHistory(true);
                setCursor(undefined);
                setRefresh((value) => value + 1);
              }}>Check fixed deposit history</Button>
            ) : <Button variant="secondary" disabled={busy} onPress={resetReview}>Back to deposits</Button>}
          </>
        ) : (
          <>
            {unavailable ? <InlineAlert tone="warning" message="Fixed deposits are unavailable in this environment." /> : null}
            {loadError ? (
              <Button variant="secondary" disabled={loading} onPress={() => setRefresh((value) => value + 1)}>Retry fixed deposits</Button>
            ) : null}
            {loading && !page ? <NKText tone="muted">Loading your deposits…</NKText> : null}
            {checkingHistory ? (
              <Button variant="secondary" onPress={() => setCheckingHistory(false)}>Resume fixed deposit review</Button>
            ) : null}
            {!review && !unavailable && !loadError && page ? (
              <>
                <TextField label="Fixed deposit amount" aria-label="Fixed deposit amount" placeholder="Amount in KES"
                  keyboardType="decimal-pad" value={amount} onChangeText={setAmount} maxLength={15} editable={!quoting}
                />
                <Button loading={quoting} disabled={!canQuote} onPress={() => void quote()}>Review deposit terms</Button>
              </>
            ) : null}
            {page?.items.map((item) => (
              <Surface key={item.deposit_id} style={{ gap: 4 }}>
                <NKText>{format(item.principal_minor)} · {item.state === "funded" ? "Locked until maturity" : "Paid to original wallet"}</NKText>
                <NKText variant="caption">Maturity date · {new Date(item.matures_at).toLocaleDateString()}</NKText>
                <NKText variant="caption">Maturity payout · {format(item.maturity_amount_minor)}</NKText>
              </Surface>
            ))}
            {page?.next_before && !loadError ? (
              <Button variant="secondary" disabled={loading} onPress={() => setCursor(page.next_before ?? undefined)}>Load earlier deposits</Button>
            ) : null}
          </>
        )}
        {error ? <InlineAlert tone="danger" message={error} /> : null}
      </View>
    </BottomSheet>
  );
}
