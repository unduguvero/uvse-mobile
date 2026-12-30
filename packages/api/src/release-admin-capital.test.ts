import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createReleaseAdminCapitalApi } from "./release-admin-capital";

const branchId = "00000000-0000-4000-8000-000000000010";
const quoteId = "00000000-0000-4000-8000-000000000011";
const purchaseId = "00000000-0000-4000-8000-000000000012";
const quoteDigest = "a".repeat(64);
const requestDigest = "b".repeat(64);
const fundingEvidence = {
  funding_evidence_id: "00000000-0000-4000-8000-000000000017",
  funding_evidence_sha256: "c".repeat(64),
};
const issuerId = "00000000-0000-4000-8000-000000000013";
const issuerName = "Undugu Vero Foundation";

function quote(state: "branch_review" | "foundation_review" | "funding_pending" | "settled" = "branch_review") {
  return {
    quote_id: quoteId,
    issuer_id: "00000000-0000-4000-8000-000000000013",
    custody_branch_id: branchId,
    issuer_terms_id: "00000000-0000-4000-8000-000000000014",
    class_code: "ordinary",
    units: 1,
    price_minor: "50000",
    gross_minor: "50000",
    net_minor: "50000",
    currency: "KES",
    opened_at: "2026-12-15T00:00:00Z",
    expires_at: "2026-12-16T00:00:00Z",
    quote_sha256: quoteDigest,
    state,
    lots: [{ purchase_id: purchaseId, units: 1 }],
  };
}

function funding(state: "awaiting_branch" | "awaiting_foundation" | "approved" | "settled" = "approved") {
  return {
    quote_id: quoteId,
    request_sha256: requestDigest,
    currency: "KES",
    amount_minor: "50000",
    reserve_floor_minor: "500000",
    expires_at: "2026-12-16T00:00:00Z",
    state,
    funding_batch_id: state === "settled" ? "00000000-0000-4000-8000-000000000015" : null,
    settlement_batch_id: state === "settled" ? "00000000-0000-4000-8000-000000000016" : null,
  };
}

