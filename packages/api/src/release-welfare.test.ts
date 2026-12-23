import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createReleaseWelfareApi } from "./release-welfare";

const groupId = "00000000-0000-4000-8000-000000000101";
const proposalId = "00000000-0000-4000-8000-000000000102";
const fundId = proposalId;
const caseId = "00000000-0000-4000-8000-000000000103";
const digest = "a".repeat(64);

function clientFund() {
  return {
    fund_id: fundId,
    purpose: "education",
    currency: "KES",
    target_minor: "100000",
    recognized_funding_minor: "25000",
    target_met: false,
    restricted_balance_minor: "25000",
    closes_at: "2026-12-31T00:00:00Z",
    state: "open",
    allow_partial_before_target: false,
    residual_handling: "case_specific_hold",
    residual_disposition: null,
    approval_roles: ["cbo_admin", "branch_admin"],
    disclosure_sha256: digest,
    beneficiary_verified: true,
  };
}

function reviewItem() {
  return {
    case_id: caseId,
    proposal_id: proposalId,
    group_id: groupId,
    kind: "payout",
    amount_minor: "10000",
    case_sha256: digest,
    state: "pending",
    requested_at: "2026-12-15T10:00:00Z",
    purpose: "medical",
    target_minor: "100000",
    target_met: false,
    recognized_funding_minor: "25000",
    restricted_balance_minor: "25000",
    fund_state: "open",
    beneficiary_verified: true,
    allow_partial_before_target: false,
    residual_handling: "case_specific_hold",
    residual_disposition: null,
    cbo_decision: null,
    branch_decision: null,
  };
}

