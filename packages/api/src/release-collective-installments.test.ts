import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createReleaseAdminCollectiveInstallmentsApi } from "./release-collective-installments";

const goalId = "00000000-0000-4000-8000-000000000101";
const planId = "00000000-0000-4000-8000-000000000102";
const installmentId = "00000000-0000-4000-8000-000000000103";
const referenceId = "00000000-0000-4000-8000-000000000104";
const cursorId = "00000000-0000-4000-8000-000000000105";
const cycleId = "00000000-0000-4000-8000-000000000106";
const journalId = "00000000-0000-4000-8000-000000000107";
const digest = "a".repeat(64);

function item(overrides: Record<string, unknown> = {}) {
  return {
    installment_id: installmentId,
    goal_id: goalId,
    plan_id: planId,
    plan_revision: 3,
    reservation_version: 1,
    amount_minor: "12500",
    state: "pending_financial_review",
    terms_digest: digest,
    requester_id: "00000000-0000-4000-8000-000000000108",
    installment_reference_id: "00000000-0000-4000-8000-000000000109",
    evidence_reference_id: referenceId,
    evidence_sha256: "b".repeat(64),
    purpose: "Approved equipment tranche",
    beneficiary_identity_id: "00000000-0000-4000-8000-000000000110",
    beneficiary_organization_id: null,
    settled_at: null,
    journal_batch_id: null,
    ...overrides,
  };
}

function queue(overrides: Record<string, unknown> = {}) {
  return {
    items: [item()],
    next_after: null,
    budget_plan_id: planId,
    budget_plan_revision: 3,
    budget_minor: "100000",
    reserved_minor: "12500",
    available_minor: "87500",
    settled_minor: "0",
    ...overrides,
  };
}

function receipt(state: "financially_approved" | "declined" = "financially_approved") {
  return {
    installment_id: installmentId,
    goal_id: goalId,
    plan_id: planId,
    plan_revision: 3,
    reservation_version: 2,
    amount_minor: "12500",
    state,
    terms_digest: digest,
  };
}

describe("Admin collective installment transport", () => {
  it("loads only the exact approved plan queue and validates page and budget identity", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(
        `https://api.example/api/v1/admin/grow/collective-goals/${goalId}/business-plans/${planId}/installments?after=${cursorId}&limit=20`,
      );
      expect(init?.method ?? "GET").toBe("GET");
      expect(init?.cache).toBe("no-store");
      return Response.json(queue({ items: [item(), item({ installment_id: cursorId })], next_after: cursorId }));
    });
    const api = createReleaseAdminCollectiveInstallmentsApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.listAdminInstallments(goalId, planId, 3, cursorId)).resolves.toMatchObject({
      budget_plan_id: planId,
      budget_plan_revision: 3,
      next_after: cursorId,
      items: [{ installment_id: installmentId }, { installment_id: cursorId }],
    });
    expect(() => api.listAdminInstallments("not-a-goal", planId, 3)).toThrow("Invalid collective goal scope.");
    expect(() => api.listAdminInstallments(goalId, planId, 3, undefined, 51)).toThrow("Invalid collective installment page size.");
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("rejects queue rows or budget pages from another scope or plan revision", async () => {
    const api = createReleaseAdminCollectiveInstallmentsApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json(queue({
        items: [item({ goal_id: cursorId })],
      }))),
    }));
    await expect(api.listAdminInstallments(goalId, planId, 3)).rejects.toMatchObject({ code: "response_invalid" });

    const stalePlan = createReleaseAdminCollectiveInstallmentsApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json(queue({ budget_plan_revision: 2 }))),
    }));
    await expect(stalePlan.listAdminInstallments(goalId, planId, 3)).rejects.toMatchObject({ code: "response_invalid" });
  });

  it("reads only the selected installment evidence as a no-store private image", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(
        `https://api.example/api/v1/admin/grow/collective-goals/${goalId}/business-plans/${planId}/installments/${installmentId}/evidence/${referenceId}`,
      );
      expect(init?.method ?? "GET").toBe("GET");
      expect(init?.cache).toBe("no-store");
      return new Response(new Uint8Array([1, 2, 3]), { headers: { "Content-Type": "image/png" } });
    });
    const api = createReleaseAdminCollectiveInstallmentsApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.readAdminInstallmentEvidence(goalId, planId, installmentId, referenceId)).resolves.toMatchObject({
      mediaType: "image/png",
      data: expect.any(ArrayBuffer),
    });
    expect(() => api.readAdminInstallmentEvidence(goalId, planId, "bad", referenceId)).toThrow("Invalid collective installment.");
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("freezes the exact independent review terms and supports the same idempotent retry", async () => {
    const body = { expected_version: 1, terms_digest: digest, decision: "approve" as const };
    const key = "synthetic-installment-review-key";
    const fetchImpl = vi.fn<typeof fetch>(async (_input, init) => {
      expect(init?.method).toBe("POST");
      expect(init?.cache).toBe("no-store");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(key);
      expect(JSON.parse(String(init?.body))).toEqual(body);
      return Response.json(receipt());
    });
    const api = createReleaseAdminCollectiveInstallmentsApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.decideAdminInstallment(goalId, planId, installmentId, body, key, 3))
      .resolves.toMatchObject({ reservation_version: 2, state: "financially_approved", terms_digest: digest });
    await expect(api.decideAdminInstallment(goalId, planId, installmentId, body, key, 3)).resolves.toEqual(receipt());
    await expect(api.decideAdminInstallment(goalId, planId, installmentId, body, key, 2))
      .rejects.toMatchObject({ code: "response_invalid" });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("rejects a decision receipt that changes the reviewed digest or resulting state", async () => {
    const body = { expected_version: 1, terms_digest: digest, decision: "approve" as const };
    const api = createReleaseAdminCollectiveInstallmentsApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json({ ...receipt(), terms_digest: "c".repeat(64) })),
    }));
    await expect(api.decideAdminInstallment(goalId, planId, installmentId, body, "synthetic-review-key", 3))
      .rejects.toMatchObject({ code: "response_invalid" });
  });

  it("posts and validates only settlement for the approved amount and canonical cycle", async () => {
    const body = { expected_version: 2, terms_digest: digest, cycle_id: cycleId };
    const key = "synthetic-installment-settlement-key";
    const expected = {
      installment_id: installmentId,
      goal_id: goalId,
      plan_id: planId,
      cycle_id: cycleId,
      journal_batch_id: journalId,
      amount_minor: "12500",
      currency: "KES",
      state: "posted",
      terms_digest: digest,
      posted_at: "2026-12-15T10:00:00Z",
    };
    const fetchImpl = vi.fn<typeof fetch>(async (_input, init) => {
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(key);
      expect(JSON.parse(String(init?.body))).toEqual(body);
      return Response.json(expected);
    });
    const api = createReleaseAdminCollectiveInstallmentsApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.settleAdminInstallment(goalId, planId, installmentId, body, key, 3, "12500"))
      .resolves.toMatchObject(expected);
    await expect(api.settleAdminInstallment(goalId, planId, installmentId, body, key, 3, "12500"))
      .resolves.toEqual(expected);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    await expect(api.settleAdminInstallment(goalId, planId, installmentId, body, key, 3, "12501"))
      .rejects.toMatchObject({ code: "response_invalid" });
  });
});
