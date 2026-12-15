import { expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createProviderCorrectionsApi, type ProviderCorrection } from "./provider-corrections";

const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
const selected: ProviderCorrection = {
  correction_id: id(1),
  kind: "terminal_failure_hold_release",
  state: "proposed",
  version: 2,
  request_id: id(2),
  evidence_id: id(3),
  evidence_sha256: "a".repeat(64),
  terms_sha256: "b".repeat(64),
  amount_minor: "1500",
  platform_fee_minor: "0",
  wallet_account_id: id(8),
  currency: "KES",
  journal_lines: [],
  hold_id: id(4),
  proposed_by_id: id(5),
  decided_by_id: null,
  journal_batch_id: null,
  created_at: "2026-12-15T08:00:00Z",
};
const receipt: ProviderCorrection = { ...selected, state: "applied", version: 3, decided_by_id: id(6) };

it("sends the exact governed decision and checks the bound correction receipt", async () => {
  const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
    expect(new URL(String(input)).pathname).toBe(`/api/v1/admin/finance/provider-corrections/${selected.correction_id}/actions`);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("synthetic-correction-key");
    expect(JSON.parse(String(init?.body))).toEqual({
      action: "approve", expected_version: selected.version, terms_sha256: selected.terms_sha256,
    });
    return Response.json(receipt);
  });
  const api = createProviderCorrectionsApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
  await expect(api.decide(selected, "approve", "synthetic-correction-key")).resolves.toEqual(receipt);
});

it.each([
  { hold_id: id(7) },
  { wallet_account_id: id(9) },
  { amount_minor: "1501" },
  { evidence_sha256: "c".repeat(64) },
  { state: "proposed" },
])("rejects a receipt that differs from the reviewed correction", async (change) => {
  const api = createProviderCorrectionsApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl: vi.fn<typeof fetch>(async () => Response.json({ ...receipt, ...change })),
  }));
  await expect(api.decide(selected, "approve", "synthetic-correction-key")).rejects.toMatchObject({ code: "response_invalid" });
});
