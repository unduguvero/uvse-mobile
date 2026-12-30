import type {
  MatchingBudgetFundingDecisionRequest, MatchingBudgetFundingQueuePage, MatchingBudgetFundingRequest,
  MatchingBudgetIntentView, MatchingBudgetView, MatchingGrantApprovalRequest, MatchingGrantOfferView,
  MatchingGrantView, SponsorMatchingClaimPage, SponsorMatchingProgramPage,
} from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

const uuid = z.uuid();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const money = z.string().regex(/^(0|[1-9][0-9]{0,18})$/);
const dateTime = z.iso.datetime({ offset: true });
const budgetState = z.enum(["not_configured", "unfunded", "funded"]);
const programPage = z.strictObject({
  items: z.array(z.strictObject({
    program_id: uuid, title: z.string().min(1), published_version_id: uuid, published_version: z.number().int().positive(),
    currency: z.literal("KES"), budget_state: budgetState, available_budget_minor: money.nullable(),
  })).max(20), next_after: uuid.nullable(),
}) satisfies z.ZodType<SponsorMatchingProgramPage>;
const claimPage = z.strictObject({
  items: z.array(z.strictObject({
    program_id: uuid, claim_id: uuid, claim_sha256: digest, version_id: uuid, milestone_id: uuid,
    verification_audit_id: uuid, eligible_minor: money, maximum_match_minor: money,
    budget_state: budgetState, available_budget_minor: money.nullable(),
    grant_state: z.enum(["ready", "approved", "expired"]), approved_amount_minor: money.nullable(),
    approval_expires_at: dateTime.nullable(), settlement_ready: z.boolean(), approval_sha256: digest.nullable(),
    can_settle_with_selected_assignment: z.boolean(),
  })).max(20), next_after: uuid.nullable(),
}) satisfies z.ZodType<SponsorMatchingClaimPage>;
const offer: z.ZodType<MatchingGrantOfferView> = z.strictObject({
  claim_id: uuid, claim_sha256: digest, verification_audit_id: uuid, eligible_minor: money, maximum_match_minor: money,
  available_budget_minor: money, renewable_approval_sha256: digest.nullable(), currency: z.literal("KES"),
});
const grant: z.ZodType<MatchingGrantView> = z.strictObject({
  claim_id: uuid, approval_id: uuid, approval_sha256: digest, amount_minor: money, currency: z.literal("KES"),
  state: z.enum(["approved", "expired", "posted"]), expires_at: dateTime,
  journal_batch_id: uuid.nullable(), posted_at: dateTime.nullable(),
}).refine((item) => item.state === "posted"
  ? item.journal_batch_id !== null && item.posted_at !== null
  : item.journal_batch_id === null && item.posted_at === null);
const budget: z.ZodType<MatchingBudgetView> = z.strictObject({
  budget_id: uuid, terms_sha256: digest, sponsorship_organization_id: uuid, currency: z.literal("KES"),
  ceiling_minor: money, funded_minor: money, reserved_funding_minor: money,
});
const intent = z.strictObject({
  intent_id: uuid, request_sha256: digest, amount_minor: money,
  state: z.enum(["pending", "funded", "declined", "expired"]),
  approvals_required: z.number().int().positive(), approvals_recorded: z.number().int().nonnegative(),
  expires_at: dateTime, journal_batch_id: uuid.nullable(),
}).refine((item) => item.state === "funded"
  ? item.journal_batch_id !== null
  : item.journal_batch_id === null) satisfies z.ZodType<MatchingBudgetIntentView>;
const fundingPage = z.strictObject({
  items: z.array(intent.extend({ can_decide: z.boolean() })).max(20), next_after: uuid.nullable(),
}) satisfies z.ZodType<MatchingBudgetFundingQueuePage>;

export type MatchingSponsorProgramPage = z.infer<typeof programPage>;
export type MatchingSponsorClaimPage = z.infer<typeof claimPage>;
export type MatchingSponsorFundingPage = z.infer<typeof fundingPage>;

