import type {
  GrowMatchingCboReviewQueuePage, MatchingClaimPage, MatchingClaimRequest, MatchingClaimView, MatchingGrantView, MatchingMilestoneView,
  VerifyMatchingClaimRequest,
} from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";
import type { PrivateImage } from "./onboarding";

type ApiClient = ReturnType<typeof createApiClient>;

const uuid = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const positiveMinor = z.number().int().positive().refine(Number.isSafeInteger);
const minor = z.string().regex(/^(0|[1-9][0-9]{0,18})$/);
const milestoneSchema: z.ZodType<MatchingMilestoneView> = z.strictObject({
  code: z.string().regex(/^[a-z][a-z0-9_-]{1,39}$/),
  opens_at: z.string().datetime({ offset: true }),
  closes_at: z.string().datetime({ offset: true }),
  cap_bps: z.number().int().min(1).max(10_000),
  maximum_award_minor: positiveMinor,
  milestone_id: uuid,
  program_id: uuid,
  version_id: uuid,
  terms_sha256: digest,
});
const claim = z.strictObject({
  claim_id: uuid,
  milestone_id: uuid,
  expense_minor: minor,
  evidence_id: uuid,
  evidence_sha256: digest,
  claim_sha256: digest,
  state: z.enum(["submitted", "verified", "declined"]),
  eligible_minor: minor.nullable(),
  maximum_match_minor: minor.nullable(),
  submitted_at: z.string().datetime({ offset: true }),
});
const claimPage: z.ZodType<MatchingClaimPage> = z.strictObject({
  items: z.array(claim).max(20),
  next_after: uuid.nullable(),
});
const evidenceUpload = z.strictObject({
  evidence_id: uuid,
  evidence_sha256: digest,
  media_type: z.enum(["image/jpeg", "image/png"]),
  byte_size: z.number().int().min(1).max(4 * 1024 * 1024),
});
const verificationContext = z.strictObject({
  program_title: z.string().trim().min(1).max(160),
  program_version: z.number().int().positive(),
  eligibility: z.string().trim().min(1).max(2000),
  milestone_code: z.string().regex(/^[a-z][a-z0-9_-]{1,39}$/),
  milestone_opens_at: z.string().datetime({ offset: true }),
  milestone_closes_at: z.string().datetime({ offset: true }),
  match_cap_bps: z.number().int().min(1).max(10_000),
  maximum_award_minor: minor.refine((amount) => amount !== "0"),
}).refine((terms) => Date.parse(terms.milestone_opens_at) < Date.parse(terms.milestone_closes_at));
const reviewQueue: z.ZodType<GrowMatchingCboReviewQueuePage> = z.strictObject({
  items: z.array(z.strictObject({
    program_id: uuid, member_id: uuid, claim, verification_context: verificationContext,
  })).max(20),
  next_after: uuid.nullable(),
});
const grant = z.strictObject({
  claim_id: uuid, approval_id: uuid, approval_sha256: digest, amount_minor: minor, currency: z.literal("KES"),
  state: z.enum(["approved", "expired", "posted"]), expires_at: z.string().datetime({ offset: true }),
  journal_batch_id: uuid.nullable(), posted_at: z.string().datetime({ offset: true }).nullable(),
}).refine((item) => item.state === "posted" ? !!item.journal_batch_id && !!item.posted_at
  : item.journal_batch_id === null && item.posted_at === null);

