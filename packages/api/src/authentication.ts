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
) {
  return {
    login: (body: Post<"/api/v1/auth/login">["body"]) =>
      publicClient.post<Post<"/api/v1/auth/login">["response"]>(
        "/api/v1/auth/login",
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
  };
}
