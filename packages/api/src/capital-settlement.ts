import type {
  DividendPaymentPage,
  IssuanceHistory,
  RedemptionAcceptanceRequest,
  RedemptionQuoteRequest,
  RedemptionQuoteView,
} from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

export type MemberRedemptionQuoteView = RedemptionQuoteView & {
  issuer_name: string;
};

export type MemberRedemptionHistory = {
  items: MemberRedemptionQuoteView[];
  next_after: string | null;
};

const uuid = z.string().uuid();
const money = z.string().regex(/^(0|[1-9][0-9]*)$/);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const holding = z.object({
  purchase_id: uuid,
  proposal_revision: z.number().int(),
  issuer_id: uuid,
  custody_branch_id: uuid,
  issuer_terms_id: uuid,
  class_code: z.string(),
  issued_at: z.string(),
  issued_units: z.number().int().positive(),
  paid_up_minor: money,
  terms_sha256: digest,
  state: z.enum(["proposed", "confirmed"]),
});
const ownership = z.object({ items: z.array(holding), next_after: uuid.nullable() }) satisfies z.ZodType<IssuanceHistory>;
const dividend = z.object({
  entitlement_id: uuid,
  declaration_id: uuid,
  gross_minor: money,
  withholding_minor: money,
  net_minor: money,
  paid_at: z.string(),
});
const dividends = z.object({ items: z.array(dividend), next_after: uuid.nullable() }) satisfies z.ZodType<DividendPaymentPage>;
const redemption = z.object({
  quote_id: uuid,
  issuer_id: uuid,
  custody_branch_id: uuid,
  issuer_terms_id: uuid,
  class_code: z.string(),
  units: z.number().int().positive(),
  price_minor: money,
  gross_minor: money,
  deductions_minor: z.literal("0").optional(),
  net_minor: money,
  currency: z.literal("KES").optional(),
  opened_at: z.string(),
  expires_at: z.string(),
  settled_at: z.string().nullable().optional(),
  quote_sha256: digest,
  state: z.enum(["quoted", "branch_review", "foundation_review", "funding_pending", "rejected", "expired", "settled"]),
  lots: z.array(z.object({ purchase_id: uuid, units: z.number().int().positive() })),
  issuer_name: z.string().min(1).max(200),
}) satisfies z.ZodType<MemberRedemptionQuoteView>;
const redemptions = z.object({
  items: z.array(redemption).max(50),
  next_after: uuid.nullable(),
}) satisfies z.ZodType<MemberRedemptionHistory>;

export function createCapitalSettlementApi(client: ReturnType<typeof createApiClient>) {
  const capital = "/api/v1/client/finance/share-capital";
  const query = (after?: string) => ({ limit: 25, ...(after ? { after: uuid.parse(after) } : {}) });
  return {
    listOwnIssuances(after?: string, signal?: AbortSignal) {
      return client.request(`${capital}/issuances`, { query: query(after), cache: "no-store", signal }, ownership);
    },
    listOwnDividends(after?: string, signal?: AbortSignal) {
      return client.request(`${capital}/dividends/receipts`, { query: query(after), cache: "no-store", signal }, dividends);
    },
    listOwnRedemptions(after?: string, signal?: AbortSignal) {
      return client.request(`${capital}/redemptions`, { query: query(after), cache: "no-store", signal }, redemptions);
    },
    quoteRedemption(body: RedemptionQuoteRequest, key: string) {
      return client.request(`${capital}/redemptions`, {
        method: "POST", body, headers: { "Idempotency-Key": key }, cache: "no-store",
      }, redemption);
    },
    readRedemption(quoteId: string) {
      return client.request(`${capital}/redemptions/${uuid.parse(quoteId)}`, { cache: "no-store" }, redemption);
    },
    acceptRedemption(quoteId: string, body: RedemptionAcceptanceRequest, key: string) {
      return client.request(`${capital}/redemptions/${uuid.parse(quoteId)}/accept`, {
        method: "POST", body, headers: { "Idempotency-Key": key }, cache: "no-store",
      }, redemption);
    },
  };
}
