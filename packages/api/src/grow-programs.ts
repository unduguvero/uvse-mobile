import type {
  GrowContributionMandateRequest,
  GrowContributionMandateView,
  GrowProgramCataloguePage,
  GrowProgramCatalogueView,
  GrowProgramEnrollmentPage,
  GrowProgramEnrollmentView,
  GrowProgramTermsAcceptanceRequest,
  GrowProgramTermsAcceptanceView,
} from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

const uuid = z.string().uuid();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const money = z.string().regex(/^(0|[1-9][0-9]*)$/);
const dateTime = z.iso.datetime({ offset: true });
const recurrence = z.object({
  amount_minor: money, frequency: z.enum(["weekly", "monthly"]), first_due_at: dateTime,
  installments: z.number().int().positive(), purpose: z.literal("program_savings").nullable().optional(),
  collection_window_seconds: z.number().int().nullable().optional(), savings_limit_minor: money.nullable().optional(),
});
const programme = z.object({
  program_id: uuid, version_id: uuid, version: z.number().int().positive(), scope_organization_id: uuid,
  scope_kind: z.enum(["foundation", "branch"]), title: z.string(), objective: z.string(), sponsor: z.string(),
  eligibility: z.string(), capacity: z.number().int().nullable(), enrollment_mode: z.enum(["open", "invitation", "approval"]),
  enrollment_opens_at: dateTime, enrollment_closes_at: dateTime, schedule: z.string(), budget_minor: money.nullable(),
  currency: z.literal("KES"), benefits: z.string(), terms: z.string(), terms_sha256: digest,
  recurring_contribution: recurrence.nullable(), state: z.enum(["draft", "published"]), created_at: dateTime,
  published_at: dateTime.nullable(), member_eligible: z.boolean().nullable().optional(), member_eligibility_reason: z.string().nullable().optional(),
}) satisfies z.ZodType<GrowProgramCatalogueView>;
const catalogue = z.object({ items: z.array(programme) }) satisfies z.ZodType<GrowProgramCataloguePage>;
const enrollment = z.object({
  enrollment_id: uuid, program_id: uuid, version_id: uuid, catalogue_version: z.number().int().positive(),
  state_revision: z.number().int().positive(), membership_id: uuid, title: z.string(), terms: z.string(), terms_sha256: digest,
  recurring_contribution: recurrence.nullable().optional(), state: z.enum(["requested", "invited", "enrolled", "declined"]),
  created_at: dateTime, invited_at: dateTime.nullable(), enrolled_at: dateTime.nullable(),
}) satisfies z.ZodType<GrowProgramEnrollmentView>;
const enrollments = z.object({ items: z.array(enrollment) }) satisfies z.ZodType<GrowProgramEnrollmentPage>;
const acceptance = z.object({
  acceptance_id: uuid, program_id: uuid, enrollment_id: uuid, version_id: uuid, terms_sha256: digest, accepted_at: dateTime,
}) satisfies z.ZodType<GrowProgramTermsAcceptanceView>;
const mandate = z.object({
  mandate_id: uuid, program_id: uuid, version_id: uuid, wallet_id: uuid, terms_sha256: digest, state: z.enum(["authorized", "revoked"]),
  authorized_at: dateTime, revoked_at: dateTime.nullable(),
}) satisfies z.ZodType<GrowContributionMandateView>;

export function createGrowProgramsApi(client: ReturnType<typeof createApiClient>) {
  const path = "/api/v1/client/grow/program-catalogue";
  const at = (programId: string) => `${path}/${uuid.parse(programId)}`;
  function submit<Result>(url: string, body: unknown, key: string, schema: z.ZodType<Result>) {
    return client.request(url, { method: "POST", body, headers: { "Idempotency-Key": key }, cache: "no-store" }, schema);
  }
  return {
    readCatalogue(signal?: AbortSignal) {
      return client.request(path, { cache: "no-store", signal }, catalogue);
    },
    readEnrollments(signal?: AbortSignal) {
      return client.request(`${path}/enrollments`, { cache: "no-store", signal }, enrollments);
    },
    enroll(programId: string, key: string) {
      return submit(`${at(programId)}/enroll`, undefined, key, enrollment);
    },
    declineInvitation(programId: string, key: string) {
      return submit(`${at(programId)}/decline-invitation`, undefined, key, enrollment);
    },
    acceptTerms(programId: string, body: GrowProgramTermsAcceptanceRequest, key: string) {
      return submit(`${at(programId)}/terms/accept`, body, key, acceptance);
    },
    readMandate(programId: string, signal?: AbortSignal) {
      return client.request(`${at(programId)}/contribution-mandates`, { cache: "no-store", signal }, mandate);
    },
    authorizeMandate(programId: string, body: GrowContributionMandateRequest, key: string) {
      return submit(`${at(programId)}/contribution-mandates`, body, key, mandate);
    },
    revokeMandate(programId: string, mandateId: string) {
      return client.request(`${at(programId)}/contribution-mandates/${uuid.parse(mandateId)}`, { method: "DELETE", cache: "no-store" }, mandate);
    },
  };
}
