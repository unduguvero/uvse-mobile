import type {
  GoalContinuationReceipt,
  GoalContinuationRequest,
  GoalExceptionRequest,
  GoalExceptionReview,
  GoalExceptionView,
  GoalTrancheReceipt,
  GoalTrancheRequest,
} from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

type ProtectedClient = ReturnType<typeof createApiClient>;

const uuid = z.string().uuid();
const dateTime = z.iso.datetime({ offset: true });
const minor = z.string().refine((value) =>
  /^(0|[1-9][0-9]{0,18})$/.test(value)
    && BigInt(value) <= 9_223_372_036_854_775_807n,
);
const positiveMinor = minor.refine((value) => value !== "0");
const idempotencyKey = z.string().min(16).max(128);

const GoalContinuationRequestSchema = z.strictObject({
  action: z.enum(["extend", "rollover"]),
  expected_version: z.number().int().min(1).max(2_147_483_646),
  due_at: dateTime,
  target_minor: positiveMinor.nullable().optional(),
  wallet_pin: z.string().regex(/^\d{6}$/),
}).refine((request) =>
  request.action === "rollover"
    ? request.target_minor !== undefined && request.target_minor !== null
    : request.target_minor === undefined || request.target_minor === null,
) satisfies z.ZodType<GoalContinuationRequest>;

const GoalContinuationReceiptSchema = z.strictObject({
  continuation_id: uuid,
  cycle_id: uuid,
  action: z.enum(["extend", "rollover"]),
  cycle_version: z.number().int().positive(),
  previous_due_at: dateTime,
  due_at: dateTime,
  retained_minor: minor,
  target_minor: positiveMinor,
}) satisfies z.ZodType<GoalContinuationReceipt>;

const GoalTrancheRequestSchema = z.strictObject({
  expected_source_version: z.number().int().min(1).max(2_147_483_647),
  target_minor: positiveMinor.max(15),
  due_at: dateTime,
  wallet_pin: z.string().regex(/^\d{6}$/),
}) satisfies z.ZodType<GoalTrancheRequest>;

const GoalTrancheReceiptSchema = z.strictObject({
  tranche_id: uuid,
  source_cycle_id: uuid,
  program_id: uuid,
  cycle_id: uuid,
  participation_id: uuid,
  program_version: z.number().int().positive(),
  target_minor: positiveMinor,
  due_at: dateTime,
}) satisfies z.ZodType<GoalTrancheReceipt>;

const exceptionKind = z.enum(["withdrawal", "close"]);
const goalExceptionShape = {
  case_id: uuid,
  program_id: uuid,
  cycle_id: uuid,
  cycle_version: z.number().int().positive(),
  branch_id: uuid,
  kind: exceptionKind,
  amount_minor: positiveMinor,
  original_balance_minor: minor,
  calendar_year: z.number().int().min(1900).max(9999),
  timezone_name: z.string().min(1).max(80),
  terms_digest: z.string().regex(/^[a-f0-9]{64}$/),
  state: z.enum(["pending", "approved", "declined"]),
  requested_at: dateTime,
  decided_at: dateTime.nullable(),
  withdrawal_id: uuid.nullable(),
};

const GoalExceptionRequestSchema = z.strictObject({
  amount_minor: positiveMinor,
  wallet_pin: z.string().regex(/^\d{6}$/),
  kind: exceptionKind,
  expected_cycle_version: z.number().int().min(1).max(2_147_483_647),
  reason: z.string().trim().min(1).max(300),
}) satisfies z.ZodType<GoalExceptionRequest>;

const GoalExceptionViewSchema = z.strictObject(goalExceptionShape) satisfies z.ZodType<GoalExceptionView>;

const GoalExceptionReviewSchema = z.strictObject({
  ...goalExceptionShape,
  reason: z.string().min(1).max(300),
}) satisfies z.ZodType<GoalExceptionReview>;

function isUuid(value: string) {
  return uuid.safeParse(value).success;
}

function validateKey(key: string) {
  if (!idempotencyKey.safeParse(key).success)
    throw new Error("Invalid goal action request key.");
}

/** Client-owned personal-goal continuation and exception transports. */
export function createReleaseClientGoalsApi(protectedClient: ProtectedClient) {
  return {
    continueGoal(
      cycleId: string,
      body: GoalContinuationRequest,
      key: string,
    ) {
      if (!isUuid(cycleId) || !GoalContinuationRequestSchema.safeParse(body).success)
        throw new Error("Invalid goal continuation details.");
      validateKey(key);
      return protectedClient.requestValidated<GoalContinuationReceipt>(
        `/api/v1/client/grow/contribution-cycles/${cycleId}/goal-continuation`,
        GoalContinuationReceiptSchema.refine((receipt) =>
          receipt.cycle_id.toLowerCase() === cycleId.toLowerCase()
            && receipt.action === body.action
            && receipt.target_minor === (body.target_minor ?? receipt.target_minor),
        ),
        {
          method: "POST",
          headers: { "Idempotency-Key": key },
          body,
          cache: "no-store",
        },
      );
    },
    openTranche(
      sourceCycleId: string,
      body: GoalTrancheRequest,
      key: string,
    ) {
      if (!isUuid(sourceCycleId) || !GoalTrancheRequestSchema.safeParse(body).success)
        throw new Error("Invalid new goal details.");
      validateKey(key);
      return protectedClient.requestValidated<GoalTrancheReceipt>(
        `/api/v1/client/grow/contribution-cycles/${sourceCycleId}/goal-tranches`,
        GoalTrancheReceiptSchema.refine((receipt) =>
          receipt.source_cycle_id.toLowerCase() === sourceCycleId.toLowerCase()
            && receipt.target_minor === body.target_minor,
        ),
        {
          method: "POST",
          headers: { "Idempotency-Key": key },
          body,
          cache: "no-store",
        },
      );
    },
    proposeException(
      cycleId: string,
      body: GoalExceptionRequest,
      key: string,
    ) {
      const parsedBody = GoalExceptionRequestSchema.safeParse(body);
      if (!isUuid(cycleId) || !parsedBody.success)
        throw new Error("Invalid goal exception details.");
      validateKey(key);
      return protectedClient.requestValidated<GoalExceptionView>(
        `/api/v1/client/grow/contribution-cycles/${cycleId}/withdrawal-exceptions`,
        GoalExceptionViewSchema.refine((result) =>
          result.cycle_id.toLowerCase() === cycleId.toLowerCase()
            && result.kind === body.kind
            && result.amount_minor === body.amount_minor,
        ),
        {
          method: "POST",
          headers: { "Idempotency-Key": key },
          body: parsedBody.data,
          cache: "no-store",
        },
      );
    },
    readException(caseId: string) {
      if (!isUuid(caseId)) throw new Error("Invalid goal exception reference.");
      return protectedClient.requestValidated<GoalExceptionReview>(
        `/api/v1/client/grow/goal-withdrawal-exceptions/${caseId}`,
        GoalExceptionReviewSchema.refine((review) =>
          review.case_id.toLowerCase() === caseId.toLowerCase(),
        ),
        { cache: "no-store" },
      );
    },
  };
}
