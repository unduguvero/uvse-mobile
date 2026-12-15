import type {
  DisciplineDecisionRequest,
  DisciplineQueuePage,
  DisciplineReviewReceipt,
  DisciplineVoteRequest,
  EnrollmentPreview,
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
  return {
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
