import type {
  AdminResidualDiscoveryPage,
  CollectiveGoalBallot,
  CollectiveGoalPlanDetails,
  CollectiveGoalPlanReceipt,
  CollectiveGoalProposal,
  CollectiveGoalVoteReceipt,
  InstallmentReceipt,
  InstallmentRequest,
  ResidualDiscoveryPage,
  ResidualView,
} from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";
import type { PrivateImage } from "./onboarding";

type ApiClient = ReturnType<typeof createApiClient>;

const uuid = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const minor = z.string().regex(/^[1-9][0-9]{0,18}$/).refine((value) => BigInt(value) <= 9_223_372_036_854_775_807n);
const office = z.enum(["chairperson", "secretary", "treasurer"]);
const decision = z.enum(["approve", "decline"]);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const evidenceReferenceSchema = z.strictObject({ reference_id: uuid, sha256: digest });
const evidenceUploadSchema = evidenceReferenceSchema.extend({
  media_type: z.enum(["image/jpeg", "image/png"]),
  byte_size: z.number().int().positive().max(4 * 1024 * 1024),
});
const installmentRequestSchema = z.strictObject({
  expected_plan_revision: z.number().int().min(1).max(2_147_483_647),
  plan_terms_digest: digest,
  installment_reference_id: uuid,
  evidence_reference_id: uuid,
  evidence_sha256: digest,
  amount_minor: minor,
  purpose: z.string().trim().min(1).max(300),
}) satisfies z.ZodType<InstallmentRequest>;
const installmentReceiptSchema = z.strictObject({
  installment_id: uuid,
  goal_id: uuid,
  plan_id: uuid,
  plan_revision: z.number().int().positive(),
  reservation_version: z.union([z.literal(1), z.literal(2)]),
  amount_minor: minor,
  state: z.enum(["pending_financial_review", "financially_approved", "declined", "superseded"]),
  terms_digest: digest,
}) satisfies z.ZodType<InstallmentReceipt>;

const planReceiptSchema = z.strictObject({
  goal_id: uuid,
  plan_id: uuid,
  revision: z.number().int().positive(),
  terms_digest: digest,
}) satisfies z.ZodType<CollectiveGoalPlanReceipt>;

const planDetailsSchema = z.strictObject({
  goal_id: uuid,
  plan_id: uuid,
  revision: z.number().int().positive(),
  terms_digest: digest,
  organization_id: uuid,
  organization_kind: z.enum(["foundation", "branch", "cbo", "group"]),
  goal_version: z.number().int().positive(),
  goal_target_minor: minor,
  budget_minor: minor,
  currency: z.literal("KES"),
  beneficiary_identity_id: uuid.nullable(),
  beneficiary_membership_id: uuid.nullable(),
  beneficiary_organization_id: uuid.nullable(),
  purpose: z.string().min(1).max(300),
  objective: z.string().min(1).max(1000),
  starts_on: date,
  ends_on: date,
  evidence_refs: z.array(evidenceReferenceSchema).min(1).max(8),
  approved_offices: z.array(office).max(3),
  governance_state: z.enum(["pending_governance", "business_approved", "declined", "stale"]),
}) satisfies z.ZodType<CollectiveGoalPlanDetails>;

const proposalSchema: z.ZodType<CollectiveGoalProposal> = z.strictObject({
  expected_goal_version: z.number().int().min(1).max(2_147_483_647),
  expected_plan_revision: z.number().int().min(0).max(2_147_483_646),
  purpose: z.string().trim().min(1).max(300),
  objective: z.string().trim().min(1).max(1000),
  budget_minor: minor,
  starts_on: date,
  ends_on: date,
  evidence_refs: z.array(evidenceReferenceSchema).min(1).max(8),
}).refine((body) => body.ends_on >= body.starts_on)
  .refine((body) => new Set(body.evidence_refs.map((item) => item.reference_id)).size === body.evidence_refs.length);

const ballotSchema: z.ZodType<CollectiveGoalBallot> = z.strictObject({ office, decision, terms_digest: digest });

const voteReceiptSchema = z.strictObject({
  ...planReceiptSchema.shape,
  office,
  decision,
}) satisfies z.ZodType<CollectiveGoalVoteReceipt>;

