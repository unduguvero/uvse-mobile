import type { OpenApiOperations } from "@undugu/contracts";
import type { createApiClient } from "./client";
import {
  AuthenticatedSessionResponseSchema,
  FactorRecoveryEmailResponseSchema,
  FactorRecoveryEnrollmentResponseSchema,
  FactorRecoveryEnrollmentVerifyResponseSchema,
  FactorRecoveryStartResponseSchema,
  FactorRecoverySubmissionResponseSchema,
  LoginChallengeResponseSchema,
  LoginPreviewResponseSchema,
  LoginProofResponseSchema,
  OwnSessionPageResponseSchema,
  PasswordResetStartResponseSchema,
  WorkspaceChoicesResponseSchema,
} from "./runtime-schemas";

type Post<Path extends keyof OpenApiOperations> =
  OpenApiOperations[Path] extends {
    post: { requestBody: infer Body; responses: { "200": infer Response } };
  }
    ? { body: Body; response: Response }
    : never;

export function createAuthenticationApi(
  publicClient: ReturnType<typeof createApiClient>,
  protectedClient: ReturnType<typeof createApiClient> = publicClient,
) {
  return {
    login: (body: Post<"/api/v1/auth/login">["body"]) =>
      publicClient.requestValidated<Post<"/api/v1/auth/login">["response"]>(
        "/api/v1/auth/login",
        LoginChallengeResponseSchema,
        { method: "POST", body },
      ),
    startPasswordReset: (
      body: OpenApiOperations["/api/v1/auth/password-reset/start"]["post"]["requestBody"],
    ) =>
      publicClient.requestValidated<
        OpenApiOperations["/api/v1/auth/password-reset/start"]["post"]["responses"]["202"]
      >(
        "/api/v1/auth/password-reset/start",
        PasswordResetStartResponseSchema,
        { method: "POST", body },
      ),
    confirmPasswordReset: (
      body: OpenApiOperations["/api/v1/auth/password-reset/confirm"]["post"]["requestBody"],
    ) =>
      publicClient.post<void>("/api/v1/auth/password-reset/confirm", body),
    startFormerMemberPasswordReset: (
      body: OpenApiOperations["/api/v1/auth/password-reset/start"]["post"]["requestBody"],
    ) =>
      publicClient.requestValidated<
        OpenApiOperations["/api/v1/auth/password-reset/start"]["post"]["responses"]["202"]
      >(
        "/api/v1/auth/former-member/password-reset/start",
        PasswordResetStartResponseSchema,
        { method: "POST", body },
      ),
    confirmFormerMemberPasswordReset: (
      body: OpenApiOperations["/api/v1/auth/password-reset/confirm"]["post"]["requestBody"],
    ) => publicClient.post<void>("/api/v1/auth/former-member/password-reset/confirm", body),
    startFactorRecovery: (
      body: Post<"/api/v1/auth/factor-recovery/start">["body"],
    ) =>
      publicClient.requestValidated<
        Post<"/api/v1/auth/factor-recovery/start">["response"]
      >(
        "/api/v1/auth/factor-recovery/start",
        FactorRecoveryStartResponseSchema,
        { method: "POST", body },
      ),
    verifyFactorRecoveryEmail: (
      body: Post<"/api/v1/auth/factor-recovery/verify-email">["body"],
    ) =>
      publicClient.requestValidated<
        Post<"/api/v1/auth/factor-recovery/verify-email">["response"]
      >(
        "/api/v1/auth/factor-recovery/verify-email",
        FactorRecoveryEmailResponseSchema,
        { method: "POST", body },
      ),
    submitFactorRecoveryEvidence: (
      uploadToken: string,
      image: {
        body: Blob | ArrayBuffer;
        contentType: "image/jpeg" | "image/png";
      },
    ) => {
      if (!/^[A-Za-z0-9_-]{43}$/.test(uploadToken))
        throw new Error("Invalid recovery upload proof.");
      return publicClient.requestValidated<
        OpenApiOperations["/api/v1/auth/factor-recovery/evidence"]["post"]["responses"]["202"]
      >(
        "/api/v1/auth/factor-recovery/evidence",
        FactorRecoverySubmissionResponseSchema,
        {
          method: "POST",
          rawBody: image.body,
          headers: {
            Authorization: `Bearer ${uploadToken}`,
            "Content-Type": image.contentType,
          },
        },
      );
    },
    beginFactorRecoveryEnrollment: (
      body: Post<"/api/v1/auth/factor-recovery/enrollment">["body"],
    ) =>
      publicClient.requestValidated<
        Post<"/api/v1/auth/factor-recovery/enrollment">["response"]
      >(
        "/api/v1/auth/factor-recovery/enrollment",
        FactorRecoveryEnrollmentResponseSchema,
        { method: "POST", body },
      ),
    verifyFactorRecoveryEnrollment: (
      body: Post<"/api/v1/auth/factor-recovery/enrollment/verify">["body"],
    ) =>
      publicClient.requestValidated<
        Post<"/api/v1/auth/factor-recovery/enrollment/verify">["response"]
      >(
        "/api/v1/auth/factor-recovery/enrollment/verify",
        FactorRecoveryEnrollmentVerifyResponseSchema,
        { method: "POST", body },
      ),
    acknowledgeFactorRecoveryEnrollment: (
      body: Post<"/api/v1/auth/factor-recovery/enrollment/acknowledge">["body"],
    ) =>
      publicClient.post<void>(
        "/api/v1/auth/factor-recovery/enrollment/acknowledge",
        body,
      ),
    proveTotp: (body: Post<"/api/v1/auth/login/totp">["body"]) =>
      publicClient.requestValidated<Post<"/api/v1/auth/login/totp">["response"]>(
        "/api/v1/auth/login/totp",
        LoginProofResponseSchema,
        { method: "POST", body },
      ),
    contexts: (body: Post<"/api/v1/auth/login/contexts">["body"]) =>
      publicClient.requestValidated<Post<"/api/v1/auth/login/contexts">["response"]>(
        "/api/v1/auth/login/contexts",
        LoginPreviewResponseSchema,
        { method: "POST", body },
      ),
    complete: (body: Post<"/api/v1/auth/login/complete">["body"]) =>
      publicClient.requestValidated<Post<"/api/v1/auth/login/complete">["response"]>(
        "/api/v1/auth/login/complete",
        AuthenticatedSessionResponseSchema,
        { method: "POST", body },
      ),
    refresh: (body: Post<"/api/v1/auth/refresh">["body"]) =>
      publicClient.requestValidated<Post<"/api/v1/auth/refresh">["response"]>(
        "/api/v1/auth/refresh",
        AuthenticatedSessionResponseSchema,
        { method: "POST", body },
      ),
    ownSessions: (audience: "client" | "admin") =>
      protectedClient.requestValidated<
        OpenApiOperations["/api/v1/auth/sessions"]["get"]["responses"]["200"]
      >(
        "/api/v1/auth/sessions",
        OwnSessionPageResponseSchema,
        { method: "GET", query: { audience } },
      ),
    ownWorkspaces: (audience: "client" | "admin") =>
      protectedClient.requestValidated<
        OpenApiOperations["/api/v1/auth/workspaces"]["get"]["responses"]["200"]
      >(
        "/api/v1/auth/workspaces",
        WorkspaceChoicesResponseSchema,
        { method: "GET", query: { audience } },
      ),
    switchWorkspace: (
      body: Post<"/api/v1/auth/workspaces/switch">["body"],
    ) =>
      protectedClient.requestValidated<
        Post<"/api/v1/auth/workspaces/switch">["response"]
      >(
        "/api/v1/auth/workspaces/switch",
        AuthenticatedSessionResponseSchema,
        { method: "POST", body },
      ),
    revokeSession: (session_id: string, audience: "client" | "admin") => {
      if (!/^[0-9a-f-]{36}$/i.test(session_id))
        throw new Error("Invalid session identifier.");
      return protectedClient.post<void>(
        `/api/v1/auth/sessions/${session_id}/revoke`,
        { audience },
      );
    },
    logoutAll: (audience: "client" | "admin") =>
      protectedClient.post<void>("/api/v1/auth/sessions/logout-all", {
        audience,
      }),
  };
}
