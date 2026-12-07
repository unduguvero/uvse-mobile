import type {
  AdditionalAdminAssignmentResponse,
  AuditListResponse,
  OpenApiOperations,
  ContinuationResponse,
  InvitationView,
  OnboardingStateResponse,
  ChallengeResponse,
  ProfileAvatarDeleteView,
  ProfileAvatarView,
  ProfileView,
  ProfileWriteRequest,
  EnrollmentView,
  RecoveryView,
  ProofView,
  KycView,
  KycReviewView,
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
import {
  AdditionalAdminAssignmentResponseSchema,
  AdminInvitationViewSchema,
  BusinessSessionResponseSchema,
  BusinessSessionViewSchema,
  ChallengeResponseSchema,
  CompletionRecoveryViewSchema,
  ContinuationResponseSchema,
  CurrentLegalResponseSchema,
  EnrollmentViewSchema,
  InvitationListResponseSchema,
  InvitationViewSchema,
  KycPendingResponseSchema,
  KycReviewViewSchema,
  KycViewSchema,
  OnboardingStateResponseSchema,
  OnboardingSummarySchema,
  OrganizationViewSchema,
  PinViewSchema,
  ProfileAvatarDeleteSchema,
  ProfileAvatarSchema,
  ProfileAvatarStateSchema,
  ProfileViewSchema,
  ProofViewSchema,
  RecoveryViewSchema,
  WorkspaceViewSchema,
} from "./runtime-schemas";
type Request<Path extends keyof OpenApiOperations> =
  OpenApiOperations[Path] extends { post: { requestBody: infer Body } }
    ? Body
    : never;
type Audience = "client" | "admin";
export interface PrivateImage {
  body: Blob | ArrayBuffer;
  contentType: "image/png" | "image/jpeg";
}
export interface PrivateKycDocument {
  body: Blob | ArrayBuffer;
  contentType: "image/png" | "image/jpeg" | "application/pdf";
}
async function avatarUploadBody(image: PrivateImage, expectedRevision: number, boundary: string) {
  if (!/^[a-zA-Z0-9-]{16,70}$/.test(boundary) || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0)
    throw new Error("Invalid profile photo upload.");
  const extension = image.contentType === "image/png" ? "png" : "jpg";
  const toBytes = (value: string) => Uint8Array.from(value, (character) => character.charCodeAt(0));
  const header = toBytes(
    `--${boundary}\r\nContent-Disposition: form-data; name="expected_revision"\r\n\r\n${expectedRevision}\r\n` +
    `--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="profile.${extension}"\r\n` +
    `Content-Type: ${image.contentType}\r\n\r\n`,
  );
  const footer = toBytes(`\r\n--${boundary}--\r\n`);
  const imageBytes = new Uint8Array(image.body instanceof ArrayBuffer ? image.body : await image.body.arrayBuffer());
  const payload = new Uint8Array(header.length + imageBytes.length + footer.length);
  payload.set(header, 0);
  payload.set(imageBytes, header.length);
  payload.set(footer, header.length + imageBytes.length);
  return payload.buffer;
}

export function createOnboardingApi(
  publicClient: ReturnType<typeof createApiClient>,
  protectedClient: ReturnType<typeof createApiClient>,
) {
  return {
    legal: () =>
      publicClient.requestValidated<
        OpenApiOperations["/api/v1/legal/current"]["get"]["responses"]["200"]
      >("/api/v1/legal/current", CurrentLegalResponseSchema, { method: "GET" }),
    resolveInvitation: (body: Request<"/api/v1/invitations/resolve">) =>
      publicClient.requestValidated<InvitationView>(
        "/api/v1/invitations/resolve",
        InvitationViewSchema,
        { method: "POST", body },
      ),
    acceptAdditionalAdminAssignment: (
      body: Request<"/api/v1/admin/invitations/additional-assignment/accept">,
      idempotencyKey: string,
    ) =>
      protectedClient.requestValidated<AdditionalAdminAssignmentResponse>(
        "/api/v1/admin/invitations/additional-assignment/accept",
        AdditionalAdminAssignmentResponseSchema,
        { method: "POST", body, headers: { "Idempotency-Key": idempotencyKey } },
      ),
    register: (
      body: Request<"/api/v1/auth/register">,
      idempotencyKey: string,
    ) =>
      publicClient.requestValidated<ContinuationResponse>(
        "/api/v1/auth/register",
        ContinuationResponseSchema,
        { method: "POST", body, headers: { "Idempotency-Key": idempotencyKey } },
      ),
    resume: (body: Request<"/api/v1/auth/onboarding/resume">) =>
      publicClient.requestValidated<ContinuationResponse>(
        "/api/v1/auth/onboarding/resume",
        ContinuationResponseSchema,
        { method: "POST", body },
      ),
    state: (audience: Audience) =>
      protectedClient.requestValidated<OnboardingStateResponse>(
        `/api/v1/onboarding/${audience}/state`,
        OnboardingStateResponseSchema,
        { method: "GET" },
      ),
    consent: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/consent">,
    ) =>
      protectedClient.requestValidated<OnboardingStateResponse>(
        `/api/v1/onboarding/${audience}/consent`,
        OnboardingStateResponseSchema,
        { method: "POST", body },
      ),
    sendVerification: (audience: Audience) =>
      protectedClient.requestValidated<ChallengeResponse>(
        `/api/v1/onboarding/${audience}/email-verification`,
        ChallengeResponseSchema,
        { method: "POST", body: {} },
      ),
    confirmVerification: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/email-verification/confirm">,
    ) =>
      protectedClient.requestValidated<OnboardingStateResponse>(
        `/api/v1/onboarding/${audience}/email-verification/confirm`,
        OnboardingStateResponseSchema,
        { method: "POST", body },
      ),
    saveProfile: (audience: Audience, body: ProfileWriteRequest) =>
      protectedClient.requestValidated<ProfileView>(
        `/api/v1/onboarding/${audience}/profile`,
        ProfileViewSchema,
        { method: "PUT", body },
      ),
    saveBusinessProfile: (audience: Audience, body: ProfileWriteRequest) =>
      protectedClient.requestValidated<ProfileView>(
        `/api/v1/${audience}/profile`,
        ProfileViewSchema,
        { method: "PUT", body },
      ),
    readBusinessProfileAvatarVersion: (audience: Audience) =>
      protectedClient.requestValidated<ProfileAvatarDeleteView>(
        `/api/v1/${audience}/profile/avatar`,
        ProfileAvatarStateSchema,
        { method: "GET" },
      ),
    readBusinessProfileAvatar: (audience: Audience, avatarId: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(avatarId)) throw new Error("Invalid profile photo identifier.");
      return protectedClient.getBinary(`/api/v1/${audience}/profile/avatar/${avatarId}`);
    },
    uploadBusinessProfileAvatar: async (
      audience: Audience,
      expectedRevision: number,
      image: PrivateImage,
      boundary: string,
    ) => protectedClient.requestValidated<ProfileAvatarView>(
      `/api/v1/${audience}/profile/avatar`,
      ProfileAvatarSchema,
      {
        method: "PUT",
        rawBody: await avatarUploadBody(image, expectedRevision, boundary),
        headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
      },
    ),
    removeBusinessProfileAvatar: (audience: Audience, expected_revision: number) =>
      protectedClient.requestValidated<ProfileAvatarDeleteView>(
        `/api/v1/${audience}/profile/avatar`,
        ProfileAvatarDeleteSchema,
        { method: "DELETE", query: { expected_revision } },
      ),
    startTotp: (audience: Audience) =>
      protectedClient.requestValidated<EnrollmentView>(
        `/api/v1/onboarding/${audience}/totp/enrollment`,
        EnrollmentViewSchema,
        { method: "POST" },
      ),
    cancelTotp: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/totp/cancel">,
    ) =>
      protectedClient.requestValidated<OnboardingStateResponse>(
        `/api/v1/onboarding/${audience}/totp/cancel`,
        OnboardingStateResponseSchema,
        { method: "POST", body },
      ),
    confirmTotp: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/totp/confirm">,
    ) =>
      protectedClient.requestValidated<RecoveryView>(
        `/api/v1/onboarding/${audience}/totp/confirm`,
        RecoveryViewSchema,
        { method: "POST", body },
      ),
    proveTotp: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/totp/prove">,
    ) =>
      protectedClient.requestValidated<ProofView>(
        `/api/v1/onboarding/${audience}/totp/prove`,
        ProofViewSchema,
        { method: "POST", body },
      ),
    acknowledgeRecovery: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/recovery/acknowledge">,
    ) =>
      protectedClient.requestValidated<OnboardingStateResponse>(
        `/api/v1/onboarding/${audience}/recovery/acknowledge`,
        OnboardingStateResponseSchema,
        { method: "POST", body },
      ),
    regenerateRecovery: (audience: Audience) =>
      protectedClient.requestValidated<RecoveryView>(
        `/api/v1/onboarding/${audience}/recovery/regenerate`,
        RecoveryViewSchema,
        { method: "POST" },
      ),
    createPin: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/wallet-pin">,
    ) =>
      protectedClient.requestValidated<OnboardingStateResponse>(
        `/api/v1/onboarding/${audience}/wallet-pin`,
        OnboardingStateResponseSchema,
        { method: "POST", body },
      ),
    kyc: (audience: Audience) =>
      protectedClient.requestValidated<KycView>(
        `/api/v1/onboarding/${audience}/kyc`,
        KycViewSchema,
        { method: "GET" },
      ),
    skipKyc: (audience: Audience, expected_revision: number) =>
      protectedClient.requestValidated<KycView>(
        `/api/v1/onboarding/${audience}/kyc/skip`,
        KycViewSchema,
        { method: "POST", body: { expected_revision } },
      ),
    uploadKyc: (
      audience: Audience,
      document_type: KycDocumentType,
      expected_revision: number,
      document: PrivateKycDocument,
      replace_submission = false,
    ) =>
      protectedClient.putKycBinaryValidated<KycView>(
        `/api/v1/onboarding/${audience}/kyc/documents/${document_type}`,
        document.body,
        KycViewSchema,
        {
          query: { expected_revision, replace_submission: String(replace_submission) },
          headers: { "Content-Type": document.contentType },
        },
      ),
    submitKyc: (
      audience: Audience,
      body: Request<"/api/v1/onboarding/{audience}/kyc/submit">,
    ) =>
      protectedClient.requestValidated<KycView>(
        `/api/v1/onboarding/${audience}/kyc/submit`,
        KycViewSchema,
        { method: "POST", body },
      ),
    removeKycDocument: (
      audience: Audience,
      asset_id: string,
      expected_revision: number,
    ) => {
      if (!/^[0-9a-f-]{36}$/i.test(asset_id))
        throw new Error("Invalid KYC document identifier.");
      return protectedClient.requestValidated<KycView>(
        `/api/v1/onboarding/${audience}/kyc/documents/${asset_id}`,
        KycViewSchema,
        { method: "DELETE", body: { expected_revision } },
      );
    },
    summary: (audience: Audience) =>
      protectedClient.requestValidated<OnboardingSummary>(
        `/api/v1/onboarding/${audience}/summary`,
        OnboardingSummarySchema,
        { method: "GET" },
      ),
    confirmSummary: (audience: Audience, stateVersion: number, key: string) =>
      protectedClient.requestValidated<BusinessSessionResponse>(
        `/api/v1/onboarding/${audience}/confirm`,
        BusinessSessionResponseSchema,
        {
          method: "POST",
          body: { state_version: stateVersion, confirmed: true },
          headers: { "Idempotency-Key": key },
        },
      ),
    businessState: (audience: Audience) =>
      protectedClient.requestValidated<BusinessSessionView>(
        "/api/v1/auth/session",
        BusinessSessionViewSchema,
        { method: "GET", query: { audience } },
      ),
    startCompletionRecovery: (
      audience: Audience,
      token: string,
      key: string,
      password: string,
    ) =>
      publicClient.requestValidated<CompletionRecoveryView>(
        "/api/v1/auth/onboarding/completion-recovery",
        CompletionRecoveryViewSchema,
        {
          method: "POST",
          body: { audience, password },
          headers: { Authorization: `Bearer ${token}`, "Idempotency-Key": key },
        },
      ),
    finishCompletionRecovery: (
      audience: Audience,
      challenge: CompletionRecoveryView,
      code: string,
    ) =>
      publicClient.requestValidated<BusinessSessionResponse>(
        "/api/v1/auth/onboarding/completion-recovery/confirm",
        BusinessSessionResponseSchema,
        {
          method: "POST",
          body: { audience, challenge_id: challenge.challenge_id, code },
          headers: { Authorization: `Bearer ${challenge.access_token}` },
        },
      ),
    workspace: (audience: Audience) =>
      protectedClient.requestValidated<WorkspaceView>(
        audience === "client" ? "/api/v1/client/home" : "/api/v1/admin/workspace",
        WorkspaceViewSchema,
        { method: "GET" },
      ),
    createOrganization: (body: OrganizationCreateRequest, key: string) =>
      protectedClient.requestValidated<OrganizationView>(
        "/api/v1/admin/organizations",
        OrganizationViewSchema,
        { method: "POST", body, headers: { "Idempotency-Key": key } },
      ),
    updateOrganization: (
      organization_id: string,
      body: OrganizationUpdateRequest,
      key: string,
    ) => {
      if (!/^[0-9a-f-]{36}$/i.test(organization_id))
        throw new Error("Invalid organization identifier.");
      return protectedClient.requestValidated<OrganizationView>(
        `/api/v1/admin/organizations/${organization_id}`,
        OrganizationViewSchema,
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
      return protectedClient.requestValidated<OrganizationView>(
        `/api/v1/admin/organizations/${organization_id}/archive`,
        OrganizationViewSchema,
        { method: "POST", body, headers: { "Idempotency-Key": key } },
      );
    },
    listAdminInvitations: (organization_id: string, limit = 100) => {
      if (!/^[0-9a-f-]{36}$/i.test(organization_id))
        throw new Error("Invalid invitation organization identifier.");
      return protectedClient.requestValidated<InvitationListResponse>(
        "/api/v1/admin/invitations",
        InvitationListResponseSchema,
        { method: "GET", query: { organization_id, limit } },
      );
    },
    createAdminInvitation: (body: CreateInvitationRequest, key: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(body.organization_id))
        throw new Error("Invalid invitation organization identifier.");
      return protectedClient.requestValidated<AdminInvitationView>(
        "/api/v1/admin/invitations",
        AdminInvitationViewSchema,
        { method: "POST", body, headers: { "Idempotency-Key": key } },
      );
    },
    changeAdminInvitation: (
      invitation_id: string,
      action: "reissue" | "resend" | "revoke",
      key: string,
    ) => {
      if (!/^[0-9a-f-]{36}$/i.test(invitation_id))
        throw new Error("Invalid invitation identifier.");
      return protectedClient.requestValidated<AdminInvitationView>(
        `/api/v1/admin/invitations/${invitation_id}/${action}`,
        AdminInvitationViewSchema,
        { method: "POST", headers: { "Idempotency-Key": key } },
      );
    },
    businessKyc: (audience: Audience) =>
      protectedClient.requestValidated<KycView>(`/api/v1/kyc/${audience}`, KycViewSchema, {
        method: "GET",
      }),
    adminKyc: (subject_id: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(subject_id))
        throw new Error("Invalid KYC subject identifier.");
      return protectedClient.requestValidated<KycReviewView>(
        `/api/v1/admin/kyc/${subject_id}`,
        KycReviewViewSchema,
        { method: "GET" },
      );
    },
    pendingAdminKyc: (organization_id: string, limit = 50) => {
      if (!/^[0-9a-f-]{36}$/i.test(organization_id))
        throw new Error("Invalid KYC organization identifier.");
      return protectedClient.requestValidated<KycPendingResponse>(
        "/api/v1/admin/kyc/pending",
        KycPendingResponseSchema,
        { method: "GET", query: { organization_id, limit } },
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
      return protectedClient.requestValidated<KycView>(
        `/api/v1/admin/kyc/${subject_id}/review`,
        KycViewSchema,
        { method: "POST", body },
      );
    },
    reviewAdminKraPin: (
      subject_id: string,
      body: {
        decision: "verified" | "needs_changes";
        expected_revision: number;
        reason_code: string;
        manual_check_completed: true;
      },
    ) => {
      if (!/^[0-9a-f-]{36}$/i.test(subject_id))
        throw new Error("Invalid KYC subject identifier.");
      return protectedClient.requestValidated<KycView>(
        `/api/v1/admin/kyc/${subject_id}/kra-pin-review`,
        KycViewSchema,
        { method: "POST", body },
      );
    },
    downloadAdminKycDocument: (asset_id: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(asset_id))
        throw new Error("Invalid KYC document identifier.");
      return protectedClient.getPrivateKycDocument(
        `/api/v1/kyc/admin/documents/${asset_id}`,
      );
    },
    skipBusinessKyc: (audience: Audience, expected_revision: number) =>
      protectedClient.requestValidated<KycView>(
        `/api/v1/kyc/${audience}/skip`,
        KycViewSchema,
        { method: "POST", body: { expected_revision } },
      ),
    uploadBusinessKyc: (
      audience: Audience,
      document_type: KycDocumentType,
      expected_revision: number,
      document: PrivateKycDocument,
      replace_submission = false,
    ) =>
      protectedClient.putKycBinaryValidated<KycView>(
        `/api/v1/kyc/${audience}/documents/${document_type}`,
        document.body,
        KycViewSchema,
        {
          query: { expected_revision, replace_submission: String(replace_submission) },
          headers: { "Content-Type": document.contentType },
        },
      ),
    submitBusinessKyc: (
      audience: Audience,
      body: Request<"/api/v1/kyc/{audience}/submit">,
    ) =>
      protectedClient.requestValidated<KycView>(
        `/api/v1/kyc/${audience}/submit`,
        KycViewSchema,
        { method: "POST", body },
      ),
    removeBusinessKycDocument: (
      audience: Audience,
      asset_id: string,
      expected_revision: number,
    ) => {
      if (!/^[0-9a-f-]{36}$/i.test(asset_id))
        throw new Error("Invalid KYC document identifier.");
      return protectedClient.requestValidated<KycView>(
        `/api/v1/kyc/${audience}/documents/${asset_id}`,
        KycViewSchema,
        { method: "DELETE", body: { expected_revision } },
      );
    },
    proveBusinessTotp: (audience: Audience, code: string) =>
      protectedClient.requestValidated<ProofView>(
        `/api/v1/security/${audience}/totp/prove`,
        ProofViewSchema,
        { method: "POST", body: { code } },
      ),
    changePin: (
      audience: Audience,
      body: Request<"/api/v1/security/{audience}/wallet-pin/change">,
    ) =>
      protectedClient.requestValidated<PinView>(
        `/api/v1/security/${audience}/wallet-pin/change`,
        PinViewSchema,
        { method: "POST", body },
      ),
    resetPin: (
      audience: Audience,
      body: Request<"/api/v1/security/{audience}/wallet-pin/reset">,
    ) =>
      protectedClient.requestValidated<PinView>(
        `/api/v1/security/${audience}/wallet-pin/reset`,
        PinViewSchema,
        { method: "POST", body },
      ),
    logout: (audience: Audience) =>
      protectedClient.post<void>("/api/v1/auth/logout", { audience }),
  };
}
