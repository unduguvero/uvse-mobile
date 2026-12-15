import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createReleaseClientCasesApi } from "./release-client-cases";

const id = "00000000-0000-4000-8000-000000000001";
const digest = "a".repeat(64);

function createApi(fetchImpl: typeof fetch) {
  return createReleaseClientCasesApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
}

describe("FastAPI release Client cases transport", () => {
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

  it("rejects invalid case references, exact terms, keys, and incomplete private evidence before transport", () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const api = createApi(fetchImpl);
    expect(() => api.listOwnExitCases("bad")).toThrow("Invalid release case page cursor.");
    expect(() => api.readOwnExitCase("bad")).toThrow("Invalid member exit case identifier.");
    expect(() => api.cancelMembershipTransfer(id, { terms_sha256: "bad" })).toThrow("Invalid release case terms fingerprint.");
    expect(() => api.withdrawMemberExit(id, { expected_review_number: 1 }, "short"))
      .toThrow("Invalid release case idempotency key.");
    expect(() => api.openTransferDispute(id, {
      destination_wallet_id: id,
      reason: "other",
      evidence_id: id,
    })).toThrow("A transfer dispute evidence file and fingerprint must be supplied together.");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
