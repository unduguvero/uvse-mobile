import type { MatchingMilestoneView } from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;

const uuid = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const positiveMinor = z.number().int().positive().refine(Number.isSafeInteger);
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

/** Protected, read-only transport for published Client Grow matching milestones. */
export function createReleaseGrowMatchingApi(protectedClient: ApiClient) {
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
  };
}
