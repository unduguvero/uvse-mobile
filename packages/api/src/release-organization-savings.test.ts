import { describe, expect, it, vi } from "vitest";
import { ApiError, createApiClient } from "./client";
import { createReleaseOrganizationSavingsApi } from "./release-organization-savings";

const organizationId = "00000000-0000-4000-8000-000000000001";
const receiptId = "00000000-0000-4000-8000-000000000002";
const journalId = "00000000-0000-4000-8000-000000000003";
const requestId = "00000000-0000-4000-8000-000000000004";
const cursorId = "00000000-0000-4000-8000-000000000005";
const key = "organization-savings-attempt-1";
const digest = "a".repeat(64);
const now = "2026-12-15T08:00:00Z";

const terms = {
  organization_id: organizationId,
  organization_kind: "group",
  owner: "organization",
  currency: "KES",
  disclosure_sha256: digest,
};
const contribution = {
  contribution_id: receiptId,
  organization_id: organizationId,
  journal_batch_id: journalId,
  amount_minor: "1200",
  currency: "KES",
  owner: "organization",
  disclosure_sha256: digest,
  posted_at: now,
};
const statement = {
  organization_id: organizationId,
  organization_kind: "group",
  purpose: "group_savings",
  state: "active",
  currency: "KES",
  posted_minor: "1200",
  items: [{ entry_id: receiptId, posted_at: now, direction: "credit", amount_minor: "1200" }],
  next_before: receiptId,
};
const funding = {
  request_id: requestId,
  organization_id: organizationId,
  amount_minor: "5000",
  currency: "KES",
  state: "pending",
  movement: "funding",
  terms_sha256: digest,
  required_approvals: 2,
  completed_approvals: 0,
  expires_at: "2026-12-16T08:00:00Z",
  journal_batch_id: null,
  posted_at: null,
};

function api(fetchImpl: typeof fetch) {
  return createReleaseOrganizationSavingsApi(createApiClient({
    baseUrl: "https://api.example",
    accessTokenProvider: async () => "a".repeat(43),
    fetchImpl,
  }));
}

describe("release organization savings API", () => {
  it("does not dispatch a queued contribution after its signal is aborted during credential acquisition", async () => {
    let provideCredential: (value: string) => void = () => {};
    const credential = new Promise<string>((resolve) => { provideCredential = resolve; });
    const fetchImpl = vi.fn<typeof fetch>();
    const savings = createReleaseOrganizationSavingsApi(createApiClient({
      baseUrl: "https://api.example", fetchImpl, accessTokenProvider: () => credential,
    }));
    const controller = new AbortController();
    const pending = savings.contributeClientSavings(organizationId, 1200, "123456", digest, key, controller.signal);
    const rejected = expect(pending).rejects.toThrow("Request aborted before dispatch.");
    controller.abort();
    provideCredential("a".repeat(43));
    await rejected;
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("reads the scoped disclosure and posts an exact accepted own-wallet contribution", async () => {
    const requests: Array<{ url: URL; init?: RequestInit }> = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      requests.push({ url, init });
      if (url.pathname.endsWith("/member-funding")) return Response.json(terms);
      if (url.pathname.endsWith("/member-contributions")) return Response.json(contribution, { status: 201 });
      return Response.json(contribution);
    });
    const organizationSavings = api(fetchImpl);

    await expect(organizationSavings.readClientFundingTerms(organizationId)).resolves.toEqual(terms);
    await expect(organizationSavings.contributeClientSavings(organizationId, 1200, "123456", digest, key)).resolves.toEqual(contribution);
    await expect(organizationSavings.readOwnContribution(organizationId, receiptId)).resolves.toEqual(contribution);

    expect(requests.map(({ url }) => url.pathname)).toEqual([
      `/api/v1/client/finance/organization-savings/${organizationId}/member-funding`,
      `/api/v1/client/finance/organization-savings/${organizationId}/member-contributions`,
      `/api/v1/client/finance/organization-savings/${organizationId}/member-contributions/${receiptId}`,
    ]);
    expect(requests.every(({ init }) => init?.cache === "no-store")).toBe(true);
    expect(new Headers(requests[1]?.init?.headers).get("Idempotency-Key")).toBe(key);
    expect(JSON.parse(String(requests[1]?.init?.body))).toEqual({
      amount_minor: 1200,
      wallet_pin: "123456",
      disclosure_sha256: digest,
      accepts_organization_ownership: true,
    });
  });

  it("reads a scoped Admin ledger statement and funding queue, then records a terms-bound independent decision", async () => {
    const requests: Array<{ url: URL; init?: RequestInit }> = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      requests.push({ url, init });
      if (url.pathname.endsWith("/savings")) return Response.json(statement);
      if (url.pathname.endsWith("/funding-requests")) return Response.json({ items: [funding], next_after: null });
      return Response.json({ ...funding, state: "posted", completed_approvals: 2, journal_batch_id: journalId, posted_at: now });
    });
    const organizationSavings = api(fetchImpl);

    await expect(organizationSavings.readAdminStatement(organizationId, cursorId, 20)).resolves.toEqual(statement);
    await expect(organizationSavings.listAdminWalletFunding(organizationId, "funding", cursorId, 10)).resolves.toEqual({ items: [funding], next_after: null });
    await expect(organizationSavings.reviewAdminWalletFunding(
      organizationId,
      "funding",
      requestId,
      { approve: true, terms_sha256: digest },
      key,
    )).resolves.toMatchObject({ state: "posted", completed_approvals: 2 });

    expect(requests[0]?.url.search).toBe(`?limit=20&before=${cursorId}`);
    expect(requests[1]?.url.search).toBe(`?limit=10&after=${cursorId}`);
    expect(requests[2]?.url.pathname).toBe(`/api/v1/admin/finance/organization-savings/${organizationId}/funding-requests/${requestId}/decisions`);
    expect(new Headers(requests[2]?.init?.headers).get("Idempotency-Key")).toBe(key);
    expect(JSON.parse(String(requests[2]?.init?.body))).toEqual({ approve: true, terms_sha256: digest });
  });

  it("rejects malformed or cross-scope receipts and validates decision reasons before sending", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ ...contribution, amount_minor: "3000" }, { status: 201 }));
    const organizationSavings = api(fetchImpl);

    await expect(organizationSavings.contributeClientSavings(organizationId, 1200, "123456", digest, key)).rejects.toMatchObject({
      code: "response_invalid",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(() => organizationSavings.reviewAdminWalletFunding(
      organizationId,
      "funding",
      requestId,
      { approve: false, terms_sha256: digest },
      key,
    )).toThrow("A reason is required to decline");
    expect(() => organizationSavings.readAdminStatement("../other")).toThrow("Invalid organization savings scope");
  });

  it("rejects a disclosure or statement that does not match the selected organization", async () => {
    const organizationSavings = api(async (input) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith("/member-funding")) return Response.json({ ...terms, organization_id: receiptId });
      return Response.json({ ...statement, organization_id: receiptId });
    });

    await expect(organizationSavings.readClientFundingTerms(organizationId)).rejects.toBeInstanceOf(ApiError);
    await expect(organizationSavings.readAdminStatement(organizationId)).rejects.toMatchObject({ code: "response_invalid" });
  });
});
