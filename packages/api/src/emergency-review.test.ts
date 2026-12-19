import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createEmergencyReviewApi } from "./emergency-review";

const requestId = "00000000-0000-4000-8000-000000000001";
const branchId = "00000000-0000-4000-8000-000000000002";
const pending = {
  request_id: requestId,
  request_revision: 2,
  branch_id: branchId,
  reason: "Synthetic urgent case",
  state: "pending",
  priority_active: false,
  opened_at: "2026-12-15T08:30:00Z",
  decided_at: null,
};

describe("priority review requests", () => {
  it("retries the exact original request revision and private reason", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError()).mockResolvedValueOnce(Response.json(pending));
    const api = createEmergencyReviewApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
    const body = { request_revision: 2, reason: pending.reason };

    await expect(api.requestPriority(requestId, body)).rejects.toThrow();
    await expect(api.requestPriority(requestId, body)).resolves.toEqual(pending);
    expect(fetchImpl.mock.calls.map(([url, init]) => [url, init?.method, init?.body, init?.cache])).toEqual(
      Array(2).fill([`https://api.example/api/v1/client/finance/requests/${requestId}/emergency-review`, "POST", JSON.stringify(body), "no-store"]),
    );
  });

  it("reads and decides a Branch priority case through separate exact endpoints", async () => {
    const approved = { ...pending, state: "approved", priority_active: true, decided_at: pending.opened_at };
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ items: [pending], next_cursor: null }))
      .mockResolvedValueOnce(Response.json(pending))
      .mockResolvedValueOnce(Response.json(approved));
    const api = createEmergencyReviewApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.listBranchQueue()).resolves.toEqual({ items: [pending], next_cursor: null });
    await expect(api.readBranchReview(requestId)).resolves.toEqual(pending);
    await expect(api.decidePriority(requestId, { request_revision: 2, decision: "approved" })).resolves.toEqual(approved);
    const path = "https://api.example/api/v1/admin/finance/emergency-reviews";
    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual([
      `${path}?limit=20`, `${path}/${requestId}`, `${path}/${requestId}/decision`,
    ]);
  });
});
