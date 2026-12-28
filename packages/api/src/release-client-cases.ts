import type { OpenApiOperations } from "@undugu/contracts";
import type { RequestCredential, createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;
type TransferPage = OpenApiOperations["/api/v1/client/community/membership-transfers"]["get"]["responses"]["200"];
type TransferView = OpenApiOperations["/api/v1/client/community/membership-transfers"]["get"]["responses"]["200"]["items"][number];
type TransferCancel = OpenApiOperations["/api/v1/client/community/membership-transfers/{transfer_id}/cancel"]["post"]["requestBody"];
type ExitInventory = OpenApiOperations["/api/v1/client/finance/exit-inventory"]["get"]["responses"]["200"];
type ExitPage = OpenApiOperations["/api/v1/client/finance/exit-requests"]["get"]["responses"]["200"];
type OwnerExitStatus = OpenApiOperations["/api/v1/client/finance/exit-requests/{case_id}"]["get"]["responses"]["200"];
type ExitWithdrawal = OpenApiOperations["/api/v1/client/finance/exit-requests/{case_id}/withdraw"]["post"]["requestBody"];
type ExitReviewReceipt = OpenApiOperations["/api/v1/client/finance/exit-requests/{case_id}/withdraw"]["post"]["responses"]["200"];
type ExitCompletion = OpenApiOperations["/api/v1/client/finance/exit-requests/{case_id}/complete"]["post"]["requestBody"];
type ExitCompletionReceipt = OpenApiOperations["/api/v1/client/finance/exit-requests/{case_id}/complete"]["post"]["responses"]["200"];
type TransferDisputeRequest = OpenApiOperations["/api/v1/client/finance/requests/{transfer_id}/disputes"]["post"]["requestBody"];
type TransferDispute = OpenApiOperations["/api/v1/client/finance/transfer-disputes/{dispute_id}"]["get"]["responses"]["200"];
type TransferDisputeReview = OpenApiOperations["/api/v1/client/finance/transfer-disputes/{dispute_id}/review"]["get"]["responses"]["200"];
type TransferDisputeCompensation = OpenApiOperations["/api/v1/client/finance/transfer-disputes/{dispute_id}/settlement"]["get"]["responses"]["200"];
type MemberExitRequest = OpenApiOperations["/api/v1/client/finance/exit-requests"]["post"]["requestBody"];
type MemberExitReceipt = OpenApiOperations["/api/v1/client/finance/exit-requests"]["post"]["responses"]["201"];
type RecipientConsentDecision = OpenApiOperations["/api/v1/client/finance/transfer-disputes/{dispute_id}/recipient-consent"]["post"]["requestBody"];
type RecipientAuthorizationTerms = OpenApiOperations["/api/v1/client/finance/transfer-disputes/{dispute_id}/recipient-consent/revoke"]["post"]["requestBody"];

export type MembershipActionContext = OpenApiOperations["/api/v1/client/community/membership-context"]["get"]["responses"]["200"];
export type MembershipDestination = MembershipActionContext["destinations"][number];
export type MembershipTransferRequest = OpenApiOperations["/api/v1/client/community/membership-transfers"]["post"]["requestBody"];
export type ParticipantTransferDisputePage = OpenApiOperations["/api/v1/client/finance/transfer-disputes"]["get"]["responses"]["200"];
export type ParticipantTransferDisputeSummary = ParticipantTransferDisputePage["items"][number];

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

function assertPositiveInteger(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`Invalid ${label}.`);
}

function assertRecipientTerms(body: RecipientAuthorizationTerms) {
  assertDigest(body.terms_sha256);
  if (!/^[1-9][0-9]{0,18}$/.test(body.amount_minor))
    throw new Error("Invalid transfer dispute compensation amount.");
  if (!/(?:Z|[+-]\d{2}:\d{2})$/i.test(body.expires_at) || !Number.isFinite(Date.parse(body.expires_at)))
    throw new Error("Invalid transfer dispute offer expiry.");
  if (!/^\d{6}$/.test(body.wallet_pin)) throw new Error("Invalid Wallet PIN format.");
}

