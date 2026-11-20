import type {
  AuditListResponse,
  OpenApiOperations,
  ContinuationResponse,
  InvitationView,
  OnboardingStateResponse,
  ChallengeResponse,
  ProfileView,
  ProfileWriteRequest,
  EnrollmentView,
  RecoveryView,
  ProofView,
  KycView,
  KycPendingResponse,
  KycDocumentType,
  OnboardingSummary,
  BusinessSessionResponse,
  BusinessSessionView,
  WorkspaceView,
  OrganizationView,
  OrganizationCreateRequest,
  OrganizationUpdateRequest,
  OrganizationArchiveRequest,
  CreateInvitationRequest,
  AdminInvitationView,
  InvitationListResponse,
  PinView,
  CompletionRecoveryView,
  NotificationInboxResponse,
  NotificationReadResponse,
  NotificationReadAllResponse,
  NotificationArchiveResponse,
} from "@undugu/contracts";
import { createApiClient } from "./client";
type Request<Path extends keyof OpenApiOperations> =
  OpenApiOperations[Path] extends { post: { requestBody: infer Body } }
    ? Body
    : never;
type Audience = "client" | "admin";
export interface PrivateImage {
  body: Blob | ArrayBuffer;
  contentType: "image/png" | "image/jpeg";
}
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
    saveBusinessProfile: (audience: Audience, body: ProfileWriteRequest) =>
      protectedClient.put<ProfileView>(`/api/v1/${audience}/profile`, body),
    startTotp: (audience: Audience) =>
      protectedClient.post<EnrollmentView>(
        `/api/v1/onboarding/${audience}/totp/enrollment`,
      ),
    cancelTotp: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/totp/cancel">,
    ) =>
      protectedClient.post<OnboardingStateResponse>(
        `/api/v1/onboarding/${audience}/totp/cancel`,
        body,
      ),
    confirmTotp: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/totp/confirm">,
    ) =>
      protectedClient.post<RecoveryView>(
        `/api/v1/onboarding/${audience}/totp/confirm`,
        body,
      ),
    proveTotp: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/totp/prove">,
    ) =>
      protectedClient.post<ProofView>(
        `/api/v1/onboarding/${audience}/totp/prove`,
        body,
      ),
    acknowledgeRecovery: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/recovery/acknowledge">,
    ) =>
      protectedClient.post<OnboardingStateResponse>(
        `/api/v1/onboarding/${audience}/recovery/acknowledge`,
        body,
      ),
    regenerateRecovery: (audience: Audience) =>
      protectedClient.post<RecoveryView>(
        `/api/v1/onboarding/${audience}/recovery/regenerate`,
      ),
    createPin: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/wallet-pin">,
    ) =>
      protectedClient.post<OnboardingStateResponse>(
        `/api/v1/onboarding/${audience}/wallet-pin`,
        body,
      ),
    kyc: (audience: Audience) =>
      protectedClient.get<KycView>(`/api/v1/onboarding/${audience}/kyc`),
    skipKyc: (audience: Audience, expected_revision: number) =>
      protectedClient.post<KycView>(`/api/v1/onboarding/${audience}/kyc/skip`, {
        expected_revision,
      }),
    uploadKyc: (
      audience: Audience,
      document_type: KycDocumentType,
      expected_revision: number,
      image: PrivateImage,
    ) =>
      protectedClient.putBinary<KycView>(
        `/api/v1/onboarding/${audience}/kyc/documents/${document_type}`,
        image.body,
        {
          query: { expected_revision },
          headers: { "Content-Type": image.contentType },
        },
      ),
    summary: (audience: Audience) =>
      protectedClient.get<OnboardingSummary>(
        `/api/v1/onboarding/${audience}/summary`,
      ),
    confirmSummary: (audience: Audience, stateVersion: number, key: string) =>
      protectedClient.post<BusinessSessionResponse>(
        `/api/v1/onboarding/${audience}/confirm`,
        { state_version: stateVersion, confirmed: true },
        { headers: { "Idempotency-Key": key } },
      ),
    businessState: (audience: Audience) =>
      protectedClient.get<BusinessSessionView>("/api/v1/auth/session", {
        query: { audience },
      }),
    startCompletionRecovery: (
      audience: Audience,
      token: string,
      key: string,
      password: string,
    ) =>
      publicClient.post<CompletionRecoveryView>(
        "/api/v1/auth/onboarding/completion-recovery",
        { audience, password },
        {
          headers: { Authorization: `Bearer ${token}`, "Idempotency-Key": key },
        },
      ),
    finishCompletionRecovery: (
      audience: Audience,
      challenge: CompletionRecoveryView,
      code: string,
    ) =>
      publicClient.post<BusinessSessionResponse>(
        "/api/v1/auth/onboarding/completion-recovery/confirm",
        { audience, challenge_id: challenge.challenge_id, code },
        { headers: { Authorization: `Bearer ${challenge.access_token}` } },
      ),
    workspace: (audience: Audience) =>
      protectedClient.get<WorkspaceView>(
        audience === "client"
          ? "/api/v1/client/home"
          : "/api/v1/admin/workspace",
      ),
    createOrganization: (body: OrganizationCreateRequest, key: string) =>
      protectedClient.post<OrganizationView>(
        "/api/v1/admin/organizations",
        body,
        { headers: { "Idempotency-Key": key } },
      ),
    updateOrganization: (
      organization_id: string,
      body: OrganizationUpdateRequest,
      key: string,
    ) => {
      if (!/^[0-9a-f-]{36}$/i.test(organization_id))
        throw new Error("Invalid organization identifier.");
      return protectedClient.request<OrganizationView>(
        `/api/v1/admin/organizations/${organization_id}`,
        { method: "PATCH", body, headers: { "Idempotency-Key": key } },
      );
    },
    archiveOrganization: (
      organization_id: string,
      body: OrganizationArchiveRequest,
      key: string,
    ) => {
      if (!/^[0-9a-f-]{36}$/i.test(organization_id))
        throw new Error("Invalid organization identifier.");
      return protectedClient.post<OrganizationView>(
        `/api/v1/admin/organizations/${organization_id}/archive`,
        body,
        { headers: { "Idempotency-Key": key } },
      );
    },
    listAdminInvitations: (organization_id: string, limit = 100) => {
      if (!/^[0-9a-f-]{36}$/i.test(organization_id))
        throw new Error("Invalid invitation organization identifier.");
      return protectedClient.get<InvitationListResponse>(
        "/api/v1/admin/invitations",
        { query: { organization_id, limit } },
      );
    },
    createAdminInvitation: (body: CreateInvitationRequest, key: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(body.organization_id))
        throw new Error("Invalid invitation organization identifier.");
      return protectedClient.post<AdminInvitationView>(
        "/api/v1/admin/invitations",
        body,
        { headers: { "Idempotency-Key": key } },
      );
    },
    changeAdminInvitation: (
      invitation_id: string,
      action: "reissue" | "resend" | "revoke",
      key: string,
    ) => {
      if (!/^[0-9a-f-]{36}$/i.test(invitation_id))
        throw new Error("Invalid invitation identifier.");
      return protectedClient.post<AdminInvitationView>(
        `/api/v1/admin/invitations/${invitation_id}/${action}`,
        undefined,
        { headers: { "Idempotency-Key": key } },
      );
    },
    businessKyc: (audience: Audience) =>
      protectedClient.get<KycView>(`/api/v1/kyc/${audience}`),
    adminKyc: (subject_id: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(subject_id))
        throw new Error("Invalid KYC subject identifier.");
      return protectedClient.get<KycView>(`/api/v1/admin/kyc/${subject_id}`);
    },
    pendingAdminKyc: (organization_id: string, limit = 50) => {
      if (!/^[0-9a-f-]{36}$/i.test(organization_id))
        throw new Error("Invalid KYC organization identifier.");
      return protectedClient.get<KycPendingResponse>(
        "/api/v1/admin/kyc/pending",
        { query: { organization_id, limit } },
      );
    },
    adminAudit: (organization_id: string, limit = 50) => {
      if (!/^[0-9a-f-]{36}$/i.test(organization_id))
        throw new Error("Invalid audit organization identifier.");
      return protectedClient.get<AuditListResponse>("/api/v1/admin/audit", {
        query: { organization_id, limit },
      });
    },
    notifications: (audience: Audience, limit = 50) =>
      protectedClient.get<NotificationInboxResponse>(
        `/api/v1/${audience}/notifications`,
        { query: { limit } },
      ),
    markNotificationRead: (audience: Audience, notification_id: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(notification_id))
        throw new Error("Invalid notification identifier.");
      return protectedClient.post<NotificationReadResponse>(
        `/api/v1/${audience}/notifications/${notification_id}/read`,
        undefined,
      );
    },
    archiveNotification: (audience: Audience, notification_id: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(notification_id))
        throw new Error("Invalid notification identifier.");
      return protectedClient.post<NotificationArchiveResponse>(
        `/api/v1/${audience}/notifications/${notification_id}/archive`,
        undefined,
      );
    },
    markAllNotificationsRead: (audience: Audience) =>
      protectedClient.post<NotificationReadAllResponse>(
        `/api/v1/${audience}/notifications/read-all`,
        undefined,
      ),
    reviewAdminKyc: (
      subject_id: string,
      body: {
        decision: "verified" | "needs_changes" | "rejected";
        expected_revision: number;
        reason_code: string;
      },
    ) => {
      if (!/^[0-9a-f-]{36}$/i.test(subject_id))
        throw new Error("Invalid KYC subject identifier.");
      return protectedClient.post<KycView>(
        `/api/v1/admin/kyc/${subject_id}/review`,
        body,
      );
    },
    downloadAdminKycDocument: (asset_id: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(asset_id))
        throw new Error("Invalid KYC document identifier.");
      return protectedClient.getBinary(
        `/api/v1/kyc/admin/documents/${asset_id}`,
      );
    },
    skipBusinessKyc: (audience: Audience, expected_revision: number) =>
      protectedClient.post<KycView>(`/api/v1/kyc/${audience}/skip`, {
        expected_revision,
      }),
    uploadBusinessKyc: (
      audience: Audience,
      document_type: KycDocumentType,
      expected_revision: number,
      image: PrivateImage,
    ) =>
      protectedClient.putBinary<KycView>(
        `/api/v1/kyc/${audience}/documents/${document_type}`,
        image.body,
        {
          query: { expected_revision },
          headers: { "Content-Type": image.contentType },
        },
      ),
    proveBusinessTotp: (audience: Audience, code: string) =>
      protectedClient.post<ProofView>(
        `/api/v1/security/${audience}/totp/prove`,
        { code },
      ),
    changePin: (
      audience: Audience,
      body: Request<"/api/v1/security/{audience}/wallet-pin/change">,
    ) =>
      protectedClient.post<PinView>(
        `/api/v1/security/${audience}/wallet-pin/change`,
        body,
      ),
    resetPin: (
      audience: Audience,
      body: Request<"/api/v1/security/{audience}/wallet-pin/reset">,
    ) =>
      protectedClient.post<PinView>(
        `/api/v1/security/${audience}/wallet-pin/reset`,
        body,
      ),
    logout: (audience: Audience) =>
      protectedClient.post<void>("/api/v1/auth/logout", { audience }),
  };
}
