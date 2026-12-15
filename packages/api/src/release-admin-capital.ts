import type { OpenApiOperations } from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

type ProtectedClient = ReturnType<typeof createApiClient>;
type RedemptionPage = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions"]["get"]["responses"]["200"];
type RedemptionReview = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions/{quote_id}/review/{side}"]["post"]["requestBody"];
type FundingView = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions/{quote_id}/funding"]["get"]["responses"]["200"];
type FundingSettlement = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions/{quote_id}/funding/settle"]["post"]["requestBody"];

const uuid = z.string().uuid();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const dateTime = z.iso.datetime({ offset: true });
const money = z.string().regex(/^(0|[1-9][0-9]{0,18})$/);
const redemption = z.strictObject({
  quote_id: uuid,
  issuer_id: uuid,
  custody_branch_id: uuid,
  issuer_terms_id: uuid,
  class_code: z.string().min(1).max(32),
  units: z.number().int().positive(),
  price_minor: money,
  gross_minor: money,
  deductions_minor: z.literal("0").optional(),
  net_minor: money,
  currency: z.literal("KES").optional(),
  opened_at: dateTime,
  expires_at: dateTime,
  settled_at: dateTime.nullable().optional(),
  quote_sha256: digest,
  state: z.enum(["quoted", "branch_review", "foundation_review", "funding_pending", "rejected", "expired", "settled"]),
  lots: z.array(z.strictObject({ purchase_id: uuid, units: z.number().int().positive() })).max(500),
});
const redemptionPage = z.strictObject({
  items: z.array(redemption).max(50),
  next_after: uuid.nullable(),
}) satisfies z.ZodType<RedemptionPage>;
const funding = z.strictObject({
  quote_id: uuid,
  request_sha256: digest,
  currency: z.literal("KES").optional(),
  amount_minor: money,
  reserve_floor_minor: money,
  expires_at: dateTime,
  state: z.enum(["awaiting_branch", "awaiting_foundation", "approved", "settled", "rejected", "expired"]),
  funding_batch_id: uuid.nullable().optional(),
  settlement_batch_id: uuid.nullable().optional(),
}) satisfies z.ZodType<FundingView>;

function assertUuid(value: string, label: string) {
  if (!uuid.safeParse(value).success) throw new Error(`Invalid ${label}.`);
}

function assertPage(after: string | undefined, limit: number) {
  if (after !== undefined) assertUuid(after, "share redemption page cursor");
  if (!Number.isInteger(limit) || limit < 1 || limit > 50)
    throw new Error("Invalid share redemption page size.");
}

function assertKey(key: string) {
  if (key.length < 16 || key.length > 128)
    throw new Error("Invalid share capital action key.");
}

/** Scoped Admin share-redemption review and already-prepared funding status transport. */
export function createReleaseAdminCapitalApi(protectedClient: ProtectedClient) {
  const root = (branchId: string) => {
    assertUuid(branchId, "share issuer Branch identifier");
    return `/api/v1/admin/finance/share-capital/issuers/${branchId}/redemptions`;
  };

  return {
    listRedemptions(branchId: string, after?: string, limit = 25, signal?: AbortSignal) {
      assertPage(after, limit);
      return protectedClient.request<RedemptionPage>(root(branchId), {
        query: { limit, ...(after ? { after } : {}) },
        cache: "no-store",
        signal,
      }, redemptionPage.refine((page) =>
        page.items.every((item) => item.custody_branch_id.toLowerCase() === branchId.toLowerCase()) &&
        (page.next_after === null || page.next_after === page.items.at(-1)?.quote_id),
      ));
    },

    readFunding(branchId: string, quoteId: string, signal?: AbortSignal) {
      assertUuid(quoteId, "share redemption quote identifier");
      return protectedClient.request<FundingView>(`${root(branchId)}/${quoteId}/funding`, {
        cache: "no-store",
        signal,
      }, funding.refine((view) => view.quote_id.toLowerCase() === quoteId.toLowerCase()));
    },

    reviewRedemption(
      branchId: string,
      quoteId: string,
      side: "branch" | "foundation",
      body: RedemptionReview,
      key: string,
    ) {
      assertUuid(quoteId, "share redemption quote identifier");
      if (!digest.safeParse(body.quote_sha256).success ||
          (body.decision !== "approved" && body.decision !== "rejected") ||
          typeof body.confirm_unencumbered !== "boolean")
        throw new Error("Invalid share redemption review details.");
      assertKey(key);
      return protectedClient.request(
        `${root(branchId)}/${quoteId}/review/${side}`,
        {
          method: "POST",
          headers: { "Idempotency-Key": key },
          body,
          cache: "no-store",
        },
        redemption.refine((view) =>
          view.quote_id.toLowerCase() === quoteId.toLowerCase() && view.custody_branch_id.toLowerCase() === branchId.toLowerCase(),
        ),
      );
    },

    settleFunding(branchId: string, quoteId: string, body: FundingSettlement, key: string) {
      assertUuid(quoteId, "share redemption quote identifier");
      if (!digest.safeParse(body.request_sha256).success)
        throw new Error("Invalid share funding approval fingerprint.");
      assertKey(key);
      return protectedClient.request(
        `${root(branchId)}/${quoteId}/funding/settle`,
        {
          method: "POST",
          headers: { "Idempotency-Key": key },
          body,
          cache: "no-store",
        },
        funding.refine((view) => view.quote_id.toLowerCase() === quoteId.toLowerCase() && view.state === "settled"),
      );
    },
  };
}
