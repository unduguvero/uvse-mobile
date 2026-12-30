import { expect, it, vi } from "vitest";
import type { FixedDepositRolloverView } from "@undugu/contracts";
import { createApiClient } from "./client";
import { createFinanceApi } from "./finance";

const depositId = "00000000-0000-4000-8000-000000000732";
const offerDigest = "a".repeat(64);
const key = "fixed-deposit-rollover-test-key";
const terms = {
  policy_version: 1,
  currency: "KES" as const,
  principal_minor: "100493",
  term_days: 90,
  annual_rate_basis_points: 200,
  interest_minor: "495",
  maturity_amount_minor: "100988",
  early_withdrawal_allowed: false as const,
  maturity_destination: "source_wallet" as const,
  terms_digest: "b".repeat(64),
};

function view(state: FixedDepositRolloverView["state"]) {
  const hasOffer = state !== "closed";
  const resolved = state === "revoked" || state === "wallet" || state === "rolled_over";
  return {
    deposit_id: depositId,
    state,
    authorization_expires_at: "2027-02-27T12:40:00Z",
    offer_digest: hasOffer ? offerDigest : null,
    next_terms: hasOffer ? terms : null,
    authorized_at: state === "available" || state === "closed" ? null : "2026-12-01T12:00:00Z",
    resolved_at: resolved ? "2026-12-02T12:00:00Z" : null,
    renewed_deposit_id: state === "rolled_over" ? "00000000-0000-4000-8000-000000000734" : null,
    reason: null,
  };
}

it("reads, authorizes, and revokes a scoped fixed-deposit rollover with exact terms", async () => {
  const calls: Array<{ path: string; init?: RequestInit }> = [];
  const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
    const path = new URL(String(input)).pathname;
    calls.push({ path, init });
    if (path.endsWith("/authorize")) return Response.json(view("authorized"));
    if (path.endsWith("/revoke")) return Response.json(view("revoked"));
    return Response.json(view("available"));
  });
  const finance = createFinanceApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

  await expect(finance.readFixedDepositRollover(depositId)).resolves.toEqual(view("available"));
  await expect(finance.authorizeFixedDepositRollover(depositId, offerDigest, "123456", key, true))
    .resolves.toEqual(view("authorized"));
  await expect(finance.revokeFixedDepositRollover(depositId, offerDigest, "123456", `${key}-revoke`))
    .resolves.toEqual(view("revoked"));

  expect(calls.map(({ path }) => path)).toEqual([
    `/api/v1/client/finance/fixed-deposits/${depositId}/rollover`,
    `/api/v1/client/finance/fixed-deposits/${depositId}/rollover/authorize`,
    `/api/v1/client/finance/fixed-deposits/${depositId}/rollover/revoke`,
  ]);
  expect(calls[0]?.init?.cache).toBe("no-store");
  expect(JSON.parse(String(calls[1]?.init?.body))).toEqual({
    wallet_pin: "123456", offer_digest: offerDigest, accept_terms: true,
  });
  expect(new Headers(calls[1]?.init?.headers).get("Idempotency-Key")).toBe(key);
  expect(JSON.parse(String(calls[2]?.init?.body))).toEqual({ wallet_pin: "123456", offer_digest: offerDigest });
  expect(new Headers(calls[2]?.init?.headers).get("Idempotency-Key")).toBe(`${key}-revoke`);
});

it("rejects invalid rollover commands before making a request", () => {
  const fetchImpl = vi.fn<typeof fetch>();
  const finance = createFinanceApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
  expect(() => finance.readFixedDepositRollover("../other")).toThrow("Invalid fixed deposit.");
  expect(() => finance.authorizeFixedDepositRollover(depositId, offerDigest, "123456", key, false))
    .toThrow("Invalid fixed-deposit rollover authorization.");
  expect(() => finance.revokeFixedDepositRollover(depositId, "invalid", "123456", key))
    .toThrow("Invalid fixed-deposit rollover revocation.");
  expect(fetchImpl).not.toHaveBeenCalled();
});

it("rejects a rollover response that names a different deposit", async () => {
  const finance = createFinanceApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl: async () => Response.json({ ...view("available"), deposit_id: "00000000-0000-4000-8000-000000000733" }),
  }));
  await expect(finance.readFixedDepositRollover(depositId)).rejects.toMatchObject({ code: "response_invalid" });
});

it("binds a rollover write to the credential proven for the current request", async () => {
  let current = true;
  const token = "a".repeat(43);
  const credential = {
    accessToken: token,
    revision: Symbol("credential-revision"),
    assertCurrent() {
      if (!current) throw new Error("The proven credential was revoked.");
    },
  };
  const fetchImpl = vi.fn<typeof fetch>(async (_input, init) => {
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${token}`);
    return Response.json(view("authorized"));
  });
  const finance = createFinanceApi(
    createApiClient({ baseUrl: "https://api.example", fetchImpl, accessTokenProvider: async () => "b".repeat(43) }),
    (bound) => createApiClient({ baseUrl: "https://api.example", fetchImpl, accessTokenProvider: async () => bound }),
  );

  await expect(finance.authorizeFixedDepositRollover(depositId, offerDigest, "123456", key, true, credential))
    .resolves.toMatchObject({ state: "authorized" });
  current = false;
  expect(() => finance.revokeFixedDepositRollover(depositId, offerDigest, "123456", key, credential))
    .toThrow("The proven credential was revoked.");
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

it("accepts authoritative closed, wallet, and rolled-over terminal states", async () => {
  for (const state of ["closed", "wallet", "rolled_over"] as const) {
    const finance = createFinanceApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: async () => Response.json(view(state)),
    }));
    await expect(finance.readFixedDepositRollover(depositId)).resolves.toEqual(view(state));
  }
});
