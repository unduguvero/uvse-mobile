import { expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createFinanceApi } from "./finance";

const route = "/api/v1/admin/finance/debit-limit-policies";
const id = "00000000-0000-4000-8000-000000000011";
const key = "policy-test-idempotency";
const draft = {
  expected_version: 0,
  time_zone: "Africa/Nairobi",
  member: { transaction_minor: "500000", daily_minor: "1000000", monthly_minor: "3000000" },
  organization: { transaction_minor: "2500000", daily_minor: "5000000", monthly_minor: "10000000" },
};
const view = {
  policy_id: id,
  version: 1,
  state: "draft",
  time_zone: draft.time_zone,
  member: draft.member,
  organization: draft.organization,
  published_at: null,
};

it("reads and manages versioned debit limits through authenticated Finance routes", async () => {
  const published = { ...view, state: "published", published_at: "2026-11-29T08:00:00Z" };
  const history = { active_policy: published, items: [published] };
  const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
    const { pathname } = new URL(String(input));
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe("Bearer sandbox-session");
    expect(init?.cache).toBe("no-store");
    if (pathname === route) return Response.json(history);
    expect(init?.method).toBe("POST");
    expect(headers.get("Idempotency-Key")).toBe(key);
    if (pathname === `${route}/drafts`) {
      expect(JSON.parse(String(init?.body))).toEqual(draft);
      return Response.json(view, { status: 201 });
    }
    expect(pathname).toBe(`${route}/${id}/publish`);
    expect(JSON.parse(String(init?.body))).toEqual({ expected_version: 1 });
    return Response.json(published);
  });
  const api = createFinanceApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl,
    accessTokenProvider: async () => "sandbox-session",
  }));
  await expect(api.readAdminDebitLimitPolicies()).resolves.toEqual(history);
  await expect(api.createAdminDebitLimitDraft(draft, key)).resolves.toEqual(view);
  await expect(api.publishAdminDebitLimitPolicy(id, 1, key)).resolves.toEqual(published);
  expect(() => api.publishAdminDebitLimitPolicy("../other", 1, key)).toThrow("Invalid debit limit policy.");
  expect(fetchImpl).toHaveBeenCalledTimes(3);
});

it("rejects misordered limits from a malformed response", async () => {
  const api = createFinanceApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl: async () => Response.json({
      active_policy: null,
      items: [{ ...view, member: { ...view.member, daily_minor: "100" } }],
    }),
  }));
  await expect(api.readAdminDebitLimitPolicies()).rejects.toMatchObject({ code: "response_invalid" });
});
