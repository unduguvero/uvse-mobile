import { ApiError } from "@undugu/api";
import type {
  AdminCommunityResponse,
  BusinessSessionView,
  CollectiveGoalPlanDetails,
  ContributionAdminHistoryPage,
  InstallmentDetails,
  InstallmentQueue,
  InstallmentReceipt,
  OpenApiOperations,
  ProgramView,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { OnboardingCheckbox } from "./onboarding-chrome";
import { PrivateFinanceEvidence } from "./private-finance-evidence";
import { useMobileSession } from "./session";
import { CollectiveResidualRefund } from "./collective-residual-refund";
import { CollectiveRefundQueue } from "./collective-refund-queue";
import { SessionTOTPInput as TOTPInput } from "./session-activity";

type Formatter = (minor: string) => string;
type ReviewBody = OpenApiOperations["/api/v1/admin/grow/collective-goals/{goal_id}/business-plans/{plan_id}/installments/{installment_id}/decision"]["post"]["requestBody"];
type SettlementBody = OpenApiOperations["/api/v1/admin/grow/collective-goals/{goal_id}/business-plans/{plan_id}/installments/{installment_id}/settlement"]["post"]["requestBody"];
type GoalProgram = ProgramView;
type Cycle = ContributionAdminHistoryPage["items"][number]["cycle"];
type ReviewAction = {
  kind: "decision";
  installmentId: string;
  expectedPlanRevision: number;
  body: ReviewBody;
  key: string;
} | {
  kind: "settlement";
  installmentId: string;
  expectedPlanRevision: number;
  amountMinor: string;
  body: SettlementBody;
  key: string;
};

const installmentState: Record<InstallmentDetails["state"], string> = {
  pending_financial_review: "Awaiting independent Admin review",
  financially_approved: "Approved for settlement review",
  declined: "Declined",
  superseded: "Superseded by a newer plan",
};

function installmentStateLabel(item: InstallmentDetails) {
  if (item.settled_at || item.journal_batch_id) return "Settled";
  return installmentState[item.state];
}

const decisionErrors: Record<string, string> = {
  finance_collective_installment_terms_changed: "The plan or installment terms changed. Refresh both before deciding.",
  finance_collective_installment_budget_exceeded: "The approved installment reservations exceed the current plan budget. No decision was recorded.",
  finance_collective_installment_plan_stale: "This is no longer the current approved plan. Refresh Grow and review the latest plan.",
  finance_collective_installment_independence_required: "Your linked identity is connected to this request or plan. An independent reviewer is required.",
  finance_collective_installment_business_approval_required: "The current plan no longer has the required executive approvals.",
  finance_collective_installment_already_reviewed: "This installment has already been reviewed. Refresh its status.",
  finance_collective_installment_execution_authority_required: "Only the Admin who approved this installment can settle it.",
  finance_collective_installment_approval_required: "The installment has no current independent approval. Refresh the queue before settlement.",
  finance_collective_installment_cycle_unavailable: "The latest contribution cycle changed. Refresh the cycle preview before settlement.",
  finance_collective_installment_custody_unavailable: "The exact cycle does not have settlement-ready escrow custody.",
  finance_collective_installment_custody_encumbered: "Refund activity currently encumbers this contribution cycle.",
  finance_collective_installment_reconciliation_required: "The contribution cycle needs ledger reconciliation before settlement.",
  finance_collective_installment_insufficient_custody: "The contribution cycle does not currently hold enough available funds.",
  finance_collective_installment_beneficiary_wallet_required: "The approved beneficiary does not have an eligible personal wallet for this settlement.",
  mfa_recent_proof_required: "Authenticator verification expired. Enter a current code and retry the same action.",
};

function errorText(error: unknown) {
  return error instanceof ApiError
    ? decisionErrors[error.code] ?? "The installment action could not be confirmed. Refresh the current plan and queue."
    : "The action result is uncertain. Retry the same request to recover its status.";
}

function shortReference(value: string) {
  return `${value.slice(0, 8)}…${value.slice(-4)}`;
}

function canonicalCycleState(state: string) {
  return ["active", "completion_requested", "release_pending", "expired"].includes(state);
}

function minorAtLeast(left: string, right: string) {
  const valid = (value: string) => /^(0|[1-9][0-9]{0,18})$/.test(value) && BigInt(value) <= 9_223_372_036_854_775_807n;
  return valid(left) && valid(right) && BigInt(left) >= BigInt(right);
}

export function ReleaseAdminCollectiveInstallments({ format }: { format: Formatter }) {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (
    audience !== "admin" || !selected || selected.audience !== "admin" || !selected.organization_id ||
    !["cbo_admin", "group_leader"].includes(selected.role) ||
    !selected.capabilities.includes("finance.contribution.manage")
  ) return null;
  return <AdminCollectiveInstallmentAccess
    key={`${selected.audience}:${selected.session_id}:${selected.role}:${selected.organization_id}`}
    selected={selected}
    format={format}
  />;
}

function AdminCollectiveInstallmentAccess({
  selected,
  format,
}: {
  selected: BusinessSessionView;
  format: Formatter;
}) {
  const { services } = useMobileSession();
  const [expanded, setExpanded] = useState(false);
  const [scope, setScope] = useState<AdminCommunityResponse["scope"]>();
  const [programs, setPrograms] = useState<GoalProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [reload, setReload] = useState(0);
  const [selectedGoalId, setSelectedGoalId] = useState<string>();
  const generation = useRef(0);
  const expectedKind = selected.role === "cbo_admin" ? "cbo" : "group";

  useEffect(() => {
    if (!expanded) return;
    const requestGeneration = ++generation.current;
    let current = true;
    setLoading(true);
    setLoadError(undefined);
    setScope(undefined);
    setPrograms([]);
    setSelectedGoalId(undefined);
    void services.community.readAdminCommunity(undefined, 100, undefined, expectedKind)
      .then(async (community) => {
        if (!current || requestGeneration !== generation.current) return;
        if (community.role !== selected.role || !community.scope ||
            community.scope.id !== selected.organization_id || community.scope.kind !== expectedKind) {
          throw new Error("Admin organization context changed.");
        }
        setScope(community.scope);
        const page = await services.finance.readAdminGrowPrograms(community.scope.id, 100);
        if (!current || requestGeneration !== generation.current) return;
        if (page.items.some((item) => item.scope_organization_id !== community.scope?.id))
          throw new Error("Grow catalogue returned another organization scope.");
        setPrograms(page.items.filter((item) =>
          item.program_type === "organization_goal" && item.scope_organization_id === community.scope?.id,
        ));
      })
      .catch(() => {
        if (current && requestGeneration === generation.current)
          setLoadError("The current Admin organization and its authorized Grow catalogue could not be confirmed.");
      })
      .finally(() => {
        if (current && requestGeneration === generation.current) setLoading(false);
      });
    return () => { current = false; };
  }, [expanded, reload, selected.organization_id, selected.role, services]);

  const selectedProgram = programs.find((program) => program.program_id === selectedGoalId);

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="subtitle">Collective goal installments</NKText>
      {!expanded ? (
        <Button variant="secondary" onPress={() => setExpanded(true)}>Open installment review queue</Button>
      ) : null}
      <CollectiveRefundQueue audience="admin" format={format} />
      {scope ? <NKText variant="caption">{scope.name} · {scope.kind === "cbo" ? "CBO Admin" : "Group Leader"} review scope</NKText> : null}
      {expanded && loading ? <StateCard state="loading" title="Loading scoped collective goals" /> : null}
      {loadError ? <InlineAlert tone="danger" message={loadError} /> : null}
      {loadError ? <Button variant="secondary" disabled={loading} onPress={() => setReload((value) => value + 1)}>Retry scoped Grow catalogue</Button> : null}
      {!loading && !loadError && programs.length === 0 ? (
        <StateCard state="empty" title="No collective goals in this scope" message="Organization goals from this Admin organization appear here." />
      ) : null}
      {programs.map((program) => (
        <Surface key={program.program_id} style={{ gap: 5 }}>
          <NKText variant="label">{program.title}</NKText>
          <NKText variant="caption">{format(program.target_minor)} target · {program.state}</NKText>
          <Button variant="secondary" onPress={() => setSelectedGoalId(program.program_id)}>Review installments</Button>
          <CollectiveResidualRefund goal={program} audience="admin" format={format} />
        </Surface>
      ))}
      {selectedProgram ? (
        <SelectedCollectiveGoal key={selectedProgram.program_id} goal={selectedProgram} scopeKind={expectedKind} userId={selected.user_id} format={format} />
      ) : null}
    </Surface>
  );
}

