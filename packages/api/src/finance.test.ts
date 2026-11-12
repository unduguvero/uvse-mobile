import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createFinanceApi } from "./finance";

const id = "00000000-0000-4000-8000-000000000001";

describe("FastAPI finance overview transport", () => {
  it("sends idempotency keys for Admin policy draft and publish mutations", async () => {
    const policyId = "00000000-0000-4000-8000-000000000010";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe(`Bearer ${"a".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      if (url.pathname.endsWith("/fee/drafts")) {
        expect(headers.get("Idempotency-Key")).toBe("fee-draft-request-key");
        expect(JSON.parse(String(init?.body))).toEqual({
          expected_version: 1,
          threshold_minor: 20_000,
          rate_basis_points: 250,
        });
        return Response.json(
          {
            policy_id: policyId,
            policy_type: "fee",
            version: 2,
            state: "draft",
            effective_at: null,
          },
          { status: 201 },
        );
      }
      if (url.pathname.endsWith("/approval/drafts")) {
        expect(headers.get("Idempotency-Key")).toBe("approval-draft-request-key");
        expect(JSON.parse(String(init?.body))).toEqual({
          expected_version: 1,
          tiers: [
            { minimum_amount_minor: 0, additional_approvals: 0 },
            { minimum_amount_minor: 500_000, additional_approvals: 2 },
          ],
        });
        return Response.json(
          {
            policy_id: "00000000-0000-4000-8000-000000000011",
            policy_type: "approval",
            version: 2,
            state: "draft",
            effective_at: null,
          },
          { status: 201 },
        );
      }
      expect(url.pathname).toBe(`/api/v1/admin/finance/policies/fee/${policyId}/publish`);
      expect(headers.get("Idempotency-Key")).toBe("fee-publish-request-key");
      return Response.json({
        policy_id: policyId,
        policy_type: "fee",
        version: 2,
        state: "published",
        effective_at: "2026-11-12T10:00:00Z",
      });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createFinanceApi(client);
    await expect(
      api.createAdminFeePolicyDraft(
        { expected_version: 1, threshold_minor: 20_000, rate_basis_points: 250 },
        "fee-draft-request-key",
      ),
    ).resolves.toMatchObject({ policy_id: policyId, state: "draft" });
    await expect(
      api.createAdminApprovalPolicyDraft(
        {
          expected_version: 1,
          tiers: [
            { minimum_amount_minor: 0, additional_approvals: 0 },
            { minimum_amount_minor: 500_000, additional_approvals: 2 },
          ],
        },
        "approval-draft-request-key",
      ),
    ).resolves.toMatchObject({
      policy_id: "00000000-0000-4000-8000-000000000011",
      state: "draft",
    });
    await expect(
      api.publishAdminFinancePolicy(
        "fee",
        policyId,
        { expected_version: 2 },
        "fee-publish-request-key",
      ),
    ).resolves.toMatchObject({ policy_id: policyId, state: "published" });
    expect(() =>
      api.createAdminFeePolicyDraft(
        { expected_version: 1, threshold_minor: 20_000, rate_basis_points: 250 },
        "short",
      ),
    ).toThrow("Invalid finance request key.");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("creates, reads, and validates Client finance quotes without caching", async () => {
    const quoteId = "00000000-0000-4000-8000-000000000002";
    const response = {
      quote_id: quoteId,
      operation: "withdrawal",
      source_wallet_id: id,
      destination_wallet_id: null,
      amount_minor: "20100",
      platform_fee_minor: "402",
      provider_charge_minor: "0",
      total_debit_minor: "20502",
      fee_policy_version: 1,
      approval_policy_version: 1,
      required_source_approvals: 0,
      snapshot_digest: "a".repeat(64),
      state: "issued",
      created_at: "2026-11-12T10:00:00Z",
      expires_at: "2026-11-12T10:05:00Z",
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"c".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      if (url.pathname === "/api/v1/client/finance/quotes") {
        expect(init?.method).toBe("POST");
        expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("request-key-123456");
        expect(JSON.parse(String(init?.body))).toMatchObject({
          operation: "withdrawal",
          amount_minor: "20100",
        });
        return Response.json(response, { status: 201 });
      }
      if (url.pathname.endsWith("/validate"))
        return Response.json({ valid: true, reason: "current" });
      expect(url.pathname).toBe(`/api/v1/client/finance/quotes/${quoteId}`);
      return Response.json(response);
    });
    const api = createFinanceApi(
      createApiClient({
        baseUrl: "https://api.example",
        fetchImpl,
        accessTokenProvider: async () => "c".repeat(43),
      }),
    );
    const quote = await api.createClientFinanceQuote(
      { operation: "withdrawal", source_wallet_id: id, amount_minor: "20100" },
      "request-key-123456",
    );
    expect(quote.total_debit_minor).toBe("20502");
    await expect(api.readClientFinanceQuote(quoteId)).resolves.toMatchObject({
      quote_id: quoteId,
    });
    await expect(api.validateClientFinanceQuote(quoteId)).resolves.toEqual({
      valid: true,
      reason: "current",
    });
    expect(() => api.readClientFinanceQuote("invalid")).toThrow("Invalid finance quote.");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("reads a Client wallet and statement using the protected audience route", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v1/client/finance");
      expect(url.searchParams.get("cursor")).toBe(id);
      expect(url.searchParams.get("limit")).toBe("20");
      expect(url.searchParams.get("search")).toBe("transfer");
      expect(url.searchParams.get("direction")).toBe("credit");
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"c".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      return Response.json({
        wallet: {
          wallet_id: id,
          owner_kind: "personal",
          organization_id: null,
          organization_name: null,
          currency: "KES",
          posted_minor: "20300",
          held_minor: "300",
          available_minor: "20000",
          version: 4,
        },
        metrics: { period_days: 30, inflow_minor: "2300", outflow_minor: "1200" },
        items: [],
        next_cursor: null,
      });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "c".repeat(43),
    });
    const api = createFinanceApi(client);
    await expect(api.readClientFinance(id, 20, " transfer ", "credit")).resolves.toMatchObject({
      wallet: { posted_minor: "20300", available_minor: "20000", currency: "KES" },
      items: [],
    });
    expect(() => api.readClientFinance("invalid")).toThrow("Invalid finance page cursor.");
    expect(() => api.readClientFinance(undefined, 101)).toThrow("Invalid finance page size.");
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("reads a scoped Admin organization wallet from its protected route", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v1/admin/finance");
      expect(url.searchParams.get("organization_id")).toBe(id);
      expect(url.searchParams.get("direction")).toBe("debit");
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"a".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      return Response.json({
        wallet: {
          wallet_id: id,
          owner_kind: "group",
          organization_id: id,
          organization_name: "Athena Group",
          currency: "KES",
          posted_minor: "0",
          held_minor: "0",
          available_minor: "0",
          version: 1,
        },
        items: [],
        next_cursor: null,
      });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
      await expect(createFinanceApi(client).readAdminFinance(id, undefined, 50, undefined, "debit")).resolves.toMatchObject({
      wallet: { owner_kind: "group", organization_id: id, available_minor: "0" },
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("submits Client transfers and loads scoped Admin approvals through FastAPI", async () => {
    const requestId = "00000000-0000-4000-8000-000000000020";
    const payload = {
      request_id: requestId,
      operation: "internal_transfer",
      source_wallet_id: id,
      destination_wallet_id: "00000000-0000-4000-8000-000000000002",
      source_organization_id: id,
      amount_minor: "10000",
      platform_fee_minor: "0",
      total_debit_minor: "10000",
      state: "pending_approval",
      required_approvals: 1,
      completed_approvals: 0,
      approval_policy_version: 1,
      justification: "Group transfer",
      journal_batch_id: null,
      created_at: "2026-11-12T10:00:00Z",
      expires_at: "2026-11-13T10:00:00Z",
      settled_at: null,
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      if (url.pathname.endsWith("transfer-destinations")) {
        expect(init?.cache).toBe("no-store");
        return Response.json({ items: [{ wallet_id: id, organization_id: id, organization_kind: "group", organization_name: "Athena Group", can_initiate: true }] });
      }
      if (url.pathname === "/api/v1/client/finance/requests" && init?.method === "POST") {
        expect(headers.get("Idempotency-Key")).toBe("finance-request-create-key");
        expect(JSON.parse(String(init.body))).toEqual({ quote_id: id, wallet_pin: "123456", justification: "Group transfer" });
        return Response.json(payload, { status: 201 });
      }
      if (url.pathname === "/api/v1/admin/finance/requests") {
        expect(url.searchParams.get("organization_id")).toBe(id);
        return Response.json({ items: [payload], next_cursor: null });
      }
      expect(url.pathname).toBe(`/api/v1/admin/finance/requests/${requestId}/decision`);
      expect(headers.get("Idempotency-Key")).toBe("finance-request-decision-key");
      expect(JSON.parse(String(init?.body))).toEqual({ approve: true });
      return Response.json({ request: { ...payload, state: "posted", completed_approvals: 1 }, completed_approvals: 1 });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createFinanceApi(client);
    await expect(api.readClientFinanceTransferDestinations()).resolves.toMatchObject({
      items: [{ organization_name: "Athena Group", can_initiate: true }],
    });
    await expect(api.createClientFinanceRequest({ quote_id: id, wallet_pin: "123456", justification: "Group transfer" }, "finance-request-create-key")).resolves.toMatchObject({ request_id: requestId, state: "pending_approval" });
    await expect(api.readAdminFinanceRequests(id)).resolves.toMatchObject({ items: [{ request_id: requestId }] });
    await expect(api.decideAdminFinanceRequest(requestId, { approve: true }, "finance-request-decision-key")).resolves.toMatchObject({ request: { state: "posted" }, completed_approvals: 1 });
    expect(() => api.createClientFinanceRequest({ quote_id: id, wallet_pin: "bad", justification: null }, "finance-request-create-key")).toThrow("Enter your six-digit Wallet PIN.");
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });
});
