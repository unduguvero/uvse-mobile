import { ApiError, type RequestCredential } from "@undugu/api";
import { isBusinessPair } from "@undugu/auth";
import type {
  FixedDepositPage,
  FixedDepositRolloverView,
  FixedDepositTermsView,
  FixedDepositView,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { CheckboxField } from "@uvse/nativekit/components/inputs";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useRef, useState } from "react";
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

type RolloverReview = {
  action: "authorize" | "revoke";
  key: string;
  offerDigest: string;
};

function rolloverStateLabel(state: FixedDepositRolloverView["state"]) {
  switch (state) {
    case "available": return "Rollover available";
    case "closed": return "Rollover closed";
    case "authorized": return "Rollover authorized · awaiting settlement";
    case "revoked": return "Rollover instruction revoked";
    case "wallet": return "Maturity proceeds settled to your original wallet";
    case "rolled_over": return "Maturity proceeds rolled into a new fixed deposit";
  }
}

function dateTimeWithZone(value: string) {
  const instant = Date.parse(value);
  return Number.isFinite(instant)
    ? new Date(instant).toLocaleString("en-KE", {
      year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
    })
    : "Date unavailable";
}

function matchesRolloverCutoff(rollover: FixedDepositRolloverView, deposit: FixedDepositView) {
  return Date.parse(rollover.authorization_expires_at) === Date.parse(deposit.matures_at);
}

function rolloverError(failure: unknown) {
  if (!(failure instanceof ApiError)) return null;
  const messages: Record<string, string> = {
    finance_fixed_deposit_rollover_unavailable: "This fixed deposit is unavailable in the current membership scope.",
    finance_fixed_deposit_rollover_closed: "This rollover action is no longer available. Refresh the term to see its current server status.",
    finance_fixed_deposit_rollover_already_recorded: "A rollover instruction already exists. Refresh this term to see its current state.",
    finance_fixed_deposit_rollover_explicit_consent_required: "Confirm acceptance of the exact rollover terms before authorizing.",
    finance_fixed_deposit_terms_changed: "The server terms changed. Refresh this term before deciding.",
    finance_fixed_deposit_interest_unavailable: "Fixed-deposit rollover is unavailable in this environment.",
    finance_fixed_deposit_sandbox_unavailable: "Fixed deposits are unavailable in this environment.",
    wallet_pin_invalid: "Check your Wallet PIN.",
    mfa_recent_proof_required: "Enter a current authenticator code and try again.",
    finance_fixed_deposit_unavailable: "This fixed deposit is unavailable in the current membership scope.",
  };
  return messages[failure.code] ?? null;
}

export function FixedDeposits(props: Props) {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "client" || !selected?.membership_id) return null;
  const scopeKey = JSON.stringify([
    audience,
    selected.session_id,
    selected.user_id,
    selected.membership_id,
    selected.organization_id,
    selected.role,
    [...selected.capabilities].sort(),
  ]);
  return <DepositAccess key={scopeKey} {...props} />;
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
      <NKText tone="muted">Funds stay locked during the term. Proceeds go to your source wallet unless you separately authorize a rollover.</NKText>
    </View>
  );
}

