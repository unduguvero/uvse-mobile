import type {
  CollectiveSavingsDisclosure,
  MemberSavingsContributionReceipt,
  OrganizationSavingsStatementView,
  SavingsMovement,
  uvse_api__api__journeys__finance_organization_savings_wallet_funding__FundingView as OrganizationSavingsFundingView,
} from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;

const uuid = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const minorAmount = z.string().regex(/^(0|[1-9][0-9]*)$/);
const positiveMinorAmount = z.string().regex(/^[1-9][0-9]*$/);
const dateTime = z.string().datetime({ offset: true });

const disclosureSchema = z.strictObject({
  organization_id: uuid,
  organization_kind: z.enum(["group", "cbo"]),
  owner: z.literal("organization"),
  currency: z.literal("KES"),
  disclosure_sha256: digest,
}) satisfies z.ZodType<CollectiveSavingsDisclosure>;

const contributionReceiptSchema = z.strictObject({
  contribution_id: uuid,
  organization_id: uuid,
  journal_batch_id: uuid,
  amount_minor: positiveMinorAmount,
  currency: z.literal("KES"),
  owner: z.literal("organization"),
  disclosure_sha256: digest,
  posted_at: dateTime,
}) satisfies z.ZodType<MemberSavingsContributionReceipt>;

const organizationSavingsStatementSchema = z.strictObject({
  organization_id: uuid,
  organization_kind: z.enum(["foundation", "branch", "cbo", "group"]),
  purpose: z.enum(["group_savings", "cbo_savings", "branch_reserve", "foundation_reserve"]),
  state: z.enum(["not_opened", "active", "frozen", "closed"]),
  currency: z.literal("KES"),
  posted_minor: minorAmount,
  items: z.array(z.strictObject({
    entry_id: uuid,
    posted_at: dateTime,
    direction: z.enum(["debit", "credit"]),
    amount_minor: positiveMinorAmount,
  })).max(50),
  next_before: uuid.nullable(),
}).refine((page) => page.next_before === null || page.next_before === page.items.at(-1)?.entry_id) satisfies z.ZodType<OrganizationSavingsStatementView>;

const movement = z.enum(["funding", "withdrawal"]);
const fundingViewSchema = z.strictObject({
  request_id: uuid,
  organization_id: uuid,
  amount_minor: positiveMinorAmount,
  currency: z.literal("KES"),
  state: z.enum(["pending", "posted", "declined", "cancelled", "expired"]),
  movement,
  terms_sha256: digest,
  required_approvals: z.number().int().positive(),
  completed_approvals: z.number().int().nonnegative(),
  expires_at: dateTime,
  journal_batch_id: uuid.nullable(),
  posted_at: dateTime.nullable(),
}) satisfies z.ZodType<OrganizationSavingsFundingView>;
const fundingQueueSchema = z.strictObject({
  items: z.array(fundingViewSchema).max(50),
  next_after: uuid.nullable(),
}).refine((page) => page.next_after === null || page.next_after === page.items.at(-1)?.request_id);
const contributionPageSchema = z.strictObject({
  items: z.array(contributionReceiptSchema).max(50),
  next_before: uuid.nullable(),
}).refine((page) => page.next_before === null || page.next_before === page.items.at(-1)?.contribution_id);

function validateOrganizationId(organizationId: string) {
  if (!uuid.safeParse(organizationId).success)
    throw new Error("Invalid organization savings scope.");
}

function validateIdempotencyKey(key: string) {
  if (key.length < 16 || key.length > 128)
    throw new Error("Invalid organization savings request key.");
}

function validatePage(cursor: string | undefined, limit: number) {
  if (cursor !== undefined && !uuid.safeParse(cursor).success)
    throw new Error("Invalid organization savings page cursor.");
  if (!Number.isInteger(limit) || limit < 1 || limit > 50)
    throw new Error("Invalid organization savings page size.");
}

