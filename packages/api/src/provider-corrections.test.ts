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
const duplicateReady: ProviderCorrection = {
  ...selected,
  correction_id: id(21),
  kind: "duplicate_internal_posting",
  state: "ready",
  version: 1,
  request_id: id(22),
  evidence_id: id(23),
  evidence_sha256: "c".repeat(64),
  terms_sha256: "d".repeat(64),
  amount_minor: "10000",
  platform_fee_minor: "0",
  wallet_account_id: id(24),
  journal_lines: [
    { account_id: id(25), direction: "debit", amount_minor: "10000" },
    { account_id: id(26), direction: "credit", amount_minor: "10000" },
  ],
  hold_id: null,
  proposed_by_id: null,
  decided_by_id: null,
  journal_batch_id: null,
};

it("derives a ready duplicate candidate from the exact withdrawal request without a body", async () => {
  const key = "duplicate-evidence-key";
  const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
    expect(new URL(String(input)).pathname).toBe(
      `/api/v1/admin/finance/provider-corrections/duplicate-withdrawals/${duplicateReady.request_id}/evidence`,
    );
    expect(init?.method).toBe("POST");
    expect(init?.cache).toBe("no-store");
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"a".repeat(43)}`);
    expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(key);
    expect(init?.body).toBeUndefined();
    return Response.json(duplicateReady);
  });
  const api = createProviderCorrectionsApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl,
    accessTokenProvider: async () => "a".repeat(43),
  }));

  await expect(
    api.deriveDuplicateWithdrawalEvidence(duplicateReady.request_id, key),
  ).resolves.toEqual(duplicateReady);
  expect(fetchImpl).toHaveBeenCalledOnce();
});

it.each([
  { request_id: id(27) },
  { kind: "terminal_failure_hold_release" },
  { state: "proposed" },
])("rejects a derived response that is not the requested ready duplicate", async (change) => {
  const api = createProviderCorrectionsApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl: vi.fn<typeof fetch>(async () => Response.json({ ...duplicateReady, ...change })),
  }));

  await expect(
    api.deriveDuplicateWithdrawalEvidence(duplicateReady.request_id, "duplicate-evidence-key"),
  ).rejects.toMatchObject({ code: "response_invalid" });
});

it("lists duplicate candidates while retaining unavailable provider-charge evidence", async () => {
  const page = {
    items: [duplicateReady],
    next_before: null,
    evidence_unavailable: [{
      kind: "provider_charge_correction",
      reason: "provider_charge_reversal_proof_unavailable",
    }],
  };
  const api = createProviderCorrectionsApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl: vi.fn<typeof fetch>(async () => Response.json(page)),
  }));

  await expect(api.list("ready", undefined, new AbortController().signal)).resolves.toEqual(page);
});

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

it("keeps duplicate candidates in the existing exact approval decision flow", async () => {
  const selectedDuplicate: ProviderCorrection = {
    ...duplicateReady,
    state: "proposed",
    version: 2,
    proposed_by_id: id(28),
  };
  const duplicateReceipt: ProviderCorrection = {
    ...selectedDuplicate,
    state: "applied",
    version: 3,
    decided_by_id: id(29),
  };
  const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
    expect(new URL(String(input)).pathname).toBe(
      `/api/v1/admin/finance/provider-corrections/${selectedDuplicate.correction_id}/actions`,
    );
    expect(JSON.parse(String(init?.body))).toEqual({
      action: "approve",
      expected_version: selectedDuplicate.version,
      terms_sha256: selectedDuplicate.terms_sha256,
    });
    return Response.json(duplicateReceipt);
  });
  const api = createProviderCorrectionsApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

  await expect(
    api.decide(selectedDuplicate, "approve", "duplicate-approval-key"),
  ).resolves.toEqual(duplicateReceipt);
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
