import type { OpenApiOperations } from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

type ProtectedClient = ReturnType<typeof createApiClient>;
type InstallmentQueue = OpenApiOperations["/api/v1/admin/grow/collective-goals/{goal_id}/business-plans/{plan_id}/installments"]["get"]["responses"]["200"];
type InstallmentDetails = InstallmentQueue["items"][number];
type InstallmentReview = OpenApiOperations["/api/v1/admin/grow/collective-goals/{goal_id}/business-plans/{plan_id}/installments/{installment_id}/decision"]["post"]["requestBody"];
type InstallmentReceipt = OpenApiOperations["/api/v1/admin/grow/collective-goals/{goal_id}/business-plans/{plan_id}/installments/{installment_id}/decision"]["post"]["responses"]["200"];
type SettlementRequest = OpenApiOperations["/api/v1/admin/grow/collective-goals/{goal_id}/business-plans/{plan_id}/installments/{installment_id}/settlement"]["post"]["requestBody"];
type SettlementReceipt = OpenApiOperations["/api/v1/admin/grow/collective-goals/{goal_id}/business-plans/{plan_id}/installments/{installment_id}/settlement"]["post"]["responses"]["200"];

const uuid = z.string().uuid();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const dateTime = z.iso.datetime({ offset: true });
const minor = z.string().regex(/^(0|[1-9][0-9]{0,18})$/)
  .refine((value) => BigInt(value) <= 9_223_372_036_854_775_807n);
const positiveMinor = z.string().regex(/^[1-9][0-9]{0,18}$/)
  .refine((value) => BigInt(value) <= 9_223_372_036_854_775_807n);

const installmentReceipt = z.strictObject({
  installment_id: uuid,
  goal_id: uuid,
  plan_id: uuid,
  plan_revision: z.number().int().positive(),
  reservation_version: z.union([z.literal(1), z.literal(2)]),
  amount_minor: positiveMinor,
  state: z.enum(["pending_financial_review", "financially_approved", "declined", "superseded"]),
  terms_digest: digest,
}) satisfies z.ZodType<InstallmentReceipt>;

const installmentDetails = z.strictObject({
  ...installmentReceipt.shape,
  requester_id: uuid,
  installment_reference_id: uuid,
  evidence_reference_id: uuid,
  evidence_sha256: digest,
  purpose: z.string().min(1).max(300),
  beneficiary_identity_id: uuid.nullable(),
  beneficiary_organization_id: uuid.nullable(),
  settled_at: dateTime.nullable(),
  journal_batch_id: uuid.nullable(),
}) satisfies z.ZodType<InstallmentDetails>;

const installmentQueue = z.strictObject({
  items: z.array(installmentDetails).max(50),
  next_after: uuid.nullable(),
  budget_plan_id: uuid,
  budget_plan_revision: z.number().int().positive(),
  budget_minor: positiveMinor,
  reserved_minor: minor,
  available_minor: minor,
  settled_minor: minor,
}) satisfies z.ZodType<InstallmentQueue>;

const settlementReceipt = z.strictObject({
  installment_id: uuid,
  goal_id: uuid,
  plan_id: uuid,
  cycle_id: uuid,
  journal_batch_id: uuid,
  amount_minor: positiveMinor,
  currency: z.literal("KES").optional(),
  state: z.literal("posted").optional(),
  terms_digest: digest,
  posted_at: dateTime,
}) satisfies z.ZodType<SettlementReceipt>;

function assertUuid(value: string, label: string) {
  if (!uuid.safeParse(value).success) throw new Error(`Invalid ${label}.`);
}

function assertPage(after: string | undefined, limit: number) {
  if (after !== undefined) assertUuid(after, "collective installment page cursor");
  if (!Number.isInteger(limit) || limit < 1 || limit > 50)
    throw new Error("Invalid collective installment page size.");
}

function assertKey(key: string) {
  if (key.length < 16 || key.length > 128)
    throw new Error("Invalid collective installment action key.");
}

function route(goalId: string, planId: string) {
  assertUuid(goalId, "collective goal scope");
  assertUuid(planId, "collective goal plan");
  return `/api/v1/admin/grow/collective-goals/${goalId}/business-plans/${planId}/installments`;
}

