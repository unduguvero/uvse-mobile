import type {
  OpenApiOperations,
  WelfareContributionDisclosure,
  WelfareContributionReceipt,
  WelfareContributionRequest,
  WelfareFundProposalView,
  WelfareFundView,
  WelfareUseView,
} from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;
type WelfareFundProposalPage = {
  items: WelfareFundDiscoveryItem[];
  has_more: boolean;
  next_before_proposal_id: string | null;
};
type WelfareClientFundPage = {
  items: WelfareClientFundDiscoveryItem[];
  has_more: boolean;
  next_before_fund_id: string | null;
};
type WelfareReviewQueuePage = {
  review_side: "cbo" | "branch";
  items: WelfareReviewQueueItem[];
  has_more: boolean;
  next_before_case_id: string | null;
};

export type WelfareFundDiscoveryItem = {
  proposal_id: string;
  group_id: string;
  purpose: "medical" | "bereavement" | "disaster" | "education" | "other";
  target_minor: string;
  closes_at: string;
  state: "proposed" | "open" | "closed";
  recognized_funding_minor: string;
  target_met: boolean;
  restricted_balance_minor: string;
  beneficiary_verified: boolean;
  allow_partial_before_target: boolean;
  residual_handling: "case_specific_hold";
  residual_disposition: "pay_verified_beneficiary" | null;
};

export type WelfareClientFundDiscoveryItem = {
  fund_id: string;
  purpose: WelfareFundDiscoveryItem["purpose"];
  currency: "KES";
  target_minor: string;
  recognized_funding_minor: string;
  target_met: boolean;
  restricted_balance_minor: string;
  closes_at: string;
  state: "open" | "closed";
  allow_partial_before_target: boolean;
  residual_handling: "case_specific_hold";
  residual_disposition: "pay_verified_beneficiary" | null;
  approval_roles: ["cbo_admin", "branch_admin"];
  disclosure_sha256: string;
  beneficiary_verified: boolean;
};

export type WelfareReviewQueueItem = {
  case_id: string;
  proposal_id: string;
  group_id: string;
  kind: "payout" | "residual_beneficiary";
  amount_minor: string;
  case_sha256: string;
  state: "pending";
  requested_at: string;
  purpose: "medical" | "bereavement" | "disaster" | "education" | "other";
  target_minor: string;
  target_met: boolean;
  recognized_funding_minor: string;
  restricted_balance_minor: string;
  fund_state: "open" | "closed";
  beneficiary_verified: boolean;
  allow_partial_before_target: boolean;
  residual_handling: "case_specific_hold";
  residual_disposition: "pay_verified_beneficiary" | null;
  cbo_decision: "approved" | "declined" | null;
  branch_decision: "approved" | "declined" | null;
};

const uuid = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const withinMinorRange = (value: string) =>
  /^[0-9]+$/.test(value) && BigInt(value) <= 9_223_372_036_854_775_807n;
const amount = z.string().regex(/^(0|[1-9][0-9]{0,18})$/).refine(withinMinorRange);
const positiveAmount = z.string().regex(/^[1-9][0-9]{0,18}$/).refine(withinMinorRange);
const dateTime = z.string().datetime({ offset: true });
const purpose = z.enum(["medical", "bereavement", "disaster", "education", "other"]);
const residualDisposition = z.literal("pay_verified_beneficiary").nullable();

const adminFundItemSchema: z.ZodType<WelfareFundDiscoveryItem> = z.strictObject({
  proposal_id: uuid,
  group_id: uuid,
  purpose,
  target_minor: positiveAmount,
  closes_at: dateTime,
  state: z.enum(["proposed", "open", "closed"]),
  recognized_funding_minor: amount,
  target_met: z.boolean(),
  restricted_balance_minor: amount,
  beneficiary_verified: z.boolean(),
  allow_partial_before_target: z.boolean(),
  residual_handling: z.literal("case_specific_hold"),
  residual_disposition: residualDisposition,
});

const clientFundItemSchema: z.ZodType<WelfareClientFundDiscoveryItem> = z.strictObject({
  fund_id: uuid,
  purpose,
  currency: z.literal("KES"),
  target_minor: positiveAmount,
  recognized_funding_minor: amount,
  target_met: z.boolean(),
  restricted_balance_minor: amount,
  closes_at: dateTime,
  state: z.enum(["open", "closed"]),
  allow_partial_before_target: z.boolean(),
  residual_handling: z.literal("case_specific_hold"),
  residual_disposition: residualDisposition,
  approval_roles: z.tuple([z.literal("cbo_admin"), z.literal("branch_admin")]),
  disclosure_sha256: digest,
  beneficiary_verified: z.boolean(),
});

