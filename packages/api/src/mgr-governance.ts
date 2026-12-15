import type {
  ApproveGroupPenaltyPolicy,
  DisciplineDecisionRequest,
  DisciplineQueuePage,
  DisciplineReviewReceipt,
  DisciplineVoteRequest,
  EnrollmentPreview,
  GroupPenaltyPolicyView,
  GroupPenaltyProposalView,
  GroupPenaltyWaiverAssessmentPage,
  GroupPenaltyWaiverPage,
  GroupPenaltyWaiverProposal,
  GroupPenaltyWaiverReceipt,
  GroupPenaltyWaiverReview,
  GroupPenaltyWaiverVoteRequest,
  ProposeGroupPenaltyPolicy,
  ProposeRotationTerms,
  VoteRotationTerms,
} from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";
import { mgrDisciplineSchema, mgrRotationTermsSchema } from "./mgr-member-notices";

const uuid = z.string().uuid();
const dateTime = z.iso.datetime({ offset: true });
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const minor = z.string().regex(/^(0|[1-9][0-9]*)$/);
const office = z.enum(["chairperson", "secretary", "treasurer"]);
const policy = z.object({
  group_id: uuid, version: z.number().int().positive(), currency: z.literal("KES"),
  amount_minor: minor, pending_proposals: z.array(uuid).max(30),
}) satisfies z.ZodType<GroupPenaltyPolicyView>;
const penaltyProposal = z.object({
  proposal_id: uuid, group_id: uuid, expected_version: z.number().int().positive(), currency: z.literal("KES"),
  amount_minor: minor, terms_digest: digest, state: z.enum(["pending", "published", "superseded"]),
  approved_offices: z.array(office).max(3), available_offices: z.array(office).max(3).default([]),
  proposed_at: dateTime, published_at: dateTime.nullable(),
}) satisfies z.ZodType<GroupPenaltyProposalView>;
const waiverReceipt = z.object({
  case_id: uuid, group_id: uuid, assessment_id: uuid, amount_minor: minor, terms_digest: digest,
  approved_offices: z.array(office).max(3), state: z.enum(["pending", "waived", "paid", "superseded"]),
  proposed_at: dateTime, waived_at: dateTime.nullable(),
}) satisfies z.ZodType<GroupPenaltyWaiverReceipt>;
const waiverItem = waiverReceipt.extend({ available_offices: z.array(office).max(3) });
const waiverReview = waiverItem.extend({ reason: z.string().min(1).max(300) }) satisfies z.ZodType<GroupPenaltyWaiverReview>;
const waiverPage = z.object({
  items: z.array(waiverItem).max(20), next_before: uuid.nullable(),
}) satisfies z.ZodType<GroupPenaltyWaiverPage>;
const waiverAssessments = z.object({
  items: z.array(z.object({ assessment_id: uuid, amount_minor: minor, assessed_at: dateTime })).max(20),
  next_before: uuid.nullable(),
}) satisfies z.ZodType<GroupPenaltyWaiverAssessmentPage>;
export type MgrPenaltyWaiverPage = z.infer<typeof waiverPage>;
export type MgrPenaltyWaiverAssessments = z.infer<typeof waiverAssessments>;
const enrollment = z.object({
  enrollment_id: uuid, program_id: uuid, membership_id: uuid, rotation_number: z.number().int().positive(),
  state: z.string(), revision: z.number().int().positive(), assigned_minor: minor, recurrence: z.string(),
  terms_program_version: z.number().int().positive(), terms_digest: digest,
  requested_at: dateTime, reviewed_at: dateTime.nullable(), stale_reason: z.string().nullable(),
});
const enrollmentPreview = z.object({
  program_id: uuid, rotation_number: z.number().int().positive(), assigned_minor: minor, currency: z.literal("KES").optional(),
  recurrence: z.string(), terms_program_version: z.number().int().positive(), terms_digest: digest, enrollment: enrollment.nullable(),
}) satisfies z.ZodType<EnrollmentPreview>;
const queue = z.object({
  items: z.array(z.object({ case_id: uuid, program_id: uuid, group_id: uuid, rotation_number: z.number().int().positive() })),
  next_cursor: uuid.nullable(),
}) satisfies z.ZodType<DisciplineQueuePage>;
const disciplineReceipt = mgrDisciplineSchema.pick({ case_id: true, state: true }) satisfies z.ZodType<DisciplineReviewReceipt>;

