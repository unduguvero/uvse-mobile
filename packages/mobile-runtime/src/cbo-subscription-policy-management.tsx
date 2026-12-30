import { ApiError } from "@undugu/api";
import type {
  CboSubscriptionPolicyDraftRequest,
  CboSubscriptionPolicyHistoryResponse,
  CboSubscriptionPolicyView,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import {
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

type ConfirmAction = (
  | { kind: "draft"; payload: CboSubscriptionPolicyDraftRequest }
  | { kind: "publish"; policy: CboSubscriptionPolicyView }
) & { key: string };

export function CboSubscriptionPolicyManagement({
  formatAmount,
  parseAmount,
}: {
  formatAmount: (minor: string) => string;
  parseAmount: (kes: string) => number | null;
}) {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  const foundationId = selected?.organization_id;
  if (
    audience !== "admin" ||
    !foundationId ||
    selected.role !== "foundation_admin" ||
    !selected.capabilities.includes("finance.subscription_policy.manage")
  ) return null;

  return (
    <FoundationPolicy
      key={foundationId}
      foundationId={foundationId}
      formatAmount={formatAmount}
      parseAmount={parseAmount}
    />
  );
}

function FoundationPolicy({
  foundationId,
  formatAmount,
  parseAmount,
}: {
  foundationId: string;
  formatAmount: (minor: string) => string;
  parseAmount: (kes: string) => number | null;
}) {
  const session = useMobileSession();
  const { services, proveBusinessTotp } = session;
  const sessionId = session.state.kind === "business" ? session.state.session?.session_id : undefined;
  const activeSession = useRef(sessionId);
  activeSession.current = sessionId;
  const active = useRef(AppState.currentState === "active");
  const foregroundGeneration = useRef(0);
  const mounted = useRef(true);
  const [history, setHistory] = useState<CboSubscriptionPolicyHistoryResponse | null>(null);
  const [readVersion, setReadVersion] = useState(0);
  const [readError, setReadError] = useState(false);
  const [edit, setEdit] = useState(false);
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState("");
  const [reminder, setReminder] = useState("");
  const [escalation, setEscalation] = useState("");
  const [rationale, setRationale] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [action, setAction] = useState<ConfirmAction | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const actionRef = useRef<ConfirmAction | null>(null);

  function replaceAction(next: ConfirmAction | null) {
    actionRef.current = next;
    setAction(next);
  }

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
    void services.finance.readCboSubscriptionPolicyHistory(foundationId)
      .then((result) => {
        if (current) {
          setHistory(result);
          setReadError(false);
        }
      })
      .catch(() => {
        if (current) setReadError(true);
      });
    return () => { current = false; };
  }, [foundationId, readVersion, services]);

  const policies = history?.items.filter((item) => item.foundation_organization_id === foundationId) ?? [];

  function startDraft(policy: CboSubscriptionPolicyView) {
    if (actionRef.current || uncertain) return;
    const minor = BigInt(policy.amount_minor);
    setAmount(`${minor / 100n}.${String(minor % 100n).padStart(2, "0")}`);
    setPeriod(String(policy.period_months));
    setReminder(String(policy.reminder_after_days ?? 7));
    setEscalation(String(policy.escalation_after_days ?? 14));
    setEffectiveDate(new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
    setRationale("");
    setNotice(null);
    setError(null);
    setCode("");
    setUncertain(false);
    setEdit(true);
  }

  function reviewDraft() {
    if (actionRef.current) return;
    const minor = parseAmount(amount);
    const months = integer(period);
    const reminderDays = reminder.trim() ? integer(reminder) : null;
    const escalationDays = escalation.trim() ? integer(escalation) : null;
    const scheduleValid = !reminder.trim() && !escalation.trim() || (
      reminderDays !== null && escalationDays !== null &&
      reminderDays < escalationDays && escalationDays <= 365
    );
    const effectiveAt = new Date(`${effectiveDate}T00:00:00.000Z`);
    if (!minor || months === null || months > 2_147_483_647 || !scheduleValid ||
      !rationale.trim() || Number.isNaN(effectiveAt.getTime()) ||
      effectiveAt.getTime() <= Date.now() ||
      effectiveAt.toISOString().slice(0, 10) !== effectiveDate
    ) {
      setError("Enter a positive amount and period, a reason and a future UTC date. Leave both notice delays blank or set the reminder before escalation, within 365 days.");
      return;
    }
    setError(null);
    setCode("");
    setUncertain(false);
    setEdit(false);
    replaceAction({
      kind: "draft",
      key: createMobileIdempotencyKey(),
      payload: {
        expected_version: policies.reduce((latest, policy) => Math.max(latest, policy.version), 0),
        amount_minor: minor,
        period_months: months,
        reminder_after_days: reminderDays,
        escalation_after_days: escalationDays,
        rationale: rationale.trim(),
        effective_at: effectiveAt.toISOString(),
      },
    });
  }

  async function confirm() {
    const confirmedAction = action;
    if (!confirmedAction || actionRef.current !== confirmedAction || !/^\d{6}$/.test(code) ||
        !active.current || !mounted.current) return;
    const expectedSession = sessionId;
    const expectedForegroundGeneration = foregroundGeneration.current;
    setBusy(true);
    setError(null);
    let sent = false;
    try {
      const proof = await proveBusinessTotp(code);
      if (proof?.verified !== true) throw new Error("subscription_authenticator_proof_denied");
      if (!mounted.current || !active.current || activeSession.current !== expectedSession ||
          foregroundGeneration.current !== expectedForegroundGeneration || actionRef.current !== confirmedAction) return;
      sent = true;
      if (confirmedAction.kind === "draft")
        await services.finance.createCboSubscriptionPolicyDraft(foundationId, confirmedAction.payload, confirmedAction.key);
      else
        await services.finance.publishCboSubscriptionPolicy(
          foundationId, confirmedAction.policy.policy_id, confirmedAction.policy.version, confirmedAction.key,
        );
      if (!mounted.current || actionRef.current !== confirmedAction) return;
      setNotice(confirmedAction.kind === "draft" ? "Subscription policy draft saved." : "Subscription policy published.");
      setEdit(false);
      setHistory(null);
      setReadVersion((version) => version + 1);
      setCode("");
      setBusy(false);
      setUncertain(false);
      replaceAction(null);
    } catch (failure) {
      const rejected = failure instanceof ApiError && failure.status >= 400 && failure.status < 500 && failure.status !== 408;
      if (mounted.current && actionRef.current === confirmedAction) {
        if (sent && !rejected) {
          setUncertain(true);
          setError("The result could not be confirmed. Retry the same policy change.");
        } else {
          if (sent && rejected) setUncertain(false);
          const invalidSchedule = failure instanceof ApiError &&
            failure.code === "finance_cbo_subscription_policy_invalid";
          setError(invalidSchedule
            ? "This billing period cannot be scheduled on the calendar. Choose a shorter period."
            : failure instanceof ApiError ? failure.message : "Authenticator verification could not be completed.");
        }
      }
    } finally {
      if (mounted.current && actionRef.current === confirmedAction) {
        setCode("");
        setBusy(false);
      }
    }
  }

  function closeConfirmation() {
    if (busy || uncertain) return;
    const returnToDraft = action?.kind === "draft";
    replaceAction(null);
    setCode("");
    setError(null);
    setEdit(returnToDraft);
  }

  const effective = history?.effective_policy;
  const confirmation = action?.kind === "draft" ? action.payload : action?.policy;
  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">CBO subscription policy</NKText>
      {!action && readError ? (
        <>
          <InlineAlert message="Subscription policy history could not be loaded." tone="danger" />
          <Button variant="secondary" onPress={() => setReadVersion((version) => version + 1)}>Retry history</Button>
        </>
      ) : !action && effective ? (
        <>
          <NKText>Current policy · {formatAmount(effective.amount_minor)} every {effective.period_months} months</NKText>
          <NKText tone="muted">{noticeSchedule(effective.reminder_after_days, effective.escalation_after_days)}</NKText>
          <NKText tone="muted" variant="caption">When the overdue worker runs, configured reminders go to the CBO Admin inbox and escalations go to the Branch Admin inbox.</NKText>
          {policies.map((policy) => (
            <View key={policy.policy_id} style={{ gap: 6 }}>
              <NKText>Version {policy.version} · {policy.state} · Effective {policy.effective_at.slice(0, 10)} UTC</NKText>
              <NKText tone="muted">{policy.rationale}</NKText>
              {policy.state === "draft" && Date.parse(policy.effective_at) > Date.now() ? (
                <Button variant="secondary" disabled={edit} onPress={() => {
                  setNotice(null);
                  setError(null);
                  setCode("");
                  setUncertain(false);
                  setEdit(false);
                  replaceAction({ kind: "publish", policy, key: createMobileIdempotencyKey() });
                }}>Review publication</Button>
              ) : null}
            </View>
          ))}
          {!edit ? (
            <Button onPress={() => startDraft(effective)}>Configure subscription policy</Button>
          ) : (
            <>
              <TextField label="Subscription amount (KES)" aria-label="Subscription amount (KES)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
              <TextField label="Billing period (months)" aria-label="Billing period (months)" value={period} onChangeText={setPeriod} keyboardType="number-pad" />
              <TextField label="Reminder days after due" aria-label="Reminder days after due" value={reminder} onChangeText={setReminder} keyboardType="number-pad" />
              <TextField label="Escalation days after due" aria-label="Escalation days after due" value={escalation} onChangeText={setEscalation} keyboardType="number-pad" />
              <TextField label="Effective date (YYYY-MM-DD, UTC)" aria-label="Effective date (YYYY-MM-DD, UTC)" value={effectiveDate} onChangeText={setEffectiveDate} autoComplete="off" />
              <TextField label="Reason for policy change" aria-label="Reason for policy change" value={rationale} onChangeText={setRationale} maxLength={500} />
              <Button onPress={() => { setUncertain(false); reviewDraft(); }}>Review draft</Button>
              <Button variant="secondary" onPress={() => { setEdit(false); setError(null); }}>Cancel draft</Button>
            </>
          )}
        </>
      ) : !action ? <NKText tone="muted">Loading subscription policy…</NKText> : null}
      {!action && error ? <InlineAlert message={error} tone="danger" /> : null}
      {notice ? <InlineAlert message={notice} tone="success" /> : null}
      {confirmation ? (
        <Surface style={{ gap: 12 }}>
            <NKText variant="subtitle">{action?.kind === "publish" ? "Confirm policy publication" : "Confirm subscription policy draft"}</NKText>
            <NKText>{formatAmount(String(confirmation.amount_minor))} every {confirmation.period_months} months</NKText>
            <NKText>{noticeSchedule(confirmation.reminder_after_days, confirmation.escalation_after_days)}</NKText>
            <NKText>Effective {confirmation.effective_at.slice(0, 10)} UTC</NKText>
            <NKText>{confirmation.rationale}</NKText>
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
            <Button disabled={busy || !/^\d{6}$/.test(code)} loading={busy} onPress={() => void confirm()}>
              {uncertain ? "Retry policy change" : action?.kind === "publish" ? "Publish subscription policy" : "Save subscription draft"}
            </Button>
            <Button variant="secondary" disabled={busy || uncertain} onPress={closeConfirmation}>Back to policy</Button>
            {error ? <InlineAlert message={error} tone="danger" /> : null}
        </Surface>
      ) : null}
    </Surface>
  );
}

function integer(value: string): number | null {
  const result = Number(value);
  return /^[1-9][0-9]*$/.test(value.trim()) && Number.isSafeInteger(result) ? result : null;
}

function noticeSchedule(reminder?: number | null, escalation?: number | null) {
  return reminder != null && escalation != null
    ? `Configured reminder at day ${reminder} · escalation at day ${escalation}`
    : "No overdue notice schedule configured";
}
