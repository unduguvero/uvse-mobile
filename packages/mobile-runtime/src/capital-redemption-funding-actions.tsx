import type { CapitalRedemptionFunding } from "@undugu/api";
import type { RedemptionQuoteView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useState } from "react";
import { parseGrowKesMinor } from "./grow-money";
import { ConfirmGovernance, type GovernanceReview } from "./mgr-governance";
import { CapitalEvidencePicker, CapitalEvidenceReview, type CapitalEvidenceRef, type CapitalPdfRenderer } from "./private-capital-evidence";
import { useMobileSession } from "./session";
import { SessionTextField as TextField } from "./session-activity";

type Props = {
  branchId: string;
  quote: RedemptionQuoteView;
  format: (minor: string) => string;
  onChanged: (value: CapitalRedemptionFunding) => void;
};

export function CapitalRedemptionFundingRequest({ branchId, quote, format, onChanged }: Props) {
  const { services } = useMobileSession();
  const [evidence, setEvidence] = useState<CapitalEvidenceRef>();
  const [reserve, setReserve] = useState("");
  const [review, setReview] = useState<GovernanceReview>();
  const floor = /^0+(?:\.0{1,2})?$/.test(reserve.trim()) ? "0" : parseGrowKesMinor(reserve);
  const scope = {
    branchId, issuerTermsId: quote.issuer_terms_id, caseId: quote.quote_id, purpose: "redemption_funding" as const,
  };

  function prepare() {
    if (!evidence || floor === null) return;
    setReview({
      title: "Prepare the issuer redemption reserve",
      description: `Hold ${format(quote.net_minor)} for independent approval and keep ${format(floor)} in the issuer’s general wallet as the reserve floor.`,
      submit: async (key) => {
        const result = await services.releaseAdminCapital.requestRedemptionFunding(branchId, quote.quote_id, quote.net_minor, {
          quote_sha256: quote.quote_sha256, reserve_floor_minor: floor,
          funding_evidence_id: evidence.id, funding_evidence_sha256: evidence.digest,
        }, key);
        onChanged(result);
      },
    });
  }

  return (
    <Surface style={{ gap: 8 }}>
      <CapitalEvidencePicker scope={scope} label="issuer funding evidence" selected={evidence} onSelected={setEvidence} />
      <TextField label="Issuer reserve floor in KES" value={reserve} onChangeText={setReserve} keyboardType="decimal-pad" />
      <Button variant="secondary" disabled={!evidence || floor === null} onPress={prepare}>Review reserve request</Button>
      {review ? <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={() => setReview(undefined)} /> : null}
    </Surface>
  );
}

export function CapitalRedemptionFundingReview({ branchId, quote, format, onChanged, funding, side, renderPdfPage }: Props & {
  funding: CapitalRedemptionFunding;
  side: "branch" | "foundation";
  renderPdfPage?: CapitalPdfRenderer;
}) {
  const { services } = useMobileSession();
  const [viewed, setViewed] = useState(false);
  const [review, setReview] = useState<GovernanceReview>();
  const scope = {
    branchId, issuerTermsId: quote.issuer_terms_id, caseId: quote.quote_id, purpose: "redemption_funding" as const,
  };

  function decide(decision: "approved" | "rejected") {
    if (decision === "approved" && !viewed) return;
    setReview({
      title: decision === "approved" ? "Approve exact redemption funding" : "Reject exact redemption funding",
      description: decision === "approved"
        ? `Confirm the reviewed ${format(funding.amount_minor)} funding and ${format(funding.reserve_floor_minor)} reserve floor satisfy issuer obligations.`
        : `Reject the exact ${format(funding.amount_minor)} reserve request.`,
      submit: async (key) => {
        const result = await services.releaseAdminCapital.reviewRedemptionFunding(branchId, quote.quote_id, side, funding.amount_minor, {
          request_sha256: funding.request_sha256, decision,
          confirm_reserves_and_obligations: decision === "approved",
        }, key);
        setViewed(false);
        onChanged(result);
      },
    });
  }

  return (
    <Surface style={{ gap: 8 }}>
      <CapitalEvidenceReview scope={scope} label="issuer funding evidence"
        renderPdfPage={renderPdfPage} onViewed={() => setViewed(true)} />
      <Button variant="secondary" disabled={!viewed} onPress={() => decide("approved")}>Review funding approval</Button>
      <Button variant="secondary" onPress={() => decide("rejected")}>Review funding rejection</Button>
      {review ? <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={() => setReview(undefined)} /> : null}
    </Surface>
  );
}
