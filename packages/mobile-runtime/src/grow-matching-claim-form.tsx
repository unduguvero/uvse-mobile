import type { MatchingClaimView, MatchingMilestoneView } from "@undugu/contracts";
import { formatGrowKes } from "./grow-money";
import { PrivateEvidenceAmountForm } from "./private-evidence-amount-form";
import { useMobileSession } from "./session";

export function GrowMatchingClaimForm({
  milestone, onSubmitted,
}: {
  milestone: MatchingMilestoneView;
  onSubmitted: (claim: MatchingClaimView) => void;
}) {
  const { services } = useMobileSession();
  return (
    <PrivateEvidenceAmountForm
      title="Expense claim"
      amountLabel="Total expense in KES"
      reviewLabel="Review expense claim"
      submitLabel="Submit expense claim"
      retryLabel="Retry this claim"
      reviewText={(minor) => `Submit ${formatGrowKes(minor)} in expenses and the attached image for CBO verification.`}
      retryMessage="Submission could not be confirmed. Retry the same claim or check your claim history."
      upload={(image, _minor, signal) => services.growMatching.uploadClientClaimEvidence(
        milestone.program_id, milestone.milestone_id, image, signal,
      )}
      submitRequest={async (minor, evidence, key, signal) => {
        const claim = await services.growMatching.submitClientClaim(milestone.program_id, milestone.milestone_id, {
          terms_sha256: milestone.terms_sha256, expense_minor: Number(minor), ...evidence,
        }, key, signal);
        if (!signal.aborted) onSubmitted(claim);
      }}
    />
  );
}
