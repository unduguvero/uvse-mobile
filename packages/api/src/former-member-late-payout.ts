import type { OpenApiOperations } from "@undugu/contracts";
import type { RequestCredential, createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;
type QuoteRequest = OpenApiOperations["/api/v1/client/former-member/receipts/{entry_id}/late-payout/quote"]["post"]["requestBody"];
type Quote = OpenApiOperations["/api/v1/client/former-member/receipts/{entry_id}/late-payout/quote"]["post"]["responses"]["200"];
type Submission = OpenApiOperations["/api/v1/client/former-member/receipts/{entry_id}/late-payout"]["post"]["requestBody"];
type Payout = OpenApiOperations["/api/v1/client/former-member/receipts/{entry_id}/late-payout"]["get"]["responses"]["200"];
type Page = OpenApiOperations["/api/v1/admin/finance/branches/{branch_id}/former-member-late-payouts"]["get"]["responses"]["200"];
type Review = OpenApiOperations["/api/v1/admin/finance/branches/{branch_id}/former-member-late-payouts/{case_id}/review"]["post"]["requestBody"];

export type FormerMemberLatePayoutQuoteRequest = QuoteRequest;
export type FormerMemberLatePayoutQuote = Quote;
export type FormerMemberLatePayoutSubmission = Submission;
export type FormerMemberLatePayoutView = Payout;
export type FormerMemberLatePayoutPage = Page;
export type FormerMemberLatePayoutReviewRequest = Review;
export type FormerMemberLatePayoutDecision = Review["decision"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OPAQUE_CREDENTIAL = /^[A-Za-z0-9_-]{43}$/;
const DIGEST = /^[0-9a-f]{64}$/;

function assertUuid(value: string, label: string) {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(`Invalid ${label}.`);
}

function assertDigest(value: string) {
  if (typeof value !== "string" || !DIGEST.test(value))
    throw new Error("Invalid former-member payout terms fingerprint.");
}

function assertBearerToken(token: string) {
  if (typeof token !== "string" || !OPAQUE_CREDENTIAL.test(token))
    throw new Error("Invalid former member access credential.");
}

function assertPhone(phone: string) {
  if (typeof phone !== "string" || !/^\+254[17][0-9]{8}$/.test(phone))
    throw new Error("Enter the previously verified Kenyan destination number.");
}

function assertPin(pin: string) {
  if (typeof pin !== "string" || !/^\d{6}$/.test(pin))
    throw new Error("Enter your six-digit Wallet PIN.");
}

/** Exact, sandbox-only late-credit case transport.
 * The Client token is explicit and never enters ordinary session storage.
 * Admin review uses the protected Client bound to the active Admin session.
 */
export function createFormerMemberLatePayoutApi(
  publicClient: ApiClient,
  bindProtectedClient: (credential: RequestCredential) => ApiClient,
) {
  function clientForCredential(credential: RequestCredential) {
    credential.assertCurrent();
    return bindProtectedClient(credential);
  }

  return {
    quote(accessToken: string, entryId: string, body: QuoteRequest) {
      assertBearerToken(accessToken);
      assertUuid(entryId, "former-member credit receipt reference");
      assertPhone(body.previously_verified_phone);
      return publicClient.request<Quote>(
        `/api/v1/client/former-member/receipts/${entryId}/late-payout/quote`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
          body,
          cache: "no-store",
        },
      );
    },
    request(accessToken: string, entryId: string, body: Submission) {
      assertBearerToken(accessToken);
      assertUuid(entryId, "former-member credit receipt reference");
      assertPhone(body.previously_verified_phone);
      assertPin(body.wallet_pin);
      assertDigest(body.terms_sha256);
      return publicClient.request<Payout>(
        `/api/v1/client/former-member/receipts/${entryId}/late-payout`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
          body,
          cache: "no-store",
        },
      );
    },
    read(accessToken: string, entryId: string) {
      assertBearerToken(accessToken);
      assertUuid(entryId, "former-member credit receipt reference");
      return publicClient.request<Payout>(
        `/api/v1/client/former-member/receipts/${entryId}/late-payout`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        },
      );
    },
    listBranch(branchId: string, after: string | undefined, limit: number, credential: RequestCredential) {
      assertUuid(branchId, "Branch identifier");
      if (after !== undefined) assertUuid(after, "former-member payout page cursor");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("Invalid former-member payout page size.");
      return clientForCredential(credential).request<Page>(
        `/api/v1/admin/finance/branches/${branchId}/former-member-late-payouts`,
        { query: { ...(after ? { after } : {}), limit }, cache: "no-store" },
      );
    },
    reviewBranchCase(branchId: string, caseId: string, body: Review, credential: RequestCredential) {
      assertUuid(branchId, "Branch identifier");
      assertUuid(caseId, "former-member payout case identifier");
      assertDigest(body.terms_sha256);
      if (body.decision !== "approved" && body.decision !== "declined")
        throw new Error("Invalid former-member payout review decision.");
      return clientForCredential(credential).request<Payout>(
        `/api/v1/admin/finance/branches/${branchId}/former-member-late-payouts/${caseId}/review`,
        { method: "POST", body, cache: "no-store" },
      );
    },
  };
}
