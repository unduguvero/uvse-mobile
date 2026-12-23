import { ApiError } from "@undugu/api";
import type {
  CboSubscriptionObligationView,
  SubscriptionApprovalItem,
  SubscriptionApprovalPage,
  SubscriptionPaymentPage,
  SubscriptionPaymentView,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

type FormatMinor = (minor: string) => string;
type PaymentIntent =
  | { kind: "request"; obligationId: string; amountMinor: string; key: string }
  | { kind: "cancel"; obligationId: string; payment: SubscriptionPaymentView; key: string };

const PAYMENT_LABEL: Record<SubscriptionPaymentView["state"], string> = {
  pending: "Awaiting Branch approval",
  held: "Approved and held",
  settled: "Paid",
  rejected: "Declined",
  cancelled: "Cancelled",
  expired: "Approval expired",
};

function paymentError(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "wallet_pin_invalid":
        return "Check your wallet PIN and try again with a current authenticator code.";
      case "finance_insufficient_available_funds":
        return "The CBO General Funds wallet has insufficient available funds.";
      case "finance_debit_transaction_limit_exceeded":
      case "finance_debit_daily_limit_exceeded":
      case "finance_debit_monthly_limit_exceeded":
        return "This payment exceeds the active wallet limit.";
      case "finance_cbo_subscription_overpayment":
      case "finance_cbo_subscription_already_settled":
        return "The amount due has changed. Refresh the subscription before trying again.";
      case "finance_cbo_subscription_payment_not_pending":
      case "finance_cbo_subscription_payment_not_cancellable":
        return "The payment state has changed. Refresh to see the current status.";
    }
  }
  return "The update could not be confirmed. Reuse this action to retry safely.";
}

function paymentMinor(display: string): string | null {
  const match = /^(\d{1,16})(?:\.(\d{1,2}))?$/.exec(display.trim());
  if (!match || !match[1]) return null;
  const minor = BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0"));
  return minor > 0n && minor <= 9_223_372_036_854_775_807n ? String(minor) : null;
}

