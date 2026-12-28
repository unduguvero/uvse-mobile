import type {
  DividendDeclarationOptionsPage, DividendDeclarationPage, DividendDraftRequest, DividendDraftView,
  DividendFundingView, DividendPaymentView, DividendPreview, DividendPreviewRequest, OpenApiOperations,
} from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

type ProtectedClient = ReturnType<typeof createApiClient>;
type RedemptionPage = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions"]["get"]["responses"]["200"];
type RedemptionReview = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions/{quote_id}/review/{side}"]["post"]["requestBody"];
type FundingSummary = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions/{quote_id}/funding"]["get"]["responses"]["200"];
type FundingView = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions/{quote_id}/funding/review/{side}"]["post"]["responses"]["200"];
type FundingSettlement = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions/{quote_id}/funding/settle"]["post"]["requestBody"];
type FundingRequest = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions/{quote_id}/funding"]["post"]["requestBody"];
type FundingReview = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions/{quote_id}/funding/review/{side}"]["post"]["requestBody"];
type RedemptionIssuer = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions/{quote_id}/issuer"]["get"]["responses"]["200"];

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
const fundingSummary = z.strictObject({
  quote_id: uuid,
  request_sha256: digest,
  currency: z.literal("KES").optional(),
  amount_minor: money,
  reserve_floor_minor: money,
  expires_at: dateTime,
  state: z.enum(["awaiting_branch", "awaiting_foundation", "approved", "settled", "rejected", "expired"]),
  funding_batch_id: uuid.nullable().optional(),
  settlement_batch_id: uuid.nullable().optional(),
}) satisfies z.ZodType<FundingSummary>;
const funding = fundingSummary.extend({
  funding_evidence_id: uuid,
  funding_evidence_sha256: digest,
}) satisfies z.ZodType<FundingView>;
const redemptionIssuer = z.strictObject({
  issuer_id: uuid,
  issuer_name: z.string().refine((value) => value.trim().length > 0),
}) satisfies z.ZodType<RedemptionIssuer>;

const dividendEntitlement = z.object({
  entitlement_id: uuid, member_id: uuid, paid_up_units: z.number().int().positive(),
  gross_minor: money, withholding_minor: money, net_minor: money,
  paid_at: dateTime.nullable(),
});
const dividendDraft = z.object({
  declaration_id: uuid, issuer_id: uuid, issuer_terms_id: uuid, source_wallet_id: uuid,
  declaration_sha256: digest, snapshot_sha256: digest, gross_budget_minor: money,
  total_withholding_minor: money, entitled_members: z.number().int().nonnegative(),
  period_starts_on: z.iso.date(), period_ends_on: z.iso.date(),
  record_at: dateTime, payment_expires_at: dateTime,
  accounts_evidence_id: uuid, accounts_sha256: digest,
  resolution_evidence_id: uuid, resolution_sha256: digest,
  withholding_evidence_id: uuid, withholding_sha256: digest,
  distributable_surplus_minor: money, issuer_reserve_floor_minor: money,
  items: z.array(dividendEntitlement).max(100), next_after: uuid.nullable(), drafted_at: dateTime,
}) satisfies z.ZodType<DividendDraftView>;
const dividendFunding = z.object({
  declaration_id: uuid, declaration_sha256: digest, source_wallet_id: uuid,
  funded_minor: money, posted_at: dateTime,
}) satisfies z.ZodType<DividendFundingView>;
const dividendPayment = z.object({
  entitlement_id: uuid, declaration_id: uuid, gross_minor: money, withholding_minor: money,
  net_minor: money, paid_at: dateTime,
}) satisfies z.ZodType<DividendPaymentView>;
const dividendQueue = z.object({
  items: z.array(z.object({
    declaration_id: uuid, declaration_sha256: digest, issuer_terms_id: uuid,
    gross_budget_minor: money, total_withholding_minor: money, entitled_members: z.number().int().nonnegative(),
    record_at: dateTime, payment_expires_at: dateTime,
    funding_state: z.enum(["awaiting_funding", "funded"]), can_fund: z.boolean(), can_pay: z.boolean(),
  })).max(20),
  next_after: uuid.nullable(),
}) satisfies z.ZodType<DividendDeclarationPage>;
const dividendOptions = z.object({
  items: z.array(z.object({
    issuer_terms_id: uuid, issuer_id: uuid, class_code: z.string(), effective_at: dateTime, source_wallet_id: uuid,
  })).max(20),
  next_after: uuid.nullable(),
}) satisfies z.ZodType<DividendDeclarationOptionsPage>;
const dividendPreview = z.object({
  declaration_id: uuid, issuer_terms_id: uuid, record_at: dateTime, gross_budget_minor: money,
  snapshot_sha256: digest,
  items: z.array(z.object({ entitlement_id: uuid, member_id: uuid, paid_up_units: z.number().int().positive(), gross_minor: money })),
}) satisfies z.ZodType<DividendPreview>;