const reviewQueueItemSchema: z.ZodType<WelfareReviewQueueItem> = z.strictObject({
  case_id: uuid,
  proposal_id: uuid,
  group_id: uuid,
  kind: z.enum(["payout", "residual_beneficiary"]),
  amount_minor: positiveAmount,
  case_sha256: digest,
  state: z.literal("pending"),
  requested_at: dateTime,
  purpose,
  target_minor: positiveAmount,
  target_met: z.boolean(),
  recognized_funding_minor: amount,
  restricted_balance_minor: amount,
  fund_state: z.enum(["open", "closed"]),
  beneficiary_verified: z.boolean(),
  allow_partial_before_target: z.boolean(),
  residual_handling: z.literal("case_specific_hold"),
  residual_disposition: residualDisposition,
  cbo_decision: z.enum(["approved", "declined"]).nullable(),
  branch_decision: z.enum(["approved", "declined"]).nullable(),
});

const adminFundPageSchema: z.ZodType<WelfareFundProposalPage> = z.strictObject({
  items: z.array(adminFundItemSchema).max(100),
  has_more: z.boolean(),
  next_before_proposal_id: uuid.nullable(),
});

const clientFundPageSchema: z.ZodType<WelfareClientFundPage> = z.strictObject({
  items: z.array(clientFundItemSchema).max(100),
  has_more: z.boolean(),
  next_before_fund_id: uuid.nullable(),
});

const reviewQueuePageSchema: z.ZodType<WelfareReviewQueuePage> = z.strictObject({
  review_side: z.enum(["cbo", "branch"]),
  items: z.array(reviewQueueItemSchema).max(100),
  has_more: z.boolean(),
  next_before_case_id: uuid.nullable(),
});

const clientDisclosureSchema = z.strictObject({
  fund_id: uuid,
  purpose,
  currency: z.literal("KES"),
  target_minor: positiveAmount,
  recognized_funding_minor: amount,
  target_met: z.boolean(),
  restricted_balance_minor: amount,
  closes_at: dateTime,
  state: z.enum(["open", "closed"]),
  allow_partial_before_target: z.boolean(),
  residual_handling: z.literal("case_specific_hold"),
  residual_disposition: residualDisposition,
  approval_roles: z.tuple([z.literal("cbo_admin"), z.literal("branch_admin")]),
  disclosure_sha256: digest,
}) satisfies z.ZodType<WelfareContributionDisclosure>;

const contributionBodySchema = z.strictObject({
  amount_minor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  disclosure_sha256: digest,
  wallet_pin: z.string().regex(/^\d{6}$/),
}) satisfies z.ZodType<WelfareContributionRequest>;
const contributionReceiptSchema = z.strictObject({
  contribution_id: uuid,
  fund_id: uuid,
  amount_minor: positiveAmount,
  currency: z.literal("KES"),
  disclosure_sha256: digest,
  journal_batch_id: uuid,
  posted_at: dateTime,
}) satisfies z.ZodType<WelfareContributionReceipt>;

const proposalSchema = z.strictObject({
  beneficiary_id: uuid,
  beneficiary_membership_id: uuid,
  purpose,
  target_minor: positiveAmount,
  closes_at: dateTime,
  allow_partial_before_target: z.boolean(),
  allow_residual_beneficiary_payout: z.boolean(),
  evidence_id: uuid,
  evidence_sha256: digest,
  proposal_id: uuid,
  group_id: uuid,
  cbo_id: uuid,
  branch_id: uuid,
  terms_sha256: digest,
  proposed_at: dateTime,
  state: z.literal("proposed"),
  residual_handling: z.literal("case_specific_hold"),
  residual_terms_sha256: digest.nullable(),
}) satisfies z.ZodType<WelfareFundProposalView>;

const fundViewSchema = z.strictObject({
  proposal_id: uuid,
  group_id: uuid,
  terms_sha256: digest,
  state: z.enum(["open", "closed"]),
  currency: z.literal("KES"),
  target_minor: positiveAmount,
  recognized_funding_minor: amount,
  target_met: z.boolean(),
  restricted_balance_minor: amount,
  closes_at: dateTime,
  closed_at: dateTime.nullable(),
  residual_handling: z.literal("case_specific_hold"),
}) satisfies z.ZodType<WelfareFundView>;

const useViewSchema = z.strictObject({
  kind: z.enum(["payout", "residual_beneficiary"]),
  amount_minor: positiveAmount,
  evidence_id: uuid,
  evidence_sha256: digest,
  case_id: uuid,
  proposal_id: uuid,
  beneficiary_id: uuid,
  case_sha256: digest,
  state: z.enum(["pending", "approved", "declined", "expired", "posted"]),
  cbo_decision: z.enum(["approved", "declined"]).nullable(),
  branch_decision: z.enum(["approved", "declined"]).nullable(),
  requested_at: dateTime,
  settled_at: dateTime.nullable(),
  journal_batch_id: uuid.nullable(),
}) satisfies z.ZodType<WelfareUseView>;

function assertUuid(value: string, label: string) {
  if (!uuid.safeParse(value).success) throw new Error(`Invalid ${label}.`);
}

function assertPage(limit: number, cursor: string | undefined, label: string) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new Error("Invalid welfare page size.");
  if (cursor !== undefined) assertUuid(cursor, `${label} page cursor`);
}

