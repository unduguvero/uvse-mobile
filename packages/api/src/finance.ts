import type {
  FinanceOverviewResponse,
  FinanceApprovalPolicyDraftRequest,
  FinanceFeePolicyDraftRequest,
  FinanceDecisionRequest,
  FinanceDecisionView,
  FinancePolicyHistoryResponse,
  FinancePolicyPublishRequest,
  FinancePolicyVersionResponse,
  FinanceQuoteRequest,
  FinanceQuoteResponse,
  FinanceQuoteValidation,
  FinanceRequestCreate,
  FinanceRequestPage,
  FinanceRequestView,
  FinanceTransferDestinations,
} from "@undugu/contracts";
import type { createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function validatePage(cursor: string | undefined, limit: number) {
  if (cursor !== undefined && !isUuid(cursor))
    throw new Error("Invalid finance page cursor.");
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new Error("Invalid finance page size.");
}

export function createFinanceApi(protectedClient: ApiClient) {
  return {
    readAdminFinancePolicyHistory() {
      return protectedClient.request<FinancePolicyHistoryResponse>(
        "/api/v1/admin/finance/policies",
        { cache: "no-store" },
      );
    },
    createAdminFeePolicyDraft(
      body: FinanceFeePolicyDraftRequest,
      idempotencyKey: string,
    ) {
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<FinancePolicyVersionResponse>(
        "/api/v1/admin/finance/policies/fee/drafts",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    createAdminApprovalPolicyDraft(
      body: FinanceApprovalPolicyDraftRequest,
      idempotencyKey: string,
    ) {
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<FinancePolicyVersionResponse>(
        "/api/v1/admin/finance/policies/approval/drafts",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    publishAdminFinancePolicy(
      policyType: "fee" | "approval",
      policyId: string,
      body: FinancePolicyPublishRequest,
      idempotencyKey: string,
    ) {
      if (!isUuid(policyId)) throw new Error("Invalid finance policy version.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<FinancePolicyVersionResponse>(
        `/api/v1/admin/finance/policies/${policyType}/${policyId}/publish`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    createClientFinanceQuote(
      body: FinanceQuoteRequest,
      idempotencyKey: string,
    ) {
      if (!isUuid(body.source_wallet_id))
        throw new Error("Invalid finance source wallet.");
      if (
        body.operation === "internal_transfer" &&
        (!body.destination_wallet_id || !isUuid(body.destination_wallet_id))
      )
        throw new Error("Invalid finance destination wallet.");
      if (
        body.operation === "withdrawal" &&
        body.destination_wallet_id !== undefined &&
        body.destination_wallet_id !== null
      )
        throw new Error("A withdrawal cannot have a destination wallet.");
      if (!/^[1-9][0-9]{0,14}$/.test(body.amount_minor))
        throw new Error("Invalid finance amount.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<FinanceQuoteResponse>(
        "/api/v1/client/finance/quotes",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    readClientFinanceQuote(quoteId: string) {
      if (!isUuid(quoteId)) throw new Error("Invalid finance quote.");
      return protectedClient.request<FinanceQuoteResponse>(
        `/api/v1/client/finance/quotes/${quoteId}`,
        { cache: "no-store" },
      );
    },
    validateClientFinanceQuote(quoteId: string) {
      if (!isUuid(quoteId)) throw new Error("Invalid finance quote.");
      return protectedClient.request<FinanceQuoteValidation>(
        `/api/v1/client/finance/quotes/${quoteId}/validate`,
        { method: "POST", cache: "no-store" },
      );
    },
    readClientFinanceTransferDestinations() {
      return protectedClient.request<FinanceTransferDestinations>(
        "/api/v1/client/finance/transfer-destinations",
        { cache: "no-store" },
      );
    },
    readClientFinanceRequests(cursor?: string, limit = 20) {
      validatePage(cursor, Math.min(limit, 50));
      if (limit > 50) throw new Error("Invalid finance request page size.");
      return protectedClient.request<FinanceRequestPage>(
        "/api/v1/client/finance/requests",
        {
          query: { ...(cursor ? { cursor } : {}), limit },
          cache: "no-store",
        },
      );
    },
    createClientFinanceRequest(body: FinanceRequestCreate, idempotencyKey: string) {
      if (!isUuid(body.quote_id)) throw new Error("Invalid finance quote.");
      if (!/^[0-9]{6}$/.test(body.wallet_pin))
        throw new Error("Enter your six-digit Wallet PIN.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<FinanceRequestView>(
        "/api/v1/client/finance/requests",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    cancelClientFinanceRequest(requestId: string, idempotencyKey: string) {
      if (!isUuid(requestId)) throw new Error("Invalid finance request.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<FinanceRequestView>(
        `/api/v1/client/finance/requests/${requestId}/cancel`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    readAdminFinanceRequests(organizationId: string, cursor?: string, limit = 20) {
      if (!isUuid(organizationId)) throw new Error("Invalid finance organization scope.");
      validatePage(cursor, Math.min(limit, 50));
      if (limit > 50) throw new Error("Invalid finance request page size.");
      return protectedClient.request<FinanceRequestPage>(
        "/api/v1/admin/finance/requests",
        {
          query: { organization_id: organizationId, ...(cursor ? { cursor } : {}), limit },
          cache: "no-store",
        },
      );
    },
    decideAdminFinanceRequest(
      requestId: string,
      body: FinanceDecisionRequest,
      idempotencyKey: string,
    ) {
      if (!isUuid(requestId)) throw new Error("Invalid finance request.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<FinanceDecisionView>(
        `/api/v1/admin/finance/requests/${requestId}/decision`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    readClientFinance(
      cursor?: string,
      limit = 50,
      search?: string,
      direction?: "debit" | "credit",
    ) {
      validatePage(cursor, limit);
      const query: Record<string, string | number> = {
        ...(cursor ? { cursor } : {}),
        ...(search?.trim() ? { search: search.trim() } : {}),
        ...(direction ? { direction } : {}),
        limit,
      };
      return protectedClient.request<FinanceOverviewResponse>(
        "/api/v1/client/finance",
        { query, cache: "no-store" },
      );
    },
    readAdminFinance(
      organizationId?: string,
      cursor?: string,
      limit = 50,
      search?: string,
      direction?: "debit" | "credit",
    ) {
      validatePage(cursor, limit);
      if (organizationId !== undefined && !isUuid(organizationId))
        throw new Error("Invalid finance organization scope.");
      const query: Record<string, string | number> = {
        ...(organizationId ? { organization_id: organizationId } : {}),
        ...(cursor ? { cursor } : {}),
        ...(search?.trim() ? { search: search.trim() } : {}),
        ...(direction ? { direction } : {}),
        limit,
      };
      return protectedClient.request<FinanceOverviewResponse>(
        "/api/v1/admin/finance",
        { query, cache: "no-store" },
      );
    },
  };
}