function DepositSheet({ format, parse, onPosted, close, visible }: Props & {
  close: () => void;
  visible: boolean;
}) {
  const { audience, state, services, proveBusinessTotp } = useMobileSession();
  const business = state.kind === "business" ? state.session : null;
  const contextSnapshot = JSON.stringify([
    audience,
    business?.session_id ?? null,
    business?.user_id ?? null,
    business?.membership_id ?? null,
    business?.organization_id ?? null,
    business?.role ?? null,
    [...(business?.capabilities ?? [])].sort(),
  ]);
  const contextRef = useRef(contextSnapshot);
  contextRef.current = contextSnapshot;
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
  const [rolloverDeposit, setRolloverDeposit] = useState<FixedDepositView>();
  const [rolloverView, setRolloverView] = useState<FixedDepositRolloverView>();
  const [rolloverLoading, setRolloverLoading] = useState(false);
  const [rolloverReview, setRolloverReview] = useState<RolloverReview>();
  const [rolloverAccepted, setRolloverAccepted] = useState(false);
  const [rolloverUncertain, setRolloverUncertain] = useState(false);
  const [rolloverNotice, setRolloverNotice] = useState("");
  const rolloverIntent = useRef(0);
  const mounted = useRef(false);
  const operationIntent = useRef(0);
  const operationLock = useRef<symbol | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operationIntent.current += 1;
      rolloverIntent.current += 1;
    };
  }, []);

  function isCurrentOperation(intent: number, context: string) {
    return mounted.current && operationIntent.current === intent && contextRef.current === context;
  }

  function acquireOperation() {
    if (operationLock.current) return null;
    const token = Symbol("fixed-deposit-operation");
    operationLock.current = token;
    return token;
  }

  function releaseOperation(token: symbol, intent: number, context: string) {
    if (operationLock.current !== token) return;
    operationLock.current = null;
    if (isCurrentOperation(intent, context)) setBusy(false);
  }

  function savedSessionMatchesCredential(
    saved: Awaited<ReturnType<typeof services.sessionManager.get>>,
    credential: RequestCredential,
  ) {
    return !!saved && isBusinessPair(saved) && saved.audience === "client"
      && saved.session_id === business?.session_id && saved.user_id === business?.user_id
      && saved.selected_context.kind === "membership"
      && saved.selected_context.id === business?.membership_id
      && saved.access_token === credential.accessToken;
  }

  async function captureRequestCredential(intent: number, context: string): Promise<RequestCredential | null> {
    if (!isCurrentOperation(intent, context)) return null;
    const credential = await services.credentialLifecycle.getRequestCredential();
    if (!credential || !isCurrentOperation(intent, context)) return null;
    const saved = await services.sessionManager.get();
    if (!saved || !isCurrentOperation(intent, context)) return null;
    if (!savedSessionMatchesCredential(saved, credential)) return null;
    try {
      credential.assertCurrent();
    } catch {
      return null;
    }
    return credential;
  }

  async function guardRequestCredential(intent: number, context: string, credential: RequestCredential) {
    if (!isCurrentOperation(intent, context)) return false;
    const saved = await services.sessionManager.get();
    if (!saved || !isCurrentOperation(intent, context)) return false;
    if (!savedSessionMatchesCredential(saved, credential)) return false;
    try {
      credential.assertCurrent();
    } catch {
      return false;
    }
    return isCurrentOperation(intent, context);
  }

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
  const withinAuthorizationCutoff = !!rolloverView && !!rolloverDeposit
    && matchesRolloverCutoff(rolloverView, rolloverDeposit)
    && Date.now() < Date.parse(rolloverView.authorization_expires_at);
  const canSubmitRollover = !!rolloverReview && !!rolloverView
    && /^\d{6}$/.test(pin) && /^\d{6}$/.test(code) && !busy && !rolloverLoading
    && !rolloverUncertain
    && rolloverAccepted
    && rolloverReview.offerDigest === rolloverView.offer_digest
    && rolloverView.state === (rolloverReview.action === "authorize" ? "available" : "authorized")
    && (rolloverReview.action === "revoke" || withinAuthorizationCutoff);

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

  function closeRollover() {
    rolloverIntent.current += 1;
    setRolloverDeposit(undefined);
    setRolloverView(undefined);
    setRolloverReview(undefined);
    setRolloverAccepted(false);
    setRolloverUncertain(false);
    setRolloverNotice("");
    setRolloverLoading(false);
    setPin("");
    setCode("");
    setError("");
  }

  async function readRollover(deposit: FixedDepositView, preserveReview = false) {
    const intent = ++rolloverIntent.current;
    const capturedContext = contextRef.current;
    setRolloverDeposit(deposit);
    setRolloverLoading(true);
    if (!preserveReview) setRolloverUncertain(false);
    setRolloverNotice("");
    setError("");
    if (!preserveReview) {
      setRolloverReview(undefined);
      setRolloverView(undefined);
    }
    try {
      const current = await services.finance.readFixedDepositRollover(deposit.deposit_id);
      if (!mounted.current || intent !== rolloverIntent.current || capturedContext !== contextRef.current) return;
      if (current.deposit_id !== deposit.deposit_id) throw new Error("Rollover response scope changed.");
      if (current.next_terms && current.next_terms.principal_minor !== deposit.maturity_amount_minor) {
        setRolloverView(undefined);
        setError("The server rollover terms do not match this term’s maturity proceeds. Contact support before acting.");
        if (!preserveReview) setRolloverReview(undefined);
        else setRolloverUncertain(true);
        return;
      }
      setRolloverView(current);
      if (preserveReview && rolloverReview) {
        const completed = rolloverReview.action === "authorize"
          ? ["authorized", "revoked", "wallet", "rolled_over"].includes(current.state)
          : current.state === "revoked" || current.state === "wallet" || current.state === "rolled_over";
        const retryable = current.state === (rolloverReview.action === "authorize" ? "available" : "authorized")
          && current.offer_digest === rolloverReview.offerDigest;
        if (completed) {
          setRolloverReview(undefined);
          setRolloverAccepted(false);
          setRolloverUncertain(false);
          setRolloverNotice("Current server status was refreshed after your request.");
          setPin("");
          setCode("");
          setRefresh((value) => value + 1);
        } else if (retryable) {
          setRolloverUncertain(false);
          setRolloverNotice("No matching change was recorded. You can retry this same request with the same terms.");
        } else {
          setRolloverReview(undefined);
          setRolloverAccepted(false);
          setRolloverUncertain(false);
          setRolloverNotice("The current server term state was refreshed.");
          setPin("");
          setCode("");
        }
      }
    } catch (failure) {
      if (!mounted.current || intent !== rolloverIntent.current || capturedContext !== contextRef.current) return;
      setError(rolloverError(failure) ?? "The rollover status could not be loaded.");
      if (preserveReview) setRolloverUncertain(true);
    } finally {
      if (mounted.current && intent === rolloverIntent.current && capturedContext === contextRef.current) setRolloverLoading(false);
    }
  }

  function beginRolloverReview(action: RolloverReview["action"]) {
    if (!rolloverView?.offer_digest || !rolloverView.next_terms) return;
    if (rolloverView.state !== (action === "authorize" ? "available" : "authorized")) return;
    if (action === "authorize" && rolloverDeposit
      && (!matchesRolloverCutoff(rolloverView, rolloverDeposit)
        || Date.now() >= Date.parse(rolloverView.authorization_expires_at))) {
      setError("The server authorization cutoff is no longer valid. Refresh this term before deciding.");
      if (rolloverDeposit) void readRollover(rolloverDeposit);
      return;
    }
    setRolloverReview({ action, offerDigest: rolloverView.offer_digest, key: createMobileIdempotencyKey() });
    setRolloverAccepted(false);
    setRolloverUncertain(false);
    setRolloverNotice("");
    setPin("");
    setCode("");
    setError("");
  }

  async function submitRollover() {
    if (!rolloverDeposit || !rolloverReview || !canSubmitRollover) return;
    const operation = acquireOperation();
    if (!operation) return;
    const intent = ++operationIntent.current;
    const capturedContext = contextRef.current;
    setBusy(true);
    setError("");
    let attempting = false;
    try {
      const credential = await captureRequestCredential(intent, capturedContext);
      if (!credential) {
        if (isCurrentOperation(intent, capturedContext)) setError("Your membership session changed. Reopen this deposit before trying again.");
        return;
      }
      const proof = await proveBusinessTotp(code);
      if (!isCurrentOperation(intent, capturedContext)) return;
      if (proof?.verified !== true) {
        setError("Authenticator verification could not be completed.");
        return;
      }
      if (!await guardRequestCredential(intent, capturedContext, credential)) {
        if (isCurrentOperation(intent, capturedContext)) setError("Your membership session changed. Reopen this deposit before trying again.");
        return;
      }
      if (rolloverReview.action === "authorize" && rolloverView
        && (!matchesRolloverCutoff(rolloverView, rolloverDeposit)
          || Date.now() >= Date.parse(rolloverView.authorization_expires_at))) {
        setError("The server authorization cutoff has passed. Refresh this term before deciding.");
        void readRollover(rolloverDeposit);
        return;
      }
      setRolloverNotice("");
      attempting = true;
      const result = rolloverReview.action === "authorize"
        ? await services.finance.authorizeFixedDepositRollover(
          rolloverDeposit.deposit_id, rolloverReview.offerDigest, pin, rolloverReview.key, rolloverAccepted,
          credential,
        )
        : await services.finance.revokeFixedDepositRollover(
          rolloverDeposit.deposit_id, rolloverReview.offerDigest, pin, rolloverReview.key,
          credential,
        );
      if (!mounted.current || intent !== operationIntent.current || capturedContext !== contextRef.current) return;
      try {
        const current = await services.finance.readFixedDepositRollover(rolloverDeposit.deposit_id);
        if (!mounted.current || intent !== operationIntent.current || capturedContext !== contextRef.current) return;
        if (current.deposit_id !== rolloverDeposit.deposit_id
          || (current.next_terms && current.next_terms.principal_minor !== rolloverDeposit.maturity_amount_minor)) {
          throw new Error("Rollover status did not match the selected term.");
        }
        setRolloverView(current);
        setRolloverReview(undefined);
        setRolloverAccepted(false);
        setRolloverUncertain(false);
        setRolloverNotice("Your request was processed and current status was refreshed.");
        setRefresh((value) => value + 1);
      } catch {
        if (!mounted.current || intent !== operationIntent.current || capturedContext !== contextRef.current) return;
        setRolloverView(result);
        setRolloverUncertain(true);
        setError("The server returned a result, but the current rollover status could not be confirmed. Check status before retrying.");
      }
    } catch (failure) {
      if (!mounted.current || intent !== operationIntent.current || capturedContext !== contextRef.current) return;
      if (!attempting) {
        setError("Authenticator verification could not be completed.");
      } else if (!(failure instanceof ApiError) || failure.status >= 500 || failure.code === "response_invalid") {
        setRolloverUncertain(true);
        setError("The rollover request outcome is uncertain. Check this term’s server status before retrying.");
      } else {
        setError(rolloverError(failure) ?? "The rollover request could not be completed. Check the term status before trying again.");
        if (failure instanceof ApiError && ["finance_fixed_deposit_terms_changed", "finance_fixed_deposit_rollover_closed", "finance_fixed_deposit_rollover_already_recorded"].includes(failure.code)) {
          const deposit = rolloverDeposit;
          void readRollover(deposit);
        }
      }
    } finally {
      if (isCurrentOperation(intent, capturedContext)) {
        setPin("");
        setCode("");
      }
      releaseOperation(operation, intent, capturedContext);
    }
  }

  async function fund() {
    if (!review || !canFund) return;
    const operation = acquireOperation();
    if (!operation) return;
    const intent = ++operationIntent.current;
    const capturedContext = contextRef.current;
    setBusy(true);
    setError("");
    let proved = false;
    try {
      const credential = await captureRequestCredential(intent, capturedContext);
      if (!credential) {
        if (isCurrentOperation(intent, capturedContext)) setError("Your membership session changed. Reopen fixed deposits before trying again.");
        return;
      }
      const proof = await proveBusinessTotp(code);
      if (!isCurrentOperation(intent, capturedContext)) return;
      if (proof?.verified !== true) {
        setError("Authenticator verification could not be completed.");
        return;
      }
      if (!await guardRequestCredential(intent, capturedContext, credential)) {
        if (isCurrentOperation(intent, capturedContext)) setError("Your membership session changed. Reopen fixed deposits before trying again.");
        return;
      }
      proved = true;
      const result = await services.finance.fundFixedDeposit(review.terms, pin, review.key, credential);
      if (!isCurrentOperation(intent, capturedContext)) return;
      resetReview();
      setReceipt(result);
      setAmount("");
      setCursor(undefined);
      setRefresh((value) => value + 1);
      onPosted();
    } catch (failure) {
      if (!isCurrentOperation(intent, capturedContext)) return;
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
      if (isCurrentOperation(intent, capturedContext)) {
        setPin("");
        setCode("");
      }
      releaseOperation(operation, intent, capturedContext);
    }
  }

  function closeDeposits() {
    setCursor(undefined);
    close();
  }

  if (!visible) return null;

  const rolloverFooter = rolloverDeposit ? (
    rolloverReview ? (
      rolloverUncertain ? (
        <Button variant="secondary" loading={rolloverLoading} disabled={busy || rolloverLoading}
          onPress={() => void readRollover(rolloverDeposit, true)}>Check rollover status</Button>
      ) : (
        <Button loading={busy} disabled={!canSubmitRollover}
          onPress={() => void submitRollover()}>{rolloverReview.action === "authorize" ? "Authorize rollover" : "Revoke rollover"}</Button>
      )
    ) : rolloverView?.state === "available" ? (
      <Button disabled={rolloverLoading || !rolloverView.offer_digest || !withinAuthorizationCutoff
        || !rolloverDeposit || !matchesRolloverCutoff(rolloverView, rolloverDeposit)}
        onPress={() => beginRolloverReview("authorize")}>Review rollover terms</Button>
    ) : rolloverView?.state === "authorized" ? (
      <Button disabled={rolloverLoading || !rolloverView.offer_digest} onPress={() => beginRolloverReview("revoke")}>Review revocation</Button>
    ) : (
      <Button variant="secondary" disabled={rolloverLoading} onPress={closeRollover}>Back to fixed deposits</Button>
    )
  ) : null;

  return (
    <BottomSheet visible size="large"
      title={receipt ? "Fixed deposit receipt" : rolloverDeposit
        ? rolloverReview?.action === "authorize" ? "Review rollover" : rolloverReview ? "Review revocation" : "Fixed deposit rollover"
        : visibleReview ? "Review fixed deposit" : "Your fixed deposits"}
      dismissible={!busy && (!visibleReview || !uncertain) && (!rolloverDeposit || !rolloverUncertain) && !quoting}
      onClose={() => {
        if (busy || (visibleReview && uncertain) || (rolloverDeposit && rolloverUncertain) || quoting) return;
        if (receipt) setReceipt(undefined);
        else if (rolloverReview) {
          setRolloverReview(undefined);
          setRolloverAccepted(false);
          setPin("");
          setCode("");
          setError("");
        }
        else if (rolloverDeposit) closeRollover();
        else if (visibleReview) resetReview();
        else closeDeposits();
      }}
      footer={receipt ? (
        <Button variant="secondary" onPress={() => setReceipt(undefined)}>Back to fixed deposits</Button>
      ) : rolloverDeposit ? rolloverFooter : visibleReview ? (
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
        ) : rolloverDeposit ? (
          rolloverReview ? (
            <>
            {rolloverNotice.startsWith("No matching change") ? <InlineAlert tone="warning" message={rolloverNotice} /> : null}
            {rolloverView?.next_terms ? <DepositTerms terms={rolloverView.next_terms} format={format} /> : null}
            {rolloverReview.action === "authorize" ? (
              <>
                <NKText tone="muted">
                  The new term starts when rollover settles. No next maturity date is estimated before settlement.
                </NKText>
                <NKText>Authorization cutoff · {dateTimeWithZone(rolloverView?.authorization_expires_at ?? rolloverDeposit.matures_at)}.</NKText>
                <CheckboxField checked={rolloverAccepted} disabled={busy || rolloverLoading || rolloverUncertain}
                  onChange={setRolloverAccepted} label="I accept these exact rollover terms." />
              </>
            ) : (
              <>
                <InlineAlert tone="warning" message="Revocation is irreversible for this term. You may revoke until settlement, including after the maturity date." />
                <CheckboxField checked={rolloverAccepted} disabled={busy || rolloverLoading || rolloverUncertain}
                  onChange={setRolloverAccepted} label="I understand this rollover instruction cannot be restored for this term." />
              </>
            )}
            <PasswordField label="Fixed deposit Wallet PIN" aria-label="Fixed deposit Wallet PIN"
              value={pin} onChangeText={(value) => setPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
              keyboardType="number-pad" maxLength={6} autoComplete="off" editable={!busy && !rolloverUncertain}
            />
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || rolloverUncertain} />
            {!rolloverUncertain ? <Button variant="secondary" disabled={busy} onPress={() => {
              setRolloverReview(undefined);
              setRolloverAccepted(false);
              setPin("");
              setCode("");
              setError("");
            }}>Back to rollover status</Button> : null}
            </>
          ) : rolloverLoading && !rolloverView ? (
            <NKText tone="muted">Loading rollover status for this deposit…</NKText>
          ) : rolloverView ? (
            <>
            {rolloverNotice && !rolloverNotice.startsWith("No matching change")
              ? <StateCard state="success" title="Request status checked" message={rolloverNotice} /> : null}
            <NKText variant="label">{rolloverStateLabel(rolloverView.state)}</NKText>
            <NKText variant="caption">Current term maturity · {new Date(rolloverDeposit.matures_at).toLocaleDateString()}</NKText>
            {rolloverView.state === "available" ? (
              <>
                <NKText tone="muted">You can authorize the next term only before this term matures.</NKText>
                <NKText tone="muted">Authorization cutoff · {dateTimeWithZone(rolloverView.authorization_expires_at)}.</NKText>
                {!matchesRolloverCutoff(rolloverView, rolloverDeposit) || !withinAuthorizationCutoff ? (
                  <InlineAlert tone="warning" message="The authorization cutoff is no longer valid. Refresh status before deciding." />
                ) : null}
              </>
            ) : null}
            {rolloverView.state === "authorized" ? (
              <NKText tone="muted">You can revoke this instruction until settlement, including after this term’s maturity date.</NKText>
            ) : null}
            {rolloverView.state === "revoked" ? (
              <NKText tone="muted">Rollover instruction revoked. Check the deposit history for settlement.</NKText>
            ) : null}
            {rolloverView.state === "rolled_over" && rolloverView.renewed_deposit_id ? (
              <NKText variant="caption">New fixed deposit reference · {rolloverView.renewed_deposit_id}</NKText>
            ) : null}
            {rolloverView.next_terms ? (
              <Surface style={{ gap: 6 }}>
                <NKText variant="label">Next term terms</NKText>
                <NKText>New principal · {format(rolloverView.next_terms.principal_minor)}</NKText>
                <NKText>{rolloverView.next_terms.term_days} days at {rolloverView.next_terms.annual_rate_basis_points / 100}% annual simple interest</NKText>
                <NKText>Projected interest · {format(rolloverView.next_terms.interest_minor)}</NKText>
                <NKText>Projected maturity amount · {format(rolloverView.next_terms.maturity_amount_minor)}</NKText>
                <NKText tone="muted">The new term starts when rollover settles.</NKText>
              </Surface>
            ) : null}
            {rolloverView.reason ? <NKText tone="muted">Settlement reason · {rolloverView.reason.replaceAll("_", " ")}</NKText> : null}
            {rolloverLoading ? <NKText tone="muted">Refreshing rollover status…</NKText> : null}
            </>
          ) : (
            <>
            <InlineAlert tone="danger" message={error || "The rollover status could not be loaded."} />
            <Button variant="secondary" loading={rolloverLoading} disabled={rolloverLoading}
              onPress={() => void readRollover(rolloverDeposit)}>Retry rollover status</Button>
            </>
          )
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
                <NKText>{format(item.principal_minor)} · {item.state === "funded" ? "Locked until maturity" : "Matured"}</NKText>
                <NKText variant="caption">Maturity date · {new Date(item.matures_at).toLocaleDateString()}</NKText>
                <NKText variant="caption">Maturity amount · {format(item.maturity_amount_minor)}</NKText>
                <Button variant="secondary" disabled={busy || quoting || loading} onPress={() => void readRollover(item)}>Manage rollover</Button>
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