/** Scoped Admin queue, private installment evidence, independent review, and exact settlement transport. */
export function createReleaseAdminCollectiveInstallmentsApi(protectedClient: ProtectedClient) {
  return {
    listAdminInstallments(
      goalId: string,
      planId: string,
      expectedPlanRevision: number,
      after?: string,
      limit = 20,
      signal?: AbortSignal,
    ) {
      assertPage(after, limit);
      if (!Number.isSafeInteger(expectedPlanRevision) || expectedPlanRevision < 1)
        throw new Error("Refresh the current collective plan before loading installments.");
      return protectedClient.request<InstallmentQueue>(route(goalId, planId), {
        query: { ...(after ? { after } : {}), limit },
        cache: "no-store",
        signal,
      }, installmentQueue.refine((page) =>
        page.budget_plan_id.toLowerCase() === planId.toLowerCase() &&
        page.budget_plan_revision === expectedPlanRevision &&
        page.items.every((item) =>
          item.goal_id.toLowerCase() === goalId.toLowerCase() &&
          item.plan_id.toLowerCase() === planId.toLowerCase() &&
          item.plan_revision === expectedPlanRevision,
        ) &&
        (page.next_after === null || page.next_after === page.items.at(-1)?.installment_id),
      ));
    },

    readAdminInstallmentEvidence(
      goalId: string,
      planId: string,
      installmentId: string,
      referenceId: string,
      signal?: AbortSignal,
    ) {
      assertUuid(installmentId, "collective installment");
      assertUuid(referenceId, "collective installment evidence");
      return protectedClient.getBinary(
        `${route(goalId, planId)}/${installmentId}/evidence/${referenceId}`,
        { cache: "no-store", signal },
      );
    },

    decideAdminInstallment(
      goalId: string,
      planId: string,
      installmentId: string,
      body: InstallmentReview,
      key: string,
      expectedPlanRevision: number,
    ) {
      const base = route(goalId, planId);
      assertUuid(installmentId, "collective installment");
      if (!Number.isSafeInteger(expectedPlanRevision) || expectedPlanRevision < 1 ||
          body.expected_version !== 1 || !digest.safeParse(body.terms_digest).success ||
          (body.decision !== "approve" && body.decision !== "decline"))
        throw new Error("Review the current collective installment before deciding.");
      assertKey(key);
      return protectedClient.request(
        `${base}/${installmentId}/decision`,
        {
          method: "POST",
          headers: { "Idempotency-Key": key },
          body,
          cache: "no-store",
        },
        installmentReceipt.refine((receipt) =>
          receipt.installment_id.toLowerCase() === installmentId.toLowerCase() &&
          receipt.goal_id.toLowerCase() === goalId.toLowerCase() &&
          receipt.plan_id.toLowerCase() === planId.toLowerCase() &&
          receipt.plan_revision === expectedPlanRevision &&
          receipt.reservation_version === 2 &&
          receipt.terms_digest === body.terms_digest &&
          receipt.state === (body.decision === "approve" ? "financially_approved" : "declined"),
        ),
      );
    },

    settleAdminInstallment(
      goalId: string,
      planId: string,
      installmentId: string,
      body: SettlementRequest,
      key: string,
      expectedPlanRevision: number,
      amountMinor: string,
    ) {
      const base = route(goalId, planId);
      assertUuid(installmentId, "collective installment");
      if (!Number.isSafeInteger(expectedPlanRevision) || expectedPlanRevision < 1 ||
          body.expected_version !== 2 || !digest.safeParse(body.terms_digest).success ||
          !uuid.safeParse(body.cycle_id).success || !positiveMinor.safeParse(amountMinor).success)
        throw new Error("Review the approved installment and current cycle before settlement.");
      assertKey(key);
      return protectedClient.request(
        `${base}/${installmentId}/settlement`,
        {
          method: "POST",
          headers: { "Idempotency-Key": key },
          body,
          cache: "no-store",
        },
        settlementReceipt.refine((receipt) =>
          receipt.installment_id.toLowerCase() === installmentId.toLowerCase() &&
          receipt.goal_id.toLowerCase() === goalId.toLowerCase() &&
          receipt.plan_id.toLowerCase() === planId.toLowerCase() &&
          receipt.terms_digest === body.terms_digest &&
          receipt.cycle_id.toLowerCase() === body.cycle_id.toLowerCase() &&
          receipt.amount_minor === amountMinor,
        ),
      );
    },
  };
}