describe("Admin share capital review transport", () => {
  it("lists only the requested Branch queue with a validated page cursor", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      expect(String(input)).toBe(
        `https://api.example/api/v1/admin/finance/share-capital/issuers/${branchId}/redemptions?limit=25&after=${quoteId}`,
      );
      return Response.json({ items: [quote()], next_after: null });
    });
    const api = createReleaseAdminCapitalApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.listRedemptions(branchId, quoteId)).resolves.toMatchObject({
      items: [{ quote_id: quoteId, custody_branch_id: branchId, state: "branch_review" }],
      next_after: null,
    });
    expect(() => api.listRedemptions("not-a-uuid")).toThrow("Invalid share issuer Branch identifier.");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("posts the exact quote digest, decision, side and idempotency key", async () => {
    const body = {
      quote_sha256: quoteDigest,
      decision: "approved" as const,
      confirm_unencumbered: true,
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(
        `https://api.example/api/v1/admin/finance/share-capital/issuers/${branchId}/redemptions/${quoteId}/review/branch`,
      );
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("synthetic-capital-review-key");
      expect(JSON.parse(String(init?.body))).toEqual(body);
      return Response.json(quote("foundation_review"));
    });
    const api = createReleaseAdminCapitalApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.reviewRedemption(branchId, quoteId, "branch", body, "synthetic-capital-review-key"))
      .resolves.toMatchObject({ state: "foundation_review", quote_sha256: quoteDigest });
  });

  it("reads and settles only an approved funding request using its returned digest", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (init?.method === "POST") {
        expect(url).toBe(
          `https://api.example/api/v1/admin/finance/share-capital/issuers/${branchId}/redemptions/${quoteId}/funding/settle`,
        );
        expect(new Headers(init.headers).get("Idempotency-Key")).toBe("synthetic-capital-settle-key");
        expect(JSON.parse(String(init.body))).toEqual({ request_sha256: requestDigest });
        return Response.json({ ...funding("settled"), ...fundingEvidence });
      }
      expect(url).toBe(
        `https://api.example/api/v1/admin/finance/share-capital/issuers/${branchId}/redemptions/${quoteId}/funding`,
      );
      return Response.json(funding());
    });
    const api = createReleaseAdminCapitalApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
    const approved = await api.readFunding(branchId, quoteId, "50000");
    expect(approved.state).toBe("approved");
    await expect(api.settleFunding(branchId, quoteId, "50000", { request_sha256: approved.request_sha256 }, "synthetic-capital-settle-key"))
      .resolves.toMatchObject({
        state: "settled", settlement_batch_id: "00000000-0000-4000-8000-000000000016", ...fundingEvidence,
      });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("rejects funding responses bound to a different quote", async () => {
    const api = createReleaseAdminCapitalApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json({ ...funding(), quote_id: branchId })),
    }));
    await expect(api.readFunding(branchId, quoteId, "50000")).rejects.toMatchObject({ code: "response_invalid" });
  });

  it("rejects protected evidence references on the ordinary funding summary", async () => {
    const api = createReleaseAdminCapitalApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json({ ...funding(), ...fundingEvidence })),
    }));
    await expect(api.readFunding(branchId, quoteId, "50000")).rejects.toMatchObject({ code: "response_invalid" });
  });

  it("rejects a funding summary with a different amount than the selected quote", async () => {
    const api = createReleaseAdminCapitalApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json({ ...funding(), amount_minor: "55000" })),
    }));
    await expect(api.readFunding(branchId, quoteId, "50000")).rejects.toMatchObject({ code: "response_invalid" });
  });

  it("reads the canonical issuer name without caching and binds the issuer id to the selected quote", async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(
        `https://api.example/api/v1/admin/finance/share-capital/issuers/${branchId}/redemptions/${quoteId}/issuer`,
      );
      expect(init?.cache).toBe("no-store");
      expect(init?.signal).toBe(controller.signal);
      return Response.json({ issuer_id: issuerId, issuer_name: issuerName });
    });
    const api = createReleaseAdminCapitalApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.readRedemptionIssuer(branchId, quoteId, issuerId, controller.signal)).resolves.toEqual({
      issuer_id: issuerId,
      issuer_name: issuerName,
    });
    expect(() => api.readRedemptionIssuer("not-a-uuid", quoteId, issuerId)).toThrow(
      "Invalid share issuer Branch identifier.",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("rejects an issuer view that does not match the selected quote or is malformed", async () => {
    for (const response of [
      { issuer_id: "00000000-0000-4000-8000-000000000099", issuer_name: issuerName },
      { issuer_id: issuerId, issuer_name: "   " },
      { issuer_id: issuerId, issuer_name: issuerName, organization_id: branchId },
    ]) {
      const api = createReleaseAdminCapitalApi(createApiClient({
        baseUrl: "https://api.example",
        fetchImpl: vi.fn<typeof fetch>(async () => Response.json(response)),
      }));
      await expect(api.readRedemptionIssuer(branchId, quoteId, issuerId)).rejects.toMatchObject({
        code: "response_invalid",
      });
    }
  });

  it.each([{ request_sha256: "d".repeat(64) }, { amount_minor: "55000" }])(
    "rejects a settlement receipt that differs from the exact confirmed request",
    async (changed) => {
      const api = createReleaseAdminCapitalApi(createApiClient({
        baseUrl: "https://api.example",
        fetchImpl: vi.fn<typeof fetch>(async () => Response.json({ ...funding("settled"), ...fundingEvidence, ...changed })),
      }));
      await expect(api.settleFunding(branchId, quoteId, "50000", { request_sha256: requestDigest }, "synthetic-capital-settle-key"))
        .rejects.toMatchObject({ code: "response_invalid" });
    },
  );
});
