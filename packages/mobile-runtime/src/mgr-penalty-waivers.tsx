import type { MgrPenaltyWaiverPage } from "@undugu/api";
import type { ExecutiveOffice, GroupPenaltyWaiverReview } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useState } from "react";
import { formatGrowKes } from "./grow-money";
import { ConfirmGovernance, type GovernanceReview } from "./mgr-governance";
import { PenaltyWaiverProposal } from "./mgr-penalty-waiver-proposal";
import { useMobileSession } from "./session";

const officeLabels: Record<ExecutiveOffice, string> = {
  chairperson: "Chairperson", secretary: "Secretary", treasurer: "Treasurer",
};
type WaiverItem = MgrPenaltyWaiverPage["items"][number];

export function MgrPenaltyWaivers({ groupId, executiveOffice }: { groupId: string; executiveOffice: ExecutiveOffice | null }) {
  const { services } = useMobileSession();
  const api = services.mgrGovernance;
  const [open, setOpen] = useState(false);
  const [before, setBefore] = useState<string>();
  const [page, setPage] = useState<MgrPenaltyWaiverPage>();
  const [selected, setSelected] = useState<WaiverItem>();
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setPage(undefined);
    setFailed(false);
    void api.readPenaltyWaivers(groupId, before, controller.signal).then((value) => {
      if (!controller.signal.aborted) setPage(value);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [api, before, groupId, open, retry]);

  function returnToCases() {
    setSelected(undefined);
    setBefore(undefined);
    setRetry((value) => value + 1);
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Penalty waiver cases</NKText>
      {!open ? <Button variant="secondary" onPress={() => setOpen(true)}>Open waiver cases</Button> : null}
      {open && !selected && executiveOffice ? <PenaltyWaiverProposal groupId={groupId} onProposed={returnToCases} /> : null}
      {open && !selected ? (
        <>
          {failed ? (
            <>
              <InlineAlert tone="warning" message="Waiver cases could not be loaded for this Group." />
              <Button variant="secondary" onPress={returnToCases}>Reload waiver cases</Button>
            </>
          ) : null}
          {!failed && !page ? <StateCard state="loading" title="Loading waiver cases" /> : null}
          {page?.items.length === 0 ? <StateCard state="empty" title="No waiver cases are available" /> : null}
          {page?.items.map((item) => (
            <Surface key={item.case_id} style={{ gap: 6 }}>
              <NKText>{formatGrowKes(item.amount_minor)} · {item.state} · {item.approved_offices.length} of 3 offices</NKText>
              <Button variant="secondary" onPress={() => setSelected(item)}>Review waiver {item.case_id.slice(-8)}</Button>
            </Surface>
          ))}
          {page?.next_before ? (
            <Button variant="secondary" onPress={() => setBefore(page.next_before ?? undefined)}>Older waiver cases</Button>
          ) : null}
        </>
      ) : null}
      {selected ? <WaiverDetail key={selected.case_id} groupId={groupId} item={selected} back={returnToCases} /> : null}
    </Surface>
  );
}

function WaiverDetail({ groupId, item, back }: { groupId: string; item: WaiverItem; back: () => void }) {
  const { services } = useMobileSession();
  const api = services.mgrGovernance;
  const [details, setDetails] = useState<GroupPenaltyWaiverReview>();
  const [failed, setFailed] = useState(false);
  const [review, setReview] = useState<GovernanceReview>();

  useEffect(() => {
    const controller = new AbortController();
    void api.readPenaltyWaiver(groupId, item.case_id, controller.signal).then((value) => {
      if (controller.signal.aborted) return;
      if (value.terms_digest !== item.terms_digest || value.assessment_id !== item.assessment_id ||
        value.amount_minor !== item.amount_minor) throw new Error("Waiver terms changed");
      setDetails(value);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [api, groupId, item]);

  function approve(office: ExecutiveOffice) {
    if (!details || details.state !== "pending" || !details.available_offices.includes(office)) return;
    setReview({
      title: `Confirm ${officeLabels[office]} waiver approval`,
      description: `Approve waiving the exact ${formatGrowKes(details.amount_minor)} assessed penalty under the recorded reason.`,
      submit: (key) => api.approvePenaltyWaiver(groupId, details.case_id, {
        office, terms_digest: details.terms_digest, approve: true,
      }, key),
    });
  }

  return (
    <Surface style={{ gap: 8 }}>
      {failed ? <InlineAlert tone="warning" message="The exact waiver case or current review authority could not be confirmed." /> : null}
      {!details && !failed ? <StateCard state="loading" title="Loading exact waiver case" /> : null}
      {details ? (
        <>
          <NKText>{formatGrowKes(details.amount_minor)} · {details.state} · {details.approved_offices.length} of 3 offices</NKText>
          <NKText>{details.reason}</NKText>
          {details.state === "pending" ? details.available_offices.map((office) => (
            <Button key={office} variant="secondary" onPress={() => approve(office)}>
              Review {officeLabels[office]} waiver approval
            </Button>
          )) : null}
        </>
      ) : null}
      <Button variant="secondary" onPress={back}>Back to waiver cases</Button>
      {review ? <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={back} /> : null}
    </Surface>
  );
}
