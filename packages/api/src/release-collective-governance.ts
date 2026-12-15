import type {
  CollectiveGoalBallot,
  CollectiveGoalPlanDetails,
  CollectiveGoalPlanReceipt,
  CollectiveGoalProposal,
  CollectiveGoalVoteReceipt,
  InstallmentReceipt,
  InstallmentRequest,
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
