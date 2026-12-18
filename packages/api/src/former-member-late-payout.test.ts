import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createFormerMemberLatePayoutApi } from "./former-member-late-payout";

const entryId = "00000000-0000-4000-8000-000000000001";
const branchId = "00000000-0000-4000-8000-000000000002";
const caseId = "00000000-0000-4000-8000-000000000003";
const clientToken = "C".repeat(43);
const digest = "a".repeat(64);
const quote = {
  credit_entry_id: entryId,
  gross_minor: "102000",
  principal_minor: "100000",
  fee_minor: "2000",
  currency: "KES" as const,
  destination_last_four: "5678",
  terms_sha256: digest,
};
const payout = {
  ...quote,
  case_id: caseId,
  replaces_case_id: null,
  requested_at: "2026-12-18T10:00:00Z",
  state: "pending_review" as const,
  decided_at: null,
};

describe("former-member late-credit payout transport", () => {
  it("uses the isolated former-member bearer for quote, exact request, and status", async () => {
    const calls: Array<{ url: URL; init: RequestInit; headers: Headers }> = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input, init = {}) => {
      calls.push({ url: new URL(String(input)), init, headers: new Headers(init.headers) });
      if (calls.at(-1)?.url.pathname.endsWith("/quote")) return Response.json(quote);
      if (calls.at(-1)?.init.method === "POST") return Response.json(payout, { status: 201 });
      return Response.json(payout);
    });
    const publicClient = createApiClient({ baseUrl: "https://api.example", fetchImpl });
    const api = createFormerMemberLatePayoutApi(publicClient, (credential) => createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => credential,
    }));

    await api.quote(clientToken, entryId, { previously_verified_phone: "+254712345678" });
    await api.request(clientToken, entryId, {
      previously_verified_phone: "+254712345678",
      terms_sha256: digest,
      wallet_pin: "123456",
    });
    await api.read(clientToken, entryId);

    expect(calls.map(({ url }) => url.pathname)).toEqual([
      `/api/v1/client/former-member/receipts/${entryId}/late-payout/quote`,
      `/api/v1/client/former-member/receipts/${entryId}/late-payout`,
      `/api/v1/client/former-member/receipts/${entryId}/late-payout`,
    ]);
    for (const call of calls) {
      expect(call.headers.get("Authorization")).toBe(`Bearer ${clientToken}`);
      expect(call.init.cache).toBe("no-store");
      expect(call.headers.has("Idempotency-Key")).toBe(false);
    }
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ previously_verified_phone: "+254712345678" });
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({
      previously_verified_phone: "+254712345678",
      terms_sha256: digest,
      wallet_pin: "123456",
    });
    expect(calls[2]?.init.method).toBeUndefined();
  });

  it("uses the protected Admin session for branch-scoped listing and decision", async () => {
    const calls: Array<{ url: URL; init: RequestInit; headers: Headers }> = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input, init = {}) => {
      calls.push({ url: new URL(String(input)), init, headers: new Headers(init.headers) });
      return calls.length === 1
        ? Response.json({ items: [payout], next_after: null })
        : Response.json({ ...payout, state: "approved_awaiting_settlement" });
    });
    let current = true;
    const credential = {
      accessToken: "admin-session-token",
      revision: Symbol("admin session"),
      assertCurrent() {
        if (!current) throw new Error("session superseded");
      },
    };
    const api = createFormerMemberLatePayoutApi(
      createApiClient({ baseUrl: "https://api.example", fetchImpl }),
      (captured) => createApiClient({
        baseUrl: "https://api.example",
        fetchImpl,
        accessTokenProvider: async () => captured,
      }),
    );

    await api.listBranch(branchId, undefined, 30, credential);
    await api.reviewBranchCase(branchId, caseId, { decision: "approved", terms_sha256: digest }, credential);

    expect(calls[0]?.url.pathname).toBe(`/api/v1/admin/finance/branches/${branchId}/former-member-late-payouts`);
    expect(calls[0]?.url.searchParams.get("limit")).toBe("30");
    expect(calls[0]?.headers.get("Authorization")).toBe("Bearer admin-session-token");
    expect(calls[1]?.url.pathname).toBe(`/api/v1/admin/finance/branches/${branchId}/former-member-late-payouts/${caseId}/review`);
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({ decision: "approved", terms_sha256: digest });

    current = false;
    expect(() => api.reviewBranchCase(branchId, caseId, { decision: "approved", terms_sha256: digest }, credential)).toThrow("session superseded");
    expect(calls).toHaveLength(2);
  });

  it("pins each Admin request to the captured credential", async () => {
    const calls: Array<{ headers: Headers }> = [];
    const fetchImpl = vi.fn<typeof fetch>(async (_input, init = {}) => {
      calls.push({ headers: new Headers(init.headers) });
      return Response.json({ items: [], next_after: null });
    });
    const credential = {
      accessToken: "original-session-token",
      revision: Symbol("original session"),
      assertCurrent() {},
    };
    const api = createFormerMemberLatePayoutApi(
      createApiClient({ baseUrl: "https://api.example", fetchImpl }),
      (captured) => createApiClient({
        baseUrl: "https://api.example",
        fetchImpl,
        accessTokenProvider: async () => captured,
      }),
    );

    await api.listBranch(branchId, undefined, 30, credential);
    expect(calls[0]?.headers.get("Authorization")).toBe("Bearer original-session-token");
  });

  it("rejects malformed identifiers, phone, PIN, digest, and decisions before transport", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const publicClient = createApiClient({ baseUrl: "https://api.example", fetchImpl });
    const api = createFormerMemberLatePayoutApi(publicClient, () => publicClient);
    expect(() => api.quote(clientToken, "bad", { previously_verified_phone: "+254712345678" })).toThrow();
    expect(() => api.quote(clientToken, entryId, { previously_verified_phone: "+254612345678" })).toThrow();
    expect(() => api.request(clientToken, entryId, {
      previously_verified_phone: "+254712345678", terms_sha256: digest, wallet_pin: "12x456",
    })).toThrow();
    expect(() => api.reviewBranchCase(branchId, caseId, {
      decision: "approve" as never, terms_sha256: digest,
    }, {
      accessToken: "test-token",
      revision: Symbol("test"),
      assertCurrent() {},
    })).toThrow();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