function page(after?: string) {
  const query: Record<string, string | number> = { limit: 20 };
  if (after !== undefined) query.after = uuid.parse(after);
  return query;
}

function programPath(programId: string) {
  return `/api/v1/admin/grow/programs/${uuid.parse(programId)}`;
}

function grantPath(programId: string, claimId: string) {
  return `${programPath(programId)}/matching-claims/${uuid.parse(claimId)}`;
}

function budgetPath(programId: string, versionId: string) {
  return `${programPath(programId)}/versions/${uuid.parse(versionId)}/matching-budget`;
}

export function createGrowMatchingSponsorApi(client: ReturnType<typeof createApiClient>) {
  return {
    listPrograms(after: string | undefined, signal: AbortSignal) {
      return client.requestValidated("/api/v1/admin/grow/matching-grant-programs", programPage, {
        query: page(after), cache: "no-store", signal,
      });
    },
    listClaims(programId: string, after: string | undefined, signal: AbortSignal) {
      return client.requestValidated(`${programPath(programId)}/matching-grant-claims`,
        claimPage.refine((result) => result.items.every((item) => item.program_id === programId)),
        { query: page(after), cache: "no-store", signal });
    },
    readOffer(programId: string, claimId: string, signal: AbortSignal) {
      return client.requestValidated(`${grantPath(programId, claimId)}/grant-offer`, offer, { cache: "no-store", signal });
    },
    approve(programId: string, claimId: string, body: MatchingGrantApprovalRequest, signal: AbortSignal) {
      return client.requestValidated(`${grantPath(programId, claimId)}/grant-approval`,
        grant.refine((result) => result.claim_id === claimId && result.amount_minor === String(body.amount_minor)),
        { method: "PUT", body, cache: "no-store", signal });
    },
    settle(programId: string, claimId: string, approvalDigest: string, signal: AbortSignal) {
      const approval_sha256 = digest.parse(approvalDigest);
      return client.requestValidated(`${grantPath(programId, claimId)}/grant-settlement`,
        grant.refine((result) => result.claim_id === claimId && result.state === "posted"
          && result.approval_sha256 === approval_sha256 && !!result.journal_batch_id && !!result.posted_at),
        { method: "POST", body: { approval_sha256 }, cache: "no-store", signal });
    },
    readBudget(programId: string, versionId: string, signal: AbortSignal) {
      return client.requestValidated(budgetPath(programId, versionId), budget, { cache: "no-store", signal });
    },
    openBudget(programId: string, versionId: string, ceilingMinor: number, signal: AbortSignal) {
      return client.requestValidated(budgetPath(programId, versionId),
        budget.refine((result) => result.ceiling_minor === String(ceilingMinor)),
        { method: "PUT", body: { ceiling_minor: ceilingMinor }, cache: "no-store", signal });
    },
    requestFunding(programId: string, versionId: string, body: MatchingBudgetFundingRequest, key: string, signal: AbortSignal) {
      return client.requestValidated(`${budgetPath(programId, versionId)}/funding`,
        intent.refine((result) => result.amount_minor === String(body.amount_minor)),
        { method: "POST", headers: { "Idempotency-Key": key }, body, cache: "no-store", signal });
    },
    listFunding(programId: string, versionId: string, after: string | undefined, signal: AbortSignal) {
      return client.requestValidated(`${budgetPath(programId, versionId)}/funding`, fundingPage, {
        query: page(after), cache: "no-store", signal,
      });
    },
    decideFunding(programId: string, versionId: string, intentId: string, body: MatchingBudgetFundingDecisionRequest, signal: AbortSignal) {
      return client.requestValidated(`${budgetPath(programId, versionId)}/funding/${uuid.parse(intentId)}/decision`,
        intent.refine((result) => result.intent_id === intentId && result.request_sha256 === body.request_sha256),
        { method: "PUT", body, cache: "no-store", signal });
    },
  };
}
