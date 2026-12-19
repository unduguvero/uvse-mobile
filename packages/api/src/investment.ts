import type { DraftList, DraftRequest, DraftView, InvestmentCatalogueView, PublicationRequest } from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

const uuid = z.string().uuid();
const digest = z.string().regex(/^[a-f0-9]{64}$/);

const investmentCatalogueSchema = z.object({
  items: z.array(z.object({
    opportunity_id: uuid,
    version_id: uuid,
    version: z.number().int().positive(),
    scope_organization_id: uuid,
    scope_kind: z.enum(["foundation", "branch"]),
    title: z.string(),
    sponsor_name: z.string(),
    provider_name: z.string(),
    terms: z.string(),
    terms_sha256: digest,
    risk_disclosure: z.string(),
    risk_sha256: digest,
    effective_at: z.string(),
    expires_at: z.string(),
  })),
  next_after: uuid.nullable(),
  member_financial_blockers: z.array(z.enum(["kyc", "activation_fee"])),
  investment_actions_enabled: z.literal(false).optional(),
}) satisfies z.ZodType<InvestmentCatalogueView>;

const draftSchema = z.object({
  draft_id: uuid,
  opportunity_id: uuid,
  sponsor_id: uuid,
  sponsor_name: z.string(),
  scope_kind: z.enum(["foundation", "branch"]),
  drafter_id: uuid,
  version: z.number().int().positive(),
  title: z.string(),
  provider_name: z.string(),
  provider_reference: z.string(),
  provider_authorization_reference: z.string(),
  provider_authorization_sha256: digest,
  disclosure_reference: z.string(),
  terms: z.string(),
  terms_sha256: digest,
  risk_disclosure: z.string(),
  risk_sha256: digest,
  review_sha256: digest,
  effective_at: z.string().nullable(),
  expires_at: z.string(),
  created_at: z.string(),
  state: z.enum(["draft", "published"]),
  published_effective_at: z.string().nullable(),
}) satisfies z.ZodType<DraftView>;

const draftListSchema = z.object({
  items: z.array(draftSchema),
  next_after: uuid.nullable(),
}) satisfies z.ZodType<DraftList>;

export function createInvestmentApi(client: ReturnType<typeof createApiClient>) {
  function draftsPath(sponsorId: string) {
    return `/api/v1/admin/grow/investment-sponsors/${uuid.parse(sponsorId)}/investment-drafts`;
  }
  return {
    readCatalogue(after?: string, signal?: AbortSignal) {
      const cursor = after === undefined ? undefined : uuid.parse(after);
      return client.request(
        "/api/v1/client/grow/investment-opportunities",
        { cache: "no-store", query: { limit: 25, ...(cursor ? { after: cursor } : {}) }, signal },
        investmentCatalogueSchema,
      );
    },
    listDrafts(sponsorId: string, after?: string, signal?: AbortSignal) {
      const cursor = after === undefined ? undefined : uuid.parse(after);
      return client.request(draftsPath(sponsorId), {
        cache: "no-store",
        query: { limit: 25, ...(cursor ? { after: cursor } : {}) },
        signal,
      }, draftListSchema);
    },
    createDraft(sponsorId: string, body: DraftRequest, key: string) {
      return client.request(draftsPath(sponsorId), {
        method: "POST", body, headers: { "Idempotency-Key": key }, cache: "no-store",
      }, draftSchema);
    },
    publishDraft(sponsorId: string, draftId: string, body: PublicationRequest, key: string) {
      return client.request(`${draftsPath(sponsorId)}/${uuid.parse(draftId)}/approve`, {
        method: "POST", body, headers: { "Idempotency-Key": key }, cache: "no-store",
      }, draftSchema);
    },
  };
}