export function CboSubscriptionFunding({ cboId, obligation, format, close }: {
  cboId: string;
  obligation: CboSubscriptionObligationView;
  format: FormatMinor;
  close: () => void;
}) {
  const session = useMobileSession();
  const { services, proveBusinessTotp } = session;
  const sessionId = session.state.kind === "business" ? session.state.session?.session_id : undefined;
  const activeSession = useRef(sessionId);
  activeSession.current = sessionId;
  const active = useRef(AppState.currentState === "active");
  const foregroundGeneration = useRef(0);
  const mounted = useRef(true);
  const obligationId = obligation.obligation_id;
  const activeObligationId = useRef(obligationId);
  activeObligationId.current = obligationId;
  const [page, setPage] = useState<SubscriptionPaymentPage | null>(null);
  const [cursor, setCursor] = useState<string | undefined>();
  const [refresh, setRefresh] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState("");
  const [intent, setIntent] = useState<PaymentIntent | null>(null);
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [retry, setRetry] = useState(false);
  const intentRef = useRef<PaymentIntent | null>(null);

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener("change", (nextState) => {
      active.current = nextState === "active";
      if (!active.current) {
        foregroundGeneration.current += 1;
        setCode("");
        setPin("");
      }
    });
    return () => {
      mounted.current = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (intentRef.current?.obligationId === obligationId) return;
    intentRef.current = null;
    setIntent(null);
    setAmount("");
    setCode("");
    setPin("");
    setPage(null);
    setCursor(undefined);
    setBusy(false);
    setRetry(false);
    setError(null);
    setNotice(null);
  }, [obligationId]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadFailed(false);
    void services.finance.readSubscriptionPayments(cboId, obligationId, cursor)
      .then((next) => {
        if (current) setPage((previous) => cursor && previous
          ? { ...next, items: [...previous.items, ...next.items] }
          : next);
      })
      .catch(() => {
        if (current) setLoadFailed(true);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => { current = false; };
  }, [cboId, cursor, obligationId, refresh, services]);

  function refreshPayments() {
    if (!loadFailed) setCursor(undefined);
    setRefresh((value) => value + 1);
  }

  function changeIntent(next: PaymentIntent | null) {
    intentRef.current = next;
    setIntent(next);
    setCode("");
    setPin("");
    setError(null);
    setNotice(null);
    setRetry(false);
  }

  const remaining = page && !page.receipt
    ? BigInt(page.amount_due_minor) - BigInt(page.held_minor) - BigInt(page.pending_minor)
    : 0n;
  const minorAmount = paymentMinor(amount);
  const ready = !!intent && /^\d{6}$/.test(code) &&
    (intent.kind === "cancel" || /^\d{6}$/.test(pin));
  const activeIntent = intent?.obligationId === obligationId ? intent : null;

  async function submit() {
    const submittedIntent = intent;
    if (!submittedIntent || submittedIntent.obligationId !== obligationId || intentRef.current !== submittedIntent ||
        !ready || busy || !active.current || !mounted.current) return;
    const expectedSession = sessionId;
    const expectedObligationId = submittedIntent.obligationId;
    const expectedForegroundGeneration = foregroundGeneration.current;
    setBusy(true);
    setError(null);
    let authorized = false;
    let dispatched = false;
    try {
      const proof = await proveBusinessTotp(code);
      if (proof?.verified !== true) throw new Error("subscription_authenticator_proof_denied");
      authorized = true;
      if (!mounted.current || !active.current || activeSession.current !== expectedSession ||
          foregroundGeneration.current !== expectedForegroundGeneration ||
          activeObligationId.current !== expectedObligationId || intentRef.current !== submittedIntent) return;
      dispatched = true;
      if (submittedIntent.kind === "request") {
        await services.finance.requestSubscriptionPayment(
          cboId, expectedObligationId, { amount_minor: submittedIntent.amountMinor, wallet_pin: pin }, submittedIntent.key,
        );
      } else {
        await services.finance.cancelSubscriptionPayment(cboId, submittedIntent.payment.payment_id, submittedIntent.key);
      }
      if (!mounted.current || intentRef.current !== submittedIntent || activeObligationId.current !== expectedObligationId) return;
      setNotice(submittedIntent.kind === "request" ? "Payment sent for Branch approval." : "Payment cancelled.");
      setBusy(false);
      changeIntent(null);
      setRetry(false);
      setAmount("");
      setCursor(undefined);
      setRefresh((value) => value + 1);
    } catch (failure) {
      if (mounted.current && intentRef.current === submittedIntent) {
        setError(authorized ? paymentError(failure) : "Authenticator verification could not be completed.");
        if (dispatched && intentRef.current === submittedIntent)
          setRetry(!(failure instanceof ApiError) || failure.status === 408 || failure.status >= 500);
      }
    } finally {
      if (mounted.current && intentRef.current === submittedIntent) {
        setBusy(false);
        setCode("");
        setPin("");
      }
    }
  }

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="subtitle">{activeIntent?.kind === "cancel" ? "Review cancellation" : activeIntent ? "Review subscription payment" : "Subscription payments"}</NKText>
      <View style={{ gap: 12 }}>
        {activeIntent ? (
          <>
            <NKText variant="label">
              Period {obligation.period_number} · {format(activeIntent.kind === "request" ? activeIntent.amountMinor : activeIntent.payment.amount_minor)}
            </NKText>
            <NKText tone="muted">
              {activeIntent.kind === "request"
                ? "A Branch Admin reviews this request. Approved funds stay held until the subscription is fully funded."
                : "Any reserved funds will return to the CBO General Funds wallet."}
            </NKText>
            {activeIntent.kind === "request" ? (
              <PasswordField
                label="Wallet PIN"
                aria-label="Wallet PIN"
                value={pin}
                onChangeText={(value) => setPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
                keyboardType="number-pad"
                maxLength={6}
                autoComplete="off"
                editable={!busy}
              />
            ) : null}
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
            <Button loading={busy} disabled={!ready || busy} onPress={() => void submit()}>
              {retry ? activeIntent.kind === "request" ? "Retry payment" : "Retry cancellation"
                : activeIntent.kind === "request" ? "Request payment" : "Cancel payment"}
            </Button>
            <Button variant="secondary" disabled={busy || retry} onPress={() => changeIntent(null)}>Back to payments</Button>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
          </>
        ) : (
          <>
            <NKText variant="label">Period {obligation.period_number} · {format(obligation.amount_minor)}</NKText>
            {page?.receipt ? (
              <StateCard
                state="success"
                title="Subscription paid"
                message={`${format(page.receipt.amount_minor)} · Receipt ${page.receipt.journal_batch_id}`}
              />
            ) : page ? (
              <>
                <NKText>Held · {format(page.held_minor)}</NKText>
                <NKText>Awaiting approval · {format(page.pending_minor)}</NKText>
                <NKText>Remaining to request · {format(String(remaining))}</NKText>
                {remaining > 0n ? (
                  <>
                    <TextField
                      label="Amount in KES"
                      aria-label="Amount in KES"
                      value={amount}
                      onChangeText={setAmount}
                      keyboardType="decimal-pad"
                      maxLength={19}
                    />
                    <Button
                      disabled={!minorAmount || BigInt(minorAmount) > remaining || loading || loadFailed}
                      onPress={() => {
                        if (minorAmount) changeIntent({
                          kind: "request", obligationId, amountMinor: minorAmount, key: createMobileIdempotencyKey(),
                        });
                      }}
                    >Review payment</Button>
                  </>
                ) : null}
              </>
            ) : null}
            {notice ? <InlineAlert tone="success" message={notice} /> : null}
            <Button variant="secondary" disabled={loading} onPress={refreshPayments}>
              {loadFailed ? "Retry payments" : "Refresh payments"}
            </Button>
            {loading ? <NKText tone="muted">Loading payments…</NKText> : null}
            {loadFailed ? <InlineAlert tone="danger" message="Subscription payments could not be loaded." /> : null}
            {page?.items.map((row) => (
              <Surface key={row.payment_id} style={{ gap: 5 }}>
                <NKText>{format(row.amount_minor)} · {PAYMENT_LABEL[row.state]}</NKText>
                {row.is_own_request && ["pending", "held"].includes(row.state) ? (
                  <Button variant="secondary" onPress={() => changeIntent({
                    kind: "cancel", payment: row, key: createMobileIdempotencyKey(),
                    obligationId,
                  })}>Review cancellation</Button>
                ) : null}
              </Surface>
            ))}
            {page?.next_before && !loadFailed ? (
              <Button variant="secondary" disabled={loading} onPress={() => setCursor(page.next_before ?? undefined)}>
                Load earlier payments
              </Button>
            ) : null}
          </>
        )}
      </View>
      {!activeIntent ? <Button variant="secondary" onPress={close}>Close payments</Button> : null}
    </Surface>
  );
}

