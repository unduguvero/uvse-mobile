import type { ExecutiveOffice, GroupPenaltyPolicyView, GroupPenaltyProposalView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useState } from "react";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";
import { ConfirmGovernance, type GovernanceReview } from "./mgr-governance";
import { useMobileSession } from "./session";
import { SessionTextField as TextField } from "./session-activity";

const offices: Record<ExecutiveOffice, string> = { chairperson: "Chairperson", secretary: "Secretary", treasurer: "Treasurer" };
type PrivateProposal = GroupPenaltyProposalView & { available_offices: ExecutiveOffice[] };

export function MgrPenaltyPolicy({ groupId, office }: { groupId: string; office: ExecutiveOffice | null }) {
  const { services } = useMobileSession();
  const api = services.mgrGovernance;
  const [open, setOpen] = useState(false);
  const [policy, setPolicy] = useState<GroupPenaltyPolicyView>();
  const [proposal, setProposal] = useState<PrivateProposal>();
  const [selectedId, setSelectedId] = useState<string>();
  const [amount, setAmount] = useState("");
  const [review, setReview] = useState<GovernanceReview>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    void api.readPenaltyPolicy(groupId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setPolicy(value);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [api, groupId, open, revision]);

  useEffect(() => {
    if (!selectedId) return;
    const controller = new AbortController();
    setProposal(undefined);
    setFailed(false);
    void api.readPenaltyPolicyProposal(groupId, selectedId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setProposal(value);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [api, groupId, revision, selectedId]);

  const proposedMinor = parseGrowKesMinor(amount);
  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Group rotation penalty policy</NKText>
      {!open ? <Button variant="secondary" onPress={() => setOpen(true)}>View penalty policy</Button> : null}
      {loading ? <StateCard state="loading" title="Loading current penalty policy" /> : null}
      {failed ? (
        <>
          <InlineAlert tone="warning" message="The penalty policy or proposal could not be confirmed in this Group." />
          <Button variant="secondary" onPress={() => setRevision((value) => value + 1)}>Retry policy</Button>
        </>
      ) : null}
      {policy && !loading && !failed ? (
        <>
          <NKText>Current one-time penalty · {formatGrowKes(policy.amount_minor)}</NKText>
          {office && !selectedId ? (
            <>
              <TextField label="Proposed penalty in KES" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
              <Button variant="secondary" disabled={!proposedMinor} onPress={() => {
                if (!proposedMinor) return;
                setReview({
                  title: "Propose a new Group penalty",
                  description: `Propose a one-time penalty of ${formatGrowKes(proposedMinor)}. All three offices must independently approve it.`,
                  submit: (key) => api.proposePenaltyPolicy(groupId, {
                    expected_version: policy.version, amount_minor: Number(proposedMinor),
                  }, key),
                });
              }}>Review penalty proposal</Button>
            </>
          ) : null}
          {!selectedId ? policy.pending_proposals.map((id) => (
            <Button key={id} variant="secondary" onPress={() => setSelectedId(id)}>Review penalty proposal {id.slice(-8)}</Button>
          )) : (
            <>
              {proposal ? (
                <>
                  <NKText>Proposed penalty · {formatGrowKes(proposal.amount_minor)}</NKText>
                  <NKText>{proposal.approved_offices.length} of 3 offices approved · {proposal.state}</NKText>
                  {proposal.state === "pending" ? proposal.available_offices.map((availableOffice) => (
                    <Button key={availableOffice} variant="secondary" onPress={() => setReview({
                      title: `Confirm ${offices[availableOffice]} approval`,
                      description: `Approve the exact proposed penalty of ${formatGrowKes(proposal.amount_minor)} for this Group.`,
                      submit: (key) => api.approvePenaltyPolicy(groupId, proposal.proposal_id, {
                        terms_digest: proposal.terms_digest, office: availableOffice, approve: true,
                      }, key),
                    })}>Review {offices[availableOffice]} approval</Button>
                  )) : null}
                </>
              ) : <NKText tone="muted">Loading exact proposal…</NKText>}
              <Button variant="secondary" onPress={() => { setSelectedId(undefined); setProposal(undefined); }}>Back to penalty policy</Button>
            </>
          )}
        </>
      ) : null}
      {review ? (
        <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={() => {
          setReview(undefined);
          setAmount("");
          setRevision((value) => value + 1);
        }} />
      ) : null}
    </Surface>
  );
}