describe("scoped welfare transport", () => {
  it("uploads private proposal evidence with a replay key and keeps all proposal terms out of the URL", async () => {
    const terms = {
      beneficiary_id: "00000000-0000-4000-8000-000000000104",
      beneficiary_membership_id: "00000000-0000-4000-8000-000000000105",
      purpose: "medical" as const,
      target_minor: "12500",
      closes_at: "2026-12-31T20:59:59Z",
      allow_partial_before_target: true,
      allow_residual_beneficiary_payout: false,
    };
    const body = new Uint8Array([137, 80, 78, 71]).buffer;
    const key = "00000000-0000-4000-8000-000000000106";
    const receipt = { evidence_id: caseId, evidence_sha256: digest, media_type: "image/png", byte_size: 4 };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      expect(url.pathname).toBe(`/api/v1/admin/finance/groups/${groupId}/welfare-fund-proposals/evidence`);
      expect(url.search).toBe("");
      expect(headers.get("Idempotency-Key")).toBe(key);
      expect(JSON.parse(headers.get("X-UVSE-Welfare-Proposal") ?? "")).toEqual(terms);
      expect(headers.get("Content-Type")).toBe("image/png");
      expect(init?.cache).toBe("no-store");
      expect(init?.body).toBe(body);
      return Response.json(receipt, { status: 201 });
    });
    const api = createReleaseWelfareApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.uploadAdminProposalEvidence(groupId, terms, { body, contentType: "image/png" },
      key, new AbortController().signal)).resolves.toEqual(receipt);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("lists and reads only the selected Client's scoped funds with no-store GET requests", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(init?.method ?? "GET").toBe("GET");
      expect(init?.cache).toBe("no-store");
      if (String(input).endsWith(`/welfare-funds?limit=25&before_fund_id=${fundId}`)) {
        return Response.json({ items: [clientFund()], has_more: false, next_before_fund_id: null });
      }
      expect(String(input)).toBe(`https://api.example/api/v1/client/finance/welfare-funds/${fundId}`);
      return Response.json({
        fund_id: fundId,
        purpose: "education",
        currency: "KES",
        target_minor: "100000",
        recognized_funding_minor: "25000",
        target_met: false,
        restricted_balance_minor: "25000",
        closes_at: "2026-12-31T00:00:00Z",
        state: "open",
        allow_partial_before_target: false,
        residual_handling: "case_specific_hold",
        residual_disposition: null,
        approval_roles: ["cbo_admin", "branch_admin"],
        disclosure_sha256: digest,
      });
    });
    const api = createReleaseWelfareApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.listClientFunds(25, fundId)).resolves.toMatchObject({
      items: [{ fund_id: fundId, restricted_balance_minor: "25000", beneficiary_verified: true }],
      has_more: false,
    });
    await expect(api.readClientDisclosure(fundId)).resolves.toMatchObject({
      fund_id: fundId,
      disclosure_sha256: digest,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("binds wallet funding to one exact, retriable fund disclosure", async () => {
    const body = { amount_minor: 12500, disclosure_sha256: digest, wallet_pin: "123456" };
    const receipt = {
      contribution_id: caseId, fund_id: fundId, amount_minor: "12500", currency: "KES",
      disclosure_sha256: digest, journal_batch_id: groupId, posted_at: "2026-12-15T10:00:00Z",
    };
    const fetchImpl = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError())
      .mockResolvedValueOnce(Response.json(receipt))
      .mockResolvedValueOnce(Response.json({ ...receipt, fund_id: groupId }));
    const api = createReleaseWelfareApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
    const key = "welfare-test-contribution";
    await expect(api.contribute(fundId, body, key)).rejects.toThrow();
    await expect(api.contribute(fundId, body, key)).resolves.toEqual(receipt);
    await expect(api.contribute(fundId, body, key)).rejects.toMatchObject({ code: "response_invalid" });
    for (const [url, request] of fetchImpl.mock.calls) {
      expect(url).toBe(`https://api.example/api/v1/client/finance/welfare-funds/${fundId}/contributions`);
      expect(request).toMatchObject({ method: "POST", cache: "no-store", body: JSON.stringify(body) });
      expect(new Headers(request?.headers).get("Idempotency-Key")).toBe(key);
    }
  });

  it("rejects a Group fund discovery response that crosses the selected scope", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({
      items: [{
        proposal_id: proposalId,
        group_id: "00000000-0000-4000-8000-000000000199",
        purpose: "medical",
        target_minor: "100000",
        closes_at: "2026-12-31T00:00:00Z",
        state: "open",
        recognized_funding_minor: "0",
        target_met: false,
        restricted_balance_minor: "0",
        beneficiary_verified: false,
        allow_partial_before_target: false,
        residual_handling: "case_specific_hold",
        residual_disposition: null,
      }],
      has_more: false,
      next_before_proposal_id: null,
    }));
    const api = createReleaseWelfareApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.listAdminGroupFunds(groupId)).rejects.toMatchObject({ code: "response_invalid" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(() => api.listAdminGroupFunds("not-a-group-id")).toThrow("Invalid selected Group scope.");
  });

  it("reads Admin fund status with GET only on the route whose PUT opens custody", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(`https://api.example/api/v1/admin/finance/groups/${groupId}/welfare-fund-proposals/${proposalId}/fund`);
      expect(init?.method ?? "GET").toBe("GET");
      expect(init?.cache).toBe("no-store");
      return Response.json({
        proposal_id: proposalId,
        group_id: groupId,
        terms_sha256: digest,
        state: "open",
        currency: "KES",
        target_minor: "100000",
        recognized_funding_minor: "25000",
        target_met: false,
        restricted_balance_minor: "25000",
        closes_at: "2026-12-31T00:00:00Z",
        closed_at: null,
        residual_handling: "case_specific_hold",
      });
    });
    const api = createReleaseWelfareApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.readAdminFund(groupId, proposalId)).resolves.toMatchObject({
      proposal_id: proposalId,
      group_id: groupId,
      state: "open",
      restricted_balance_minor: "25000",
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("opens a fund separately with PUT and rejects a response for different proposal terms", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(`https://api.example/api/v1/admin/finance/groups/${groupId}/welfare-fund-proposals/${proposalId}/fund`);
      expect(init?.method).toBe("PUT");
      expect(init?.cache).toBe("no-store");
      return Response.json({
        proposal_id: proposalId,
        group_id: groupId,
        terms_sha256: "b".repeat(64),
        state: "open",
        currency: "KES",
        target_minor: "100000",
        recognized_funding_minor: "0",
        target_met: false,
        restricted_balance_minor: "0",
        closes_at: "2026-12-31T00:00:00Z",
        closed_at: null,
        residual_handling: "case_specific_hold",
      });
    });
    const api = createReleaseWelfareApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.openAdminFund(groupId, { proposal_id: proposalId, terms_sha256: digest },
      new AbortController().signal)).rejects.toMatchObject({ code: "response_invalid" });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("discovers only the selected Admin review queue and rejects evidence-bearing extras", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe("https://api.example/api/v1/admin/finance/welfare/review-queue?limit=25");
      expect(init?.method ?? "GET").toBe("GET");
      expect(init?.cache).toBe("no-store");
      return Response.json({ review_side: "cbo", items: [reviewItem()], has_more: false, next_before_case_id: null });
    });
    const api = createReleaseWelfareApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.listAdminReviewQueue(25)).resolves.toMatchObject({
      review_side: "cbo",
      items: [{ case_id: caseId, kind: "payout", cbo_decision: null, branch_decision: null }],
    });

    const invalidApi = createReleaseWelfareApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json({
        review_side: "cbo",
        items: [{ ...reviewItem(), beneficiary_id: "00000000-0000-4000-8000-000000000199" }],
        has_more: false,
        next_before_case_id: null,
      })),
    }));
    await expect(invalidApi.listAdminReviewQueue()).rejects.toMatchObject({ code: "response_invalid" });
  });
});