function SelectedCollectiveGoal({
  goal,
  scopeKind,
  userId,
  format,
}: {
  goal: GoalProgram;
  scopeKind: "cbo" | "group";
  userId: string;
  format: Formatter;
}) {
  const { services } = useMobileSession();
  const [plan, setPlan] = useState<CollectiveGoalPlanDetails>();
  const [planLoading, setPlanLoading] = useState(true);
  const [planError, setPlanError] = useState(false);
  const [planReload, setPlanReload] = useState(0);
  const planGeneration = useRef(0);

  useEffect(() => {
    const requestGeneration = ++planGeneration.current;
    let current = true;
    setPlan(undefined);
    setPlanLoading(true);
    setPlanError(false);
    void services.collectiveGovernance.readAdminPlan(goal.program_id)
      .then((result) => {
        if (!current || requestGeneration !== planGeneration.current) return;
        if (result.goal_id !== goal.program_id || result.organization_id !== goal.scope_organization_id || result.organization_kind !== scopeKind)
          throw new Error("Admin plan scope changed.");
        setPlan(result);
      })
      .catch(() => {
        if (current && requestGeneration === planGeneration.current) setPlanError(true);
      })
      .finally(() => {
        if (current && requestGeneration === planGeneration.current) setPlanLoading(false);
      });
    return () => { current = false; };
  }, [goal.program_id, goal.scope_organization_id, planReload, scopeKind, services.collectiveGovernance]);

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">{goal.title}</NKText>
      {planLoading ? <StateCard state="loading" title="Loading current business plan" /> : null}
      {planError ? <InlineAlert tone="danger" message="The current collective goal plan could not be confirmed." /> : null}
      {planError ? <Button variant="secondary" disabled={planLoading} onPress={() => setPlanReload((value) => value + 1)}>Retry current plan</Button> : null}
      {plan ? (
        <>
          <NKText>{plan.purpose}</NKText>
          <NKText variant="caption">Current plan revision {plan.revision} · {plan.governance_state}</NKText>
          <NKText>Plan budget · {format(plan.budget_minor)}</NKText>
          {plan.governance_state === "business_approved" ? (
            <CurrentPlanInstallments key={`${plan.plan_id}:${plan.revision}:${plan.terms_digest}`} goal={goal} plan={plan} userId={userId} format={format} />
          ) : (
            <InlineAlert tone="warning" message={plan.governance_state === "pending_governance"
              ? "The current plan is still awaiting executive approval, so its installment queue cannot be reviewed."
              : plan.governance_state === "stale"
                ? "The current plan is stale. Refresh the plan before reviewing installments."
                : "The current plan was declined. There are no installments to approve under it."} />
          )}
        </>
      ) : null}
    </Surface>
  );
}