export function createReleaseOrganizationSavingsApi(protectedClient: ApiClient) {
  return {
    readClientFundingTerms(organizationId: string) {
      validateOrganizationId(organizationId);
      return protectedClient.requestValidated<CollectiveSavingsDisclosure>(
        `/api/v1/client/finance/organization-savings/${organizationId}/member-funding`,
        disclosureSchema.refine((terms) => terms.organization_id === organizationId),
        { cache: "no-store" },
      );
    },

    contributeClientSavings(
      organizationId: string,
      amountMinor: number,
      walletPin: string,
      disclosureSha256: string,
      key: string,
      signal?: AbortSignal,
    ) {
      validateOrganizationId(organizationId);
      if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || !/^\d{6}$/.test(walletPin))
        throw new Error("Invalid organization savings amount or Wallet PIN.");
      if (!digest.safeParse(disclosureSha256).success)
        throw new Error("Invalid organization savings disclosure.");
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<MemberSavingsContributionReceipt>(
        `/api/v1/client/finance/organization-savings/${organizationId}/member-contributions`,
        contributionReceiptSchema.refine((receipt) => receipt.organization_id === organizationId
          && receipt.amount_minor === String(amountMinor)
          && receipt.disclosure_sha256 === disclosureSha256
          && receipt.owner === "organization"),
        {
          method: "POST",
          signal,
          cache: "no-store",
          headers: { "Idempotency-Key": key },
          body: {
            amount_minor: amountMinor,
            wallet_pin: walletPin,
            disclosure_sha256: disclosureSha256,
            accepts_organization_ownership: true,
          },
        },
      );
    },

    readOwnContribution(organizationId: string, receiptId: string) {
      validateOrganizationId(organizationId);
      if (!uuid.safeParse(receiptId).success)
        throw new Error("Invalid organization savings receipt.");
      return protectedClient.requestValidated<MemberSavingsContributionReceipt>(
        `/api/v1/client/finance/organization-savings/${organizationId}/member-contributions/${receiptId}`,
        contributionReceiptSchema.refine((receipt) => receipt.organization_id === organizationId
          && receipt.contribution_id === receiptId),
        { cache: "no-store" },
      );
    },

    listOwnContributions(organizationId: string, before?: string, limit = 20) {
      validateOrganizationId(organizationId);
      validatePage(before, limit);
      return protectedClient.requestValidated(
        `/api/v1/client/finance/organization-savings/${organizationId}/member-contributions`,
        contributionPageSchema.refine((page) => page.items.every((receipt) => receipt.organization_id === organizationId)),
        { cache: "no-store", query: { limit, ...(before ? { before } : {}) } },
      );
    },

    listOwnWalletFunding(organizationId: string, kind: SavingsMovement, after?: string, limit = 20) {
      validateOrganizationId(organizationId);
      if (!movement.safeParse(kind).success) throw new Error("Invalid savings movement.");
      validatePage(after, limit);
      return protectedClient.requestValidated(
        `/api/v1/client/finance/organization-savings/${organizationId}/${kind}-requests`,
        fundingQueueSchema.refine((page) => page.items.every((item) => item.organization_id === organizationId && item.movement === kind)),
        { cache: "no-store", query: { limit, ...(after ? { after } : {}) } },
      );
    },

    requestOwnWalletFunding(
      organizationId: string,
      kind: SavingsMovement,
      amountMinor: number,
      walletPin: string,
      key: string,
      signal?: AbortSignal,
    ) {
      validateOrganizationId(organizationId);
      if (!movement.safeParse(kind).success || !Number.isSafeInteger(amountMinor) || amountMinor <= 0 || !/^\d{6}$/.test(walletPin))
        throw new Error("Invalid organization savings request.");
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<OrganizationSavingsFundingView>(
        `/api/v1/client/finance/organization-savings/${organizationId}/${kind}-requests`,
        fundingViewSchema.refine((item) => item.organization_id === organizationId && item.movement === kind && item.amount_minor === String(amountMinor)),
        {
          method: "POST",
          signal,
          cache: "no-store",
          headers: { "Idempotency-Key": key },
          body: { amount_minor: amountMinor, wallet_pin: walletPin },
        },
      );
    },

    readOwnWalletFunding(organizationId: string, kind: SavingsMovement, fundingId: string) {
      validateOrganizationId(organizationId);
      if (!movement.safeParse(kind).success || !uuid.safeParse(fundingId).success)
        throw new Error("Invalid savings request scope.");
      return protectedClient.requestValidated(
        `/api/v1/client/finance/organization-savings/${organizationId}/${kind}-requests/${fundingId}`,
        fundingViewSchema.refine((item) => item.organization_id === organizationId && item.request_id === fundingId && item.movement === kind),
        { cache: "no-store" },
      );
    },

    cancelOwnWalletFunding(organizationId: string, kind: SavingsMovement, fundingId: string, signal?: AbortSignal) {
      validateOrganizationId(organizationId);
      if (!movement.safeParse(kind).success || !uuid.safeParse(fundingId).success)
        throw new Error("Invalid savings request scope.");
      return protectedClient.requestValidated(
        `/api/v1/client/finance/organization-savings/${organizationId}/${kind}-requests/${fundingId}/cancel`,
        fundingViewSchema.refine((item) => item.organization_id === organizationId && item.request_id === fundingId && item.movement === kind),
        { method: "POST", cache: "no-store", signal },
      );
    },

    readAdminStatement(organizationId: string, before?: string, limit = 20) {
      validateOrganizationId(organizationId);
      validatePage(before, limit);
      return protectedClient.requestValidated<OrganizationSavingsStatementView>(
        `/api/v1/admin/finance/organizations/${organizationId}/savings`,
        organizationSavingsStatementSchema.refine((page) => page.organization_id === organizationId),
        { cache: "no-store", query: { limit, ...(before ? { before } : {}) } },
      );
    },

    listAdminWalletFunding(
      organizationId: string,
      kind: SavingsMovement,
      after?: string,
      limit = 20,
    ) {
      validateOrganizationId(organizationId);
      if (!movement.safeParse(kind).success) throw new Error("Invalid savings movement.");
      validatePage(after, limit);
      return protectedClient.requestValidated(
        `/api/v1/admin/finance/organization-savings/${organizationId}/${kind}-requests`,
        fundingQueueSchema,
        { cache: "no-store", query: { limit, ...(after ? { after } : {}) } },
      );
    },

    reviewAdminWalletFunding(
      organizationId: string,
      kind: SavingsMovement,
      fundingId: string,
      decision: { approve: boolean; reason?: string | null; terms_sha256: string },
      key: string,
      signal?: AbortSignal,
    ) {
      validateOrganizationId(organizationId);
      if (!movement.safeParse(kind).success || !uuid.safeParse(fundingId).success)
        throw new Error("Invalid organization savings review scope.");
      if (typeof decision.approve !== "boolean" || !digest.safeParse(decision.terms_sha256).success)
        throw new Error("Invalid organization savings review decision.");
      const reason = decision.reason?.trim() || undefined;
      if (!decision.approve && !reason)
        throw new Error("A reason is required to decline an organization savings request.");
      if (reason && reason.length > 240)
        throw new Error("Organization savings review reason is too long.");
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<OrganizationSavingsFundingView>(
        `/api/v1/admin/finance/organization-savings/${organizationId}/${kind}-requests/${fundingId}/decisions`,
        fundingViewSchema.refine((view) => view.organization_id === organizationId
          && view.request_id === fundingId && view.movement === kind),
        {
          method: "POST",
          signal,
          cache: "no-store",
          headers: { "Idempotency-Key": key },
          body: {
            approve: decision.approve,
            ...(reason ? { reason } : {}),
            terms_sha256: decision.terms_sha256,
          },
        },
      );
    },
  };
}
