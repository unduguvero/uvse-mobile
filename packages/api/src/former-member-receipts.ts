import type { OpenApiOperations } from "@undugu/contracts";
import type { createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;
type FormerMemberLogin = OpenApiOperations["/api/v1/auth/former-member/login"]["post"]["requestBody"];
type FormerMemberLoginChallenge = OpenApiOperations["/api/v1/auth/former-member/login"]["post"]["responses"]["200"];
type FormerMemberTotp = OpenApiOperations["/api/v1/auth/former-member/login/totp"]["post"]["requestBody"];
type FormerMemberSession = OpenApiOperations["/api/v1/auth/former-member/login/totp"]["post"]["responses"]["200"];
type FormerMemberReceiptPage = OpenApiOperations["/api/v1/client/former-member/receipts"]["get"]["responses"]["200"];
type FormerMemberTransferDispute = OpenApiOperations["/api/v1/client/former-member/transfer-disputes/{dispute_id}"]["get"]["responses"]["200"];
type FormerMemberReceiptDisputeRequest = OpenApiOperations["/api/v1/client/former-member/receipts/{entry_id}/transfer-dispute"]["post"]["requestBody"];
type FormerMemberReceiptDispute = OpenApiOperations["/api/v1/client/former-member/receipts/{entry_id}/transfer-dispute"]["post"]["responses"]["201"];

export type FormerMemberLoginCredentials = Omit<FormerMemberLogin, "audience">;
export type FormerMemberLoginChallengeView = FormerMemberLoginChallenge;
export type FormerMemberSessionView = FormerMemberSession;
export type FormerMemberReceiptPageView = FormerMemberReceiptPage;
export type FormerMemberTransferDisputeView = FormerMemberTransferDispute;
export type FormerMemberReceiptDisputeReason = FormerMemberReceiptDisputeRequest["reason"];
export type FormerMemberReceiptDisputeView = FormerMemberReceiptDispute;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OPAQUE_CREDENTIAL = /^[A-Za-z0-9_-]{43}$/;
const DISPUTE_REASONS = ["incorrect_recipient", "incorrect_amount", "duplicate_transfer", "other"] as const satisfies readonly FormerMemberReceiptDisputeReason[];

function assertBearerToken(token: string) {
  if (
    typeof token !== "string" ||
    !OPAQUE_CREDENTIAL.test(token)
  )
    throw new Error("Invalid former member access credential.");
}

function assertPage(cursor: string | undefined, limit: number) {
  if (cursor !== undefined && !UUID.test(cursor))
    throw new Error("Invalid former member receipt cursor.");
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new Error("Invalid former member receipt page size.");
}

function assertUuid(value: string, label: string) {
  if (typeof value !== "string" || !UUID.test(value))
    throw new Error(`Invalid ${label}.`);
}

/**
 * Sandbox-only receipt transport. Its short-lived token is supplied per call,
 * so it never enters the ordinary Client session or refresh lifecycle.
 */
export function createFormerMemberReceiptsApi(publicClient: ApiClient) {
  return {
    beginLogin(credentials: FormerMemberLoginCredentials) {
      const email = credentials.email.trim();
      if (!email || email.length > 320 || !credentials.password)
        throw new Error("Invalid former member sign-in credentials.");
      return publicClient.request<FormerMemberLoginChallenge>(
        "/api/v1/auth/former-member/login",
        {
          method: "POST",
          body: { audience: "client", email, password: credentials.password },
          cache: "no-store",
        },
      );
    },
    completeLogin(challengeToken: string, code: string) {
      if (
        typeof challengeToken !== "string" ||
        !OPAQUE_CREDENTIAL.test(challengeToken)
      )
        throw new Error("Invalid former member sign-in challenge.");
      if (!/^\d{6}$/.test(code)) throw new Error("Invalid authenticator code format.");
      const body: FormerMemberTotp = {
        audience: "client",
        challenge_token: challengeToken,
        code,
      };
      return publicClient.request<FormerMemberSession>(
        "/api/v1/auth/former-member/login/totp",
        { method: "POST", body, cache: "no-store" },
      );
    },
    readReceipts(accessToken: string, cursor?: string, limit = 25) {
      assertBearerToken(accessToken);
      assertPage(cursor, limit);
      return publicClient.request<FormerMemberReceiptPage>(
        "/api/v1/client/former-member/receipts",
        {
          method: "GET",
          headers: { Authorization: `Bearer ${accessToken}` },
          query: { ...(cursor ? { cursor } : {}), limit },
          cache: "no-store",
        },
      );
    },
    readDispute(accessToken: string, disputeId: string) {
      assertBearerToken(accessToken);
      assertUuid(disputeId, "former member dispute reference");
      return publicClient.request<FormerMemberTransferDispute>(
        `/api/v1/client/former-member/transfer-disputes/${disputeId}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        },
      );
    },
    openReceiptDispute(
      accessToken: string,
      entryId: string,
      reason: FormerMemberReceiptDisputeReason,
    ) {
      assertBearerToken(accessToken);
      assertUuid(entryId, "former member receipt reference");
      if (!DISPUTE_REASONS.includes(reason))
        throw new Error("Invalid former member transfer dispute reason.");
      const body: FormerMemberReceiptDisputeRequest = { reason };
      return publicClient.request<FormerMemberReceiptDispute>(
        `/api/v1/client/former-member/receipts/${entryId}/transfer-dispute`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
          body,
          cache: "no-store",
        },
      );
    },
    logout(accessToken: string) {
      assertBearerToken(accessToken);
      return publicClient.request<void>(
        "/api/v1/auth/former-member/logout",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        },
      );
    },
  };
}
