import type { MgrPenaltyWaiverAssessments } from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useState } from "react";
import { formatGrowKes } from "./grow-money";
import { ConfirmGovernance, type GovernanceReview } from "./mgr-governance";
import { useMobileSession } from "./session";
import { SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

type Assessment = MgrPenaltyWaiverAssessments["items"][number];

export function PenaltyWaiverProposal({ groupId, onProposed }: { groupId: string; onProposed: () => void }) {
  const [opened, setOpened] = useState(false);
  return opened ? (
    <WaiverProposalForm groupId={groupId} close={() => setOpened(false)}
      saved={() => { setOpened(false); onProposed(); }} />
  ) : <Button variant="secondary" onPress={() => setOpened(true)}>Propose a penalty waiver</Button>;
}

function WaiverProposalForm({ groupId, close, saved }: { groupId: string; close: () => void; saved: () => void }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const api = services.mgrGovernance;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [before, setBefore] = useState<string>();
  const [page, setPage] = useState<MgrPenaltyWaiverAssessments>();
  const [assessment, setAssessment] = useState<Assessment>();
  const [reason, setReason] = useState("");
  const [review, setReview] = useState<GovernanceReview>();

  useEffect(() => {
    if (!verified) return;
    const controller = new AbortController();
    setPage(undefined);
    void api.readPenaltyWaiverAssessments(groupId, before, controller.signal).then((value) => {
      if (!controller.signal.aborted) setPage(value);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setFailure("Eligible assessments could not be confirmed for this Group. Verify again to retry.");
        setBefore(undefined);
        setVerified(false);
      }
    });
    return () => controller.abort();
  }, [api, before, groupId, verified]);

  async function verify() {
    if (busy || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setFailure(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) throw new Error("Proof unavailable");
      setVerified(true);
    } catch {
      setFailure("Authenticator verification could not be completed.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  function reviewProposal() {
    const text = reason.trim();
    if (!assessment || !text) return;
    const amount = Number(assessment.amount_minor);
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 9_000_000_000_000_000) return;
    setReview({
      title: "Confirm waiver proposal",
      description: `Propose waiving the exact ${formatGrowKes(assessment.amount_minor)} unpaid penalty. All three offices must independently approve.`,
      submit: (key) => api.proposePenaltyWaiver(groupId, {
        assessment_id: assessment.assessment_id, expected_amount_minor: amount, reason: text,
      }, key),
    });
  }

  return (
    <Surface style={{ gap: 8 }}>
      {failure ? <InlineAlert tone="warning" message={failure} /> : null}
      {!verified ? (
        <>
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button disabled={busy || code.length !== 6} loading={busy} onPress={() => void verify()}>Verify and load unpaid penalties</Button>
        </>
      ) : null}
      {verified && !assessment ? (
        <>
          {!page ? <StateCard state="loading" title="Loading eligible penalties" /> : null}
          {page?.items.length === 0 ? <StateCard state="empty" title="No unpaid penalties are eligible for a waiver proposal" /> : null}
          {page?.items.map((item) => (
            <Button variant="secondary" key={item.assessment_id} onPress={() => setAssessment(item)}>
              {formatGrowKes(item.amount_minor)} · {item.assessed_at.slice(0, 10)} · {item.assessment_id.slice(-8)}
            </Button>
          ))}
          {page?.next_before ? (
            <Button variant="secondary" onPress={() => setBefore(page.next_before ?? undefined)}>Older unpaid penalties</Button>
          ) : null}
        </>
      ) : null}
      {verified && assessment ? (
        <>
          <NKText>Assessed penalty · {formatGrowKes(assessment.amount_minor)}</NKText>
          <TextField label="Reason for waiver" value={reason} onChangeText={setReason} maxLength={300} />
          <Button variant="secondary" disabled={!reason.trim()} onPress={reviewProposal}>Review waiver proposal</Button>
          <Button variant="secondary" onPress={() => { setAssessment(undefined); setReason(""); }}>Choose another penalty</Button>
        </>
      ) : null}
      <Button variant="secondary" onPress={close}>Back to waiver cases</Button>
      {review ? <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={saved} /> : null}
    </Surface>
  );
}
