import type { EmergencyReviewDecision, EmergencyReviewOpen, EmergencyReviewPage, EmergencyReviewView } from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

const uuid = z.string().uuid();
const dateTime = z.iso.datetime({ offset: true });
const review = z.object({
  request_id: uuid, request_revision: z.number().int().positive(), branch_id: uuid, reason: z.string(),
  state: z.enum(["pending", "approved", "declined"]), priority_active: z.boolean(),
  opened_at: dateTime, decided_at: dateTime.nullable(),
}) satisfies z.ZodType<EmergencyReviewView>;
const queue = z.object({ items: z.array(review), next_cursor: uuid.nullable() }) satisfies z.ZodType<EmergencyReviewPage>;

export function createEmergencyReviewApi(client: ReturnType<typeof createApiClient>) {
  const adminPath = "/api/v1/admin/finance/emergency-reviews";
  const memberPath = (id: string) => `/api/v1/client/finance/requests/${uuid.parse(id)}/emergency-review`;
  return {
    readOwnReview(requestId: string) {
      return client.request(memberPath(requestId), { cache: "no-store" }, review);
    },
    requestPriority(requestId: string, body: EmergencyReviewOpen) {
      return client.request(memberPath(requestId), { method: "POST", body, cache: "no-store" }, review);
    },
    listBranchQueue(cursor?: string, signal?: AbortSignal) {
      return client.request(adminPath, { cache: "no-store", query: { limit: 20, ...(cursor ? { cursor: uuid.parse(cursor) } : {}) }, signal }, queue);
    },
    readBranchReview(requestId: string) {
      return client.request(`${adminPath}/${uuid.parse(requestId)}`, { cache: "no-store" }, review);
    },
    decidePriority(requestId: string, body: EmergencyReviewDecision) {
      return client.request(`${adminPath}/${uuid.parse(requestId)}/decision`, { method: "POST", body, cache: "no-store" }, review);
    },
  };
}
