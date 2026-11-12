import type { FinanceOverviewResponse } from "@undugu/contracts";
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
