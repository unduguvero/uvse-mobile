import { ApiError } from "@undugu/api";
import type {
  GoalContinuationReceipt,
  GoalExceptionReview,
  GoalExceptionView,
  GoalTrancheReceipt,
  ProgramView,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { GoalContinuationRequest, GoalExceptionRequest, GoalTrancheRequest } from "@undugu/contracts";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { createMobileIdempotencyKey } from "./idempotency";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";
import { PersonalGoalWithdrawal } from "./personal-goal-withdrawal";
import { useMobileSession } from "./session";

type GoalActionDraft =
  | { action: "continue"; mode: "extend" | "rollover"; dueDate: string; target: string }
  | { action: "tranche"; dueDate: string; target: string }
  | { action: "exception"; mode: "withdrawal" | "close"; amount: string; reason: string };

type PendingGoalAction =
  | { action: "continue"; cycleId: string; body: GoalContinuationRequest; key: string }
  | { action: "tranche"; cycleId: string; body: GoalTrancheRequest; key: string }
  | { action: "exception"; cycleId: string; body: GoalExceptionRequest; key: string };

type GoalActionReceipt =
  | { action: "continue"; receipt: GoalContinuationReceipt }
  | { action: "tranche"; receipt: GoalTrancheReceipt }
  | { action: "exception"; receipt: GoalExceptionView };

const actionErrorCopy: Record<string, string> = {
  finance_goal_continuation_sandbox_unavailable: "Goal continuation is unavailable in this environment.",
  finance_goal_tranche_sandbox_unavailable: "Opening a new goal is unavailable in this environment.",
  finance_goal_exception_sandbox_unavailable: "Goal exceptions are unavailable in this environment.",
  finance_goal_continuation_revision_conflict: "This goal changed. Refresh it and review the latest terms.",
  finance_goal_tranche_revision_conflict: "This goal changed. Refresh it before opening a new goal.",
  finance_goal_exception_terms_changed: "This goal changed. Refresh it before requesting an exception.",
  finance_goal_continuation_claims_pending: "This goal has another member or review claim. Its current rights remain in place.",
  finance_goal_exception_allowance_available: "An ordinary withdrawal is still available for this year.",
  finance_goal_exception_source_claim_unresolved: "This goal has another funding or co-saver claim. Existing funds remain held for their original review.",
  finance_goal_funding_claim_unresolved: "This goal has another funding claim. Its existing funds remain held for their original review.",
  wallet_pin_invalid: "Check your Wallet PIN.",
  mfa_recent_proof_required: "Verify your authenticator code again.",
};

function dueAtFromDate(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.toISOString().slice(0, 10) !== value) return null;
  return new Date(Date.UTC(year, month - 1, day, 20, 59, 59)).toISOString();
}