const residualSchema = z.object({
  closeout_id: uuid, goal_id: uuid, cycle_id: uuid, cycle_version: z.number().int().positive(),
  terms_digest: digest.nullable(), amount_minor: z.union([z.literal("0"), minor]),
  payer_count: z.number().int().nonnegative(), refund_count: z.number().int().nonnegative(),
  approved_offices: z.array(office).max(3), available_offices: z.array(office).max(3),
  can_propose: z.boolean(), can_settle: z.boolean(),
  state: z.enum(["awaiting_proposal", "pending_office_approval", "ready_for_settlement", "posted"]),
  posted_at: z.iso.datetime({ offset: true }).nullable(),
}) satisfies z.ZodType<ResidualView>;
export type CollectiveResidualView = z.infer<typeof residualSchema>;
const residualQueue = z.object({
  items: z.array(residualSchema.pick({
    goal_id: true, closeout_id: true, amount_minor: true, state: true,
    terms_digest: true, can_propose: true, available_offices: true,
  })).max(20),
  next_after: uuid.nullable(),
}).refine(
  (page) => page.next_after === null || page.items.at(-1)?.closeout_id === page.next_after,
) satisfies z.ZodType<ResidualDiscoveryPage>;
const adminResidualQueue = z.object({
  items: z.array(residualSchema.pick({
    goal_id: true, closeout_id: true, amount_minor: true, can_settle: true,
  }).extend({ state: z.enum(["awaiting_proposal", "pending_office_approval", "ready_for_settlement"]) })).max(20),
  next_after: uuid.nullable(),
}).refine(
  (page) => page.next_after === null || page.items.at(-1)?.closeout_id === page.next_after,
) satisfies z.ZodType<AdminResidualDiscoveryPage>;
export type CollectiveResidualQueue = z.infer<typeof residualQueue>;

function validateGoalId(goalId: string) {
  if (!uuid.safeParse(goalId).success) throw new Error("Invalid collective goal scope.");
}

function validatePlanId(planId: string) {
  if (!uuid.safeParse(planId).success) throw new Error("Invalid collective goal plan.");
}

function validateIdempotencyKey(key: string) {
  if (key.length < 16 || key.length > 128)
    throw new Error("Invalid collective goal request key.");
}

