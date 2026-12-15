import type { OpenApiOperations } from "@undugu/contracts";
import type { createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;
type TransferPage = OpenApiOperations["/api/v1/client/community/membership-transfers"]["get"]["responses"]["200"];
type TransferView = OpenApiOperations["/api/v1/client/community/membership-transfers"]["get"]["responses"]["200"]["items"][number];
type TransferCancel = OpenApiOperations["/api/v1/client/community/membership-transfers/{transfer_id}/cancel"]["post"]["requestBody"];
type ExitInventory = OpenApiOperations["/api/v1/client/finance/exit-inventory"]["get"]["responses"]["200"];
type ExitPage = OpenApiOperations["/api/v1/client/finance/exit-requests"]["get"]["responses"]["200"];
type OwnerExitStatus = OpenApiOperations["/api/v1/client/finance/exit-requests/{case_id}"]["get"]["responses"]["200"];
type ExitWithdrawal = OpenApiOperations["/api/v1/client/finance/exit-requests/{case_id}/withdraw"]["post"]["requestBody"];
type ExitReviewReceipt = OpenApiOperations["/api/v1/client/finance/exit-requests/{case_id}/withdraw"]["post"]["responses"]["200"];
type TransferDisputeRequest = OpenApiOperations["/api/v1/client/finance/requests/{transfer_id}/disputes"]["post"]["requestBody"];
type TransferDispute = OpenApiOperations["/api/v1/client/finance/transfer-disputes/{dispute_id}"]["get"]["responses"]["200"];
type TransferDisputeReview = OpenApiOperations["/api/v1/client/finance/transfer-disputes/{dispute_id}/review"]["get"]["responses"]["200"];
type TransferDisputeCompensation = OpenApiOperations["/api/v1/client/finance/transfer-disputes/{dispute_id}/settlement"]["get"]["responses"]["200"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DIGEST = /^[0-9a-f]{64}$/;
const DISPUTE_REASONS = ["incorrect_recipient", "incorrect_amount", "duplicate_transfer", "other"] as const;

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

function assertIdempotencyKey(value: string) {
  if (value.length < 16 || value.length > 128)
    throw new Error("Invalid release case idempotency key.");
}

/** Protected Client transport for owner-scoped membership, exit, and transfer dispute cases. */
export function createReleaseClientCasesApi(protectedClient: ApiClient) {
  return {
    listMembershipTransfers(after?: string, limit = 20) {
      assertPage(after, limit);
      return protectedClient.request<TransferPage>(
        "/api/v1/client/community/membership-transfers",
        { query: { ...(after ? { after } : {}), limit }, cache: "no-store" },
      );
    },
    cancelMembershipTransfer(transferId: string, body: TransferCancel) {
      assertUuid(transferId, "membership transfer identifier");
      assertDigest(body.terms_sha256);
      return protectedClient.request<TransferView>(
        `/api/v1/client/community/membership-transfers/${transferId}/cancel`,
        { method: "POST", body, cache: "no-store" },
      );
    },
    readExitInventory() {
      return protectedClient.request<ExitInventory>(
        "/api/v1/client/finance/exit-inventory",
        { cache: "no-store" },
      );
    },
    listOwnExitCases(after?: string, limit = 20) {
      assertPage(after, limit);
      return protectedClient.request<ExitPage>(
        "/api/v1/client/finance/exit-requests",
        { query: { ...(after ? { after } : {}), limit }, cache: "no-store" },
      );
    },
    readOwnExitCase(caseId: string) {
      assertUuid(caseId, "member exit case identifier");
      return protectedClient.request<OwnerExitStatus>(
        `/api/v1/client/finance/exit-requests/${caseId}`,
        { cache: "no-store" },
      );
    },
    withdrawMemberExit(caseId: string, body: ExitWithdrawal, idempotencyKey: string) {
      assertUuid(caseId, "member exit case identifier");
      if (!Number.isInteger(body.expected_review_number) || body.expected_review_number < 1)
        throw new Error("Invalid member exit review number.");
      assertIdempotencyKey(idempotencyKey);
      return protectedClient.request<ExitReviewReceipt>(
        `/api/v1/client/finance/exit-requests/${caseId}/withdraw`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    /** The API route is body-idempotent but has no Idempotency-Key header. */
    openTransferDispute(transferId: string, body: TransferDisputeRequest) {
      assertUuid(transferId, "posted transfer request identifier");
      assertUuid(body.destination_wallet_id, "transfer destination");
      if (!DISPUTE_REASONS.includes(body.reason)) throw new Error("Invalid transfer dispute reason.");
      const hasEvidenceId = body.evidence_id !== undefined && body.evidence_id !== null;
      const hasEvidenceDigest = body.evidence_sha256 !== undefined && body.evidence_sha256 !== null;
      if (hasEvidenceId !== hasEvidenceDigest)
        throw new Error("A transfer dispute evidence file and fingerprint must be supplied together.");
      if (hasEvidenceId && body.evidence_id) assertUuid(body.evidence_id, "private evidence reference");
      if (hasEvidenceDigest && body.evidence_sha256 && !DIGEST.test(body.evidence_sha256))
        throw new Error("Invalid private evidence fingerprint.");
      return protectedClient.request<TransferDispute>(
        `/api/v1/client/finance/requests/${transferId}/disputes`,
        { method: "POST", body, cache: "no-store" },
      );
    },
    readTransferDispute(disputeId: string) {
      assertUuid(disputeId, "transfer dispute identifier");
      return protectedClient.request<TransferDispute>(
        `/api/v1/client/finance/transfer-disputes/${disputeId}`,
        { cache: "no-store" },
      );
    },
    readTransferDisputeReview(disputeId: string) {
      assertUuid(disputeId, "transfer dispute identifier");
      return protectedClient.request<TransferDisputeReview>(
        `/api/v1/client/finance/transfer-disputes/${disputeId}/review`,
        { cache: "no-store" },
      );
    },
    readTransferDisputeCompensation(disputeId: string) {
      assertUuid(disputeId, "transfer dispute identifier");
      return protectedClient.request<TransferDisputeCompensation>(
        `/api/v1/client/finance/transfer-disputes/${disputeId}/settlement`,
        { cache: "no-store" },
      );
    },
  };
}
