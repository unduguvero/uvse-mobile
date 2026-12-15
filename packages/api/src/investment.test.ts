import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createInvestmentApi } from "./investment";

const cursor = "00000000-0000-4000-8000-000000000011";

describe("investment catalogue", () => {
  it("reads published opportunities through the protected client catalogue", async () => {
    const result = {
      items: [{
        opportunity_id: "00000000-0000-4000-8000-000000000012",
        version_id: "00000000-0000-4000-8000-000000000013",
        version: 2,
        scope_organization_id: "00000000-0000-4000-8000-000000000014",
        scope_kind: "branch",
        title: "Savings opportunity",
        sponsor_name: "Example Branch",
        provider_name: "Example Provider",
        terms: "Synthetic terms for this test.",
        terms_sha256: "a".repeat(64),
        risk_disclosure: "Synthetic risk disclosure for this test.",
        risk_sha256: "b".repeat(64),
        effective_at: "2026-12-01T00:00:00Z",
        expires_at: "2026-12-31T00:00:00Z",
      }],
      next_after: null,
      member_financial_blockers: ["kyc"],
      investment_actions_enabled: false,
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(`https://api.example/api/v1/client/grow/investment-opportunities?limit=25&after=${cursor}`);
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-access");
      expect(init?.method ?? "GET").toBe("GET");
      expect(init?.cache).toBe("no-store");
      return Response.json(result);
    });
    const api = createInvestmentApi(createApiClient({
      baseUrl: "https://api.example",
      accessTokenProvider: async () => "test-access",
      fetchImpl,
    }));
    await expect(api.readCatalogue(cursor)).resolves.toEqual(result);
    expect(() => api.readCatalogue("invalid")).toThrow();
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("rejects a catalogue that claims investments are enabled", async () => {
    const api = createInvestmentApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json({
        items: [],
        next_after: null,
        member_financial_blockers: [],
        investment_actions_enabled: true,
      })),
    }));
    await expect(api.readCatalogue()).rejects.toMatchObject({ code: "response_invalid" });
  });

  it("submits the sponsor, version and exact authorization review for publication", async () => {
    const sponsorId = "00000000-0000-4000-8000-000000000024";
    const draftId = "00000000-0000-4000-8000-000000000025";
    const review = {
      expected_version: 2,
      review_sha256: "d".repeat(64),
      confirm_provider_authorization: true,
    };
    const result = {
      draft_id: draftId,
      opportunity_id: "00000000-0000-4000-8000-000000000026",
      sponsor_id: sponsorId,
      sponsor_name: "Example Branch",
      scope_kind: "branch",
      drafter_id: "00000000-0000-4000-8000-000000000027",
      title: "Synthetic opportunity",
      provider_name: "Example Provider",
      provider_reference: "synthetic-provider",
      provider_authorization_reference: "synthetic-authorization",
      provider_authorization_sha256: "a".repeat(64),
      disclosure_reference: "synthetic-disclosure",
      terms: "Synthetic terms",
      terms_sha256: "b".repeat(64),
      risk_disclosure: "Synthetic disclosure",
      risk_sha256: "c".repeat(64),
      review_sha256: review.review_sha256,
      version: 2,
      effective_at: null,
      expires_at: "2026-12-31T00:00:00Z",
      created_at: "2026-12-01T00:00:00Z",
      published_effective_at: "2026-12-02T00:00:00Z",
      state: "published",
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(`https://api.example/api/v1/admin/grow/investment-sponsors/${sponsorId}/investment-drafts/${draftId}/approve`);
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("review-key-fixture");
      expect(JSON.parse(String(init?.body))).toEqual(review);
      return Response.json(result);
    });
    const api = createInvestmentApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
    await expect(api.publishDraft(sponsorId, draftId, review, "review-key-fixture")).resolves.toEqual(result);
  });
});
