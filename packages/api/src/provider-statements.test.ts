import type { ProviderStatementImport } from "@undugu/contracts";
import { expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createFinanceApi } from "./finance";
import { ProviderStatementImportSchema } from "./runtime-schemas";

const route = "/api/v1/admin/finance/provider-statements";
const batchId = "00000000-0000-4000-8000-000000000011";
const cursor = "00000000-0000-4000-8000-000000000012";
const key = "sandbox-statement-import";
const statement: ProviderStatementImport = {
  provider_key: "mpesa_daraja_stk",
  statement_reference: "test-export-stk",
  window_start: "2026-11-27T00:00:00Z",
  window_end: "2026-11-28T00:00:00Z",
  records: [{
    line_number: 1,
    record_kind: "deposit",
    provider_reference: "TESTSTK9835",
    direction: "credit",
    amount_minor: "9007199254740993",
    currency: "KES",
    occurred_at: "2026-11-27T12:00:00Z",
  }],
};

const batch = {
  batch_id: batchId,
  provider_key: statement.provider_key,
  statement_reference: statement.statement_reference,
  window_start: statement.window_start,
  window_end: statement.window_end,
  imported_at: "2026-11-29T00:00:00Z",
  source_sha256: "b".repeat(64),
  line_count: 1,
  job_status: "pending",
};

it("sends an exact minor-unit amount and reads uncached, cursor-scoped statement views", async () => {
  const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe(`Bearer ${"a".repeat(43)}`);
    expect(init?.cache).toBe("no-store");
    if (init?.method === "POST") {
      expect(url.pathname).toBe(route);
      expect(headers.get("Idempotency-Key")).toBe(key);
      expect(JSON.parse(String(init.body))).toEqual(statement);
      return Response.json(batch, { status: 201 });
    }
    expect(url.searchParams.get("limit")).toBe("20");
    expect(url.searchParams.get("before")).toBe(cursor);
    if (url.pathname === route) return Response.json({ items: [batch], next_before: null });
    expect(url.pathname).toBe(`${route}/${batchId}/findings`);
    return Response.json({ batch, run_id: null, items: [], next_before: null });
  });
  const finance = createFinanceApi(createApiClient({
    baseUrl: "https://api.example",
    accessTokenProvider: async () => "a".repeat(43),
    fetchImpl,
  }));
  await expect(finance.importProviderStatement(statement, key)).resolves.toEqual(batch);
  await expect(finance.readProviderStatementBatches(cursor)).resolves.toMatchObject({ items: [batch] });
  await expect(finance.readProviderStatementFindings(batchId, cursor)).resolves.toMatchObject({ run_id: null });
  expect(() => finance.importProviderStatement({ ...statement, records: [...statement.records, ...statement.records] }, key)).toThrow("Choose a valid normalized statement.");
  expect(() => finance.readProviderStatementFindings("../other")).toThrow("Invalid provider statement.");
  expect(fetchImpl).toHaveBeenCalledTimes(3);
});

it("discards findings returned for a different batch", async () => {
  const finance = createFinanceApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl: async () => Response.json({
      batch: { ...batch, batch_id: cursor },
      run_id: null,
      items: [],
      next_before: null,
    }),
  }));
  await expect(finance.readProviderStatementFindings(batchId)).rejects.toMatchObject({ code: "response_invalid" });
});

it("accepts an exact provider-clearing charge only on a normalized KES payout debit", () => {
  const charge = { amount_minor: "333", currency: "KES", debited_from: "b2c_clearing" } as const;
  const payout: ProviderStatementImport = {
    ...statement,
    provider_key: "mpesa_daraja_b2c",
    records: [{
      ...statement.records[0]!, record_kind: "payout", direction: "debit", provider_charge: charge,
    }],
  };
  expect(ProviderStatementImportSchema.parse(payout)).toEqual(payout);
  const reversal: ProviderStatementImport = {
    ...payout,
    records: [{ ...payout.records[0]!, record_kind: "payout_reversal", direction: "credit" }],
  };
  expect(ProviderStatementImportSchema.safeParse(reversal).success).toBe(false);
});
