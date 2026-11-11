import type { AdminCommunityResponse, ClientCommunityResponse } from "@undugu/contracts";
import type { createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;

export function createCommunityApi(protectedClient: ApiClient) {
  return {
    readClientCommunity(cursor?: string, limit = 50) {
      if (cursor !== undefined && !isUuid(cursor))
        throw new Error("Invalid community page cursor.");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("Invalid community page size.");
      return protectedClient.request<ClientCommunityResponse>(
        "/api/v1/client/community",
        { query: { ...(cursor ? { cursor } : {}), limit }, cache: "no-store" },
      );
    },
    readAdminCommunity() {
      return protectedClient.request<AdminCommunityResponse>(
        "/api/v1/admin/community",
        { cache: "no-store" },
      );
    },
  };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}
