import { ApiError } from "@undugu/api";
import type {
  ClientCommunityResponse,
  CollectiveGoalPlanDetails,
  CollectiveGoalVoteReceipt,
  ExecutiveOffice,
  InstallmentReceipt,
  ProgramView,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { SessionTOTPInput as TOTPInput } from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { PrivateFinanceEvidence } from "./private-finance-evidence";
import { CollectivePlanProposal } from "./release-collective-plan-proposal";
import { CollectiveResidualRefund } from "./collective-residual-refund";
import { CollectiveRefundQueue } from "./collective-refund-queue";
import { useMobileSession } from "./session";

type Formatter = (minor: string) => string;
type VoteDecision = "approve" | "decline";
type VoteReview = { office: ExecutiveOffice; decision: VoteDecision; key: string };

const offices: readonly ExecutiveOffice[] = ["chairperson", "secretary", "treasurer"];

const voteErrors: Record<string, string> = {
  finance_collective_goal_seat_denied: "Your current membership is not eligible to sign this executive seat.",
  finance_collective_goal_duplicate_person: "A linked identity has already voted on this plan. A second vote was not recorded.",
  finance_collective_goal_seat_already_voted: "This executive seat has already voted on this plan.",
  finance_collective_goal_terms_changed: "The plan terms changed. Refresh and review the current terms before voting.",
  finance_collective_goal_plan_stale: "This plan is no longer current. Refresh Grow to read the latest plan.",
  finance_collective_goal_plan_unavailable: "This plan is no longer available to your membership.",
  finance_collective_goal_unavailable: "This goal is unavailable to your membership.",
  mfa_recent_proof_required: "Authenticator verification expired. Enter a current code and retry this same vote.",
};

function voteError(error: unknown) {
  return error instanceof ApiError
    ? voteErrors[error.code] ?? "The executive vote could not be recorded. Refresh the plan and try again."
    : "The vote outcome is uncertain. Retry the same decision to recover its receipt.";
}

function dateLabel(value: string) {
  return new Date(`${value}T12:00:00Z`).toLocaleDateString();
}

function officeForPlan(community: ClientCommunityResponse, plan: CollectiveGoalPlanDetails) {
  if (plan.organization_kind === "group" && community.group?.id === plan.organization_id)
    return community.group_executive_office;
  if (plan.organization_kind === "cbo" && community.cbo.id === plan.organization_id)
    return community.cbo_executive_office;
  return null;
}

export function ClientCollectiveGoalGovernance({ format }: { format: Formatter }) {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "client" || !selected?.membership_id) return null;
  return <CollectiveGoalGovernance key={`${selected.session_id}:${selected.membership_id}`} format={format} />;
}