function safeMinor(value: string | undefined): bigint | null {
  if (!value || !/^(0|[1-9][0-9]{0,18})$/.test(value)) return null;
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

function dateIsAfterToday(value: string): boolean {
  const dueAt = dueAtFromDate(value);
  return !!dueAt && Date.parse(dueAt) > Date.now();
}

function parseContinuationTarget(value: string): string | null {
  const match = /^(0|[1-9][0-9]{0,16})(?:\.([0-9]{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const whole = BigInt(match[1] ?? "0");
  const fraction = BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  const minor = whole * 100n + fraction;
  return minor > 0n && minor <= 9_223_372_036_854_775_807n ? minor.toString() : null;
}

function isDefinitiveFailure(failure: unknown): boolean {
  return failure instanceof ApiError
    && failure.status >= 400
    && failure.status < 500
    && failure.status !== 408;
}

function errorMessage(failure: unknown, fallback: string): string {
  return failure instanceof ApiError
    ? actionErrorCopy[failure.code] ?? fallback
    : fallback;
}

/** Client-only actions attached to a server-selected personal goal. */
export function ReleaseClientGoals({ program, onChanged }: {
  program: ProgramView;
  onChanged: () => void;
}) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
  const selected = session.state.kind === "business" ? session.state.session : null;
  const cycleId = program.cycle_id;
  const isClientOwnerContext = session.audience === "client"
    && selected?.purpose === "business"
    && selected.audience === "client";
  const isPersonalGoal = program.program_type === "personal_goal";
  const targetMinor = safeMinor(program.target_minor);
  const collectedMinor = safeMinor(program.collected_minor);
  const reachedTarget = targetMinor !== null && collectedMinor !== null && collectedMinor >= targetMinor;
  const [availability, setAvailability] = useState<{ balance_minor: string; calendar_year: number; remaining_ordinary_withdrawals: number } | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [draft, setDraft] = useState<GoalActionDraft | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [walletPin, setWalletPin] = useState("");
  const [totp, setTotp] = useState("");
  const [status, setStatus] = useState<"ready" | "sending" | "uncertain">("ready");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<GoalActionReceipt | null>(null);
  const [exceptionStatus, setExceptionStatus] = useState<GoalExceptionReview | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState("");
  const active = useRef(false);
  const pending = useRef<PendingGoalAction | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    if (!isClientOwnerContext || !isPersonalGoal || !cycleId || program.cycle_state !== "active"
      || !program.can_request_end || reachedTarget || !collectedMinor || collectedMinor === 0n) {
      setAvailability(null);
      return;
    }
    let current = true;
    setAvailability(null);
    setAvailabilityLoading(true);
    setAvailabilityError("");
    void session.services.finance.readPersonalGoalWithdrawal(cycleId).then((value) => {
      if (current) setAvailability(value);
    }).catch(() => {
      if (current) setAvailabilityError("Goal withdrawal availability could not be loaded.");
    }).finally(() => {
      if (current) setAvailabilityLoading(false);
    });
    return () => { current = false; };
  }, [cycleId, isClientOwnerContext, isPersonalGoal, program.can_request_end, program.cycle_state, reachedTarget, collectedMinor, refresh, session.services]);

  async function refreshExceptionStatus(caseId: string) {
    setStatusLoading(true);
    setStatusError("");
    try {
      const current = await session.services.releaseClientGoals.readException(caseId);
      if (active.current) setExceptionStatus(current);
    } catch {
      if (active.current) setStatusError("The case was submitted, but its latest status could not be loaded.");
    } finally {
      if (active.current) setStatusLoading(false);
    }
  }

  function clearDraft() {
    if (status !== "ready") return;
    pending.current = null;
    setDraft(null);
    setReviewing(false);
    setWalletPin("");
    setTotp("");
    setError("");
  }

  function openDraft(next: GoalActionDraft) {
    setDraft(next);
    setReviewing(false);
    setWalletPin("");
    setTotp("");
    setError("");
    setReceipt(null);
  }

  const cycleVersion = program.cycle_version;
  const cycleState = program.cycle_state;
  const canContinue = !!cycleId && Number.isSafeInteger(cycleVersion) && cycleVersion! > 0
    && program.can_request_completion === true && program.state === "active" && cycleState === "active" && reachedTarget
    && !program.extension_request_id && !program.closeout_request_id;
  const canOpenTranche = !!cycleId && Number.isSafeInteger(cycleVersion) && cycleVersion! > 0
    && (program.state === "active" || program.state === "completed")
    && (program.can_request_completion === true || program.state === "completed")
    && ["active", "completion_requested", "release_pending", "completed"].includes(cycleState ?? "")
    && reachedTarget;
  const canRequestException = !!cycleId && Number.isSafeInteger(cycleVersion) && cycleVersion! > 0
    && cycleState === "active"
    && !!availability && availability.remaining_ordinary_withdrawals === 0
    && !(exceptionStatus?.state === "pending" || (receipt?.action === "exception" && receipt.receipt.state === "pending"))
    && BigInt(availability.balance_minor) > 0n;

  function canReviewDraft(): boolean {
    if (!draft) return false;
    const dueAt = draft.action === "exception" ? null : dueAtFromDate(draft.dueDate);
    if (draft.action === "continue") {
      const previousDate = program.due_at.slice(0, 10);
      const target = draft.mode === "rollover" ? parseContinuationTarget(draft.target) : null;
      const oldTarget = safeMinor(program.target_minor);
      return canContinue && !!dueAt && dateIsAfterToday(draft.dueDate)
        && (draft.mode === "extend"
          ? draft.dueDate > previousDate
          : draft.dueDate >= previousDate && target !== null && oldTarget !== null && BigInt(target) > oldTarget);
    }
    if (draft.action === "tranche") {
      return canOpenTranche && !!dueAt && dateIsAfterToday(draft.dueDate)
        && parseGrowKesMinor(draft.target) !== null;
    }
    if (!availability || availability.remaining_ordinary_withdrawals !== 0) return false;
    const amount = draft.mode === "close" ? availability.balance_minor : parseGrowKesMinor(draft.amount);
    if (amount === null || BigInt(amount) > BigInt(availability.balance_minor)) return false;
    if (draft.mode === "close" && BigInt(amount) !== BigInt(availability.balance_minor)) return false;
    if (draft.mode === "withdrawal" && BigInt(amount) >= BigInt(availability.balance_minor)) return false;
    return draft.reason.trim().length > 0 && draft.reason.trim().length <= 300
      && [...draft.reason].every((character) => character >= " " && character !== "\u007f");
  }

  function makePendingAction(): PendingGoalAction | null {
    if (!cycleId || !draft || !/^\d{6}$/.test(walletPin)) return null;
    if (draft.action === "continue") {
      const due_at = dueAtFromDate(draft.dueDate);
      if (!due_at || !Number.isSafeInteger(cycleVersion)) return null;
      return {
        action: "continue",
        cycleId,
        key: createMobileIdempotencyKey(),
        body: {
          action: draft.mode,
          expected_version: cycleVersion!,
          due_at,
          ...(draft.mode === "rollover" ? { target_minor: parseContinuationTarget(draft.target)! } : {}),
          wallet_pin: walletPin,
        },
      };
    }
    if (draft.action === "tranche") {
      const due_at = dueAtFromDate(draft.dueDate);
      if (!due_at || !Number.isSafeInteger(cycleVersion)) return null;
      return {
        action: "tranche",
        cycleId,
        key: createMobileIdempotencyKey(),
        body: {
          expected_source_version: cycleVersion!,
          target_minor: parseGrowKesMinor(draft.target)!,
          due_at,
          wallet_pin: walletPin,
        },
      };
    }
    if (!Number.isSafeInteger(cycleVersion)) return null;
    return {
      action: "exception",
      cycleId,
      key: createMobileIdempotencyKey(),
      body: {
        amount_minor: draft.mode === "close" ? availability?.balance_minor ?? "" : parseGrowKesMinor(draft.amount)!,
        wallet_pin: walletPin,
        kind: draft.mode,
        expected_cycle_version: cycleVersion!,
        reason: draft.reason.trim(),
      },
    };
  }

  async function submitAction() {
    const retryingExactIntent = status === "uncertain" && pending.current !== null;
    if (!draft || !canReviewDraft() || (!retryingExactIntent && !/^\d{6}$/.test(walletPin)) || !/^\d{6}$/.test(totp) || sending.current) return;
    sending.current = true;
    setStatus("sending");
    setError("");
    let proved = false;
    let uncertain = status === "uncertain";
    const pendingAction = pending.current ?? makePendingAction();
    if (!pendingAction) {
      sending.current = false;
      setStatus("ready");
      setError("Review the goal details and enter your Wallet PIN and authenticator code.");
      return;
    }
    pending.current = pendingAction;
    try {
      const proof = await session.proveBusinessTotp(totp);
      if (!proof) {
        pending.current = null;
        uncertain = false;
        setError("Authenticator verification could not be completed.");
        return;
      }
      if (!active.current) return;
      proved = true;
      let result: GoalActionReceipt;
      if (pendingAction.action === "continue") {
        result = { action: "continue", receipt: await session.services.releaseClientGoals.continueGoal(pendingAction.cycleId, pendingAction.body, pendingAction.key) };
      } else if (pendingAction.action === "tranche") {
        result = { action: "tranche", receipt: await session.services.releaseClientGoals.openTranche(pendingAction.cycleId, pendingAction.body, pendingAction.key) };
      } else {
        result = { action: "exception", receipt: await session.services.releaseClientGoals.proposeException(pendingAction.cycleId, pendingAction.body, pendingAction.key) };
      }
      if (!active.current) return;
      setReceipt(result);
      setDraft(null);
      setReviewing(false);
      pending.current = null;
      uncertain = false;
      onChanged();
      if (result.action === "exception") void refreshExceptionStatus(result.receipt.case_id);
    } catch (failure) {
      if (!active.current) return;
      if (!proved) {
        pending.current = null;
        uncertain = false;
        setError("Authenticator verification could not be completed.");
      } else if (isDefinitiveFailure(failure)) {
        pending.current = null;
        uncertain = false;
        setError(errorMessage(failure, "The goal action could not be completed. Refresh the goal and review again."));
      } else {
        uncertain = true;
        setError("The result is uncertain. Retry with the same reviewed details to recover the receipt.");
      }
    } finally {
      sending.current = false;
      if (active.current) {
        setWalletPin("");
        setTotp("");
        setStatus(uncertain ? "uncertain" : "ready");
      }
    }
  }

  function closeSheet() {
    if (status !== "ready") return;
    if (draft) {
      clearDraft();
      return;
    }
    setReceipt(null);
    setExceptionStatus(null);
    setStatusError("");
  }

  if (!isClientOwnerContext || !isPersonalGoal || !cycleId) return null;

  const exceptionCaseId = receipt?.action === "exception" ? receipt.receipt.case_id : null;
  const displayException = exceptionStatus ?? (receipt?.action === "exception" ? receipt.receipt : null);

  return (
    <View style={{ gap: theme.spacing.md }}>
      {availability ? (
        <View style={{ gap: theme.spacing.sm }}>
          <NKText variant="body" tone="muted">Ordinary withdrawals remaining in {availability.calendar_year} · {availability.remaining_ordinary_withdrawals}</NKText>
          {program.cycle_state === "active" && program.can_request_end && availability.remaining_ordinary_withdrawals > 0 && BigInt(availability.balance_minor) > 0n ? (
            <PersonalGoalWithdrawal cycleId={cycleId} onPosted={() => { setRefresh((value) => value + 1); onChanged(); }} />
          ) : null}
          {availability.remaining_ordinary_withdrawals === 0 ? <InlineAlert message="Your ordinary goal withdrawals for this year are used. You can request an independently reviewed exception." /> : null}
        </View>
      ) : availabilityLoading ? (
        <NKText variant="body" tone="muted">Loading goal withdrawal availability…</NKText>
      ) : availabilityError ? (
        <View style={{ gap: theme.spacing.sm }}>
          <InlineAlert tone="danger" message={availabilityError} />
          <Button variant="secondary" onPress={() => { setAvailabilityError(""); setRefresh((value) => value + 1); }}>Retry withdrawal availability</Button>
        </View>
      ) : null}

      {canContinue ? (
        <View style={{ gap: theme.spacing.sm, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg }}>
          <NKText variant="label">Continue this funded goal</NKText>
          <NKText variant="body" tone="muted">Extend its deadline or increase its target while keeping the collected balance in the same goal. The API checks the current cycle version and owner claims.</NKText>
          <Button variant="secondary" onPress={() => openDraft({ action: "continue", mode: "extend", dueDate: program.due_at.slice(0, 10), target: "" })}>Extend deadline</Button>
          <Button variant="secondary" onPress={() => openDraft({ action: "continue", mode: "rollover", dueDate: program.due_at.slice(0, 10), target: "" })}>Increase target and extend</Button>
        </View>
      ) : null}

      {canOpenTranche ? (
        <View style={{ gap: theme.spacing.sm, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg }}>
          <NKText variant="label">Start another personal goal</NKText>
          <NKText variant="body" tone="muted">A new tranche starts with a zero balance. Existing savings and co-saver rights stay with this goal; no funds move or co-savers are copied.</NKText>
          <Button variant="secondary" onPress={() => openDraft({ action: "tranche", dueDate: "", target: "" })}>Set up new goal</Button>
        </View>
      ) : null}

      {canRequestException ? (
        <View style={{ gap: theme.spacing.sm, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg }}>
          <NKText variant="label">Request a reviewed exception</NKText>
          <NKText variant="body" tone="muted">An authorized, independent reviewer must decide this request. Approval does not bypass the API’s separate payout checks.</NKText>
          <Button variant="secondary" onPress={() => openDraft({ action: "exception", mode: "withdrawal", amount: "", reason: "" })}>Request partial withdrawal</Button>
          <Button variant="secondary" onPress={() => openDraft({ action: "exception", mode: "close", amount: "", reason: "" })}>Request goal closeout</Button>
        </View>
      ) : null}

      {displayException ? (
        <View style={{ gap: theme.spacing.sm }}>
          <StateCard
            state={displayException.state === "pending" ? "partial_success" : displayException.state === "approved" ? "success" : "error"}
            title={`Goal exception ${displayException.state}`}
            message={displayException.state === "approved"
              ? displayException.withdrawal_id
                ? `The exception was approved. Withdrawal reference ${displayException.withdrawal_id}.`
                : "The exception was approved. Settlement status will update when the backend confirms the payout."
              : displayException.state === "declined"
                ? "The reviewer declined this request. No goal funds were moved."
                : `Requested ${formatGrowKes(displayException.amount_minor)}. The request remains in review.`}
          />
          <NKText variant="caption">Case reference · {displayException.case_id}</NKText>
          {statusError ? <InlineAlert tone="danger" message={statusError} /> : null}
          <Button variant="secondary" loading={statusLoading} disabled={statusLoading}
            onPress={() => { if (exceptionCaseId) void refreshExceptionStatus(exceptionCaseId); }}>
            Refresh exception status
          </Button>
        </View>
      ) : null}

      <BottomSheet
        visible={!!draft || !!receipt}
        size="large"
        dismissible={status === "ready"}
        onClose={closeSheet}
        title={receipt ? "Goal action receipt" : reviewing ? "Review goal action" : draft?.action === "exception" ? "Request goal exception" : draft?.action === "tranche" ? "Start another personal goal" : "Continue funded goal"}
        footer={draft && reviewing ? (
          <Button disabled={(status !== "uncertain" && !/^\d{6}$/.test(walletPin)) || !/^\d{6}$/.test(totp)} loading={status === "sending"} onPress={() => void submitAction()}>
            {status === "uncertain" ? "Retry same reviewed action" : "Confirm goal action"}
          </Button>
        ) : draft ? (
          <Button disabled={!canReviewDraft()} onPress={() => { setReviewing(true); setError(""); }}>Review goal action</Button>
        ) : <Button variant="secondary" onPress={closeSheet}>Back to goal</Button>}
      >
        <View style={{ gap: theme.spacing.md }}>
          {receipt?.action === "continue" ? (
            <>
              <StateCard state="success" title="Goal terms updated" message={`${receipt.receipt.action === "extend" ? "Deadline extended" : "Target increased and deadline extended"}. Collected savings remain in the original goal.`} />
              <NKText variant="body">New target · {formatGrowKes(receipt.receipt.target_minor)}</NKText>
              <NKText variant="body">New deadline · {receipt.receipt.due_at.slice(0, 10)}</NKText>
              <NKText variant="caption">Continuation reference · {receipt.receipt.continuation_id}</NKText>
            </>
          ) : receipt?.action === "tranche" ? (
            <>
              <StateCard state="success" title="New goal opened" message="The new personal goal starts with no saved balance. Your original goal and any co-saver rights remain unchanged." />
              <NKText variant="body">New target · {formatGrowKes(receipt.receipt.target_minor)}</NKText>
              <NKText variant="body">New deadline · {receipt.receipt.due_at.slice(0, 10)}</NKText>
              <NKText variant="caption">New goal reference · {receipt.receipt.program_id}</NKText>
            </>
          ) : receipt?.action === "exception" ? (
            <>
              <StateCard state="partial_success" title="Exception request submitted" message="The request needs an independent authorized review. The submission is not a payout." />
              <NKText variant="caption">Case reference · {receipt.receipt.case_id}</NKText>
            </>
          ) : draft && reviewing ? (
            <>
              {draft.action === "continue" ? (
                <>
                  <NKText variant="body">Action · {draft.mode === "extend" ? "extend deadline" : "increase target and extend"}</NKText>
                  {draft.mode === "rollover" ? <NKText variant="body">New target · {formatGrowKes(parseContinuationTarget(draft.target) ?? "0")}</NKText> : null}
                  <NKText variant="body">New deadline · {draft.dueDate}</NKText>
                  <NKText variant="caption">Current goal cycle version · {cycleVersion}</NKText>
                </>
              ) : draft.action === "tranche" ? (
                <>
                  <NKText variant="body">New goal target · {formatGrowKes(parseGrowKesMinor(draft.target) ?? "0")}</NKText>
                  <NKText variant="body">New deadline · {draft.dueDate}</NKText>
                  <NKText variant="caption">Source cycle version · {cycleVersion}</NKText>
                  <NKText variant="body" tone="muted">This starts a new empty goal and does not move the existing balance or co-savers.</NKText>
                </>
              ) : (
                <>
                  <NKText variant="body">Request type · {draft.mode === "close" ? "close goal and return its full balance" : "partial withdrawal"}</NKText>
                  <NKText variant="body">Requested amount · {formatGrowKes(draft.mode === "close" ? availability?.balance_minor ?? "0" : parseGrowKesMinor(draft.amount) ?? "0")}</NKText>
                  <NKText variant="body" tone="muted">Reason · {draft.reason.trim()}</NKText>
                  <NKText variant="caption">Goal cycle version · {cycleVersion}</NKText>
                </>
              )}
              <NKText variant="body" tone="muted">The request will use the server-provided cycle version. Your Wallet PIN and authenticator code are sent for this confirmation only.</NKText>
              {status === "uncertain" ? (
                <NKText variant="body" tone="muted">The same Wallet PIN will be reused for this exact retry. It remains in memory for this screen only.</NKText>
              ) : (
                <PasswordField label="Wallet PIN" aria-label="Wallet PIN" value={walletPin}
                  onChangeText={(value) => setWalletPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
                  keyboardType="number-pad" maxLength={6} autoComplete="off" editable={status !== "sending"} />
              )}
              <TOTPInput label="Authenticator code" value={totp} onChange={setTotp} length={6} disabled={status === "sending"} />
              {status === "uncertain" ? <InlineAlert tone="warning" message="Retry uses the same request key, cycle version, Wallet PIN and reviewed terms." /> : null}
              {status === "ready" ? <Button variant="secondary" onPress={() => { setReviewing(false); setWalletPin(""); setTotp(""); setError(""); }}>Back to details</Button> : null}
            </>
          ) : draft?.action === "continue" ? (
            <>
              <NKText variant="body" tone="muted">The goal must be fully funded and active. The API will recheck owner claims before changing its terms.</NKText>
              {draft.mode === "rollover" ? <TextField label="New target amount (KES)" aria-label="New target amount (KES)" value={draft.target} onChangeText={(target) => setDraft({ ...draft, target })} keyboardType="decimal-pad" maxLength={20} /> : null}
              <TextField label="New deadline (YYYY-MM-DD)" aria-label="New deadline (YYYY-MM-DD)" value={draft.dueDate} onChangeText={(dueDate) => setDraft({ ...draft, dueDate })} placeholder="YYYY-MM-DD" />
              {draft.mode === "rollover" ? <NKText variant="caption">Target now · {formatGrowKes(program.target_minor)}. The revised target must be larger.</NKText> : null}
            </>
          ) : draft?.action === "tranche" ? (
            <>
              <NKText variant="body" tone="muted">Set a target and due date for the new personal goal. No funds move from this goal.</NKText>
              <TextField label="New goal target (KES)" aria-label="New goal target (KES)" value={draft.target} onChangeText={(target) => setDraft({ ...draft, target })} keyboardType="decimal-pad" maxLength={16} />
              <TextField label="New deadline (YYYY-MM-DD)" aria-label="New deadline (YYYY-MM-DD)" value={draft.dueDate} onChangeText={(dueDate) => setDraft({ ...draft, dueDate })} placeholder="YYYY-MM-DD" />
            </>
          ) : draft?.action === "exception" ? (
            <>
              <NKText variant="body" tone="muted">The ordinary annual withdrawal quota is used. An independent authorized reviewer decides whether this request can proceed.</NKText>
              {draft.mode === "withdrawal" ? <TextField label="Requested amount (KES)" aria-label="Requested amount (KES)" value={draft.amount} onChangeText={(amount) => setDraft({ ...draft, amount })} keyboardType="decimal-pad" maxLength={16} /> : <NKText variant="body">Full goal balance · {formatGrowKes(availability?.balance_minor ?? "0")}</NKText>}
              <TextField label="Why is an exception needed?" aria-label="Why is an exception needed?" value={draft.reason} onChangeText={(reason) => setDraft({ ...draft, reason })} maxLength={300} multiline />
              <NKText variant="caption">Available goal balance · {formatGrowKes(availability?.balance_minor ?? "0")}</NKText>
            </>
          ) : null}
          {draft && !reviewing && !canReviewDraft() ? <InlineAlert message="Enter a valid amount and a future deadline. Goal closeout requests must use the full current balance." /> : null}
          {error ? <InlineAlert tone="danger" message={error} /> : null}
        </View>
      </BottomSheet>
    </View>
  );
}
