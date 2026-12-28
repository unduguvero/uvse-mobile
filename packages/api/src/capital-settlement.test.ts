import { describe, expect, it, vi } from "vitest";
import { createCapitalSettlementApi } from "./capital-settlement";
import { createApiClient } from "./client";

const branchId = "00000000-0000-4000-8000-000000000010";
const quoteId = "00000000-0000-4000-8000-000000000011";

describe("client capital settlement", () => {
  it("accepts the exact quote and preserves its server review status", async () => {
    const request = { quote_sha256: "a".repeat(64), confirm_redemption: true, wallet_pin: "123456" };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(`https://api.example/api/v1/client/finance/share-capital/redemptions/${quoteId}/accept`);
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("synthetic-redemption-key");
      expect(JSON.parse(String(init?.body))).toEqual(request);
      return Response.json({
        quote_id: quoteId, custody_branch_id: branchId,
        issuer_id: "00000000-0000-4000-8000-000000000012",
        issuer_terms_id: "00000000-0000-4000-8000-000000000013",
        class_code: "example-class", units: 1, price_minor: "50000", gross_minor: "50000", net_minor: "50000",
        issuer_name: "Kawangware Branch",
        opened_at: "2026-12-15T00:00:00Z", expires_at: "2026-12-16T00:00:00Z", quote_sha256: request.quote_sha256,
        state: "branch_review", lots: [{ purchase_id: "00000000-0000-4000-8000-000000000014", units: 1 }],
      });
    });
    const api = createCapitalSettlementApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
    await expect(api.acceptRedemption(quoteId, request, "synthetic-redemption-key")).resolves.toMatchObject({ state: "branch_review" });
  });

  it("rejects malformed values in dividend receipts", async () => {
    const api = createCapitalSettlementApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json({
        items: [{ entitlement_id: quoteId, declaration_id: branchId, gross_minor: "100.00", withholding_minor: "0", net_minor: "100", paid_at: "2026-12-15" }],
        next_after: null,
      })),
    }));
    await expect(api.listOwnDividends()).rejects.toMatchObject({ code: "response_invalid" });
  });

  it("loads the member redemption history with an opaque server cursor", async () => {
    const quote = {
      quote_id: quoteId,
      issuer_id: "00000000-0000-4000-8000-000000000012",
      custody_branch_id: branchId,
      issuer_terms_id: "00000000-0000-4000-8000-000000000013",
      class_code: "example-class",
      units: 1,
      price_minor: "50000",
      gross_minor: "50000",
      deductions_minor: "0",
      net_minor: "50000",
      currency: "KES",
      opened_at: "2026-12-15T00:00:00Z",
      expires_at: "2026-12-16T00:00:00Z",
      settled_at: null,
      quote_sha256: "a".repeat(64),
      state: "settled",
      lots: [{ purchase_id: "00000000-0000-4000-8000-000000000014", units: 1 }],
      issuer_name: "Kawangware Branch",
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      expect(String(input)).toBe(
        `https://api.example/api/v1/client/finance/share-capital/redemptions?limit=25&after=${quoteId}`,
      );
      return Response.json({ items: [quote], next_after: null });
    });
    const api = createCapitalSettlementApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.listOwnRedemptions(quoteId)).resolves.toEqual({ items: [quote], next_after: null });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("rejects a redemption history row without the authoritative issuer name", async () => {
    const api = createCapitalSettlementApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json({
        items: [{
          quote_id: quoteId,
          issuer_id: "00000000-0000-4000-8000-000000000012",
          custody_branch_id: branchId,
          issuer_terms_id: "00000000-0000-4000-8000-000000000013",
          class_code: "example-class",
          units: 1,
          price_minor: "50000",
          gross_minor: "50000",
          net_minor: "50000",
          opened_at: "2026-12-15T00:00:00Z",
          expires_at: "2026-12-16T00:00:00Z",
          quote_sha256: "a".repeat(64),
          state: "settled",
          lots: [{ purchase_id: "00000000-0000-4000-8000-000000000014", units: 1 }],
        }],
        next_after: null,
      })),
    }));

    await expect(api.listOwnRedemptions()).rejects.toMatchObject({ code: "response_invalid" });
  });
});