export type CapitalDividendDetail = z.infer<typeof dividendDraft>;
export type CapitalDividendQueue = z.infer<typeof dividendQueue>;
export type CapitalRedemptionFunding = z.infer<typeof fundingSummary>;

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
  const dividends = (branchId: string) => `/api/v1/admin/finance/share-capital/issuers/${uuid.parse(branchId)}/dividends`;
  function declaration(branchId: string, declarationId: string) {
    return `${dividends(branchId)}/declarations/${uuid.parse(declarationId)}`;
  }

  const root = (branchId: string) => {
    assertUuid(branchId, "share issuer Branch identifier");
    return `/api/v1/admin/finance/share-capital/issuers/${branchId}/redemptions`;
  };

  return {
    listDividendOptions(branchId: string, recordAt: string, after: string | undefined, signal: AbortSignal) {
      return protectedClient.requestValidated(`${dividends(branchId)}/options`, dividendOptions, {
        cache: "no-store", signal,
        query: { limit: 20, record_at: dateTime.parse(recordAt), ...(after ? { after: uuid.parse(after) } : {}) },
      });
    },

    previewDividend(branchId: string, body: DividendPreviewRequest, signal: AbortSignal) {
      return protectedClient.requestValidated(`${dividends(branchId)}/preview`,
        dividendPreview.refine((value) => value.declaration_id === body.declaration_id &&
          value.issuer_terms_id === body.issuer_terms_id && value.gross_budget_minor === body.gross_budget_minor &&
          Date.parse(value.record_at) === Date.parse(body.record_at)),
        { method: "POST", cache: "no-store", body, signal },
      );
    },

    createDividendDraft(branchId: string, body: DividendDraftRequest, key: string) {
      assertKey(key);
      return protectedClient.requestValidated(`${dividends(branchId)}/declarations`,
        dividendDraft.refine((value) => value.declaration_id === body.declaration_id
          && value.snapshot_sha256 === body.snapshot_sha256 && value.source_wallet_id === body.source_wallet_id
          && value.gross_budget_minor === body.gross_budget_minor
          && value.accounts_evidence_id === body.accounts_evidence_id
          && value.resolution_evidence_id === body.resolution_evidence_id
          && value.withholding_evidence_id === body.withholding_evidence_id),
        { method: "POST", cache: "no-store", body, headers: { "Idempotency-Key": key } },
      );
    },

    listDividends(branchId: string, after: string | undefined, signal: AbortSignal) {
      return protectedClient.requestValidated(`${dividends(branchId)}/declarations`, dividendQueue, {
        cache: "no-store", signal, query: { limit: 20, ...(after ? { after: uuid.parse(after) } : {}) },
      });
    },

    readDividend(branchId: string, declarationId: string, after: string | undefined, signal: AbortSignal) {
      return protectedClient.requestValidated(declaration(branchId, declarationId),
        dividendDraft.refine((view) => view.declaration_id === declarationId),
        { cache: "no-store", signal, query: { limit: 20, ...(after ? { after: uuid.parse(after) } : {}) } },
      );
    },

    requestRedemptionFunding(branchId: string, quoteId: string, amountMinor: string, body: FundingRequest, key: string) {
      assertUuid(quoteId, "share redemption quote");
      assertKey(key);
      return protectedClient.requestValidated(`${root(branchId)}/${quoteId}/funding`,
        funding.refine((value) => value.quote_id === quoteId && value.amount_minor === amountMinor
          && value.reserve_floor_minor === body.reserve_floor_minor
          && value.funding_evidence_id === body.funding_evidence_id
          && value.funding_evidence_sha256 === body.funding_evidence_sha256),
        { method: "POST", cache: "no-store", body, headers: { "Idempotency-Key": key } },
      );
    },

    reviewRedemptionFunding(
      branchId: string, quoteId: string, side: "branch" | "foundation", amountMinor: string, body: FundingReview, key: string,
    ) {
      assertUuid(quoteId, "share redemption quote");
      assertKey(key);
      return protectedClient.requestValidated(`${root(branchId)}/${quoteId}/funding/review/${side}`,
        funding.refine((value) => value.quote_id === quoteId && value.request_sha256 === body.request_sha256
          && value.amount_minor === amountMinor),
        { method: "POST", cache: "no-store", body, headers: { "Idempotency-Key": key } },
      );
    },

    approveDividendFunding(branchId: string, exact: CapitalDividendDetail) {
      return protectedClient.requestValidated(`${declaration(branchId, exact.declaration_id)}/approve-funding`,
        dividendFunding.refine((result) => result.declaration_id === exact.declaration_id
          && result.declaration_sha256 === exact.declaration_sha256 && result.source_wallet_id === exact.source_wallet_id
          && result.funded_minor === exact.gross_budget_minor),
        { method: "POST", cache: "no-store", body: { declaration_sha256: exact.declaration_sha256 } },
      );
    },

    payDividend(branchId: string, exact: CapitalDividendDetail, recipient: CapitalDividendDetail["items"][number]) {
      return protectedClient.requestValidated(
        `${declaration(branchId, exact.declaration_id)}/entitlements/${uuid.parse(recipient.entitlement_id)}/pay`,
        dividendPayment.refine((result) => result.declaration_id === exact.declaration_id
          && result.entitlement_id === recipient.entitlement_id && result.gross_minor === recipient.gross_minor
          && result.withholding_minor === recipient.withholding_minor && result.net_minor === recipient.net_minor),
        { method: "POST", cache: "no-store", body: { declaration_sha256: exact.declaration_sha256 } },
      );
    },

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

    readFunding(branchId: string, quoteId: string, amountMinor: string, signal?: AbortSignal) {
      assertUuid(quoteId, "share redemption quote identifier");
      return protectedClient.request<FundingSummary>(`${root(branchId)}/${quoteId}/funding`, {
        cache: "no-store",
        signal,
      }, fundingSummary.refine((view) => view.quote_id.toLowerCase() === quoteId.toLowerCase()
        && view.amount_minor === amountMinor));
    },

    readRedemptionIssuer(branchId: string, quoteId: string, expectedIssuerId: string, signal?: AbortSignal) {
      assertUuid(quoteId, "share redemption quote identifier");
      assertUuid(expectedIssuerId, "share redemption issuer identifier");
      return protectedClient.request<RedemptionIssuer>(`${root(branchId)}/${quoteId}/issuer`, {
        cache: "no-store",
        signal,
      }, redemptionIssuer.refine((view) => view.issuer_id.toLowerCase() === expectedIssuerId.toLowerCase()));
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

    settleFunding(branchId: string, quoteId: string, amountMinor: string, body: FundingSettlement, key: string) {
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
        funding.refine((view) => view.quote_id.toLowerCase() === quoteId.toLowerCase() && view.state === "settled"
          && view.request_sha256 === body.request_sha256 && view.amount_minor === amountMinor),
      );
    },
  };
}