type ClientDisclosure = OpenApiOperations["/api/v1/client/finance/welfare-funds/{fund_id}"]["get"]["responses"]["200"];
type AdminProposal = OpenApiOperations["/api/v1/admin/finance/groups/{group_id}/welfare-fund-proposals/{proposal_id}"]["get"]["responses"]["200"];
type AdminFund = OpenApiOperations["/api/v1/admin/finance/groups/{group_id}/welfare-fund-proposals/{proposal_id}/fund"]["get"]["responses"]["200"];
type AdminUseCase = OpenApiOperations["/api/v1/admin/finance/groups/{group_id}/welfare-fund-proposals/{proposal_id}/fund/use-cases/{case_id}"]["get"]["responses"]["200"];

/** Protected welfare transport for scoped fund discovery, member funding and Admin review reads. */
export function createReleaseWelfareApi(protectedClient: ApiClient) {
  return {
    listClientFunds(limit = 50, beforeFundId?: string) {
      assertPage(limit, beforeFundId, "welfare fund");
      return protectedClient.requestValidated<WelfareClientFundPage>(
        "/api/v1/client/finance/welfare-funds",
        clientFundPageSchema,
        {
          query: { limit, ...(beforeFundId ? { before_fund_id: beforeFundId } : {}) },
          cache: "no-store",
        },
      );
    },

    readClientDisclosure(fundId: string) {
      assertUuid(fundId, "welfare fund identifier");
      return protectedClient.requestValidated<ClientDisclosure>(
        `/api/v1/client/finance/welfare-funds/${fundId}`,
        clientDisclosureSchema.refine((disclosure) => disclosure.fund_id === fundId),
        { cache: "no-store" },
      );
    },

    contribute(fundId: string, body: WelfareContributionRequest, key: string) {
      assertUuid(fundId, "welfare fund identifier");
      if (key.length < 16 || key.length > 128) throw new Error("A valid welfare contribution request key is required.");
      const valid = contributionBodySchema.parse(body);
      return protectedClient.requestValidated(
        `/api/v1/client/finance/welfare-funds/${fundId}/contributions`,
        contributionReceiptSchema.refine((receipt) => receipt.fund_id === fundId
          && receipt.amount_minor === String(valid.amount_minor) && receipt.disclosure_sha256 === valid.disclosure_sha256),
        { method: "POST", cache: "no-store", headers: { "Idempotency-Key": key }, body: valid },
      );
    },

    listAdminGroupFunds(groupId: string, limit = 50, beforeProposalId?: string) {
      assertUuid(groupId, "selected Group scope");
      assertPage(limit, beforeProposalId, "welfare proposal");
      return protectedClient.requestValidated<WelfareFundProposalPage>(
        `/api/v1/admin/finance/groups/${groupId}/welfare-fund-proposals`,
        adminFundPageSchema.refine((page) => page.items.every((item) => item.group_id === groupId)),
        {
          query: {
            limit,
            ...(beforeProposalId ? { before_proposal_id: beforeProposalId } : {}),
          },
          cache: "no-store",
        },
      );
    },

    readAdminProposal(groupId: string, proposalId: string) {
      assertUuid(groupId, "selected Group scope");
      assertUuid(proposalId, "welfare proposal identifier");
      return protectedClient.requestValidated<AdminProposal>(
        `/api/v1/admin/finance/groups/${groupId}/welfare-fund-proposals/${proposalId}`,
        proposalSchema.refine((proposal) => proposal.group_id === groupId && proposal.proposal_id === proposalId),
        { cache: "no-store" },
      );
    },

    /** This is GET only; PUT on the same backend path opens a fund. */
    readAdminFund(groupId: string, proposalId: string) {
      assertUuid(groupId, "selected Group scope");
      assertUuid(proposalId, "welfare proposal identifier");
      return protectedClient.requestValidated<AdminFund>(
        `/api/v1/admin/finance/groups/${groupId}/welfare-fund-proposals/${proposalId}/fund`,
        fundViewSchema.refine((fund) => fund.group_id === groupId && fund.proposal_id === proposalId),
        { cache: "no-store" },
      );
    },

    listAdminReviewQueue(limit = 50, beforeCaseId?: string) {
      assertPage(limit, beforeCaseId, "welfare case");
      return protectedClient.requestValidated<WelfareReviewQueuePage>(
        "/api/v1/admin/finance/welfare/review-queue",
        reviewQueuePageSchema,
        {
          query: { limit, ...(beforeCaseId ? { before_case_id: beforeCaseId } : {}) },
          cache: "no-store",
        },
      );
    },

    readAdminUseCase(groupId: string, proposalId: string, caseId: string) {
      assertUuid(groupId, "selected Group scope");
      assertUuid(proposalId, "welfare proposal identifier");
      assertUuid(caseId, "welfare case identifier");
      return protectedClient.requestValidated<AdminUseCase>(
        `/api/v1/admin/finance/groups/${groupId}/welfare-fund-proposals/${proposalId}/fund/use-cases/${caseId}`,
        useViewSchema.refine((useCase) => useCase.proposal_id === proposalId && useCase.case_id === caseId),
        { cache: "no-store" },
      );
    },
  };
}
