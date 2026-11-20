import type { OpenApiOperations } from "@undugu/contracts";
import type { createApiClient } from "./client";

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
      publicClient.post<Post<"/api/v1/auth/login">["response"]>(
        "/api/v1/auth/login",
        body,
      ),
    startPasswordReset: (
      body: OpenApiOperations["/api/v1/auth/password-reset/start"]["post"]["requestBody"],
    ) =>
      publicClient.post<
        OpenApiOperations["/api/v1/auth/password-reset/start"]["post"]["responses"]["202"]
      >("/api/v1/auth/password-reset/start", body),
    confirmPasswordReset: (
      body: OpenApiOperations["/api/v1/auth/password-reset/confirm"]["post"]["requestBody"],
    ) =>
      publicClient.post<void>("/api/v1/auth/password-reset/confirm", body),
    startFactorRecovery: (
      body: Post<"/api/v1/auth/factor-recovery/start">["body"],
    ) =>
      publicClient.post<
        Post<"/api/v1/auth/factor-recovery/start">["response"]
      >("/api/v1/auth/factor-recovery/start", body),
    verifyFactorRecoveryEmail: (
      body: Post<"/api/v1/auth/factor-recovery/verify-email">["body"],
    ) =>
      publicClient.post<
        Post<"/api/v1/auth/factor-recovery/verify-email">["response"]
      >("/api/v1/auth/factor-recovery/verify-email", body),
    submitFactorRecoveryEvidence: (
      uploadToken: string,
      image: {
        body: Blob | ArrayBuffer;
        contentType: "image/jpeg" | "image/png";
      },
    ) => {
      if (!/^[A-Za-z0-9_-]{43}$/.test(uploadToken))
        throw new Error("Invalid recovery upload proof.");
      return publicClient.postBinary<
        OpenApiOperations["/api/v1/auth/factor-recovery/evidence"]["post"]["responses"]["202"]
      >("/api/v1/auth/factor-recovery/evidence", image.body, {
        headers: {
          Authorization: `Bearer ${uploadToken}`,
          "Content-Type": image.contentType,
        },
      });
    },
    beginFactorRecoveryEnrollment: (
      body: Post<"/api/v1/auth/factor-recovery/enrollment">["body"],
    ) =>
      publicClient.post<
        Post<"/api/v1/auth/factor-recovery/enrollment">["response"]
      >("/api/v1/auth/factor-recovery/enrollment", body),
    verifyFactorRecoveryEnrollment: (
      body: Post<"/api/v1/auth/factor-recovery/enrollment/verify">["body"],
    ) =>
      publicClient.post<
        Post<"/api/v1/auth/factor-recovery/enrollment/verify">["response"]
      >("/api/v1/auth/factor-recovery/enrollment/verify", body),
    acknowledgeFactorRecoveryEnrollment: (
      body: Post<"/api/v1/auth/factor-recovery/enrollment/acknowledge">["body"],
    ) =>
      publicClient.post<void>(
        "/api/v1/auth/factor-recovery/enrollment/acknowledge",
        body,
      ),
    proveTotp: (body: Post<"/api/v1/auth/login/totp">["body"]) =>
      publicClient.post<Post<"/api/v1/auth/login/totp">["response"]>(
        "/api/v1/auth/login/totp",
        body,
      ),
    contexts: (body: Post<"/api/v1/auth/login/contexts">["body"]) =>
      publicClient.post<Post<"/api/v1/auth/login/contexts">["response"]>(
        "/api/v1/auth/login/contexts",
        body,
      ),
    complete: (body: Post<"/api/v1/auth/login/complete">["body"]) =>
      publicClient.post<Post<"/api/v1/auth/login/complete">["response"]>(
        "/api/v1/auth/login/complete",
        body,
      ),
    refresh: (body: Post<"/api/v1/auth/refresh">["body"]) =>
      publicClient.post<Post<"/api/v1/auth/refresh">["response"]>(
        "/api/v1/auth/refresh",
        body,
      ),
    ownSessions: (audience: "client" | "admin") =>
      protectedClient.get<
        OpenApiOperations["/api/v1/auth/sessions"]["get"]["responses"]["200"]
      >("/api/v1/auth/sessions", { query: { audience } }),
    ownWorkspaces: (audience: "client" | "admin") =>
      protectedClient.get<
        OpenApiOperations["/api/v1/auth/workspaces"]["get"]["responses"]["200"]
      >("/api/v1/auth/workspaces", { query: { audience } }),
    switchWorkspace: (
      body: Post<"/api/v1/auth/workspaces/switch">["body"],
    ) =>
      protectedClient.post<
        Post<"/api/v1/auth/workspaces/switch">["response"]
      >("/api/v1/auth/workspaces/switch", body),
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
