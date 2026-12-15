import type { InvestmentCatalogueView } from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

const investmentCatalogueSchema = z.object({
  items: z.array(z.object({
    opportunity_id: z.string().uuid(),
    version_id: z.string().uuid(),
    version: z.number().int().positive(),
    scope_organization_id: z.string().uuid(),
    scope_kind: z.enum(["foundation", "branch"]),
    title: z.string(),
    sponsor_name: z.string(),
    provider_name: z.string(),
    terms: z.string(),
    terms_sha256: z.string().regex(/^[a-f0-9]{64}$/),
    risk_disclosure: z.string(),
    risk_sha256: z.string().regex(/^[a-f0-9]{64}$/),
    effective_at: z.string(),
    expires_at: z.string(),
  })),
  next_after: z.string().uuid().nullable(),
  member_financial_blockers: z.array(z.enum(["kyc", "activation_fee"])),
  investment_actions_enabled: z.literal(false).optional(),
}) satisfies z.ZodType<InvestmentCatalogueView>;

export function createInvestmentApi(client: ReturnType<typeof createApiClient>) {
  return {
    readCatalogue(after?: string, signal?: AbortSignal) {
      const cursor = after === undefined ? undefined : z.string().uuid().parse(after);
      return client.request(
        "/api/v1/client/grow/investment-opportunities",
        { cache: "no-store", query: { limit: 25, ...(cursor ? { after: cursor } : {}) }, signal },
        investmentCatalogueSchema,
      );
    },
  };
}