function CurrentPlanInstallments({
  goal,
  plan,
  userId,
  format,
}: {
  goal: GoalProgram;
  plan: CollectiveGoalPlanDetails;
  userId: string;
  format: Formatter;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [queue, setQueue] = useState<InstallmentQueue>();
  const [after, setAfter] = useState<string>();
  const [queueReload, setQueueReload] = useState(0);
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState<string>();
  const [selectedItem, setSelectedItem] = useState<InstallmentDetails>();
  const [viewedEvidence, setViewedEvidence] = useState<Set<string>>(() => new Set());
  const [ownApprovals, setOwnApprovals] = useState<Set<string>>(() => new Set());
  const [action, setAction] = useState<ReviewAction>();
  const [confirmed, setConfirmed] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [retryOnly, setRetryOnly] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const [cycleHistory, setCycleHistory] = useState<ContributionAdminHistoryPage>();
  const [cycleLoading, setCycleLoading] = useState(false);
  const [cycleError, setCycleError] = useState(false);
  const [cycleReload, setCycleReload] = useState(0);
  const submitting = useRef(false);
  const queueGeneration = useRef(0);
  const selectedItemRef = useRef(selectedItem);
  selectedItemRef.current = selectedItem;

  useEffect(() => {
    const requestGeneration = ++queueGeneration.current;
    const controller = new AbortController();
    setQueueLoading(true);
    setQueueError(undefined);
    void services.releaseAdminCollectiveInstallments.listAdminInstallments(
      goal.program_id,
      plan.plan_id,
      plan.revision,
      after,
      20,
      controller.signal,
    ).then((result) => {
      if (controller.signal.aborted || requestGeneration !== queueGeneration.current) return;
      setQueue((current) => after && current
        ? { ...result, items: [...current.items, ...result.items] }
        : result);
      const selectedId = selectedItemRef.current?.installment_id;
      const updatedSelected = result.items.find((item) => item.installment_id === selectedId);
      if (updatedSelected) setSelectedItem(updatedSelected);
    }).catch(() => {
      if (!controller.signal.aborted && requestGeneration === queueGeneration.current)
        setQueueError("The current plan’s installment queue could not be loaded.");
    }).finally(() => {
      if (!controller.signal.aborted && requestGeneration === queueGeneration.current) setQueueLoading(false);
    });
    return () => controller.abort();
  }, [after, goal.program_id, plan.plan_id, plan.revision, queueReload, services.releaseAdminCollectiveInstallments]);

  useEffect(() => {
    if (!selectedItem || selectedItem.state !== "financially_approved") {
      setCycleHistory(undefined);
      setCycleError(false);
      setCycleLoading(false);
      return;
    }
    let current = true;
    setCycleHistory(undefined);
    setCycleLoading(true);
    setCycleError(false);
    void services.finance.readAdminGrowContributionHistory(goal.program_id, undefined, 50)
      .then((result) => {
        if (!current) return;
        if (result.program_id !== goal.program_id) throw new Error("Contribution history scope changed.");
        setCycleHistory(result);
      })
      .catch(() => {
        if (current) setCycleError(true);
      })
      .finally(() => {
        if (current) setCycleLoading(false);
      });
    return () => { current = false; };
  }, [goal.program_id, selectedItem?.installment_id, selectedItem?.state, cycleReload, services.finance]);

  const pageItems = queue?.items ?? [];
  const requiredEvidenceKeys = useMemo(() => [
    ...plan.evidence_refs.map((reference) => `plan:${reference.reference_id}:${reference.sha256}`),
    ...(selectedItem ? [`installment:${selectedItem.installment_id}:${selectedItem.evidence_reference_id}:${selectedItem.evidence_sha256}`] : []),
  ], [plan.evidence_refs, selectedItem]);
  const allEvidenceViewed = requiredEvidenceKeys.length > 0 && requiredEvidenceKeys.every((key) => viewedEvidence.has(key));
  const currentQueue = queue?.budget_plan_id === plan.plan_id && queue.budget_plan_revision === plan.revision;
  const budgetWithinPlan = queue !== undefined && BigInt(queue.reserved_minor) <= BigInt(queue.budget_minor);
  const reviewEligible = selectedItem?.state === "pending_financial_review" &&
    selectedItem.reservation_version === 1 && selectedItem.plan_id === plan.plan_id &&
    selectedItem.plan_revision === plan.revision && selectedItem.terms_digest === plan.terms_digest &&
    currentQueue && budgetWithinPlan && !queueLoading && !queueError && allEvidenceViewed && !actionError;

  const latestCycle: Cycle | undefined = cycleHistory?.items[0]?.cycle;
  const cycleMismatch = Boolean(latestCycle && (!goal.cycle_id || goal.cycle_id !== latestCycle.cycle_id));
  const approvedByCurrentUser = selectedItem
    ? ownApprovals.has(`${userId}:${selectedItem.installment_id}:${selectedItem.terms_digest}:${plan.plan_id}`)
    : false;
  const settlementBlocker = (() => {
    if (!selectedItem || selectedItem.state !== "financially_approved") return "";
    if (selectedItem.reservation_version !== 2 || selectedItem.plan_id !== plan.plan_id ||
        selectedItem.plan_revision !== plan.revision || selectedItem.terms_digest !== plan.terms_digest || !currentQueue)
      return "The approved installment does not match the current plan revision and digest. Refresh both before settlement.";
    if (selectedItem.settled_at || selectedItem.journal_batch_id) return "This installment already has a settlement receipt.";
    if (actionError) return actionError;
    if (!plan.beneficiary_identity_id || selectedItem.beneficiary_identity_id !== plan.beneficiary_identity_id)
      return "The current approved plan does not expose a matching individual beneficiary wallet. Settlement is unavailable.";
    if (queueLoading) return "Refreshing the exact plan installment queue before settlement.";
    if (queueError) return "The exact plan installment queue could not be refreshed. Retry before settlement.";
    if (!cycleHistory && cycleError) return "The latest contribution cycle could not be confirmed. Refresh its history before settlement.";
    if (!cycleHistory) return "Loading the latest contribution cycle before settlement review.";
    if (!latestCycle) return "No contribution cycle exists for this goal, so there is no applicable settlement cycle.";
    if (!goal.cycle_id) return "Grow does not identify a current cycle for this goal, so settlement is unavailable.";
    if (cycleMismatch) return "The current Grow catalogue cycle differs from the latest Admin cycle history. Refresh both before settlement.";
    if (!canonicalCycleState(latestCycle.cycle_state))
      return `The latest cycle is ${latestCycle.cycle_state}. The API permits settlement only for an active, completion-requested, release-pending, or expired cycle.`;
    if (!minorAtLeast(latestCycle.collected_minor, selectedItem.amount_minor))
      return "The latest cycle reports less collected than this installment. Settlement is unavailable until the current cycle can fund it.";
    if (!approvedByCurrentUser)
      return "The queue does not disclose which Admin approved this installment. Only the approving Admin can settle it, so settlement is unavailable until this reviewer approves it in the current session.";
    if (!currentQueue || !budgetWithinPlan) return "The current reserved installments do not fit the approved plan budget. Refresh the queue before settlement.";
    return "";
  })();

  function evidenceKey(kind: "plan" | "installment", referenceId: string, sha: string, installmentId?: string) {
    return kind === "plan"
      ? `plan:${referenceId}:${sha}`
      : `installment:${installmentId}:${referenceId}:${sha}`;
  }

  function markEvidenceViewed(key: string) {
    setViewedEvidence((current) => new Set(current).add(key));
  }

  function openInstallment(item: InstallmentDetails) {
    if (busy || retryOnly) return;
    setSelectedItem(item);
    setViewedEvidence(new Set());
    setAction(undefined);
    setActionError(undefined);
    setConfirmed(false);
    setCode("");
    setCycleHistory(undefined);
  }

  function closeDetails() {
    if (busy || retryOnly) return;
    setSelectedItem(undefined);
    setAction(undefined);
    setActionError(undefined);
    setViewedEvidence(new Set());
    setConfirmed(false);
    setCode("");
  }

  function beginDecision(decision: ReviewBody["decision"]) {
    if (!selectedItem || !reviewEligible || busy || retryOnly) return;
    setAction({
      kind: "decision",
      installmentId: selectedItem.installment_id,
      expectedPlanRevision: plan.revision,
      body: {
        expected_version: selectedItem.reservation_version,
        terms_digest: selectedItem.terms_digest,
        decision,
      },
      key: createMobileIdempotencyKey(),
    });
    setConfirmed(false);
    setCode("");
    setActionError(undefined);
  }

  function beginSettlement() {
    if (!selectedItem || !latestCycle || settlementBlocker || busy || retryOnly) return;
    setAction({
      kind: "settlement",
      installmentId: selectedItem.installment_id,
      expectedPlanRevision: plan.revision,
      amountMinor: selectedItem.amount_minor,
      body: {
        expected_version: selectedItem.reservation_version,
        terms_digest: selectedItem.terms_digest,
        cycle_id: latestCycle.cycle_id,
      },
      key: createMobileIdempotencyKey(),
    });
    setConfirmed(false);
    setCode("");
    setActionError(undefined);
  }

  async function submitAction() {
    if (!action || !selectedItem || busy || submitting.current || !confirmed || !/^\d{6}$/.test(code)) return;
    submitting.current = true;
    setBusy(true);
    setActionError(undefined);
    let sent = false;
    try {
      const proof = await proveBusinessTotp(code);
      if (!proof) {
        setActionError("Authenticator verification could not be completed. The installment request was not sent.");
        return;
      }
      if (action.kind === "decision") {
        sent = true;
        const receipt: InstallmentReceipt = await services.releaseAdminCollectiveInstallments.decideAdminInstallment(
          goal.program_id,
          plan.plan_id,
          action.installmentId,
          action.body,
          action.key,
          action.expectedPlanRevision,
        );
        setSelectedItem((current) => current && current.installment_id === receipt.installment_id
          ? { ...current, ...receipt }
          : current);
        if (receipt.state === "financially_approved") {
          setOwnApprovals((current) => new Set(current).add(`${userId}:${receipt.installment_id}:${receipt.terms_digest}:${plan.plan_id}`));
        }
      } else {
        sent = true;
        const receipt = await services.releaseAdminCollectiveInstallments.settleAdminInstallment(
          goal.program_id,
          plan.plan_id,
          action.installmentId,
          action.body,
          action.key,
          action.expectedPlanRevision,
          action.amountMinor,
        );
        setSelectedItem((current) => current && current.installment_id === action.installmentId
          ? { ...current, settled_at: receipt.posted_at, journal_batch_id: receipt.journal_batch_id }
          : current);
      }
      setAction(undefined);
      setConfirmed(false);
      setRetryOnly(false);
      setQueue(undefined);
      setAfter(undefined);
      setQueueReload((value) => value + 1);
      setCycleReload((value) => value + 1);
    } catch (error) {
      if (!sent) {
        setActionError("Authenticator verification could not be completed. The installment request was not sent.");
      } else if (!(error instanceof ApiError) || error.status < 400 || error.status >= 500 || error.status === 408) {
        setRetryOnly(true);
        setActionError("The result is uncertain. Retry this exact action with the same key before starting another one.");
      } else {
        setAction(undefined);
        setRetryOnly(false);
        setActionError(errorText(error));
        setQueue(undefined);
        setAfter(undefined);
        setQueueReload((value) => value + 1);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
      setCode("");
    }
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Current approved plan · revision {plan.revision}</NKText>
      <NKText>Budget · {format(plan.budget_minor)}</NKText>
      {queue ? (
        <Surface style={{ gap: 3 }}>
          <NKText variant="caption">Budget reserved · {format(queue.reserved_minor)}</NKText>
          <NKText variant="caption">Budget available · {format(queue.available_minor)}</NKText>
          <NKText variant="caption">Settled installments · {format(queue.settled_minor)}</NKText>
        </Surface>
      ) : null}
      {queueError ? <InlineAlert tone="danger" message={queueError} /> : null}
      {queueLoading && !queue ? <StateCard state="loading" title="Loading installment review queue" /> : null}
      {queueError ? <Button variant="secondary" disabled={queueLoading} onPress={() => setQueueReload((value) => value + 1)}>Retry installment queue</Button> : null}
      {queue && pageItems.length === 0 ? <StateCard state="empty" title="No installments for this plan" message="The current approved plan has no installment requests yet." /> : null}
      {pageItems.map((item) => (
        <Surface key={item.installment_id} style={{ gap: 4 }}>
          <NKText variant="label">{installmentStateLabel(item)}</NKText>
          <NKText>{format(item.amount_minor)} · {item.purpose}</NKText>
          <NKText variant="caption">Plan revision {item.plan_revision} · reservation version {item.reservation_version}</NKText>
          {item.journal_batch_id ? <NKText variant="caption">Settlement batch · {shortReference(item.journal_batch_id)}</NKText> : null}
          <Button variant="secondary" onPress={() => openInstallment(item)}>Review installment details</Button>
        </Surface>
      ))}
      {queue?.next_after ? <Button variant="secondary" disabled={queueLoading} loading={queueLoading}
        onPress={() => setAfter(queue.next_after ?? undefined)}>Load more installments</Button> : null}

      <BottomSheet visible={Boolean(selectedItem)} size="large" title="Collective installment review"
        onClose={closeDetails} dismissible={!busy && !retryOnly}
        footer={<Button variant="secondary" disabled={busy || retryOnly} onPress={closeDetails}>Back to installment queue</Button>}>
        {selectedItem ? (
          <View style={{ gap: 10 }}>
            <NKText variant="label">{installmentStateLabel(selectedItem)}</NKText>
            <NKText>Requested amount · {format(selectedItem.amount_minor)}</NKText>
            <NKText>Purpose · {selectedItem.purpose}</NKText>
            <NKText>Plan revision · {selectedItem.plan_revision}</NKText>
            <NKText>Reservation version · {selectedItem.reservation_version}</NKText>
            <NKText>Installment terms SHA-256 · {selectedItem.terms_digest}</NKText>
            <NKText>Evidence SHA-256 · {selectedItem.evidence_sha256}</NKText>
            <NKText>Plan purpose · {plan.purpose}</NKText>
            <NKText>Plan objective · {plan.objective}</NKText>
            <NKText>Approved budget · {format(plan.budget_minor)}</NKText>
            <NKText>Approved plan SHA-256 · {plan.terms_digest}</NKText>

            <Surface style={{ gap: 8 }}>
              <NKText variant="label">Approved plan evidence</NKText>
              {plan.evidence_refs.map((reference, index) => {
                const key = evidenceKey("plan", reference.reference_id, reference.sha256);
                return <PrivateFinanceEvidence
                  key={`${selectedItem.installment_id}:${key}`}
                  label={`Business plan supporting image ${index + 1}`}
                  load={(signal) => services.collectiveGovernance.readPlanEvidence(
                    "admin", goal.program_id, plan.plan_id, reference.reference_id, signal,
                  )}
                  onViewed={() => markEvidenceViewed(key)}
                />;
              })}
            </Surface>

            <Surface style={{ gap: 8 }}>
              <NKText variant="label">Requested installment evidence</NKText>
              <PrivateFinanceEvidence
                key={`${selectedItem.installment_id}:${selectedItem.evidence_reference_id}:${selectedItem.evidence_sha256}`}
                label="Installment image"
                load={(signal) => services.releaseAdminCollectiveInstallments.readAdminInstallmentEvidence(
                  goal.program_id, plan.plan_id, selectedItem.installment_id, selectedItem.evidence_reference_id, signal,
                )}
                onViewed={() => markEvidenceViewed(evidenceKey(
                  "installment", selectedItem.evidence_reference_id, selectedItem.evidence_sha256, selectedItem.installment_id,
                ))}
              />
            </Surface>

            {selectedItem.state === "pending_financial_review" && selectedItem.reservation_version === 1 ? (
              <>
                {!allEvidenceViewed ? <InlineAlert tone="warning" message="Open and inspect every plan image and the requested installment image before recording a decision." /> : null}
                {!currentQueue || !budgetWithinPlan ? <InlineAlert tone="danger" message="The queue revision or total reserved budget no longer matches the current plan. Refresh before deciding." /> : null}
                {!action && reviewEligible ? (
                  <Surface style={{ gap: 7 }}>
                    <Button disabled={busy || retryOnly} onPress={() => beginDecision("approve")}>Approve exact installment</Button>
                    <Button variant="secondary" disabled={busy || retryOnly} onPress={() => beginDecision("decline")}>Decline exact installment</Button>
                  </Surface>
                ) : null}
              </>
            ) : null}

            {selectedItem.state === "financially_approved" ? (
              <SettlementPreview
                plan={plan}
                item={selectedItem}
                queue={queue}
                latestCycle={latestCycle}
                cycleLoading={cycleLoading}
                cycleError={cycleError}
                canSettle={!settlementBlocker}
                blocker={settlementBlocker}
                format={format}
                onRefresh={() => setCycleReload((value) => value + 1)}
                onSettle={beginSettlement}
              />
            ) : null}

            {selectedItem.state === "declined" ? <InlineAlert tone="warning" message="This installment was declined and cannot be settled." /> : null}
            {selectedItem.state === "superseded" ? <InlineAlert tone="warning" message="This installment belongs to a superseded plan revision and cannot be approved or settled." /> : null}

            {action ? (
              <Surface style={{ gap: 8 }}>
                <NKText variant="label">Confirm {action.kind === "decision" ? `${action.body.decision} decision` : "installment settlement"}</NKText>
                <NKText>Installment · {format(selectedItem.amount_minor)}</NKText>
                <NKText>Terms SHA-256 · {action.body.terms_digest}</NKText>
                {action.kind === "settlement" && latestCycle ? (
                  <NKText>Canonical cycle · {latestCycle.cycle_number} · {shortReference(action.body.cycle_id)}</NKText>
                ) : null}
                <OnboardingCheckbox checked={confirmed} onChange={setConfirmed} disabled={busy || retryOnly}
                  label={action.kind === "decision"
                    ? `Confirm this exact ${action.body.decision === "approve" ? "approval" : "decline"} after reviewing all evidence`
                    : "Confirm payment of this approved installment from the current contribution cycle"} />
                <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
                {actionError ? <InlineAlert tone="danger" message={actionError} /> : null}
                {retryOnly ? <InlineAlert tone="warning" message="Retry keeps the same decision, terms, cycle, and idempotency key." /> : null}
                <Button loading={busy} disabled={busy || !confirmed || code.length !== 6}
                  onPress={() => void submitAction()}>{retryOnly ? "Retry exact action" : "Confirm exact action"}</Button>
                {!retryOnly ? <Button variant="secondary" disabled={busy} onPress={() => {
                  setAction(undefined);
                  setActionError(undefined);
                  setConfirmed(false);
                  setCode("");
                }}>Back to installment details</Button> : null}
              </Surface>
            ) : null}
            {actionError && !action ? <InlineAlert tone="danger" message={actionError} /> : null}
          </View>
        ) : null}
      </BottomSheet>
    </Surface>
  );
}

function SettlementPreview({
  plan,
  item,
  queue,
  latestCycle,
  cycleLoading,
  cycleError,
  canSettle,
  blocker,
  format,
  onRefresh,
  onSettle,
}: {
  plan: CollectiveGoalPlanDetails;
  item: InstallmentDetails;
  queue: InstallmentQueue | undefined;
  latestCycle: Cycle | undefined;
  cycleLoading: boolean;
  cycleError: boolean;
  canSettle: boolean;
  blocker: string;
  format: Formatter;
  onRefresh: () => void;
  onSettle: () => void;
}) {
  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Settlement preview</NKText>
      {cycleLoading ? <StateCard state="loading" title="Checking the current contribution cycle" /> : null}
      {cycleError ? <InlineAlert tone="danger" message={blocker || "The latest contribution cycle could not be confirmed."} /> : null}
      {cycleError ? <Button variant="secondary" disabled={cycleLoading} onPress={onRefresh}>Retry cycle preview</Button> : null}
      {latestCycle && !cycleLoading && !cycleError ? (
        <>
          <NKText>Current cycle · {latestCycle.cycle_number} · {latestCycle.cycle_state}</NKText>
          <NKText variant="caption">Cycle reference · {shortReference(latestCycle.cycle_id)}</NKText>
          <NKText>Cycle target · {format(latestCycle.target_minor)}</NKText>
          <NKText>Cycle collected · {format(latestCycle.collected_minor)}</NKText>
          <NKText>Due · {new Date(latestCycle.due_at).toLocaleDateString()}</NKText>
          <NKText>Installment to settle · {format(item.amount_minor)}</NKText>
          <NKText>Approved plan revision · {plan.revision}</NKText>
          <NKText>Budget remaining · {format(queue?.available_minor ?? "0")}</NKText>
          <InlineAlert tone="warning" message="The API rechecks contribution escrow, refund holds, and beneficiary wallet readiness when settlement is submitted." />
        </>
      ) : null}
      {blocker ? <InlineAlert tone="warning" message={blocker} /> : null}
      {!blocker && canSettle ? <Button disabled={cycleLoading} onPress={onSettle}>Review current-cycle settlement</Button> : null}
    </Surface>
  );
}