export function createReleaseGrowMatchingApi(protectedClient: ApiClient) {
  const clientProgram = (programId: string) => `/api/v1/client/grow/programs/${uuid.parse(programId)}`;
  const milestonePath = (programId: string, milestoneId: string) =>
    `${clientProgram(programId)}/matching-milestones/${uuid.parse(milestoneId)}`;
  const reviewPath = (programId: string, claimId: string) =>
    `/api/v1/admin/grow/programs/${uuid.parse(programId)}/matching-claims/${uuid.parse(claimId)}`;

  return {
    readClientMilestones(programId: string, signal?: AbortSignal) {
      const parsedProgramId = uuid.safeParse(programId);
      if (!parsedProgramId.success) throw new Error("Invalid enrolled Grow programme.");
      const schema = z.array(milestoneSchema).max(100).refine(
        (items) => items.every((item) => item.program_id === programId),
      );
      return protectedClient.requestValidated<MatchingMilestoneView[]>(
        `/api/v1/client/grow/programs/${programId}/matching-milestones`,
        schema,
        { cache: "no-store", signal },
      );
    },
    readClientClaims(programId: string, after?: string, signal?: AbortSignal) {
      const query: Record<string, string | number> = { limit: 20 };
      if (after !== undefined) query.after = uuid.parse(after);
      return protectedClient.requestValidated<MatchingClaimPage>(
        `${clientProgram(programId)}/matching-claims`,
        claimPage,
        { cache: "no-store", query, signal },
      );
    },
    readClientGrant(programId: string, claimId: string, signal: AbortSignal) {
      return protectedClient.requestValidated<MatchingGrantView>(
        `${clientProgram(programId)}/matching-claims/${uuid.parse(claimId)}/grant`,
        grant.refine((item) => item.claim_id === claimId),
        { cache: "no-store", signal },
      );
    },
    uploadClientClaimEvidence(programId: string, milestoneId: string, image: PrivateImage, signal: AbortSignal) {
      return protectedClient.requestValidated(
        `${milestonePath(programId, milestoneId)}/evidence`,
        evidenceUpload.refine((item) => item.media_type === image.contentType),
        { method: "POST", cache: "no-store", headers: { "Content-Type": image.contentType }, rawBody: image.body, signal },
      );
    },
    submitClientClaim(programId: string, milestoneId: string, body: MatchingClaimRequest, key: string, signal: AbortSignal) {
      if (
        key.length < 16 || key.length > 128 || !positiveMinor.safeParse(body.expense_minor).success ||
        !uuid.safeParse(body.evidence_id).success || !digest.safeParse(body.evidence_sha256).success ||
        !digest.safeParse(body.terms_sha256).success
      ) throw new Error("Invalid matching claim.");
      return protectedClient.requestValidated<MatchingClaimView>(
        `${milestonePath(programId, milestoneId)}/claims`,
        claim.refine((item) => item.milestone_id === milestoneId && item.expense_minor === String(body.expense_minor) &&
          item.evidence_id === body.evidence_id && item.evidence_sha256 === body.evidence_sha256),
        { method: "POST", cache: "no-store", headers: { "Idempotency-Key": key }, body, signal },
      );
    },
    readCboReviewQueue(after: string | undefined, signal: AbortSignal) {
      const query: Record<string, string | number> = { limit: 20 };
      if (after !== undefined) query.after = uuid.parse(after);
      return protectedClient.requestValidated("/api/v1/admin/grow/matching-claims/review", reviewQueue, {
        query, cache: "no-store", signal,
      });
    },
    readCboClaimEvidence(programId: string, claimId: string, signal: AbortSignal) {
      return protectedClient.getBinary(`${reviewPath(programId, claimId)}/evidence`, { cache: "no-store", signal });
    },
    verifyCboClaim(programId: string, claimId: string, body: VerifyMatchingClaimRequest, signal: AbortSignal) {
      return protectedClient.requestValidated<MatchingClaimView>(
        `${reviewPath(programId, claimId)}/verification`,
        claim.refine((result) => result.claim_id === claimId && result.claim_sha256 === body.claim_sha256 &&
          result.evidence_id === body.evidence_id && result.evidence_sha256 === body.evidence_sha256 &&
          result.state === body.decision &&
          (body.decision === "declined" || result.eligible_minor === String(body.eligible_minor))),
        { method: "PUT", body, cache: "no-store", signal },
      );
    },
  };
}
