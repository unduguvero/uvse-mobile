import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createFinanceApi } from "./finance";

const id = "00000000-0000-4000-8000-000000000001";

describe("FastAPI finance overview transport", () => {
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
});
