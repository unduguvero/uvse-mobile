import type {
  IdentityLinkAcknowledgement,
  IdentityLinkCreate,
  IdentityLinkPendingResponse,
  IdentityLinkRequestAcknowledgement,
  IdentityLinkedAccountsResponse,
  IdentityUnlinkCreate,
} from "@undugu/contracts";
import type { createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;
type Audience = "client" | "admin";

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export function createIdentityLinksApi(protectedClient: ApiClient) {
  return {
    requestLink(audience: Audience, body: IdentityLinkCreate) {
      return protectedClient.request<IdentityLinkRequestAcknowledgement>(
        `/api/v1/${audience}/identity-links`,
        { method: "POST", body, cache: "no-store" },
      );
    },
    listPending(audience: Audience, limit = 20) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 50)
        throw new Error("Invalid identity link page size.");
      return protectedClient.request<IdentityLinkPendingResponse>(
        `/api/v1/${audience}/identity-links/pending`,
        { query: { limit }, cache: "no-store" },
      );
    },
    listLinked(audience: Audience) {
      return protectedClient.request<IdentityLinkedAccountsResponse>(
        `/api/v1/${audience}/identity-links/linked`,
        { cache: "no-store" },
      );
    },
    accept(audience: Audience, requestId: string) {
      if (!isUuid(requestId)) throw new Error("Invalid identity link request.");
      return protectedClient.request<IdentityLinkAcknowledgement>(
        `/api/v1/${audience}/identity-links/${requestId}/accept`,
        { method: "POST", cache: "no-store" },
      );
    },
    decline(audience: Audience, requestId: string) {
      if (!isUuid(requestId)) throw new Error("Invalid identity link request.");
      return protectedClient.request<IdentityLinkAcknowledgement>(
        `/api/v1/${audience}/identity-links/${requestId}/decline`,
        { method: "POST", cache: "no-store" },
      );
    },
    requestUnlink(audience: Audience, body: IdentityUnlinkCreate) {
      if (!isUuid(body.target_identity_id))
        throw new Error("Invalid identity link target.");
      return protectedClient.request<IdentityLinkRequestAcknowledgement>(
        `/api/v1/${audience}/identity-links/unlink-request`,
        { method: "POST", body, cache: "no-store" },
      );
    },
    acceptUnlink(audience: Audience, requestId: string) {
      if (!isUuid(requestId)) throw new Error("Invalid identity unlink request.");
      return protectedClient.request<IdentityLinkAcknowledgement>(
        `/api/v1/${audience}/identity-links/${requestId}/unlink-accept`,
        { method: "POST", cache: "no-store" },
      );
    },
  };
}
