import type { OpenApiOperations } from "./generated/openapi";

export * from "./generated/openapi";

export type EnrollmentView =
  OpenApiOperations["/api/v1/onboarding/{audience}/totp/enrollment"]["post"]["responses"]["201"];

export type ReversalView =
  OpenApiOperations["/api/v1/client/finance/withdrawals/{withdrawal_request_id}/reversal"]["post"]["responses"]["201"];
