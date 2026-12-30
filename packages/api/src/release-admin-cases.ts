import type { OpenApiOperations } from "@undugu/contracts";
import type { RequestCredential, createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;
type TransferPage = OpenApiOperations["/api/v1/admin/community/membership-transfers"]["get"]["responses"]["200"];
type TransferView = OpenApiOperations["/api/v1/admin/community/membership-transfers/{transfer_id}"]["get"]["responses"]["200"];
type TransferReview = OpenApiOperations["/api/v1/admin/community/membership-transfers/{transfer_id}/review"]["post"]["requestBody"];
type ExitPage = OpenApiOperations["/api/v1/admin/finance/branches/{branch_id}/exit-requests"]["get"]["responses"]["200"];
type ExitStatus = OpenApiOperations["/api/v1/admin/finance/branches/{branch_id}/exit-requests/{case_id}"]["get"]["responses"]["200"];
type ExitReview = OpenApiOperations["/api/v1/admin/finance/branches/{branch_id}/exit-requests/{case_id}/reviews"]["post"]["requestBody"];
type ExitReviewReceipt = OpenApiOperations["/api/v1/admin/finance/branches/{branch_id}/exit-requests/{case_id}/reviews"]["post"]["responses"]["200"];
type SuccessionHistory = OpenApiOperations["/api/v1/admin/finance/succession/branches/{branch_id}/claims"]["get"]["responses"]["200"];
type SuccessionClaim = OpenApiOperations["/api/v1/admin/finance/succession/branches/{branch_id}/claims/{claim_id}"]["get"]["responses"]["200"];
type BranchEvidenceReview = OpenApiOperations["/api/v1/admin/finance/succession/branches/{branch_id}/claims/{claim_id}/branch-verification"]["post"]["requestBody"];
type FoundationEvidenceReview = OpenApiOperations["/api/v1/admin/finance/succession/branches/{branch_id}/claims/{claim_id}/foundation-review"]["post"]["requestBody"];
type TransferDisputeReview = OpenApiOperations["/api/v1/admin/finance/transfer-disputes/{dispute_id}/review"]["get"]["responses"]["200"];
type TransferDisputeReviewDecision = OpenApiOperations["/api/v1/admin/finance/transfer-disputes/{dispute_id}/review"]["post"]["requestBody"];
type DisputeCompensationRequest = OpenApiOperations["/api/v1/admin/finance/transfer-disputes/{dispute_id}/settlement"]["post"]["requestBody"];
type DisputeCompensationReceipt = OpenApiOperations["/api/v1/admin/finance/transfer-disputes/{dispute_id}/settlement"]["post"]["responses"]["200"];

export type AdminTransferDisputePage = OpenApiOperations["/api/v1/admin/finance/transfer-disputes"]["get"]["responses"]["200"];
export type AdminTransferDisputeSummary = AdminTransferDisputePage["items"][number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DIGEST = /^[0-9a-f]{64}$/;

function assertUuid(value: string, label: string) {
  if (!UUID.test(value)) throw new Error(`Invalid ${label}.`);
}

function assertPage(after: string | undefined, limit: number) {
  if (after !== undefined) assertUuid(after, "release case page cursor");
  if (!Number.isInteger(limit) || limit < 1 || limit > 50)
    throw new Error("Invalid release case page size.");
}

function assertDigest(value: string) {
  if (!DIGEST.test(value)) throw new Error("Invalid release case terms fingerprint.");
}

function assertIdempotencyKey(value: string, minimum: number, maximum: number) {
  if (value.length < minimum || value.length > maximum)
    throw new Error("Invalid release case idempotency key.");
}

function assertPositiveAmount(value: string) {
  if (!/^[1-9][0-9]{0,18}$/.test(value))
    throw new Error("Invalid transfer dispute compensation amount.");
}

/** Protected Admin transport for reviewable membership, exit, and succession cases. */
export function createReleaseAdminCasesApi(
  protectedClient: ApiClient,
  bindProtectedClient: (credential: RequestCredential) => ApiClient = () => protectedClient,
) {
  function clientForCredential(credential?: RequestCredential) {
    if (!credential) return protectedClient;
    credential.assertCurrent();
    return bindProtectedClient(credential);
  }
  return {
    listTransferDisputes(cursor?: string, limit = 20) {
      assertPage(cursor, limit);
      return protectedClient.request<AdminTransferDisputePage>(
        "/api/v1/admin/finance/transfer-disputes",
        { query: { ...(cursor ? { cursor } : {}), limit }, cache: "no-store" },
      );
    },
    readTransferDisputeReview(disputeId: string) {
      assertUuid(disputeId, "transfer dispute identifier");
      return protectedClient.request<TransferDisputeReview>(
        `/api/v1/admin/finance/transfer-disputes/${disputeId}/review`,
        { cache: "no-store" },
      );
    },
    reviewTransferDispute(disputeId: string, body: TransferDisputeReviewDecision) {
      assertUuid(disputeId, "transfer dispute identifier");
      assertDigest(body.provenance_sha256);
      assertPositiveAmount(body.amount_minor);
      if (body.decision !== "approved" && body.decision !== "declined")
        throw new Error("Invalid transfer dispute review decision.");
      return protectedClient.request<TransferDisputeReview>(
        `/api/v1/admin/finance/transfer-disputes/${disputeId}/review`,
        { method: "POST", body, cache: "no-store" },
      );
    },
    compensateTransferDispute(disputeId: string, body: DisputeCompensationRequest) {
      assertUuid(disputeId, "transfer dispute identifier");
      assertDigest(body.terms_sha256);
      return protectedClient.request<DisputeCompensationReceipt>(
        `/api/v1/admin/finance/transfer-disputes/${disputeId}/settlement`,
        { method: "POST", body, cache: "no-store" },
      );
    },
    listMembershipTransfers(after?: string, limit = 20) {
      assertPage(after, limit);
      return protectedClient.request<TransferPage>(
        "/api/v1/admin/community/membership-transfers",
        { query: { ...(after ? { after } : {}), limit }, cache: "no-store" },
      );
    },
    readMembershipTransfer(transferId: string) {
      assertUuid(transferId, "membership transfer identifier");
      return protectedClient.request<TransferView>(
        `/api/v1/admin/community/membership-transfers/${transferId}`,
        { cache: "no-store" },
      );
    },
    reviewMembershipTransfer(transferId: string, body: TransferReview) {
      assertUuid(transferId, "membership transfer identifier");
      assertDigest(body.terms_sha256);
      if (body.decision !== "approved" && body.decision !== "rejected")
        throw new Error("Invalid membership transfer decision.");
      return protectedClient.request<TransferView>(
        `/api/v1/admin/community/membership-transfers/${transferId}/review`,
        { method: "POST", body, cache: "no-store" },
      );
    },
    listBranchExitCases(branchId: string, after?: string, limit = 20, credential?: RequestCredential) {
      assertUuid(branchId, "Branch identifier");
      assertPage(after, limit);
      return clientForCredential(credential).request<ExitPage>(
        `/api/v1/admin/finance/branches/${branchId}/exit-requests`,
        { query: { ...(after ? { after } : {}), limit }, cache: "no-store" },
      );
    },
    readBranchExitCase(branchId: string, caseId: string, credential?: RequestCredential) {
      assertUuid(branchId, "Branch identifier");
      assertUuid(caseId, "member exit case identifier");
      return clientForCredential(credential).request<ExitStatus>(
        `/api/v1/admin/finance/branches/${branchId}/exit-requests/${caseId}`,
        { cache: "no-store" },
      );
    },
    reviewMemberExit(
      branchId: string,
      caseId: string,
      body: ExitReview,
      idempotencyKey: string,
      credential?: RequestCredential,
    ) {
      assertUuid(branchId, "Branch identifier");
      assertUuid(caseId, "member exit case identifier");
      if (!Number.isInteger(body.expected_review_number) || body.expected_review_number < 1)
        throw new Error("Invalid member exit review number.");
      assertDigest(body.expected_checklist_sha256);
      assertIdempotencyKey(idempotencyKey, 16, 128);
      return clientForCredential(credential).request<ExitReviewReceipt>(
        `/api/v1/admin/finance/branches/${branchId}/exit-requests/${caseId}/reviews`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    listSuccessionClaims(branchId: string, after?: string, limit = 25) {
      assertUuid(branchId, "Branch identifier");
      assertPage(after, limit);
      return protectedClient.request<SuccessionHistory>(
        `/api/v1/admin/finance/succession/branches/${branchId}/claims`,
        { query: { ...(after ? { after } : {}), limit }, cache: "no-store" },
      );
    },
    readSuccessionClaim(branchId: string, claimId: string) {
      assertUuid(branchId, "Branch identifier");
      assertUuid(claimId, "succession claim identifier");
      return protectedClient.request<SuccessionClaim>(
        `/api/v1/admin/finance/succession/branches/${branchId}/claims/${claimId}`,
        { cache: "no-store" },
      );
    },
    verifySuccessionEvidence(
      branchId: string,
      claimId: string,
      body: BranchEvidenceReview,
      idempotencyKey: string,
    ) {
      assertUuid(branchId, "Branch identifier");
      assertUuid(claimId, "succession claim identifier");
      assertDigest(body.terms_sha256);
      if (body.outcome !== "verified" && body.outcome !== "unable_to_verify")
        throw new Error("Invalid Branch evidence outcome.");
      assertIdempotencyKey(idempotencyKey, 8, 256);
      return protectedClient.request<SuccessionClaim>(
        `/api/v1/admin/finance/succession/branches/${branchId}/claims/${claimId}/branch-verification`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    reviewSuccessionEvidence(
      branchId: string,
      claimId: string,
      body: FoundationEvidenceReview,
      idempotencyKey: string,
    ) {
      assertUuid(branchId, "Branch identifier");
      assertUuid(claimId, "succession claim identifier");
      assertDigest(body.terms_sha256);
      if (
        body.outcome !== "evidence_reviewed" &&
        body.outcome !== "insufficient_evidence" &&
        body.outcome !== "needs_legal_review"
      ) throw new Error("Invalid Foundation evidence outcome.");
      assertIdempotencyKey(idempotencyKey, 8, 256);
      return protectedClient.request<SuccessionClaim>(
        `/api/v1/admin/finance/succession/branches/${branchId}/claims/${claimId}/foundation-review`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
  };
}