export function createMgrGovernanceApi(client: ReturnType<typeof createApiClient>) {
  const rotations = "/api/v1/client/grow/merry-go-rounds";
  function termsPath(programId: string) {
    return `${rotations}/${uuid.parse(programId)}/next-rotation-terms`;
  }
  function privateCase(audience: "admin" | "client", caseId: string) {
    const base = `/api/v1/${audience}/finance/mgr/discipline/${uuid.parse(caseId)}`;
    return audience === "client" ? `${base}/group-review` : base;
  }
  function send<Result>(path: string, body: unknown, key: string, schema: z.ZodType<Result>) {
    return client.request(path, { method: "POST", body, headers: { "Idempotency-Key": key }, cache: "no-store" }, schema);
  }
  function penaltyPath(groupId: string) {
    return `/api/v1/client/finance/groups/${uuid.parse(groupId)}/penalty-policy`;
  }
  function waiverPath(groupId: string) {
    return `/api/v1/client/finance/groups/${uuid.parse(groupId)}/penalty-waivers`;
  }
  return {
    readPenaltyPolicy(groupId: string, signal: AbortSignal) {
      return client.request(penaltyPath(groupId), { cache: "no-store", signal },
        policy.refine((value) => value.group_id === groupId));
    },
    readPenaltyPolicyProposal(groupId: string, proposalId: string, signal: AbortSignal) {
      return client.request(`${penaltyPath(groupId)}/proposals/${uuid.parse(proposalId)}`, { cache: "no-store", signal },
        penaltyProposal.refine((value) => value.group_id === groupId && value.proposal_id === proposalId));
    },
    proposePenaltyPolicy(groupId: string, body: ProposeGroupPenaltyPolicy, key: string) {
      return send(`${penaltyPath(groupId)}/proposals`, body, key,
        penaltyProposal.refine((value) => value.group_id === groupId &&
          value.expected_version === body.expected_version && value.amount_minor === String(body.amount_minor)));
    },
    approvePenaltyPolicy(groupId: string, proposalId: string, body: ApproveGroupPenaltyPolicy, key: string) {
      return send(`${penaltyPath(groupId)}/proposals/${uuid.parse(proposalId)}/approve`, body, key,
        penaltyProposal.refine((value) => value.group_id === groupId && value.proposal_id === proposalId &&
          value.terms_digest === body.terms_digest && value.approved_offices.includes(body.office)));
    },
    readPenaltyWaivers(groupId: string, before: string | undefined, signal: AbortSignal) {
      return client.request(waiverPath(groupId), {
        cache: "no-store", signal, query: { limit: 20, ...(before ? { before: uuid.parse(before) } : {}) },
      }, waiverPage.refine((value) => value.items.every((item) => item.group_id === groupId)));
    },
    readPenaltyWaiver(groupId: string, caseId: string, signal: AbortSignal) {
      return client.request(`${waiverPath(groupId)}/${uuid.parse(caseId)}`, { cache: "no-store", signal },
        waiverReview.refine((value) => value.group_id === groupId && value.case_id === caseId));
    },
    readPenaltyWaiverAssessments(groupId: string, before: string | undefined, signal: AbortSignal) {
      return client.request(`${waiverPath(groupId)}/assessments`, {
        cache: "no-store", signal, query: { limit: 20, ...(before ? { before: uuid.parse(before) } : {}) },
      }, waiverAssessments);
    },
    proposePenaltyWaiver(groupId: string, body: GroupPenaltyWaiverProposal, key: string) {
      return send(waiverPath(groupId), body, key,
        waiverReceipt.refine((value) => value.group_id === groupId && value.assessment_id === body.assessment_id
          && value.amount_minor === String(body.expected_amount_minor)));
    },
    approvePenaltyWaiver(groupId: string, caseId: string, body: GroupPenaltyWaiverVoteRequest, key: string) {
      return send(`${waiverPath(groupId)}/${uuid.parse(caseId)}/approve`, body, key,
        waiverReceipt.refine((value) => value.group_id === groupId && value.case_id === caseId &&
          value.terms_digest === body.terms_digest && value.approved_offices.includes(body.office)));
    },
    readRotationPreview(programId: string, signal?: AbortSignal) {
      return client.request(`${rotations}/${uuid.parse(programId)}/next-rotation-enrollment`, { cache: "no-store", signal }, enrollmentPreview);
    },
    readProposedTerms(programId: string, signal?: AbortSignal) {
      return client.request(termsPath(programId), { cache: "no-store", signal }, mgrRotationTermsSchema);
    },
    proposeTerms(programId: string, body: ProposeRotationTerms, key: string) {
      return send(termsPath(programId), body, key, mgrRotationTermsSchema);
    },
    approveTerms(programId: string, proposalId: string, body: VoteRotationTerms, key: string) {
      return send(`${termsPath(programId)}/${uuid.parse(proposalId)}/approve`, body, key, mgrRotationTermsSchema);
    },
    readDisciplineQueue(audience: "client" | "admin", organizationId: string, after?: string, signal?: AbortSignal) {
      const organizationPath = audience === "client" ? "groups" : "cbos";
      return client.request(`/api/v1/${audience}/finance/${organizationPath}/${uuid.parse(organizationId)}/mgr-discipline`, {
        cache: "no-store", query: { limit: 20, ...(after ? { after: uuid.parse(after) } : {}) }, signal,
      }, queue);
    },
    readDisciplineCase(audience: "admin" | "client", caseId: string) {
      return client.request(privateCase(audience, caseId), { cache: "no-store" }, mgrDisciplineSchema);
    },
    voteOnDiscipline(caseId: string, body: DisciplineVoteRequest, key: string) {
      return send(`${privateCase("client", caseId)}/vote`, body, key, disciplineReceipt);
    },
    decideDiscipline(caseId: string, body: DisciplineDecisionRequest, key: string) {
      return send(`${privateCase("admin", caseId)}/decision`, body, key, disciplineReceipt);
    },
  };
}
