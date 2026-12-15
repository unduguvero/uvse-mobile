import { expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createReleaseCollectiveGovernanceApi } from "./release-collective-governance";

const goalId = "00000000-0000-4000-8000-000000000001";
const planId = "00000000-0000-4000-8000-000000000002";
const evidenceId = "00000000-0000-4000-8000-000000000003";
const key = "collective-goal-request-01";
const digest = "a".repeat(64);

const plan = {
  goal_id: goalId,
  plan_id: planId,
  revision: 1,
  terms_digest: digest,
  organization_id: "00000000-0000-4000-8000-000000000004",
  organization_kind: "group",
  goal_version: 3,
  goal_target_minor: "100000",
  budget_minor: "95000",
  currency: "KES",
  beneficiary_identity_id: null,
  beneficiary_membership_id: null,
  beneficiary_organization_id: "00000000-0000-4000-8000-000000000004",
  purpose: "Community water access",
  objective: "Install and maintain a shared water point.",
  starts_on: "2026-12-20",
  ends_on: "2027-03-20",
  evidence_refs: [{ reference_id: evidenceId, sha256: digest }],
  approved_offices: ["chairperson"],
  governance_state: "pending_governance",
};

const proposal = {
  expected_goal_version: 3,
  expected_plan_revision: 0,
  purpose: "Community water access",
  objective: "Install and maintain a shared water point.",
  budget_minor: "95000",
  starts_on: "2026-12-20",
  ends_on: "2027-03-20",
  evidence_refs: [{ reference_id: evidenceId, sha256: digest }],
};

function api(fetchImpl: typeof fetch) {
  return createReleaseCollectiveGovernanceApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl,
    accessTokenProvider: async () => "a".repeat(43),
  }));
}

it("reads Client and Admin plans through their audience-scoped current routes", async () => {
  const paths: URL[] = [];
  const service = api(async (input, init) => {
    paths.push(new URL(String(input)));
    expect(init?.cache).toBe("no-store");
    return Response.json(plan);
  });

  await expect(service.readClientPlan(goalId)).resolves.toEqual(plan);
  await expect(service.readAdminPlan(goalId)).resolves.toEqual(plan);
  expect(paths.map((url) => url.pathname)).toEqual([
    `/api/v1/client/grow/collective-goals/${goalId}/business-plans/current`,
    `/api/v1/admin/grow/collective-goals/${goalId}/business-plans/current`,
  ]);
});

it("posts a versioned proposal and records an exact terms-bound office vote", async () => {
  const requests: Array<{ url: URL; init?: RequestInit }> = [];
  const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input));
    requests.push({ url, init });
    if (init?.method === "POST" && url.pathname.endsWith("/business-plans")) {
      return Response.json({ goal_id: goalId, plan_id: planId, revision: 1, terms_digest: digest }, { status: 201 });
    }
    if (init?.method === "POST") {
      return Response.json({ goal_id: goalId, plan_id: planId, revision: 1, terms_digest: digest, office: "treasurer", decision: "approve" });
    }
    throw new Error("Unexpected request.");
  });
  const service = api(fetchImpl);

  await expect(service.proposeClientPlan(goalId, proposal, key)).resolves.toMatchObject({ revision: 1 });
  await expect(service.voteClientPlan(goalId, planId, {
    office: "treasurer",
    decision: "approve",
    terms_digest: digest,
  }, key)).resolves.toMatchObject({ office: "treasurer", decision: "approve" });

  expect(requests[0]?.url.pathname).toBe(`/api/v1/client/grow/collective-goals/${goalId}/business-plans`);
  expect(new Headers(requests[0]?.init?.headers).get("Idempotency-Key")).toBe(key);
  expect(JSON.parse(String(requests[0]?.init?.body))).toEqual(proposal);
  expect(requests[1]?.url.pathname).toBe(`/api/v1/client/grow/collective-goals/${goalId}/business-plans/${planId}/votes`);
  expect(new Headers(requests[1]?.init?.headers).get("Idempotency-Key")).toBe(key);
  expect(JSON.parse(String(requests[1]?.init?.body))).toEqual({
    office: "treasurer",
    decision: "approve",
    terms_digest: digest,
  });
});

it("rejects a response bound to a different goal or decision", async () => {
  const service = api(async () => Response.json({
    goal_id: planId,
    plan_id: planId,
    revision: 1,
    terms_digest: digest,
    office: "chairperson",
    decision: "decline",
  }));

  await expect(service.voteClientPlan(goalId, planId, {
    office: "treasurer",
    decision: "approve",
    terms_digest: digest,
  }, key)).rejects.toMatchObject({ code: "response_invalid" });
});

it("rejects malformed scopes and evidence-bound proposal bodies before sending", async () => {
  const fetchImpl = vi.fn<typeof fetch>();
  const service = api(fetchImpl);

  expect(() => service.readClientPlan("../other")).toThrow("Invalid collective goal scope");
  expect(() => service.voteClientPlan(goalId, "bad-id", {
    office: "chairperson",
    decision: "approve",
    terms_digest: digest,
  }, key)).toThrow("Invalid collective goal plan");
  expect(() => service.proposeClientPlan(goalId, {
    ...proposal,
    evidence_refs: [proposal.evidence_refs[0]!, proposal.evidence_refs[0]!],
  }, key)).toThrow("complete collective goal proposal");
  expect(fetchImpl).not.toHaveBeenCalled();
});
