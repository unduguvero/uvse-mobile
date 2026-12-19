import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createReleaseClientCasesApi } from "./release-client-cases";

const id = "00000000-0000-4000-8000-000000000001";
const digest = "a".repeat(64);

function createApi(fetchImpl: typeof fetch) {
  return createReleaseClientCasesApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
}

describe("FastAPI release Client cases transport", () => {
  it("discovers active Foundation destinations and submits membership/exit requests with revision and idempotency", async () => {
    const destinationId = "00000000-0000-4000-8000-000000000002";
    const key = "membership-action-key-123456";
    const transferBody = {
      destination_cbo_id: destinationId,
      expected_source_version: 7,
      confirm_existing_ownership: true as const,
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(init?.cache).toBe("no-store");
      if (url.pathname === "/api/v1/client/community/membership-context") {
        expect(init?.method ?? "GET").toBe("GET");
        expect(url.searchParams.get("destination_name")).toBe("East CBO");
        expect(url.searchParams.get("limit")).toBe("10");
        return Response.json({
          membership_id: id,
          membership_version: 7,
          source_cbo_id: "00000000-0000-4000-8000-000000000003",
          destinations: [{ cbo_id: destinationId, cbo_name: "East CBO", branch_name: "East Branch" }],
          next_destination_after: null,
        });
      }
      if (url.pathname === "/api/v1/client/community/membership-transfers") {
        expect(init?.method).toBe("POST");
        expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(key);
        expect(JSON.parse(String(init?.body))).toEqual(transferBody);
        return Response.json({ transfer_id: id, state: "pending" }, { status: 201 });
      }
      expect(url.pathname).toBe("/api/v1/client/finance/exit-requests");
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("voluntary-exit-key-123456");
      expect(JSON.parse(String(init?.body))).toEqual({
        expected_membership_version: 7,
        confirm_voluntary_exit: true,
      });
      return Response.json({ case_id: id }, { status: 201 });
    });
    const api = createApi(fetchImpl);
    await expect(api.readMembershipContext(" East CBO ", undefined, 10)).resolves.toMatchObject({
      membership_version: 7,
      destinations: [{ cbo_id: destinationId, branch_name: "East Branch" }],
    });
    await expect(api.requestMembershipTransfer(transferBody, key)).resolves.toMatchObject({ state: "pending" });
    await expect(api.requestMemberExit({
      expected_membership_version: 7,
      confirm_voluntary_exit: true,
    }, "voluntary-exit-key-123456")).resolves.toMatchObject({ case_id: id });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("lists participant transfer disputes and requires the reviewed exact recipient offer for consent or revoke", async () => {
    const disputeId = "00000000-0000-4000-8000-000000000009";
    const amount = "2500";
    const terms = {
      terms_sha256: digest,
      amount_minor: amount,
      expires_at: "2026-12-16T10:00:00Z",
      wallet_pin: "123456",
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(init?.cache).toBe("no-store");
      if (url.pathname === "/api/v1/client/finance/transfer-disputes") {
        expect(init?.method ?? "GET").toBe("GET");
        expect(url.searchParams.get("cursor")).toBe(disputeId);
        expect(url.searchParams.get("limit")).toBe("15");
        return Response.json({ items: [], next_cursor: null });
      }
      expect(url.pathname).toBe(`/api/v1/client/finance/transfer-disputes/${disputeId}/recipient-consent${url.pathname.endsWith("/revoke") ? "/revoke" : ""}`);
      expect(init?.method).toBe("POST");
      if (url.pathname.endsWith("/revoke")) expect(JSON.parse(String(init?.body))).toEqual(terms);
      else expect(JSON.parse(String(init?.body))).toEqual({ ...terms, decision: "authorized" });
      return Response.json({ dispute_id: disputeId, state: "authorized", amount_minor: amount });
    });
    const api = createApi(fetchImpl);
    await expect(api.listTransferDisputes(disputeId, 15)).resolves.toEqual({ items: [], next_cursor: null });
    await expect(api.decideTransferDisputeConsent(disputeId, { ...terms, decision: "authorized" }))
      .resolves.toMatchObject({ state: "authorized" });
    await expect(api.revokeTransferDisputeConsent(disputeId, terms)).resolves.toMatchObject({ state: "authorized" });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("lists own membership moves and cancels only against the exact terms fingerprint", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(init?.cache).toBe("no-store");
      if (url.pathname === "/api/v1/client/community/membership-transfers") {
        expect(url.searchParams.get("after")).toBe(id);
        expect(url.searchParams.get("limit")).toBe("10");
        return Response.json({ items: [], next_after: null });
      }
      expect(url.pathname).toBe(`/api/v1/client/community/membership-transfers/${id}/cancel`);
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBeNull();
      expect(JSON.parse(String(init?.body))).toEqual({ terms_sha256: digest });
      return Response.json({ transfer_id: id, state: "cancelled" });
    });
    const api = createApi(fetchImpl);
    await expect(api.listMembershipTransfers(id, 10)).resolves.toEqual({ items: [], next_after: null });
    await expect(api.cancelMembershipTransfer(id, { terms_sha256: digest })).resolves.toMatchObject({ state: "cancelled" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("reads owner-only exit inventory, history and exact case status, then withdraws with its review revision", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(init?.cache).toBe("no-store");
      if (url.pathname === "/api/v1/client/finance/exit-inventory") {
        expect(init?.method ?? "GET").toBe("GET");
        return Response.json({ currency: "KES", coverage: { inventory_only: true } });
      }
      if (url.pathname === "/api/v1/client/finance/exit-requests") {
        expect(url.searchParams.get("limit")).toBe("20");
        return Response.json({ items: [], next_after: null });
      }
      if (url.pathname === `/api/v1/client/finance/exit-requests/${id}`) {
        expect(init?.method ?? "GET").toBe("GET");
        return Response.json({ case_id: id, current_status: "resolution_required" });
      }
      expect(url.pathname).toBe(`/api/v1/client/finance/exit-requests/${id}/withdraw`);
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("exit-withdrawal-key-123");
      expect(JSON.parse(String(init?.body))).toEqual({ expected_review_number: 3 });
      return Response.json({ case_id: id, outcome: "withdrawn" });
    });
    const api = createApi(fetchImpl);
    await expect(api.readExitInventory()).resolves.toMatchObject({ currency: "KES" });
    await expect(api.listOwnExitCases()).resolves.toMatchObject({ items: [] });
    await expect(api.readOwnExitCase(id)).resolves.toMatchObject({ current_status: "resolution_required" });
    await expect(api.withdrawMemberExit(id, { expected_review_number: 3 }, "exit-withdrawal-key-123"))
      .resolves.toMatchObject({ outcome: "withdrawn" });
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it("opens disputes only from selected posted transfer legs and reads owner-scoped status", async () => {
    const destinationWallet = "00000000-0000-4000-8000-000000000002";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(init?.cache).toBe("no-store");
      if (url.pathname === `/api/v1/client/finance/requests/${id}/disputes`) {
        expect(init?.method).toBe("POST");
        expect(new Headers(init?.headers).get("Idempotency-Key")).toBeNull();
        expect(JSON.parse(String(init?.body))).toEqual({
          destination_wallet_id: destinationWallet,
          reason: "incorrect_amount",
        });
        return Response.json({ dispute_id: id, state: "submitted" }, { status: 201 });
      }
      if (url.pathname.endsWith("/review")) {
        expect(init?.method ?? "GET").toBe("GET");
        return Response.json({ dispute_id: id, state: "awaiting_review", amount_minor: "250" });
      }
      if (url.pathname.endsWith("/settlement")) {
        expect(init?.method ?? "GET").toBe("GET");
        return Response.json({ dispute_id: id, state: "compensated", amount_minor: "250" });
      }
      expect(url.pathname).toBe(`/api/v1/client/finance/transfer-disputes/${id}`);
      expect(init?.method ?? "GET").toBe("GET");
      return Response.json({ dispute_id: id, reason: "incorrect_amount", state: "submitted" });
    });
    const api = createApi(fetchImpl);
    await expect(api.openTransferDispute(id, {
      destination_wallet_id: destinationWallet,
      reason: "incorrect_amount",
    })).resolves.toMatchObject({ dispute_id: id });
    await expect(api.readTransferDispute(id)).resolves.toMatchObject({ state: "submitted" });
    await expect(api.readTransferDisputeReview(id)).resolves.toMatchObject({ state: "awaiting_review" });
    await expect(api.readTransferDisputeCompensation(id)).resolves.toMatchObject({ state: "compensated" });
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it("submits an exact reviewed voluntary exit completion with recent step-up and idempotency", async () => {
    const key = "member-exit-completion-123456";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe(`/api/v1/client/finance/exit-requests/${id}/complete`);
      expect(init?.method).toBe("POST");
      expect(init?.cache).toBe("no-store");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(key);
      expect(JSON.parse(String(init?.body))).toEqual({
        expected_review_number: 4,
        expected_checklist_sha256: digest,
        confirm_permanent_exit: true,
      });
      return Response.json({
        case_id: id,
        review_number: 4,
        completed_at: "2026-12-19T12:00:00Z",
      });
    });
    const api = createApi(fetchImpl);
    await expect(api.completeMemberExit(id, {
      expected_review_number: 4,
      expected_checklist_sha256: digest,
      confirm_permanent_exit: true,
    }, key)).resolves.toMatchObject({ case_id: id, review_number: 4 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("pins voluntary-exit membership reads and creation to the captured credential", async () => {
    const capturedToken = "captured-client-session-token";
    const credential = { accessToken: capturedToken, revision: Symbol("captured"), assertCurrent: vi.fn() };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${capturedToken}`);
      const url = new URL(String(input));
      if (url.pathname === "/api/v1/client/community/membership-context") {
        return Response.json({
          membership_id: id,
          membership_version: 7,
          source_cbo_id: "00000000-0000-4000-8000-000000000003",
          destinations: [],
          next_destination_after: null,
        });
      }
      expect(url.pathname).toBe("/api/v1/client/finance/exit-requests");
      expect(init?.method).toBe("POST");
      return Response.json({
        case_id: "00000000-0000-4000-8000-000000000004",
        membership_id: id,
        branch_id: "00000000-0000-4000-8000-000000000005",
        requested_at: "2026-12-19T12:00:00Z",
      }, { status: 201 });
    });
    const boundClient = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => credential,
    });
    const dynamicClient = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "replacement-session-token",
    });
    const api = createReleaseClientCasesApi(dynamicClient, () => boundClient);
    await expect(api.readMembershipContext(undefined, undefined, 20, credential)).resolves.toMatchObject({
      membership_id: id,
      membership_version: 7,
    });
    await expect(api.requestMemberExit({
      expected_membership_version: 7,
      confirm_voluntary_exit: true,
    }, "voluntary-exit-key-123456", credential)).resolves.toMatchObject({ membership_id: id });
    expect(credential.assertCurrent).toHaveBeenCalledTimes(4);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("rejects invalid case references, exact terms, keys, and incomplete private evidence before transport", () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const api = createApi(fetchImpl);
    expect(() => api.listOwnExitCases("bad")).toThrow("Invalid release case page cursor.");
    expect(() => api.readOwnExitCase("bad")).toThrow("Invalid member exit case identifier.");
    expect(() => api.cancelMembershipTransfer(id, { terms_sha256: "bad" })).toThrow("Invalid release case terms fingerprint.");
    expect(() => api.withdrawMemberExit(id, { expected_review_number: 1 }, "short"))
      .toThrow("Invalid release case idempotency key.");
    expect(() => api.completeMemberExit(id, {
      expected_review_number: 0,
      expected_checklist_sha256: digest,
      confirm_permanent_exit: true,
    }, "exit-completion-key-123456")).toThrow("Invalid member exit review revision.");
    expect(() => api.completeMemberExit(id, {
      expected_review_number: 1,
      expected_checklist_sha256: "bad",
      confirm_permanent_exit: true,
    }, "exit-completion-key-123456")).toThrow("Invalid release case terms fingerprint.");
    expect(() => api.completeMemberExit(id, {
      expected_review_number: 1,
      expected_checklist_sha256: digest,
      confirm_permanent_exit: false,
    }, "exit-completion-key-123456")).toThrow("Permanent exit confirmation is required.");
    expect(() => api.readMembershipContext(" ")).toThrow("Invalid destination CBO name.");
    expect(() => api.requestMembershipTransfer({
      destination_cbo_id: id,
      expected_source_version: 0,
      confirm_existing_ownership: true,
    }, "membership-action-key-123456")).toThrow("Invalid membership source revision.");
    expect(() => api.requestMemberExit({ expected_membership_version: 1, confirm_voluntary_exit: true }, "short"))
      .toThrow("Invalid release case idempotency key.");
    expect(() => api.decideTransferDisputeConsent(id, {
      terms_sha256: digest,
      amount_minor: "0",
      expires_at: "2026-12-16T10:00:00Z",
      wallet_pin: "123456",
      decision: "authorized",
    })).toThrow("Invalid transfer dispute compensation amount.");
    expect(() => api.openTransferDispute(id, {
      destination_wallet_id: id,
      reason: "other",
      evidence_id: id,
    })).toThrow("A transfer dispute evidence file and fingerprint must be supplied together.");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
