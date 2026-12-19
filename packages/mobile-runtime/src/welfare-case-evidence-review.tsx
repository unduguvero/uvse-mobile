import type { WelfareUseDecisionRequest, WelfareUseView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { PrivateFinanceEvidence } from "./private-finance-evidence";
import { useMobileSession } from "./session";

export function WelfareCaseEvidenceReview({
  groupId, details, side, onRecorded,
}: {
  groupId: string;
  details: WelfareUseView;
  side: "cbo" | "branch";
  onRecorded: (result: WelfareUseView) => void;
}) {
  const { services } = useMobileSession();
  const [viewed, setViewed] = useState(false);
  const [decision, setDecision] = useState<WelfareUseDecisionRequest["decision"]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        setViewed(false);
        setDecision(undefined);
      }
    });
    return () => {
      subscription.remove();
      request.current?.abort();
    };
  }, []);

  async function record() {
    if (!decision || (decision === "approved" && !viewed) || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      const result = await services.welfareDiscovery.decideAdminCase(
        groupId, details.proposal_id, details.case_id,
        { case_sha256: details.case_sha256, decision }, controller.signal,
      );
      if (controller.signal.aborted) return;
      const recorded = side === "cbo" ? result.cbo_decision : result.branch_decision;
      if (recorded !== decision || result.beneficiary_id !== details.beneficiary_id || result.amount_minor !== details.amount_minor) {
        throw new Error("Welfare decision changed");
      }
      onRecorded(result);
    } catch {
      if (!controller.signal.aborted) {
        setViewed(false);
        setDecision(undefined);
        setError("The review could not be confirmed. Reopen the evidence or check the case status before trying again.");
      }
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText>Verified beneficiary reference · {details.beneficiary_id.slice(-8)}</NKText>
      <PrivateFinanceEvidence label="welfare case evidence" onViewed={() => setViewed(true)}
        load={(signal) => services.welfareDiscovery.readAdminCaseEvidence(groupId, details.proposal_id, details.case_id, signal)} />
      {!decision ? (
        <>
          <Button variant="secondary" disabled={!viewed} onPress={() => setDecision("approved")}>Review approval</Button>
          <Button variant="secondary" onPress={() => setDecision("declined")}>Review decline</Button>
        </>
      ) : null}
      {decision ? (
        <>
          <NKText>{decision === "approved" ? "Approve" : "Decline"} this exact amount for the verified beneficiary.</NKText>
          <Button loading={busy} disabled={busy || (decision === "approved" && !viewed)} onPress={() => void record()}>
            {decision === "approved" ? "Confirm welfare approval" : "Confirm welfare decline"}
          </Button>
          <Button variant="secondary" disabled={busy} onPress={() => setDecision(undefined)}>Back to review</Button>
        </>
      ) : null}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
    </Surface>
  );
}