export function CboSubscriptionApprovals({ format }: { format: FormatMinor }) {
  const session = useMobileSession();
  const selected = session.state.kind === "business" ? session.state.session : null;
  if (session.audience !== "admin" || !selected?.capabilities.includes("finance.subscription_payment.approve"))
    return null;
  return <SubscriptionApprovals key={selected.session_id} format={format} />;
}

function SubscriptionApprovals({ format }: { format: FormatMinor }) {
  const session = useMobileSession();
  const { services, proveBusinessTotp } = session;
  const sessionId = session.state.kind === "business" ? session.state.session?.session_id : undefined;
  const activeSession = useRef(sessionId);
  activeSession.current = sessionId;
  const active = useRef(AppState.currentState === "active");
  const foregroundGeneration = useRef(0);
  const mounted = useRef(true);
  const [page, setPage] = useState<SubscriptionApprovalPage | null>(null);
  const [cursor, setCursor] = useState<string | undefined>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [intent, setIntent] = useState<{ item: SubscriptionApprovalItem; approve: boolean; key: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [retry, setRetry] = useState(false);

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener("change", (nextState) => {
      active.current = nextState === "active";
      if (!active.current) {
        foregroundGeneration.current += 1;
        setCode("");
      }
    });
    return () => {
      mounted.current = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadFailed(false);
    void services.finance.readSubscriptionApprovals(cursor)
      .then((next) => {
        if (current) setPage((previous) => cursor && previous
          ? { ...next, items: [...previous.items, ...next.items] }
          : next);
      })
      .catch(() => {
        if (current) setLoadFailed(true);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => { current = false; };
  }, [cursor, refresh, services]);

  function review(item: SubscriptionApprovalItem, approve: boolean) {
    if (!active.current) return;
    setCode("");
    setError(null);
    setNotice(null);
    setRetry(false);
    setIntent({ item, approve, key: createMobileIdempotencyKey() });
  }

  async function submit() {
    if (!intent || !/^\d{6}$/.test(code) || busy || !active.current || !mounted.current) return;
    const expectedSession = sessionId;
    const expectedForegroundGeneration = foregroundGeneration.current;
    setBusy(true);
    setError(null);
    let authorized = false;
    let dispatched = false;
    try {
      const proof = await proveBusinessTotp(code);
      if (proof?.verified !== true) throw new Error("subscription_authenticator_proof_denied");
      authorized = true;
      if (!mounted.current || !active.current || activeSession.current !== expectedSession ||
          foregroundGeneration.current !== expectedForegroundGeneration) return;
      const { payment } = intent.item;
      dispatched = true;
      const decision = await services.finance.decideSubscriptionPayment(
        payment.cbo_organization_id, payment.payment_id, intent.approve, intent.key,
      );
      if (!mounted.current) return;
      setNotice(PAYMENT_LABEL[decision.state]);
      setIntent(null);
      setRetry(false);
      setCursor(undefined);
      setRefresh((value) => value + 1);
    } catch (failure) {
      if (mounted.current) {
        setError(authorized ? paymentError(failure) : "Authenticator verification could not be completed.");
        if (dispatched)
          setRetry(!(failure instanceof ApiError) || failure.status === 408 || failure.status >= 500);
      }
    } finally {
      if (mounted.current) {
        setBusy(false);
        setCode("");
      }
    }
  }

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">CBO subscription approvals</NKText>
      <Button variant="secondary" disabled={loading} onPress={() => {
        if (!loadFailed) setCursor(undefined);
        setRefresh((value) => value + 1);
      }}>{loadFailed ? "Retry approval queue" : "Refresh approvals"}</Button>
      {loading ? <NKText tone="muted">Loading approvals…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="The approval queue could not be loaded." /> : null}
      {page && page.items.length === 0 ? (
        <StateCard state="empty" title="No subscription payments to review" message="New requests from CBOs in your Branch appear here." />
      ) : null}
      {!intent ? page?.items.map((item) => (
        <Surface key={item.payment.payment_id} style={{ gap: 7 }}>
          <NKText variant="label">{item.cbo_name} · Period {item.period_number}</NKText>
          <NKText>{format(item.payment.amount_minor)}</NKText>
          <Button onPress={() => review(item, true)}>Review approval</Button>
          <Button variant="secondary" onPress={() => review(item, false)}>Review decline</Button>
        </Surface>
      )) : null}
      {!intent && page?.next_after && !loadFailed ? (
        <Button variant="secondary" disabled={loading} onPress={() => setCursor(page.next_after ?? undefined)}>
          Load more approvals
        </Button>
      ) : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {intent ? (
        <Surface style={{ gap: 12 }}>
            <NKText variant="subtitle">{intent.approve ? "Approve subscription payment" : "Decline subscription payment"}</NKText>
            <NKText variant="label">{intent.item.cbo_name} · Period {intent.item.period_number}</NKText>
            <NKText>{format(intent.item.payment.amount_minor)} from the CBO General Funds wallet</NKText>
            <NKText tone="muted">
              {intent.approve
                ? "This approval reserves the amount. A full subscription balance posts a single receipt."
                : "Declining releases this request so the CBO can submit a new amount."}
            </NKText>
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
            <Button loading={busy} disabled={busy || !/^\d{6}$/.test(code)} onPress={() => void submit()}>
              {retry ? intent.approve ? "Retry approval" : "Retry decline" : intent.approve ? "Approve payment" : "Decline payment"}
            </Button>
            <Button variant="secondary" disabled={busy || retry} onPress={() => { setIntent(null); setRetry(false); setCode(""); }}>Back to approvals</Button>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
        </Surface>
      ) : null}
    </Surface>
  );
}