function CollectiveGoalGovernance({ format }: { format: Formatter }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [community, setCommunity] = useState<ClientCommunityResponse>();
  const [programs, setPrograms] = useState<ProgramView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [selectedGoalId, setSelectedGoalId] = useState<string>();
  const [plan, setPlan] = useState<CollectiveGoalPlanDetails>();
  const [planLoading, setPlanLoading] = useState(false);
  const [planUnavailable, setPlanUnavailable] = useState(false);
  const [planMissing, setPlanMissing] = useState(false);
  const [form, setForm] = useState<"proposal" | "installment">();
  const [submittedRevision, setSubmittedRevision] = useState<number>();
  const [installmentReceipt, setInstallmentReceipt] = useState<InstallmentReceipt>();
  const [planReload, setPlanReload] = useState(0);
  const [review, setReview] = useState<VoteReview>();
  const [receipt, setReceipt] = useState<CollectiveGoalVoteReceipt>();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [voteFailure, setVoteFailure] = useState<string>();
  const loadGeneration = useRef(0);
  const submitting = useRef(false);
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    const generation = ++loadGeneration.current;
    let current = true;
    setLoading(true);
    setLoadError(false);
    setCommunity(undefined);
    setPrograms([]);
    void Promise.all([
      services.finance.readClientGrowPrograms(),
      services.community.readClientCommunity(undefined, 100),
    ]).then(([page, scopedCommunity]) => {
      if (!current || generation !== loadGeneration.current) return;
      setCommunity(scopedCommunity);
      const allowedOrganizations = new Set([
        scopedCommunity.cbo.id,
        ...(scopedCommunity.group ? [scopedCommunity.group.id] : []),
      ]);
      setPrograms(page.items.filter((item) => item.program_type === "organization_goal"
        && allowedOrganizations.has(item.scope_organization_id)));
    }).catch(() => {
      if (current && generation === loadGeneration.current) setLoadError(true);
    }).finally(() => {
      if (current && generation === loadGeneration.current) setLoading(false);
    });
    return () => { current = false; };
  }, [reload, services]);

  const selectedGoal = programs.find((item) => item.program_id === selectedGoalId);
  const organizationNames = useMemo(() => {
    if (!community) return new Map<string, string>();
    return new Map([
      [community.cbo.id, community.cbo.name],
      ...(community.group ? [[community.group.id, community.group.name] as const] : []),
    ]);
  }, [community]);

  useEffect(() => {
    if (!selectedGoalId) {
      setPlan(undefined);
      setPlanLoading(false);
      setPlanUnavailable(false);
      setPlanMissing(false);
      return;
    }
    let current = true;
    setPlan(undefined);
    setPlanLoading(true);
    setPlanUnavailable(false);
    setPlanMissing(false);
    void services.collectiveGovernance.readClientPlan(selectedGoalId).then((result) => {
      if (!current) return;
      setPlan(result);
    }).catch((failure: unknown) => {
      if (!current) return;
      if (failure instanceof ApiError && failure.code === "finance_collective_goal_plan_unavailable") setPlanMissing(true);
      else setPlanUnavailable(true);
    }).finally(() => {
      if (current) setPlanLoading(false);
    });
    return () => { current = false; };
  }, [planReload, selectedGoalId, services]);

  function closePlan() {
    if (busy || uncertain) return;
    setSelectedGoalId(undefined);
    setReview(undefined);
    setReceipt(undefined);
    setSubmittedRevision(undefined);
    setInstallmentReceipt(undefined);
    setCode("");
    setVoteFailure(undefined);
    setUncertain(false);
  }

  function beginVote(office: ExecutiveOffice, decision: VoteDecision) {
    setReview({ office, decision, key: createMobileIdempotencyKey() });
    setCode("");
    setVoteFailure(undefined);
    setUncertain(false);
  }

  function backToPlan() {
    if (busy || uncertain) return;
    setReview(undefined);
    setCode("");
    setVoteFailure(undefined);
  }

  async function castVote() {
    if (!selectedGoal || !plan || !review || busy || submitting.current || !/^\d{6}$/.test(code)) return;
    submitting.current = true;
    setBusy(true);
    setVoteFailure(undefined);
    let verified = false;
    let outcomeUncertain = uncertain;
    try {
      const proof = await proveBusinessTotp(code);
      if (!proof) {
        setVoteFailure("Authenticator verification could not be completed.");
        return;
      }
      verified = true;
      const result = await services.collectiveGovernance.voteClientPlan(
        selectedGoal.program_id,
        plan.plan_id,
        { office: review.office, decision: review.decision, terms_digest: plan.terms_digest },
        review.key,
      );
      if (!active.current) return;
      setReceipt(result);
      setReview(undefined);
      outcomeUncertain = false;
      setPlanReload((value) => value + 1);
    } catch (failure) {
      if (!active.current) return;
      if (!verified) {
        setVoteFailure("Authenticator verification could not be completed.");
      } else if (failure instanceof ApiError && failure.status >= 400 && failure.status < 500 && failure.status !== 408) {
        outcomeUncertain = false;
        setVoteFailure(voteError(failure));
      } else {
        outcomeUncertain = true;
        setVoteFailure(voteError(failure));
      }
    } finally {
      submitting.current = false;
      if (active.current) {
        setCode("");
        setBusy(false);
        setUncertain(outcomeUncertain);
      }
    }
  }

  const organizationGoalOffice = community && plan ? officeForPlan(community, plan) : null;
  const remainingOffices = plan ? offices.filter((item) => !plan.approved_offices.includes(item)) : [];
  const voteOffices = organizationGoalOffice
    ? remainingOffices.includes(organizationGoalOffice) ? [organizationGoalOffice] : []
    : remainingOffices;
  const displayPlan = plan && selectedGoal && plan.goal_id === selectedGoal.program_id
    && plan.organization_id === selectedGoal.scope_organization_id ? plan : undefined;
  const organizationName = displayPlan ? organizationNames.get(displayPlan.organization_id) ?? "Organization" : "Organization";
  const canPropose = !!selectedGoal && !!community && (displayPlan || planMissing)
    && ["approved", "active", "paused"].includes(selectedGoal.state)
    && (community.group?.id === selectedGoal.scope_organization_id
      ? !!community.group_executive_office
      : community.cbo.id === selectedGoal.scope_organization_id && !!community.cbo_executive_office);

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">Collective goal plans</NKText>
      <CollectiveRefundQueue audience="client" format={format} />
      <NKText tone="muted">Review the exact business terms and executive-seat decisions for goals in your current membership.</NKText>
      <Button variant="secondary" disabled={loading} onPress={() => setReload((value) => value + 1)}>
        {loading ? "Loading collective goals…" : "Refresh collective goals"}
      </Button>
      {loadError ? (
        <View style={{ gap: 8 }}>
          <InlineAlert tone="danger" message="Your scoped collective goals could not be loaded." />
          <Button variant="secondary" onPress={() => setReload((value) => value + 1)}>Retry collective goals</Button>
        </View>
      ) : null}
      {!loading && !loadError && programs.length === 0 ? (
        <StateCard state="empty" title="No collective goals" message="Organization goals in your active Group or CBO membership appear here." />
      ) : null}
      {programs.map((item) => (
        <Surface key={item.program_id} style={{ gap: 6 }}>
          <NKText variant="label">{item.title}</NKText>
          <NKText>{organizationNames.get(item.scope_organization_id) ?? "Organization"} · {format(item.target_minor)}</NKText>
          <NKText variant="caption">{item.state.replaceAll("_", " ")}</NKText>
          <Button variant="secondary" onPress={() => {
            setSelectedGoalId(item.program_id);
            setReceipt(undefined);
            setReview(undefined);
            setVoteFailure(undefined);
          }}>Review business plan</Button>
          <CollectiveResidualRefund goal={item} audience="client" format={format} />
        </Surface>
      ))}

      {selectedGoal ? (
        <BottomSheet visible size="large"
          title={form === "installment" ? `Installment · ${selectedGoal.title}`
            : form === "proposal" ? `Proposal · ${selectedGoal.title}` : review ? "Review executive vote" : `Plan · ${selectedGoal.title}`}
          dismissible={!busy && !uncertain && !form} onClose={() => { if (!form) { if (review) backToPlan(); else closePlan(); } }}
          footer={form ? undefined : review ? (
            <Button loading={busy} disabled={busy || !/^\d{6}$/.test(code)} onPress={() => void castVote()}>
              {uncertain ? "Retry same vote" : `Confirm ${review.decision === "approve" ? "approval" : "decline"}`}
            </Button>
          ) : <Button variant="secondary" onPress={closePlan}>Close plan</Button>}>
          {form ? (
            <CollectivePlanProposal goal={selectedGoal}
              request={form === "installment" && displayPlan ? { type: "installment", plan: displayPlan }
                : { type: "proposal", currentRevision: displayPlan?.revision ?? 0 }}
              onClose={() => setForm(undefined)}
              onSubmitted={(result) => {
                setForm(undefined);
                if (result.type === "proposal") {
                  setSubmittedRevision(result.revision);
                  setPlanReload((value) => value + 1);
                } else setInstallmentReceipt(result.receipt);
              }} />
          ) : review ? (
            <View style={{ gap: 12 }}>
              <NKText variant="label">{review.office} · {review.decision === "approve" ? "Approve" : "Decline"}</NKText>
              <NKText>{review.decision === "approve"
                ? "Your vote approves this exact business plan revision for this executive seat."
                : "Your vote declines this business plan revision and ends its approval process."}</NKText>
              <NKText tone="muted">The API checks your current membership, office or substitute eligibility, linked identities and exact plan terms before recording a vote.</NKText>
              <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
              {uncertain ? <InlineAlert tone="warning" message="Retrying keeps the same office, decision, plan terms and request key." /> : null}
              {voteFailure ? <InlineAlert tone="danger" message={voteFailure} /> : null}
              {!uncertain ? <Button variant="secondary" disabled={busy} onPress={backToPlan}>Back to plan</Button> : null}
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {planLoading ? <NKText tone="muted">Loading the current plan…</NKText> : null}
              {submittedRevision ? <InlineAlert tone="success" message={`Plan revision ${submittedRevision} was submitted for executive review.`} /> : null}
              {installmentReceipt ? <InlineAlert tone="success"
                message={`Installment ${format(installmentReceipt.amount_minor)} · ${installmentReceipt.state.replaceAll("_", " ")}.`} /> : null}
              {planUnavailable || planMissing ? (
                <View style={{ gap: 8 }}>
                  <StateCard state="empty" title="No viewable current plan" message="This membership cannot read a current business plan for this goal." />
                  <Button variant="secondary" disabled={planLoading} onPress={() => setPlanReload((value) => value + 1)}>Retry current plan</Button>
                </View>
              ) : null}
              {canPropose ? <Button variant="secondary" onPress={() => setForm("proposal")}>
                {displayPlan ? "Propose a new revision" : "Propose business plan"}
              </Button> : null}
              {displayPlan ? (
                <>
                  <StateCard state={displayPlan.governance_state === "business_approved" ? "success"
                    : displayPlan.governance_state === "pending_governance" ? "partial_success"
                      : displayPlan.governance_state === "declined" ? "error" : "offline"}
                    title={`Plan revision ${displayPlan.revision}`}
                    message={`${displayPlan.governance_state.replaceAll("_", " ")} · ${displayPlan.approved_offices.length} of 3 executive approvals`} />
                  {receipt ? (
                    <StateCard state="success"
                      title={`Your ${receipt.office} ${receipt.decision === "approve" ? "approval" : "decline"} was recorded`}
                      message="The current plan was refreshed from the API." />
                  ) : null}
                  <Surface style={{ gap: 8 }}>
                    <NKText variant="label">Exact business terms</NKText>
                    <NKText>Purpose · {displayPlan.purpose}</NKText>
                    <NKText>Objective · {displayPlan.objective}</NKText>
                    <NKText>Goal target · {format(displayPlan.goal_target_minor)}</NKText>
                    <NKText>Approved plan budget · {format(displayPlan.budget_minor)}</NKText>
                    <NKText>Period · {dateLabel(displayPlan.starts_on)} – {dateLabel(displayPlan.ends_on)}</NKText>
                    <NKText>Beneficiary · {displayPlan.beneficiary_identity_id ? "Named member" : "Organization"}</NKText>
                    {displayPlan.evidence_refs.map((reference, index) => (
                      <PrivateFinanceEvidence key={`${displayPlan.plan_id}:${reference.reference_id}`}
                        label={`supporting image ${index + 1}`}
                        load={(signal) => services.collectiveGovernance.readPlanEvidence(
                          "client", displayPlan.goal_id, displayPlan.plan_id, reference.reference_id, signal,
                        )} />
                    ))}
                  </Surface>
                  {displayPlan.governance_state === "business_approved" && organizationGoalOffice ? (
                    <Button onPress={() => setForm("installment")}>Request an installment</Button>
                  ) : null}
                  <Surface style={{ gap: 6 }}>
                    <NKText variant="label">Executive seats</NKText>
                    {offices.map((item) => (
                      <NKText key={item}>{item} · {displayPlan.approved_offices.includes(item) ? "Approved" : "Awaiting decision"}</NKText>
                    ))}
                  </Surface>
                  {organizationGoalOffice ? (
                    <NKText tone="muted">Your current executive office is {organizationGoalOffice}. Its vote is tied to that office.</NKText>
                  ) : (
                    <NKText tone="muted">An eligible substitute may sign only for a conflicted executive seat. The API checks office eligibility and linked identities.</NKText>
                  )}
                  {displayPlan.governance_state === "pending_governance" && voteOffices.length ? (
                    <View style={{ gap: 8 }}>
                      {voteOffices.map((item) => (
                        <View key={item} style={{ gap: 6 }}>
                          <NKText variant="label">{item}</NKText>
                          <Button onPress={() => beginVote(item, "approve")}>Approve as {item}</Button>
                          <Button variant="secondary" onPress={() => beginVote(item, "decline")}>Decline as {item}</Button>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  {displayPlan.governance_state === "pending_governance" && voteOffices.length === 0 ? (
                    <NKText tone="muted">No unapproved executive seat is available to your current office.</NKText>
                  ) : null}
                  {voteFailure && !review ? <InlineAlert tone="danger" message={voteFailure} /> : null}
                </>
              ) : null}
            </View>
          )}
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