/** Protected Client transport for owner-scoped membership, exit, and transfer dispute cases. */
export function createReleaseClientCasesApi(
  protectedClient: ApiClient,
  bindProtectedClient: (credential: RequestCredential) => ApiClient = () => protectedClient,
) {
  function clientForCredential(credential?: RequestCredential) {
    if (!credential) return protectedClient;
    credential.assertCurrent();
    return bindProtectedClient(credential);
  }
  return {
    readMembershipContext(destinationName?: string, after?: string, limit = 20, credential?: RequestCredential) {
      if (after !== undefined) assertUuid(after, "release case page cursor");
      if (!Number.isInteger(limit) || limit < 1 || limit > 25)
        throw new Error("Invalid membership destination page size.");
      if (destinationName !== undefined) {
        const trimmed = destinationName.trim();
        if (!trimmed || trimmed.length > 160) throw new Error("Invalid destination CBO name.");
        destinationName = trimmed;
      }
      return clientForCredential(credential).request<MembershipActionContext>(
        "/api/v1/client/community/membership-context",
        {
          query: {
            ...(destinationName ? { destination_name: destinationName } : {}),
            ...(after ? { after } : {}),
            limit,
          },
          cache: "no-store",
        },
      );
    },
    requestMembershipTransfer(body: MembershipTransferRequest, idempotencyKey: string) {
      assertUuid(body.destination_cbo_id, "membership destination CBO");
      assertPositiveInteger(body.expected_source_version, "membership source revision");
      if (body.confirm_existing_ownership !== true)
        throw new Error("Existing membership ownership must be confirmed.");
      assertIdempotencyKey(idempotencyKey);
      return protectedClient.request<TransferView>(
        "/api/v1/client/community/membership-transfers",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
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
    readExitInventory(credential?: RequestCredential) {
      return clientForCredential(credential).request<ExitInventory>(
        "/api/v1/client/finance/exit-inventory",
        { cache: "no-store" },
      );
    },
    requestMemberExit(body: MemberExitRequest, idempotencyKey: string, credential?: RequestCredential) {
      assertPositiveInteger(body.expected_membership_version, "membership revision");
      if (body.confirm_voluntary_exit !== true)
        throw new Error("Voluntary exit confirmation is required.");
      assertIdempotencyKey(idempotencyKey);
      return clientForCredential(credential).request<MemberExitReceipt>(
        "/api/v1/client/finance/exit-requests",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    listOwnExitCases(after?: string, limit = 20, credential?: RequestCredential) {
      assertPage(after, limit);
      return clientForCredential(credential).request<ExitPage>(
        "/api/v1/client/finance/exit-requests",
        { query: { ...(after ? { after } : {}), limit }, cache: "no-store" },
      );
    },
    readOwnExitCase(caseId: string, credential?: RequestCredential) {
      assertUuid(caseId, "member exit case identifier");
      return clientForCredential(credential).request<OwnerExitStatus>(
        `/api/v1/client/finance/exit-requests/${caseId}`,
        { cache: "no-store" },
      );
    },
    withdrawMemberExit(caseId: string, body: ExitWithdrawal, idempotencyKey: string, credential?: RequestCredential) {
      assertUuid(caseId, "member exit case identifier");
      if (!Number.isInteger(body.expected_review_number) || body.expected_review_number < 1)
        throw new Error("Invalid member exit review number.");
      assertIdempotencyKey(idempotencyKey);
      return clientForCredential(credential).request<ExitReviewReceipt>(
        `/api/v1/client/finance/exit-requests/${caseId}/withdraw`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    completeMemberExit(caseId: string, body: ExitCompletion, idempotencyKey: string, credential?: RequestCredential) {
      assertUuid(caseId, "member exit case identifier");
      assertPositiveInteger(body.expected_review_number, "member exit review revision");
      assertDigest(body.expected_checklist_sha256);
      if (body.confirm_permanent_exit !== true)
        throw new Error("Permanent exit confirmation is required.");
      assertIdempotencyKey(idempotencyKey);
      return clientForCredential(credential).request<ExitCompletionReceipt>(
        `/api/v1/client/finance/exit-requests/${caseId}/complete`,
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
    listTransferDisputes(cursor?: string, limit = 20) {
      assertPage(cursor, limit);
      return protectedClient.request<ParticipantTransferDisputePage>(
        "/api/v1/client/finance/transfer-disputes",
        { query: { ...(cursor ? { cursor } : {}), limit }, cache: "no-store" },
      );
    },
    decideTransferDisputeConsent(disputeId: string, body: RecipientConsentDecision) {
      assertUuid(disputeId, "transfer dispute identifier");
      assertRecipientTerms(body);
      if (body.decision !== "authorized" && body.decision !== "declined")
        throw new Error("Invalid recipient consent decision.");
      return protectedClient.request<TransferDisputeReview>(
        `/api/v1/client/finance/transfer-disputes/${disputeId}/recipient-consent`,
        { method: "POST", body, cache: "no-store" },
      );
    },
    revokeTransferDisputeConsent(disputeId: string, body: RecipientAuthorizationTerms) {
      assertUuid(disputeId, "transfer dispute identifier");
      assertRecipientTerms(body);
      return protectedClient.request<TransferDisputeReview>(
        `/api/v1/client/finance/transfer-disputes/${disputeId}/recipient-consent/revoke`,
        { method: "POST", body, cache: "no-store" },
      );
    },
  };
}