export function createReleaseCollectiveGovernanceApi(protectedClient: ApiClient) {
  function residualPath(audience: "client" | "admin", goalId: string, closeoutId: string) {
    return `/api/v1/${audience}/grow/collective-goals/${uuid.parse(goalId)}/residual-refunds/${uuid.parse(closeoutId)}`;
  }

  function caseSchema(goalId: string, closeoutId: string) {
    return residualSchema.refine((value) => value.goal_id === goalId && value.closeout_id === closeoutId);
  }

  function postResidual(audience: "client" | "admin", goalId: string, closeoutId: string, suffix: string,
    body: object, key: string, matches: (value: CollectiveResidualView) => boolean) {
    validateIdempotencyKey(key);
    return protectedClient.requestValidated(residualPath(audience, goalId, closeoutId) + suffix,
      caseSchema(goalId, closeoutId).refine(matches),
      { method: "POST", body, headers: { "Idempotency-Key": key }, cache: "no-store" });
  }

  function uploadEvidence(path: string, image: PrivateImage) {
    return protectedClient.requestValidated(path, evidenceUploadSchema, {
      method: "POST", cache: "no-store", headers: { "Content-Type": image.contentType }, rawBody: image.body,
    });
  }

  function installmentPath(goalId: string, planId: string) {
    validateGoalId(goalId);
    validatePlanId(planId);
    return `/api/v1/client/grow/collective-goals/${goalId}/business-plans/${planId}/installments`;
  }

  return {
    readResidualQueue(audience: "client" | "admin", after: string | undefined, signal: AbortSignal) {
      const query = { limit: 20, ...(after ? { after: uuid.parse(after) } : {}) };
      if (audience === "admin")
        return protectedClient.requestValidated("/api/v1/admin/grow/collective-goal-residual-refunds", adminResidualQueue,
          { signal, cache: "no-store", query });
      return protectedClient.requestValidated("/api/v1/client/grow/collective-goal-residual-refunds", residualQueue,
        { signal, cache: "no-store", query });
    },

    readResidual(audience: "client" | "admin", goalId: string, closeoutId: string, signal: AbortSignal) {
      return protectedClient.requestValidated(residualPath(audience, goalId, closeoutId),
        caseSchema(goalId, closeoutId), { signal, cache: "no-store" });
    },

    proposeResidual(goalId: string, closeoutId: string, reviewed: CollectiveResidualView, key: string) {
      return postResidual("client", goalId, closeoutId, "", { expected_cycle_version: reviewed.cycle_version }, key,
        (value) => value.cycle_id === reviewed.cycle_id && value.terms_digest !== null);
    },

    voteResidual(goalId: string, closeoutId: string, terms: string, selectedOffice: z.infer<typeof office>, key: string) {
      return postResidual("client", goalId, closeoutId, "/votes",
        { terms_digest: digest.parse(terms), office: office.parse(selectedOffice) }, key,
        (value) => value.terms_digest === terms && value.approved_offices.includes(selectedOffice));
    },

    settleResidual(goalId: string, closeoutId: string, reviewed: CollectiveResidualView, key: string) {
      return postResidual("admin", goalId, closeoutId, "/settlement", { terms_digest: digest.parse(reviewed.terms_digest) }, key,
        (value) => value.terms_digest === reviewed.terms_digest && value.cycle_id === reviewed.cycle_id &&
          value.amount_minor === reviewed.amount_minor && value.state === "posted" &&
          value.posted_at !== null && value.refund_count > 0);
    },

    uploadPlanEvidence(goalId: string, image: PrivateImage) {
      validateGoalId(goalId);
      return uploadEvidence(`/api/v1/client/grow/collective-goals/${goalId}/business-plans/evidence`, image);
    },

    uploadInstallmentEvidence(goalId: string, planId: string, image: PrivateImage) {
      return uploadEvidence(`${installmentPath(goalId, planId)}/evidence`, image);
    },

    requestInstallment(goalId: string, planId: string, body: InstallmentRequest, key: string) {
      const valid = installmentRequestSchema.parse(body);
      validateIdempotencyKey(key);
      return protectedClient.requestValidated(
        installmentPath(goalId, planId),
        installmentReceiptSchema.refine((receipt) => receipt.goal_id === goalId && receipt.plan_id === planId
          && receipt.plan_revision === valid.expected_plan_revision && receipt.amount_minor === valid.amount_minor),
        { method: "POST", cache: "no-store", headers: { "Idempotency-Key": key }, body: valid },
      );
    },

    readPlanEvidence(audience: "client" | "admin", goalId: string, planId: string, referenceId: string, signal?: AbortSignal) {
      validateGoalId(goalId);
      validatePlanId(planId);
      if (!uuid.safeParse(referenceId).success) throw new Error("Invalid collective goal evidence.");
      return protectedClient.getBinary(
        `/api/v1/${audience}/grow/collective-goals/${goalId}/business-plans/${planId}/evidence/${referenceId}`,
        { signal },
      );
    },

    readClientPlan(goalId: string) {
      validateGoalId(goalId);
      return protectedClient.requestValidated<CollectiveGoalPlanDetails>(
        `/api/v1/client/grow/collective-goals/${goalId}/business-plans/current`,
        planDetailsSchema.refine((plan) => plan.goal_id === goalId),
        { cache: "no-store" },
      );
    },

    readAdminPlan(goalId: string) {
      validateGoalId(goalId);
      return protectedClient.requestValidated<CollectiveGoalPlanDetails>(
        `/api/v1/admin/grow/collective-goals/${goalId}/business-plans/current`,
        planDetailsSchema.refine((plan) => plan.goal_id === goalId),
        { cache: "no-store" },
      );
    },

    proposeClientPlan(goalId: string, body: CollectiveGoalProposal, key: string) {
      validateGoalId(goalId);
      const valid = proposalSchema.safeParse(body);
      if (!valid.success) throw new Error("Choose a complete collective goal proposal with evidence references.");
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<CollectiveGoalPlanReceipt>(
        `/api/v1/client/grow/collective-goals/${goalId}/business-plans`,
        planReceiptSchema.refine((receipt) => receipt.goal_id === goalId
          && receipt.revision === body.expected_plan_revision + 1),
        {
          method: "POST",
          cache: "no-store",
          headers: { "Idempotency-Key": key },
          body: valid.data,
        },
      );
    },

    voteClientPlan(goalId: string, planId: string, body: CollectiveGoalBallot, key: string) {
      validateGoalId(goalId);
      validatePlanId(planId);
      if (!ballotSchema.safeParse(body).success)
        throw new Error("Choose a valid collective goal office decision.");
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<CollectiveGoalVoteReceipt>(
        `/api/v1/client/grow/collective-goals/${goalId}/business-plans/${planId}/votes`,
        voteReceiptSchema.refine((receipt) => receipt.goal_id === goalId
          && receipt.plan_id === planId
          && receipt.office === body.office
          && receipt.decision === body.decision
          && receipt.terms_digest === body.terms_digest),
        {
          method: "POST",
          cache: "no-store",
          headers: { "Idempotency-Key": key },
          body,
        },
      );
    },
  };
}
