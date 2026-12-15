import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createReleaseAdminCasesApi } from "./release-admin-cases";

const branchId = "00000000-0000-4000-8000-000000000001";
const caseId = "00000000-0000-4000-8000-000000000002";
const digest = "a".repeat(64);

function createApi(fetchImpl: typeof fetch) {
  return createReleaseAdminCasesApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl,
    accessTokenProvider: async () => "d".repeat(43),
  }));
}

describe("FastAPI release Admin cases transport", () => {
  it("lists, reads, and records an exact membership transfer decision", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"d".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      if (url.pathname === "/api/v1/admin/community/membership-transfers") {
        expect(url.searchParams.get("after")).toBe(caseId);
        expect(url.searchParams.get("limit")).toBe("10");
        return Response.json({ items: [], next_after: null });
      }
      if (url.pathname === `/api/v1/admin/community/membership-transfers/${caseId}`) {
        expect(init?.method ?? "GET").toBe("GET");
        return Response.json({ transfer_id: caseId, state: "pending" });
      }
      expect(url.pathname).toBe(`/api/v1/admin/community/membership-transfers/${caseId}/review`);
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBeNull();
      expect(JSON.parse(String(init?.body))).toEqual({ terms_sha256: digest, decision: "approved" });
      return Response.json({ transfer_id: caseId, state: "pending" });
    });
    const api = createApi(fetchImpl);
    await expect(api.listMembershipTransfers(caseId, 10)).resolves.toEqual({ items: [], next_after: null });
    await expect(api.readMembershipTransfer(caseId)).resolves.toMatchObject({ state: "pending" });
    await expect(api.reviewMembershipTransfer(caseId, { terms_sha256: digest, decision: "approved" }))
      .resolves.toMatchObject({ state: "pending" });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("preflights a scoped voluntary exit case and posts its exact review revision", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(init?.cache).toBe("no-store");
      if (url.pathname === `/api/v1/admin/finance/branches/${branchId}/exit-requests`) {
        expect(url.searchParams.get("limit")).toBe("20");
        return Response.json({ items: [], next_after: null });
      }
      if (url.pathname === `/api/v1/admin/finance/branches/${branchId}/exit-requests/${caseId}`) {
        expect(init?.method ?? "GET").toBe("GET");
        return Response.json({ case_id: caseId, current_status: "no_known_blockers" });
      }
      expect(url.pathname).toBe(`/api/v1/admin/finance/branches/${branchId}/exit-requests/${caseId}/reviews`);
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("exit-review-key-123456");
      expect(JSON.parse(String(init?.body))).toEqual({
        expected_review_number: 2,
        expected_checklist_sha256: digest,
      });
      return Response.json({ case_id: caseId, review_number: 2, outcome: "reviewed_clear" });
    });
    const api = createApi(fetchImpl);
    await expect(api.listBranchExitCases(branchId)).resolves.toMatchObject({ items: [] });
    await expect(api.readBranchExitCase(branchId, caseId)).resolves.toMatchObject({
      current_status: "no_known_blockers",
    });
    await expect(api.reviewMemberExit(branchId, caseId, {
      expected_review_number: 2,
      expected_checklist_sha256: digest,
    }, "exit-review-key-123456")).resolves.toMatchObject({ outcome: "reviewed_clear" });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("lists scoped succession claims and sends Branch and Foundation outcomes", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(init?.cache).toBe("no-store");
      if (url.pathname === `/api/v1/admin/finance/succession/branches/${branchId}/claims`) {
        expect(url.searchParams.get("limit")).toBe("25");
        return Response.json({ items: [], next_after: null });
      }
      if (url.pathname.endsWith("/branch-verification")) {
        expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("succession-branch-key");
        expect(JSON.parse(String(init?.body))).toEqual({ terms_sha256: digest, outcome: "verified" });
        return Response.json({ claim_id: caseId, state: "awaiting_foundation_review" });
      }
      expect(url.pathname.endsWith("/foundation-review")).toBe(true);
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("succession-foundation-key");
      expect(JSON.parse(String(init?.body))).toEqual({ terms_sha256: digest, outcome: "evidence_reviewed" });
      return Response.json({ claim_id: caseId, state: "review_recorded" });
    });
    const api = createApi(fetchImpl);
    await expect(api.listSuccessionClaims(branchId)).resolves.toMatchObject({ items: [] });
    await expect(api.verifySuccessionEvidence(branchId, caseId, {
      terms_sha256: digest,
      outcome: "verified",
    }, "succession-branch-key")).resolves.toMatchObject({ state: "awaiting_foundation_review" });
    await expect(api.reviewSuccessionEvidence(branchId, caseId, {
      terms_sha256: digest,
      outcome: "evidence_reviewed",
    }, "succession-foundation-key")).resolves.toMatchObject({ state: "review_recorded" });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("rejects invalid scopes, cursors, decisions, fingerprints, and review keys before transport", () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const api = createApi(fetchImpl);
    expect(() => api.listMembershipTransfers("bad")).toThrow("Invalid release case page cursor.");
    expect(() => api.listBranchExitCases("bad")).toThrow("Invalid Branch identifier.");
    expect(() => api.readSuccessionClaim(branchId, "bad")).toThrow("Invalid succession claim identifier.");
    expect(() => api.reviewMembershipTransfer(caseId, {
      terms_sha256: "bad",
      decision: "approved",
    })).toThrow("Invalid release case terms fingerprint.");
    expect(() => api.reviewMemberExit(branchId, caseId, {
      expected_review_number: 1,
      expected_checklist_sha256: digest,
    }, "short")).toThrow("Invalid release case idempotency key.");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
