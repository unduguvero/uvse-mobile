import type { CollectiveResidualView } from "@undugu/api";
import type { ExecutiveOffice, ProgramView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useState } from "react";
import { ConfirmGovernance, type GovernanceReview } from "./mgr-governance";
import { useMobileSession } from "./session";
import { SessionTOTPInput as TOTPInput } from "./session-activity";

type GoalWithResidual = Pick<ProgramView, "program_type" | "program_id" | "residual_closeout_id">;
const officeLabel: Record<ExecutiveOffice, string> = {
  chairperson: "Chairperson", secretary: "Secretary", treasurer: "Treasurer",
};
export const collectiveRefundStates: Record<CollectiveResidualView["state"], string> = {
  awaiting_proposal: "Awaiting proposal",
  pending_office_approval: "Awaiting executive approval",
  ready_for_settlement: "Awaiting independent financial approval",
  posted: "Refunds posted",
};

export function CollectiveResidualRefund({ goal, audience, format }: {
  goal: GoalWithResidual;
  audience: "client" | "admin";
  format: (minor: string) => string;
}) {
  if (goal.program_type !== "organization_goal" || !goal.residual_closeout_id) return null;
  return <ResidualRefundCase key={goal.residual_closeout_id} audience={audience}
    goalId={goal.program_id} closeoutId={goal.residual_closeout_id} format={format} />;
}

export function ResidualRefundCase({ goalId, closeoutId, audience, format, startVerified = false }: {
  goalId: string;
  closeoutId: string;
  audience: "client" | "admin";
  format: (minor: string) => string;
  startVerified?: boolean;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const api = services.collectiveGovernance;
  const [opened, setOpened] = useState(startVerified);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(startVerified);
  const [details, setDetails] = useState<CollectiveResidualView>();
  const [error, setError] = useState<string>();
  const [review, setReview] = useState<GovernanceReview>();

  useEffect(() => {
    if (!verified) return;
    const controller = new AbortController();
    void api.readResidual(audience, goalId, closeoutId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setDetails(value);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setError("The exact refund case could not be confirmed in your current organization.");
        setVerified(false);
      }
    });
    return () => controller.abort();
  }, [api, audience, closeoutId, goalId, verified]);

  async function verify() {
    if (verifying || !/^\d{6}$/.test(code)) return;
    setVerifying(true);
    setError(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) throw new Error("Authenticator failed");
      setVerified(true);
    } catch {
      setError("Authenticator verification could not be completed.");
    } finally {
      setCode("");
      setVerifying(false);
    }
  }

  function reviewAction(action: "propose" | "vote" | "settle", office?: ExecutiveOffice) {
    if (!details) return;
    const digest = details.terms_digest;
    const label = `${format(details.amount_minor)} in proportion to eligible contributions from ${details.payer_count} original payers, with each share rounded to whole cents.`;
    const plan = action === "propose" && audience === "client" && details.can_propose
      ? { title: "Propose the collective goal refund", description: `Propose returning ${label}`,
        submit: (key: string) => api.proposeResidual(goalId, closeoutId, details, key) }
      : action === "vote" && audience === "client" && office && digest && details.available_offices.includes(office)
        ? { title: `Confirm ${officeLabel[office]} approval`, description: `Approve the exact return of ${label}`,
          submit: (key: string) => api.voteResidual(goalId, closeoutId, digest, office, key) }
        : action === "settle" && audience === "admin" && digest && details.can_settle
          ? { title: "Approve and post the collective goal refund", description: `Return ${label}`,
            submit: (key: string) => api.settleResidual(goalId, closeoutId, details, key) }
          : undefined;
    if (plan) setReview({
      ...plan,
      submit: async (key) => { setDetails(await plan.submit(key)); },
    });
  }

  return (
    <Surface style={{ gap: 8 }}>
      {!opened ? <Button variant="secondary" onPress={() => setOpened(true)}>Review remaining goal funds</Button> : null}
      {opened && !verified ? (
        <>
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={verifying} />
          <Button disabled={code.length !== 6 || verifying} loading={verifying} onPress={() => void verify()}>Verify and load refund case</Button>
        </>
      ) : null}
      {opened && verified && !details ? <StateCard state="loading" title="Loading exact goal refund case" /> : null}
      {error ? <InlineAlert tone="warning" message={error} /> : null}
      {details ? (
        <>
          <NKText variant="label">{collectiveRefundStates[details.state]}</NKText>
          <NKText>{format(details.amount_minor)} · {details.state === "posted"
            ? `${details.refund_count} original paying wallets`
            : `${details.payer_count} original contributors`}</NKText>
          <NKText>{details.approved_offices.length} of 3 executive offices approved</NKText>
          {audience === "client" && details.can_propose ? (
            <Button variant="secondary" onPress={() => reviewAction("propose")}>Review proportional refund proposal</Button>
          ) : null}
          {audience === "client" && details.terms_digest ? details.available_offices.map((office) => (
            <Button key={office} variant="secondary" onPress={() => reviewAction("vote", office)}>
              Review {officeLabel[office]} refund approval
            </Button>
          )) : null}
          {audience === "admin" && details.can_settle && details.state === "ready_for_settlement" ? (
            <Button variant="secondary" onPress={() => reviewAction("settle")}>Review proportional refunds</Button>
          ) : null}
        </>
      ) : null}
      {review ? <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={() => setReview(undefined)} /> : null}
    </Surface>
  );
}
