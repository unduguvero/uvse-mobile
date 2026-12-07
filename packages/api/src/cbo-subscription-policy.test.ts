import { expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createFinanceApi } from "./finance";

const foundationId = "00000000-0000-4000-8000-000000000011";
const policyId = "00000000-0000-4000-8000-000000000012";
const key = "sandbox-policy-idempotency";
const route = `/api/v1/admin/finance/foundations/${foundationId}/cbo-subscription-policies`;
const timestamp = "2026-11-29T06:00:00Z";

const policyDraft = {
  expected_version: 0,
  amount_minor: 300000,
  period_months: 4,
  reminder_after_days: 7,
  escalation_after_days: 14,
  rationale: "Exercise the approved sandbox notice schedule",
  effective_at: "2026-12-01T06:00:00Z",
};

const policyView = {
  policy_id: policyId,
  foundation_organization_id: foundationId,
  previous_policy_id: null,
  version: 1,
  scope: "foundation",
  state: "draft",
  currency: "KES",
  amount_minor: "300000",
  period_months: 4,
  reminder_after_days: 7,
  escalation_after_days: 14,
  rationale: policyDraft.rationale,
  created_at: timestamp,
  published_at: null,
  effective_at: policyDraft.effective_at,
};

it("reads, drafts and publishes the scoped CBO subscription policy through the Admin route", async () => {
  const published = { ...policyView, state: "published", published_at: timestamp };
  const history = { effective_policy: published, items: [published] };
  const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
    const { pathname } = new URL(String(input));
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe(`Bearer ${"a".repeat(43)}`);
    expect(init?.cache).toBe("no-store");

    if (pathname === route) {
      expect(init?.method ?? "GET").toBe("GET");
      return Response.json(history);
    }
    expect(init?.method).toBe("POST");
    expect(headers.get("Idempotency-Key")).toBe(key);
    if (pathname === `${route}/drafts`) {
      expect(JSON.parse(String(init?.body))).toEqual(policyDraft);
      return Response.json(policyView, { status: 201 });
    }
    expect(pathname).toBe(`${route}/${policyId}/publish`);
    expect(JSON.parse(String(init?.body))).toEqual({ expected_version: 1 });
    return Response.json(published);
  });
  const api = createFinanceApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl,
    accessTokenProvider: async () => "a".repeat(43),
  }));

  await expect(api.readCboSubscriptionPolicyHistory(foundationId)).resolves.toEqual(history);
  await expect(api.createCboSubscriptionPolicyDraft(foundationId, policyDraft, key)).resolves.toEqual(policyView);
  await expect(api.publishCboSubscriptionPolicy(foundationId, policyId, 1, key)).resolves.toEqual(published);
  expect(() => api.readCboSubscriptionPolicyHistory("../other")).toThrow("Invalid Foundation.");
  expect(() => api.publishCboSubscriptionPolicy(foundationId, policyId, 0, key)).toThrow();
  expect(fetchImpl).toHaveBeenCalledTimes(3);
});

it("rejects a malformed policy response before it reaches Admin surfaces", async () => {
  const api = createFinanceApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl: async () => Response.json({
      effective_policy: { ...policyView, escalation_after_days: 1 },
      items: [],
    }),
    accessTokenProvider: async () => "a".repeat(43),
  }));

  await expect(api.readCboSubscriptionPolicyHistory(foundationId)).rejects.toMatchObject({
    code: "response_invalid",
  });
});

it("validates subscription pagination and rejects a response from another CBO", async () => {
  const cboId = "00000000-0000-4000-8000-000000000014";
  const fetchImpl = vi.fn<typeof fetch>(async (input) => {
    const url = new URL(String(input));
    expect(url.pathname).toBe(`/api/v1/admin/finance/cbos/${cboId}/subscription-obligations`);
    expect(url.searchParams.get("before_period_number")).toBe("7");
    expect(url.searchParams.get("limit")).toBe("2");
    return Response.json({
      cbo_organization_id: foundationId,
      anchor_at: null,
      next_period_start_at: null,
      next_due_at: null,
      items: [],
      next_before_period_number: null,
    });
  });
  const api = createFinanceApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
  await expect(api.readCboSubscriptionObligations(cboId, 7, 2)).rejects.toMatchObject({ code: "response_invalid" });
  expect(() => api.readCboSubscriptionObligations("../other", 7, 2)).toThrow("Invalid CBO.");
  expect(() => api.readCboSubscriptionObligations(cboId, 0, 2)).toThrow("Invalid subscription period cursor.");
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});
