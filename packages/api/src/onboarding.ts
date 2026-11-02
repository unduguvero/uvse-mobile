import type {
  OpenApiOperations,
  ContinuationResponse,
  InvitationView,
  OnboardingStateResponse,
  ChallengeResponse,
  ProfileView,
  ProfileWriteRequest,
} from "@undugu/contracts";
import { createApiClient } from "./client";
type Request<Path extends keyof OpenApiOperations> =
  OpenApiOperations[Path] extends { post: { requestBody: infer Body } }
    ? Body
    : never;
type Audience = "client" | "admin";
export function createOnboardingApi(
  publicClient: ReturnType<typeof createApiClient>,
  protectedClient: ReturnType<typeof createApiClient>,
) {
  return {
    legal: () =>
      publicClient.get<
        OpenApiOperations["/api/v1/legal/current"]["get"]["responses"]["200"]
      >("/api/v1/legal/current"),
    resolveInvitation: (body: Request<"/api/v1/invitations/resolve">) =>
      publicClient.post<InvitationView>("/api/v1/invitations/resolve", body),
    register: (
      body: Request<"/api/v1/auth/register">,
      idempotencyKey: string,
    ) =>
      publicClient.post<ContinuationResponse>("/api/v1/auth/register", body, {
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    resume: (body: Request<"/api/v1/auth/onboarding/resume">) =>
      publicClient.post<ContinuationResponse>(
        "/api/v1/auth/onboarding/resume",
        body,
      ),
    state: (audience: Audience) =>
      protectedClient.get<OnboardingStateResponse>(
        `/api/v1/onboarding/${audience}/state`,
      ),
    consent: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/consent">,
    ) =>
      protectedClient.post<OnboardingStateResponse>(
        `/api/v1/onboarding/${audience}/consent`,
        body,
      ),
    sendVerification: (audience: Audience) =>
      protectedClient.post<ChallengeResponse>(
        `/api/v1/onboarding/${audience}/email-verification`,
        {},
      ),
    confirmVerification: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/email-verification/confirm">,
    ) =>
      protectedClient.post<OnboardingStateResponse>(
        `/api/v1/onboarding/${audience}/email-verification/confirm`,
        body,
      ),
    saveProfile: (audience: Audience, body: ProfileWriteRequest) =>
      protectedClient.put<ProfileView>(
        `/api/v1/onboarding/${audience}/profile`,
        body,
      ),
    logout: (audience: Audience) =>
      protectedClient.post<void>("/api/v1/auth/logout", { audience }),
  };
}
