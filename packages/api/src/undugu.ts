import type { TokenPair } from "@undugu/auth";
import type {
  AccountDeletionCancellationResultSchema,
  AccountDeletionStatusSchema,
  ActionChallengeCreateSchema,
  ActionChallengeSchema,
  ActionChallengeVerifySchema,
  ActiveLegalDocumentsSchema,
  ClientActionChallengeCreateSchema,
  ClientActionChallengeSchema,
  ClientActionChallengeVerifySchema,
  DarajaWalletTopUpCreateSchema,
  DarajaWalletTopUpPendingSchema,
  DarajaWalletTopUpStatusSchema,
  AdminMobileMembershipCandidatePageSchema,
  AdminHomeDashboardSchema,
  AdminWorkspaceContextSchema,
  AdminUserCreateSchema,
  AnnouncementCreateSchema,
  AnnouncementSchema,
  AnnouncementUpdateSchema,
  ApproveMoneyRequestSchema,
  AssignMemberSchema,
  AssignRoleSchema,
  BranchCreateSchema,
  BranchFinancialSummarySchema,
  BranchSchema,
  BranchUpdateSchema,
  BulkOnboardingInvitationPreviewSchema,
  BulkOnboardingInvitationRequestSchema,
  BulkOnboardingInvitationResultSchema,
  ClientOnboardingStatusSchema,
  ClientHomeDashboardSchema,
  StaffOnboardingStatusSchema,
  ClientMemberSelfSchema,
  CboMembershipApprovalCreateSchema,
  CBOCreateSchema,
  CBOFinancialSummarySchema,
  CBOSchema,
  CBOUpdateSchema,
  ContributionPaySchema,
  CustomerFeedbackSchema,
  CustomerSatisfactionSurveySchema,
  GroupCreateSchema,
  GroupFinancialSummarySchema,
  GroupInvitationCreateSchema,
  GroupSchema,
  GroupUpdateSchema,
  GroupWalletSchema,
  InvitationCandidateLookupRequestSchema,
  InvitationCandidateLookupResponseSchema,
  InvitationCreateSchema,
  InvitationRespondSchema,
  InvitationSchema,
  OperationStatusSchema,
  OnboardingInvitationRegistrationSchema,
  OnboardingInvitationRegistrationSuccessSchema,
  OnboardingProfileSchema,
  OnboardingProfileUpdateSchema,
  OnboardingAssetUploadSchema,
  LegalConsentAcceptanceSchema,
  GuarantorActionSchema,
  DashboardStatsSchema,
  DeviceVerificationRequiredSchema,
  DepositCreateSchema,
  FoundationSchema,
  FormattedWalletSchema,
  ForgotPasswordSchema,
  Login2FARequiredSchema,
  LoginSchema,
  NumberMatchingApprovalSchema,
  NumberMatchingChallengeRequestSchema,
  NumberMatchingChallengeResponseSchema,
  NumberMatchingStatusSchema,
  LoanApplicationCreateSchema,
  LoanApplicationSchema,
  LoanApplicationUpdateSchema,
  LoanRepaymentCreateSchema,
  LoanRepaymentSchema,
  LoanGuarantorSchema,
  LoanProductSchema,
  LoanSchema,
  MemberWalletInfoSchema,
  MerryGoRoundCycleCreateSchema,
  MerryGoRoundCycleSchema,
  MerryGoRoundCycleUpdateSchema,
  MessageCreateSchema,
  MessageOut,
  MessageSchema,
  MeetingAttendeeSchema,
  MeetingCreateSchema,
  MeetingSchema,
  MeetingUpdateSchema,
  MembershipChangeRequestCreateSchema,
  MembershipChangeRequestSchema,
  MembershipChangeReviewSchema,
  MembershipApprovalAdminSchema,
  MembershipLifecycleStateSchema,
  MembershipLifecycleTransitionSchema,
  OnboardingInvitationCreateSchema,
  OnboardingInvitationCodeRedemptionSchema,
  OnboardingInvitationCodeRegistrationSchema,
  OnboardingInvitationCodeSchema,
  OnboardingInvitationSchema,
  MGRContributionCreateSchema,
  MGRLeaderContributionCreateSchema,
  MGRLeaderMandateCreateSchema,
  MGRLeaderMandateDiscoverySchema,
  MGRLeaderMandateSchema,
  MGRPaymentSchema,
  MGRPayoutProcessSchema,
  MGRRuleVersionCreateSchema,
  MGRRuleVersionSchema,
  MGRViolationResolveSchema,
  MGRViolationSchema,
  MGRWeeklyCycleCloseSchema,
  MoneyRequestSchema,
  NotificationPreferenceSchema,
  NotificationPreferenceUpdateSchema,
  PagedTransactionSchema,
  PagedCboContributionSchema,
  PayToEntitySchema,
  PayableEntitySchema,
  PayoutScheduleSchema,
  PushDeviceRegistrationSchema,
  ProfileSchema,
  ProfileUpdateSchema,
  RecipientDetailsSchema,
  RecipientFinderSchema,
  RegistrationPaymentIntentSchema,
  RequestMoneySchema,
  ReplaceRoleSchema,
  ResetPasswordSchema,
  RoleReplacementSuccessSchema,
  ReversalApprovalSchema,
  ReversalRejectionSchema,
  ReversalRequestCreateSchema,
  ReversalRequestSchema,
  RsvpSchema,
  SavingsAccountSchema,
  SavingsAccountTypeSchema,
  SavingsTransactionSchema,
  SendMoneyQuoteResponseSchema,
  SendMoneyQuoteSchema,
  SendMoneySchema,
  SetPinSchema,
  StepUpGrantSchema,
  StepUpPushGrantSchema,
  StepUpVerificationSchema,
  TicketAssignSchema,
  TicketSchema,
  TicketCategoryCreateUpdateSchema,
  TicketCategorySchema,
  TicketCreateSchema,
  TicketReplySchema,
  TicketStatsSchema,
  TicketStatusUpdateSchema,
  TicketUpdateSchema,
  TokenSchema,
  TempAuthTokenRequestSchema,
  TransactionDetailSchema,
  TransactionSchema,
  TransferCreateSchema,
  UpdatePasswordSchema,
  UserDepositSchema,
  UserDetailSchema,
  UserSchema,
  UserWithdrawalSchema,
  VerifyDeviceSchema,
  WalletSchema,
  WithdrawalRequestSchema,
  WeeklyCycleStatusSchema,
  WalletPINChangeSchema,
  WalletPINResetConfirmSchema,
  WalletPINResetRequestResponseSchema,
  WalletPINResetRequestSchema,
  VerifyPinSchema,
  TwoFactorVerificationSchema,
  ChangePinSchema,
  CashWithdrawalCompleteSchema,
  DocumentCreateSchema,
  DocumentSchema,
  DocumentUpdateSchema,
  EmergencyContactSchema,
  EmergencyContactUpdateSchema,
  FixedDepositCreateSchema,
  FixedDepositSchema,
  FixedDepositTypeSchema,
  FixedDepositWithdrawSchema,
  FixedDepositWithdrawalQuoteSchema,
  LocationSchema,
  LocationUpdateSchema,
  LogoutSchema,
  LoanGuarantorCandidateSchema,
  NextOfKinSchema,
  NextOfKinUpdateSchema,
  PayRegistrationFeeSchema,
  UserSessionSchema,
  RefreshedTokenSchema,
  MFAPreferencesRequestSchema,
  MFAPreferencesResponseSchema,
  PersonalWalletPINRequestSchema,
  RecoveryCodesResponseSchema,
  SecurityOnboardingCompletionResponseSchema,
  SecurityOnboardingCompletionSchema,
  SecuritySetupStatusSchema,
  SetupMFARequestSchema,
  SetupMFAResponseSchema,
} from "@undugu/contracts";
import { ApiError, type createApiClient } from "./client";

export type UnduguApiClient = ReturnType<typeof createApiClient>;

export type AuthFlowResult =
  | {
      kind: "authenticated";
      tokens: TokenPair;
      user: TokenSchema["user"];
    }
  | {
      kind: "two_factor_required";
      message: string;
      tempToken: string;
    }
  | {
      kind: "device_verification_required";
      message: string;
      verificationToken: string;
    };

export interface ClientDashboardSummary {
  analytics: DashboardStatsSchema | null;
  helpdesk: {
    stats: TicketStatsSchema | null;
    tickets: TicketSchema[];
  };
  mgrCycles: MerryGoRoundCycleSchema[];
  transactions: PagedTransactionSchema["items"];
  user: UserDetailSchema;
  wallets: WalletSchema[];
}

export interface OnboardingFlowResult {
  kind: "onboarding";
  tokens: TokenPair;
  user: TokenSchema["user"];
}

export type AppAuthAudience = "client" | "admin";

export type ProfileBulkTransactionRequest =
  | {
      id: string;
      payload: UserDepositSchema;
      type: "deposit";
    }
  | {
      id: string;
      payload: UserWithdrawalSchema;
      type: "withdraw";
    }
  | {
      id: string;
      payload: SendMoneySchema;
      type: "send_money";
    }
  | {
      id: string;
      payload: RequestMoneySchema;
      type: "request_money";
    }
  | {
      id: string;
      payload: PayToEntitySchema;
      type: "pay_to_entity";
    };

export interface ProfileBulkTransactionResult {
  id: string;
  result: MoneyRequestSchema | TransactionSchema | WithdrawalRequestSchema;
  type: ProfileBulkTransactionRequest["type"];
}

export type DocumentUpdateRequest = DocumentUpdateSchema;

export interface IdempotencyOptions {
  idempotencyKey?: string;
}

const accessTokenTtlMs = 23 * 60 * 60 * 1000;

function encodePathSegment(value: string): string {
  return encodeURIComponent(value);
}

function generateIdempotencyKey(): string {
  const cryptoObject = globalThis.crypto;

  if (typeof cryptoObject?.randomUUID === "function") {
    return cryptoObject.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (typeof cryptoObject?.getRandomValues === "function") {
    cryptoObject.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }

  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function idempotencyHeaders(options: IdempotencyOptions = {}) {
  return {
    headers: {
      "Idempotency-Key": options.idempotencyKey ?? generateIdempotencyKey(),
    },
  };
}

function toTokenPair(payload: TokenSchema, now = Date.now()): TokenPair {
  return {
    accessToken: payload.access,
    expiresAt: now + accessTokenTtlMs,
    refreshToken: payload.refresh,
  };
}

function isExpectedRoleRestriction(error: unknown): boolean {
  return error instanceof ApiError && [401, 403, 404].includes(error.status);
}

async function safeGet<T>(request: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await request();
  } catch (error) {
    if (isExpectedRoleRestriction(error)) {
      return fallback;
    }

    throw error;
  }
}

function normalizeTransactions(
  payload: PagedTransactionSchema,
): ClientDashboardSummary["transactions"] {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (payload && typeof payload === "object" && "items" in payload) {
    const items = payload.items;
    return Array.isArray(items) ? items : [];
  }

  return [];
}

export function createUnduguApi(client: UnduguApiClient) {
  async function authSuccessFromPayload(
    payload: TokenSchema,
  ): Promise<AuthFlowResult> {
    return {
      kind: "authenticated",
      tokens: toTokenPair(payload),
      user: payload.user,
    };
  }

  async function loginForAudience(
    audience: AppAuthAudience,
    payload: LoginSchema,
  ): Promise<AuthFlowResult> {
    const response = await client.requestWithMeta<
      TokenSchema | DeviceVerificationRequiredSchema | Login2FARequiredSchema
    >(`/api/${audience}/auth/login`, {
      body: payload,
      method: "POST",
    });

    if (response.status === 202) {
      const devicePayload =
        response.payload as DeviceVerificationRequiredSchema;
      return {
        kind: "device_verification_required",
        message: devicePayload.message,
        verificationToken: devicePayload.verification_token,
      };
    }

    if (response.status === 203) {
      const twoFactorPayload = response.payload as Login2FARequiredSchema;
      return {
        kind: "two_factor_required",
        message: twoFactorPayload.message,
        tempToken: twoFactorPayload.temp_token,
      };
    }

    return authSuccessFromPayload(response.payload as TokenSchema);
  }

  return {
    async loginForAudience(audience: AppAuthAudience, payload: LoginSchema) {
      return loginForAudience(audience, payload);
    },

    async getActiveLegalDocuments() {
      return client.get<ActiveLegalDocumentsSchema>(
        "/api/legal/documents/active",
      );
    },

    async refreshTokensForAudience(
      audience: AppAuthAudience,
      refreshToken: string,
    ): Promise<TokenPair> {
      const payload = await client.post<RefreshedTokenSchema>(
        `/api/${audience}/auth/refresh`,
        { refresh: refreshToken },
      );
      return {
        accessToken: payload.access,
        expiresAt: Date.now() + accessTokenTtlMs,
        refreshToken: payload.refresh,
      };
    },

    async verifyDeviceForAudience(
      audience: AppAuthAudience,
      payload: VerifyDeviceSchema,
    ) {
      const tokenPayload = await client.post<TokenSchema>(
        `/api/${audience}/auth/verify-device`,
        payload,
      );
      return authSuccessFromPayload(tokenPayload);
    },

    async verifyLogin2FAForAudience(
      audience: AppAuthAudience,
      payload: TwoFactorVerificationSchema,
    ) {
      const tokenPayload = await client.post<TokenSchema>(
        `/api/${audience}/auth/verify-login-2fa`,
        payload,
      );
      return authSuccessFromPayload(tokenPayload);
    },

    async logoutForAudience(audience: AppAuthAudience, payload: LogoutSchema) {
      return client.post<MessageOut>(`/api/${audience}/auth/logout`, payload);
    },

    async getSecuritySetupStatus(audience: AppAuthAudience) {
      return client.get<SecuritySetupStatusSchema>(
        `/api/${audience}/onboarding/security/status`,
      );
    },

    async setupMfaFactor(
      audience: AppAuthAudience,
      payload: SetupMFARequestSchema,
    ) {
      return client.post<SetupMFAResponseSchema>(
        `/api/${audience}/onboarding/security/setup-mfa`,
        payload,
      );
    },

    async saveMfaPreferences(
      audience: AppAuthAudience,
      payload: MFAPreferencesRequestSchema,
    ) {
      return client.post<MFAPreferencesResponseSchema>(
        `/api/${audience}/onboarding/security/preferences`,
        payload,
      );
    },

    async setPersonalWalletPin(
      audience: AppAuthAudience,
      payload: PersonalWalletPINRequestSchema,
    ) {
      return client.post<{ saved: boolean }>(
        `/api/${audience}/onboarding/security/wallet-pin`,
        payload,
      );
    },

    async generateRecoveryCodes(audience: AppAuthAudience) {
      return client.post<RecoveryCodesResponseSchema>(
        `/api/${audience}/onboarding/security/generate-recovery-codes`,
      );
    },

    async completeSecurityOnboarding(
      audience: AppAuthAudience,
      payload: SecurityOnboardingCompletionSchema,
    ) {
      return client.post<SecurityOnboardingCompletionResponseSchema>(
        `/api/${audience}/onboarding/security/complete`,
        payload,
      );
    },

    async getMemberPreapprovalSecuritySetupStatus() {
      return client.get<SecuritySetupStatusSchema>(
        "/api/client/onboarding/security-pending/status",
      );
    },

    async setupMemberPreapprovalMfaFactor(
      payload: SetupMFARequestSchema,
    ) {
      return client.post<SetupMFAResponseSchema>(
        "/api/client/onboarding/security-pending/setup-mfa",
        payload,
      );
    },

    async saveMemberPreapprovalMfaPreferences(
      payload: MFAPreferencesRequestSchema,
    ) {
      return client.post<MFAPreferencesResponseSchema>(
        "/api/client/onboarding/security-pending/preferences",
        payload,
      );
    },

    async setMemberPreapprovalWalletPin(
      payload: PersonalWalletPINRequestSchema,
    ) {
      return client.post<{ saved: boolean }>(
        "/api/client/onboarding/security-pending/wallet-pin",
        payload,
      );
    },

    async generateMemberPreapprovalRecoveryCodes() {
      return client.post<RecoveryCodesResponseSchema>(
        "/api/client/onboarding/security-pending/generate-recovery-codes",
      );
    },

    async completeMemberPreapprovalSecurityOnboarding(
      payload: SecurityOnboardingCompletionSchema,
    ) {
      return client.post<SecurityOnboardingCompletionResponseSchema>(
        "/api/client/onboarding/security-pending/complete",
        payload,
      );
    },

    async registerTrustedPushDevice(
      audience: AppAuthAudience,
      payload: PushDeviceRegistrationSchema,
    ) {
      return client.post<{ registered: boolean }>(
        `/api/${audience}/onboarding/security/push/devices/register`,
        payload,
      );
    },

    async createNumberMatchingChallenge(
      audience: AppAuthAudience,
      payload: NumberMatchingChallengeRequestSchema,
    ) {
      return client.post<NumberMatchingChallengeResponseSchema>(
        `/api/${audience}/onboarding/security/push/challenges`,
        payload,
      );
    },

    async approveNumberMatchingChallenge(
      audience: AppAuthAudience,
      payload: NumberMatchingApprovalSchema,
    ) {
      return client.post<{ approved: boolean }>(
        `/api/${audience}/onboarding/security/push/challenges/approve`,
        payload,
      );
    },

    async getNumberMatchingChallengeStatus(
      audience: AppAuthAudience,
      challengeId: string,
    ) {
      return client.get<NumberMatchingStatusSchema>(
        `/api/${audience}/onboarding/security/push/challenges/${encodePathSegment(challengeId)}`,
      );
    },

    async verifyStepUp(
      audience: AppAuthAudience,
      payload: StepUpVerificationSchema,
    ) {
      return client.post<StepUpGrantSchema>(
        `/api/${audience}/onboarding/security/step-up/verify`,
        payload,
      );
    },

    async grantStepUpAfterPush(
      audience: AppAuthAudience,
      payload: StepUpPushGrantSchema,
    ) {
      return client.post<StepUpGrantSchema>(
        `/api/${audience}/onboarding/security/step-up/push-grant`,
        payload,
      );
    },

    async changePersonalWalletPin(
      audience: AppAuthAudience,
      payload: WalletPINChangeSchema,
      stepUpToken: string,
    ) {
      return client.post<{ changed: boolean }>(
        `/api/${audience}/onboarding/security/wallet-pin/change`,
        payload,
        { headers: { "X-Step-Up-Token": stepUpToken } },
      );
    },

    async requestWalletPinReset(
      audience: AppAuthAudience,
      payload: WalletPINResetRequestSchema,
    ) {
      return client.post<WalletPINResetRequestResponseSchema>(
        `/api/${audience}/onboarding/security/wallet-pin/reset/request`,
        payload,
      );
    },

    async confirmWalletPinReset(
      audience: AppAuthAudience,
      payload: WalletPINResetConfirmSchema,
    ) {
      return client.post<{ reset: boolean }>(
        `/api/${audience}/onboarding/security/wallet-pin/reset/confirm`,
        payload,
      );
    },

    async acceptMemberInvitation(
      payload: OnboardingInvitationRegistrationSchema,
    ) {
      return client.post<OnboardingInvitationRegistrationSuccessSchema>(
        "/api/users/auth/invitations/accept",
        payload,
      );
    },

    async redeemMemberInvitationCode(payload: OnboardingInvitationCodeSchema) {
      return client.post<OnboardingInvitationCodeRedemptionSchema>(
        "/api/users/auth/invitations/redeem",
        payload,
      );
    },

    async acceptMemberInvitationWithCode(
      payload: OnboardingInvitationCodeRegistrationSchema,
    ) {
      return client.post<OnboardingInvitationRegistrationSuccessSchema>(
        "/api/users/auth/invitations/accept-code",
        payload,
      );
    },

    async acceptStaffInvitation(
      payload: OnboardingInvitationRegistrationSchema,
    ) {
      return client.post<OnboardingInvitationRegistrationSuccessSchema>(
        "/api/admin/onboarding/invitations/accept",
        payload,
      );
    },

    async redeemStaffInvitationCode(payload: OnboardingInvitationCodeSchema) {
      return client.post<OnboardingInvitationCodeRedemptionSchema>(
        "/api/admin/onboarding/invitations/redeem",
        payload,
      );
    },

    async acceptStaffInvitationWithCode(
      payload: OnboardingInvitationCodeRegistrationSchema,
    ) {
      return client.post<OnboardingInvitationRegistrationSuccessSchema>(
        "/api/admin/onboarding/invitations/accept-code",
        payload,
      );
    },

    async resendStaffInvitationVerification(
      payload: TempAuthTokenRequestSchema,
    ) {
      return client.post<MessageOut>(
        "/api/admin/onboarding/invitations/resend-verification",
        payload,
      );
    },

    async verifyStaffInvitation(
      payload: TwoFactorVerificationSchema,
    ): Promise<OnboardingFlowResult> {
      const tokenPayload = await client.post<TokenSchema>(
        "/api/admin/onboarding/invitations/verify-registration",
        payload,
      );
      return {
        kind: "onboarding",
        tokens: toTokenPair(tokenPayload),
        user: tokenPayload.user,
      };
    },

    async refreshAdminOnboarding(refreshToken: string) {
      return client.post<RefreshedTokenSchema>(
        "/api/admin/onboarding/refresh",
        { refresh: refreshToken },
      );
    },

    async logoutAdminOnboarding(payload: LogoutSchema) {
      return client.post<MessageOut>(
        "/api/admin/onboarding/logout",
        payload,
      );
    },

    async getStaffOnboardingStatus() {
      return client.get<StaffOnboardingStatusSchema>(
        "/api/admin/onboarding/status",
      );
    },

    async updateStaffOnboardingProfile(
      payload: OnboardingProfileUpdateSchema,
    ) {
      return client.patch<OnboardingProfileSchema>(
        "/api/admin/onboarding/profile",
        payload,
      );
    },

    async completeStaffInvitationOnboarding(
      legalConsents: LegalConsentAcceptanceSchema[],
      idempotencyKey: string,
    ): Promise<AuthFlowResult> {
      const tokenPayload = await client.post<TokenSchema>(
        "/api/admin/onboarding/complete",
        { legal_consents: legalConsents },
        { headers: { "Idempotency-Key": idempotencyKey } },
      );
      return authSuccessFromPayload(tokenPayload);
    },

    async uploadStaffOnboardingAsset(
      kind: OnboardingAssetUploadSchema["kind"],
      file: Blob,
      filename: string,
      idempotencyKey: string,
    ) {
      const formData = new FormData();
      formData.append("kind", kind);
      formData.append("file", file, filename);
      return client.post<OnboardingAssetUploadSchema>(
        "/api/admin/onboarding/assets",
        formData,
        { headers: { "Idempotency-Key": idempotencyKey } },
      );
    },

    async resendMemberInvitationVerification(
      payload: TempAuthTokenRequestSchema,
    ) {
      return client.post<MessageOut>(
        "/api/client/onboarding/resend-verification",
        payload,
      );
    },

    async verifyMemberInvitation(
      payload: TwoFactorVerificationSchema,
    ): Promise<OnboardingFlowResult> {
      const tokenPayload = await client.post<TokenSchema>(
        "/api/client/onboarding/verify-registration",
        payload,
      );
      return {
        kind: "onboarding",
        tokens: toTokenPair(tokenPayload),
        user: tokenPayload.user,
      };
    },

    async refreshMemberOnboarding(refreshToken: string) {
      return client.post<RefreshedTokenSchema>(
        "/api/client/onboarding/refresh",
        { refresh: refreshToken },
      );
    },

    async logoutMemberOnboarding(payload: LogoutSchema) {
      return client.post<MessageOut>(
        "/api/client/onboarding/logout",
        payload,
      );
    },

    async getMemberOnboardingStatus() {
      return client.get<ClientOnboardingStatusSchema>(
        "/api/client/onboarding/status",
      );
    },

    async completeMemberOnboarding(
      legalConsents: LegalConsentAcceptanceSchema[],
      idempotencyKey: string,
    ): Promise<AuthFlowResult> {
      const tokenPayload = await client.post<TokenSchema>(
        "/api/client/onboarding/complete",
        { legal_consents: legalConsents },
        { headers: { "Idempotency-Key": idempotencyKey } },
      );
      return authSuccessFromPayload(tokenPayload);
    },

    async uploadMemberOnboardingAsset(
      kind: OnboardingAssetUploadSchema["kind"],
      file: Blob,
      filename: string,
      idempotencyKey: string,
    ) {
      const formData = new FormData();
      formData.append("kind", kind);
      formData.append("file", file, filename);
      return client.post<OnboardingAssetUploadSchema>(
        "/api/client/onboarding/assets",
        formData,
        { headers: { "Idempotency-Key": idempotencyKey } },
      );
    },

    async updateMemberOnboardingProfile(
      payload: OnboardingProfileUpdateSchema,
    ) {
      return client.patch<OnboardingProfileSchema>(
        "/api/client/onboarding/profile",
        payload,
      );
    },

    async getClientMemberSelf() {
      return client.get<ClientMemberSelfSchema>("/api/client/member/me");
    },

    async getClientHomeDashboard() {
      return client.get<ClientHomeDashboardSchema>(
        "/api/client/member/home",
      );
    },

    async getAccountDeletionStatus(): Promise<AccountDeletionStatusSchema | null> {
      try {
        return await client.get<AccountDeletionStatusSchema>(
          "/api/v1/users/me/deletion/",
        );
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          return null;
        }
        throw error;
      }
    },

    async requestAccountDeletion(
      stepUpToken: string,
      idempotencyKey: string,
    ) {
      return client.delete<AccountDeletionStatusSchema>(
        "/api/v1/users/me/",
        {
          body: { confirmation: "DELETE" },
          headers: {
            "Idempotency-Key": idempotencyKey,
            "X-Step-Up-Token": stepUpToken,
          },
        },
      );
    },

    async cancelAccountDeletion(
      token: string,
    ): Promise<AccountDeletionCancellationResultSchema> {
      return client.post<AccountDeletionCancellationResultSchema>(
        "/api/v1/users/me/deletion/cancel/",
        { token },
      );
    },

    async getAdminWorkspaceContext() {
      return client.get<AdminWorkspaceContextSchema>(
        "/api/admin/workspaces/current",
      );
    },

    async getAdminHomeDashboard() {
      return client.get<AdminHomeDashboardSchema>(
        "/api/admin/workspaces/home",
      );
    },

    async selectAdminWorkspace(
      assignmentId: string,
      stepUpToken: string,
    ) {
      return client.post<AdminWorkspaceContextSchema>(
        "/api/admin/workspaces/select",
        { assignment_id: assignmentId },
        { headers: { "X-Step-Up-Token": stepUpToken } },
      );
    },

    async createOnboardingInvitation(payload: OnboardingInvitationCreateSchema) {
      return client.post<OnboardingInvitationSchema>(
        "/api/admin/auth/invitations",
        payload,
      );
    },

    async previewBulkOnboardingInvitations(
      payload: BulkOnboardingInvitationRequestSchema,
    ) {
      return client.post<BulkOnboardingInvitationPreviewSchema>(
        "/api/admin/auth/invitations/bulk/preview",
        payload,
      );
    },

    async createBulkOnboardingInvitations(
      payload: BulkOnboardingInvitationRequestSchema,
      idempotencyKey: string,
    ) {
      return client.post<BulkOnboardingInvitationResultSchema>(
        "/api/admin/auth/invitations/bulk",
        payload,
        { headers: { "Idempotency-Key": idempotencyKey } },
      );
    },

    async getAdminMobileMembershipCandidates(
      cboId: string,
      options: { page?: number; pageSize?: number; query?: string } = {},
    ) {
      const params = new URLSearchParams();
      if (options.query?.trim()) {
        params.set("q", options.query.trim());
      }
      if (options.page !== undefined) {
        params.set("page", String(options.page));
      }
      if (options.pageSize !== undefined) {
        params.set("page_size", String(options.pageSize));
      }
      const serializedParams = params.toString();
      const queryString = serializedParams ? `?${serializedParams}` : "";
      return client.get<AdminMobileMembershipCandidatePageSchema>(
        `/api/admin/memberships/cbos/${encodePathSegment(cboId)}/eligible-candidates${queryString}`,
      );
    },

    async approveAdminMobileCboMembership(
      cboId: string,
      payload: CboMembershipApprovalCreateSchema,
      idempotencyKey: string,
    ) {
      return client.post<MembershipApprovalAdminSchema>(
        `/api/admin/memberships/cbos/${encodePathSegment(cboId)}/approve`,
        payload,
        { headers: { "Idempotency-Key": idempotencyKey } },
      );
    },

    async getAnalyticsStats() {
      return client.get<DashboardStatsSchema>("/api/analytics/stats");
    },

    async getClientDashboardSummary(): Promise<ClientDashboardSummary> {
      const [
        user,
        wallets,
        transactionsPayload,
        tickets,
        helpdeskStats,
        mgrCycles,
        analytics,
      ] = await Promise.all([
        client.get<UserDetailSchema>("/api/users/profiles/me"),
        safeGet(
          () => client.get<WalletSchema[]>("/api/wallets/profile/wallets"),
          [],
        ),
        safeGet(
          () =>
            client.get<PagedTransactionSchema>(
              "/api/wallets/profile/general/transactions?page=1&page_size=5",
            ),
          { count: 0, items: [], next: null, previous: null },
        ),
        safeGet(
          () => client.get<TicketSchema[]>("/api/helpdesk/tickets/me"),
          [],
        ),
        safeGet(
          () => client.get<TicketStatsSchema>("/api/helpdesk/dashboard/stats"),
          null,
        ),
        safeGet(
          () =>
            client.get<MerryGoRoundCycleSchema[]>(
              "/api/finance/mgr/me/mgr-cycles",
            ),
          [],
        ),
        safeGet(
          () => client.get<DashboardStatsSchema>("/api/analytics/stats"),
          null,
        ),
      ]);

      return {
        analytics,
        helpdesk: {
          stats: helpdeskStats,
          tickets,
        },
        mgrCycles,
        transactions: normalizeTransactions(transactionsPayload),
        user,
        wallets,
      };
    },

    async getCurrentUser() {
      return client.get<UserDetailSchema>("/api/users/profiles/me");
    },

    async getHelpdeskTickets() {
      return client.get<TicketSchema[]>("/api/helpdesk/tickets/me");
    },

    async getTicketCategories() {
      return client.get<TicketCategorySchema[]>("/api/helpdesk/categories");
    },

    async createTicket(payload: TicketCreateSchema) {
      return client.post<TicketSchema>("/api/helpdesk/tickets", payload);
    },

    async getTicketDetails(ticketId: string) {
      return client.get<TicketSchema>(
        `/api/helpdesk/tickets/${encodePathSegment(ticketId)}`,
      );
    },

    async replyToTicket(ticketId: string, payload: TicketReplySchema) {
      return client.post<TicketUpdateSchema>(
        `/api/helpdesk/tickets/${encodePathSegment(ticketId)}/reply`,
        payload,
      );
    },

    async getTicketFeedbackForm(ticketId: string) {
      return client.get<CustomerSatisfactionSurveySchema[]>(
        `/api/helpdesk/tickets/${encodePathSegment(ticketId)}/feedback-form`,
      );
    },

    async submitTicketFeedback(
      ticketId: string,
      payload: CustomerFeedbackSchema,
    ) {
      return client.post<Record<string, unknown>>(
        `/api/helpdesk/tickets/${encodePathSegment(ticketId)}/feedback`,
        payload,
      );
    },

    async adminListAllTickets() {
      return client.get<TicketSchema[]>("/api/helpdesk/admin/tickets");
    },

    async adminListTicketCategories() {
      return client.get<TicketCategorySchema[]>(
        "/api/helpdesk/admin/categories",
      );
    },

    async adminAssignTicket(ticketId: string, payload: TicketAssignSchema) {
      return client.post<TicketSchema>(
        `/api/helpdesk/admin/tickets/${encodePathSegment(ticketId)}/assign`,
        payload,
      );
    },

    async adminUpdateTicketStatus(
      ticketId: string,
      payload: TicketStatusUpdateSchema,
    ) {
      return client.post<TicketSchema>(
        `/api/helpdesk/admin/tickets/${encodePathSegment(ticketId)}/status`,
        payload,
      );
    },

    async adminCreateTicketCategory(payload: TicketCategoryCreateUpdateSchema) {
      return client.post<TicketCategorySchema>(
        "/api/helpdesk/admin/categories",
        payload,
      );
    },

    async adminUpdateTicketCategory(
      categoryId: string,
      payload: TicketCategoryCreateUpdateSchema,
    ) {
      return client.put<TicketCategorySchema>(
        `/api/helpdesk/admin/categories/${encodePathSegment(categoryId)}`,
        payload,
      );
    },

    async adminDeleteTicketCategory(categoryId: string) {
      return client.delete<null>(
        `/api/helpdesk/admin/categories/${encodePathSegment(categoryId)}`,
      );
    },

    async getMgrCycles() {
      return client.get<MerryGoRoundCycleSchema[]>(
        "/api/finance/mgr/me/mgr-cycles",
      );
    },

    async getProfileTransactions(pageSize = 20) {
      const payload = await client.get<PagedTransactionSchema>(
        `/api/wallets/profile/general/transactions?page=1&page_size=${pageSize}`,
      );
      return normalizeTransactions(payload);
    },

    async getProfileTransaction(transactionId: string) {
      return client.get<TransactionDetailSchema>(
        `/api/wallets/profile/general/transactions/${encodePathSegment(transactionId)}`,
      );
    },

    async getProfileWallets() {
      return client.get<WalletSchema[]>("/api/wallets/profile/wallets");
    },

    async approveMoneyRequest(
      requestId: string,
      payload: ApproveMoneyRequestSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        `/api/wallets/profile/money-requests/${encodePathSegment(requestId)}/approve`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async assignBranchAdmin(branchId: string, payload: AssignRoleSchema) {
      return client.post<MessageOut>(
        `/api/org/roles/branches/${encodePathSegment(branchId)}/assign-admin`,
        payload,
      );
    },

    async assignCboAdmin(cboId: string, payload: AssignRoleSchema) {
      return client.post<MessageOut>(
        `/api/org/roles/cbos/${encodePathSegment(cboId)}/assign-admin`,
        payload,
      );
    },

    async assignFoundationAdmin(payload: AssignRoleSchema) {
      return client.post<MessageOut>(
        "/api/org/roles/foundation/assign-admin",
        payload,
      );
    },

    async assignGroupLeader(groupId: string, payload: AssignRoleSchema) {
      return client.post<MessageOut>(
        `/api/org/roles/groups/${encodePathSegment(groupId)}/assign-leader`,
        payload,
      );
    },

    async assignGroupMember(groupId: string, payload: AssignMemberSchema) {
      return client.post<MessageOut>(
        `/api/org/groups/${encodePathSegment(groupId)}/assign-member`,
        payload,
      );
    },

    async createMyMembershipChangeRequest(
      payload: MembershipChangeRequestCreateSchema,
    ) {
      return client.post<MembershipChangeRequestSchema>(
        "/api/org/members/me/membership-change-requests",
        payload,
      );
    },

    async listGroupMembershipChangeRequests(
      groupId: string,
      status = "pending",
    ) {
      return client.get<MembershipChangeRequestSchema[]>(
        `/api/org/groups/${encodePathSegment(groupId)}/membership-change-requests?status=${encodeURIComponent(status)}`,
      );
    },

    async approveMembershipChangeRequest(
      groupId: string,
      requestId: string,
      payload: MembershipChangeReviewSchema,
    ) {
      return client.post<MembershipChangeRequestSchema>(
        `/api/org/groups/${encodePathSegment(groupId)}/membership-change-requests/${encodePathSegment(requestId)}/approve`,
        payload,
      );
    },

    async rejectMembershipChangeRequest(
      groupId: string,
      requestId: string,
      payload: MembershipChangeReviewSchema,
    ) {
      return client.post<MembershipChangeRequestSchema>(
        `/api/org/groups/${encodePathSegment(groupId)}/membership-change-requests/${encodePathSegment(requestId)}/reject`,
        payload,
      );
    },

    async transitionCboMembership(
      profileId: string,
      transition: "suspend" | "reactivate" | "end",
      payload: MembershipLifecycleTransitionSchema,
    ) {
      return client.post<MembershipLifecycleStateSchema>(
        `/api/org/members/${encodePathSegment(profileId)}/cbo-membership/${transition}`,
        payload,
      );
    },

    async changeWalletPin(payload: ChangePinSchema) {
      return client.post<MessageOut>(
        "/api/wallets/profile/change-pin",
        payload,
      );
    },

    async createActionChallenge(payload: ActionChallengeCreateSchema) {
      return client.post<ActionChallengeSchema>(
        "/api/security/action-challenges",
        payload,
      );
    },

    async createClientActionChallenge(
      payload: ClientActionChallengeCreateSchema,
    ) {
      return client.post<ClientActionChallengeSchema>(
        "/api/client/member/action-challenges",
        payload,
      );
    },

    async verifyClientActionChallenge(
      challengeId: string,
      payload: ClientActionChallengeVerifySchema,
    ) {
      return client.post<ClientActionChallengeSchema>(
        `/api/client/member/action-challenges/${encodePathSegment(challengeId)}/verify`,
        payload,
      );
    },

    async cancelClientActionChallenge(challengeId: string) {
      return client.delete<ClientActionChallengeSchema>(
        `/api/client/member/action-challenges/${encodePathSegment(challengeId)}`,
      );
    },

    async createDarajaWalletTopUp(
      payload: DarajaWalletTopUpCreateSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<DarajaWalletTopUpStatusSchema>(
        "/api/client/member/wallets/daraja/top-ups",
        payload,
        idempotencyHeaders(options),
      );
    },

    async getPendingDarajaWalletTopUp() {
      return client.get<DarajaWalletTopUpPendingSchema>(
        "/api/client/member/wallets/daraja/top-ups/pending",
      );
    },

    async getDarajaWalletTopUpStatus(intentId: string) {
      return client.get<DarajaWalletTopUpStatusSchema>(
        `/api/client/member/wallets/daraja/top-ups/${encodePathSegment(intentId)}`,
      );
    },

    async closeWeeklyCycle(
      weeklyCycleId: string,
      payload: MGRWeeklyCycleCloseSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<WeeklyCycleStatusSchema>(
        `/api/finance/mgr/weekly-cycles/${encodePathSegment(weeklyCycleId)}/close-for-payout`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async createAnnouncement(payload: AnnouncementCreateSchema) {
      return client.post<AnnouncementSchema>(
        "/api/communications/admin/announcements",
        payload,
      );
    },

    async createBranch(payload: BranchCreateSchema) {
      return client.post<BranchSchema>("/api/org/foundation/branches", payload);
    },

    async createCbo(branchId: string, payload: CBOCreateSchema) {
      return client.post<CBOSchema>(
        `/api/org/branches/${encodePathSegment(branchId)}/cbos`,
        payload,
      );
    },

    async createGroup(cboId: string, payload: GroupCreateSchema) {
      return client.post<GroupSchema>(
        `/api/org/cbos/${encodePathSegment(cboId)}/groups`,
        payload,
      );
    },

    async deleteCboFromBranch(branchId: string, cboId: string) {
      return client.delete<MessageOut>(
        `/api/org/branches/${encodePathSegment(branchId)}/cbos/${encodePathSegment(cboId)}`,
      );
    },

    async deleteFoundationBranch(branchId: string) {
      return client.delete<MessageOut>(
        `/api/org/foundation/branches/${encodePathSegment(branchId)}`,
      );
    },

    async deleteGroupFromCbo(cboId: string, groupId: string) {
      return client.delete<MessageOut>(
        `/api/org/cbos/${encodePathSegment(cboId)}/groups/${encodePathSegment(groupId)}`,
      );
    },

    async deleteMgrCycle(cycleId: string) {
      return client.delete<void>(
        `/api/finance/mgr/mgr-cycles/${encodePathSegment(cycleId)}`,
      );
    },

    async createInvitation(payload: InvitationCreateSchema) {
      return client.post<InvitationSchema>(
        "/api/communications/invitations",
        payload,
      );
    },

    async lookupGroupInvitationCandidate(
      groupId: string,
      payload: InvitationCandidateLookupRequestSchema,
    ) {
      return client.post<InvitationCandidateLookupResponseSchema>(
        `/api/org/groups/${encodePathSegment(groupId)}/invitation-candidates/lookup`,
        payload,
      );
    },

    async createGroupInvitation(
      groupId: string,
      payload: GroupInvitationCreateSchema,
    ) {
      return client.post<InvitationSchema>(
        `/api/org/groups/${encodePathSegment(groupId)}/invitations`,
        payload,
      );
    },

    async createMgrCycle(
      groupId: string,
      payload: MerryGoRoundCycleCreateSchema,
    ) {
      return client.post<MerryGoRoundCycleSchema>(
        `/api/finance/mgr/groups/${encodePathSegment(groupId)}/mgr-cycles`,
        payload,
      );
    },

    async createGroupMgrRuleVersion(
      groupId: string,
      payload: MGRRuleVersionCreateSchema,
    ) {
      return client.post<MGRRuleVersionSchema>(
        `/api/finance/mgr/groups/${encodePathSegment(groupId)}/mgr-rules`,
        payload,
      );
    },

    async createUserByAdmin(payload: AdminUserCreateSchema) {
      return client.post<UserSchema>(
        "/api/users/auth/create-by-admin",
        payload,
      );
    },

    async createDocument(payload: DocumentCreateSchema) {
      return client.post<DocumentSchema>("/api/users/documents", payload);
    },

    async uploadDocument(formData: FormData) {
      return client.post<DocumentSchema>(
        "/api/users/documents/upload",
        formData,
      );
    },

    async createMyEmergencyContact(payload: EmergencyContactUpdateSchema) {
      return client.post<EmergencyContactSchema>(
        "/api/users/contacts/me/emergency-contacts",
        payload,
      );
    },

    async createMyNextOfKin(payload: NextOfKinUpdateSchema) {
      return client.post<NextOfKinSchema>(
        "/api/users/contacts/me/next-of-kin",
        payload,
      );
    },

    async deposit(payload: UserDepositSchema, options?: IdempotencyOptions) {
      return client.post<TransactionSchema>(
        "/api/wallets/profile/deposit",
        payload,
        idempotencyHeaders(options),
      );
    },

    async deleteDocument(documentId: string) {
      return client.delete<null>(
        `/api/users/documents/${encodePathSegment(documentId)}`,
      );
    },

    async deleteMyEmergencyContact(contactId: string) {
      return client.delete<null>(
        `/api/users/contacts/me/emergency-contacts/${encodePathSegment(contactId)}`,
      );
    },

    async deleteMyNextOfKin(contactId: string) {
      return client.delete<null>(
        `/api/users/contacts/me/next-of-kin/${encodePathSegment(contactId)}`,
      );
    },

    async findRecipient(payload: RecipientFinderSchema) {
      return client.post<RecipientDetailsSchema>(
        "/api/wallets/profile/find-recipient",
        payload,
      );
    },

    async forgotPassword(payload: ForgotPasswordSchema) {
      return client.post<MessageOut>(
        "/api/users/auth/forgot-password",
        payload,
      );
    },

    async listAuthSessions() {
      return client.get<UserSessionSchema[]>("/api/users/auth/sessions");
    },

    async logout(payload: LogoutSchema) {
      return client.post<MessageOut>("/api/users/auth/logout", payload);
    },

    async logoutAll(payload: Pick<LogoutSchema, "refresh">) {
      return client.post<MessageOut>("/api/users/auth/logout", {
        ...payload,
        all_sessions: true,
      });
    },

    async getAnnouncements() {
      return client.get<AnnouncementSchema[]>(
        "/api/communications/announcements",
      );
    },

    async getBranch(branchId: string) {
      return client.get<BranchSchema>(
        `/api/org/branches/${encodePathSegment(branchId)}`,
      );
    },

    async getBranchCbos(branchId: string) {
      return client.get<CBOSchema[]>(
        `/api/org/branches/${encodePathSegment(branchId)}/cbos`,
      );
    },

    async getBranchFinancialSummary(branchId: string) {
      return client.get<BranchFinancialSummarySchema>(
        `/api/org/branches/${encodePathSegment(branchId)}/financial-summary`,
      );
    },

    async getBranchMembersWithWallets(branchId: string) {
      return client.get<MemberWalletInfoSchema[]>(
        `/api/org/branches/${encodePathSegment(branchId)}/members-with-wallets`,
      );
    },

    async getBranchCboContributions(branchId: string) {
      return client.get<PagedCboContributionSchema>(
        `/api/org/contributions/branch/${encodePathSegment(branchId)}`,
      );
    },

    async getRecentBranchTransactions(branchId: string) {
      return client.get<TransactionSchema[]>(
        `/api/org/branches/${encodePathSegment(branchId)}/transactions/recent`,
      );
    },

    async getAllBranchTransactions(branchId: string) {
      return client.get<PagedTransactionSchema>(
        `/api/org/branches/${encodePathSegment(branchId)}/transactions/all`,
      );
    },

    async getCbo(cboId: string) {
      return client.get<CBOSchema>(`/api/org/cbos/${encodePathSegment(cboId)}`);
    },

    async getCboEcosystemWallets(cboId: string) {
      return client.get<FormattedWalletSchema[]>(
        `/api/org/cbos/${encodePathSegment(cboId)}/ecosystem-wallets`,
      );
    },

    async getCboFinancialSummary(cboId: string) {
      return client.get<CBOFinancialSummarySchema>(
        `/api/org/cbos/${encodePathSegment(cboId)}/financial-summary`,
      );
    },

    async getCboGroups(cboId: string) {
      return client.get<GroupSchema[]>(
        `/api/org/cbos/${encodePathSegment(cboId)}/groups`,
      );
    },

    async getCboContributions(cboId: string) {
      return client.get<PagedCboContributionSchema>(
        `/api/org/contributions/cbo/${encodePathSegment(cboId)}`,
      );
    },

    async getRecentCboTransactions(cboId: string) {
      return client.get<TransactionSchema[]>(
        `/api/org/cbos/${encodePathSegment(cboId)}/transactions/recent`,
      );
    },

    async getFoundation() {
      return client.get<FoundationSchema>("/api/org/foundation");
    },

    async getFoundationBranches() {
      return client.get<BranchSchema[]>("/api/org/foundation/branches");
    },

    async getGroup(groupId: string) {
      return client.get<GroupSchema>(
        `/api/org/groups/${encodePathSegment(groupId)}`,
      );
    },

    async getGroupFinancialSummary(groupId: string) {
      return client.get<GroupFinancialSummarySchema>(
        `/api/org/groups/${encodePathSegment(groupId)}/financial-summary`,
      );
    },

    async getGroupMembers(groupId: string) {
      return client.get<UserDetailSchema[]>(
        `/api/org/members/list/group/${encodePathSegment(groupId)}`,
      );
    },

    async getGroupWallets(groupId: string) {
      return client.get<GroupWalletSchema[]>(
        `/api/org/groups/${encodePathSegment(groupId)}/wallets`,
      );
    },

    async getRecentGroupTransactions(groupId: string) {
      return client.get<TransactionSchema[]>(
        `/api/org/groups/${encodePathSegment(groupId)}/transactions/recent`,
      );
    },

    async getAllGroupTransactions(groupId: string) {
      return client.get<TransactionSchema[]>(
        `/api/org/groups/${encodePathSegment(groupId)}/transactions/all`,
      );
    },

    async getInboxMessages() {
      return client.get<MessageSchema[]>("/api/communications/messages/inbox");
    },

    async listMeetings() {
      return client.get<MeetingSchema[]>("/api/communications/meetings");
    },

    async createMeeting(payload: MeetingCreateSchema) {
      return client.post<MeetingSchema>(
        "/api/communications/meetings",
        payload,
      );
    },

    async rsvpToMeeting(meetingId: string, payload: RsvpSchema) {
      return client.post<MeetingAttendeeSchema>(
        `/api/communications/meetings/${encodePathSegment(meetingId)}/rsvp`,
        payload,
      );
    },

    async updateMeeting(meetingId: string, payload: MeetingUpdateSchema) {
      return client.put<MeetingSchema>(
        `/api/communications/meetings/${encodePathSegment(meetingId)}`,
        payload,
      );
    },

    async cancelMeeting(meetingId: string) {
      return client.delete<void>(
        `/api/communications/meetings/${encodePathSegment(meetingId)}`,
      );
    },

    async getMgrCycle(cycleId: string) {
      return client.get<MerryGoRoundCycleSchema>(
        `/api/finance/mgr/mgr-cycles/${encodePathSegment(cycleId)}`,
      );
    },

    async getMoneyRequests() {
      return client.get<MoneyRequestSchema[]>(
        "/api/wallets/profile/money-requests",
      );
    },

    async listMyDocuments() {
      return client.get<DocumentSchema[]>("/api/users/documents");
    },

    async listMyEmergencyContacts() {
      return client.get<EmergencyContactSchema[]>(
        "/api/users/contacts/me/emergency-contacts",
      );
    },

    async getMyInvitations() {
      return client.get<InvitationSchema[]>(
        "/api/communications/invitations/me",
      );
    },

    async listMyNextOfKin() {
      return client.get<NextOfKinSchema[]>(
        "/api/users/contacts/me/next-of-kin",
      );
    },

    async getNotificationPreferences() {
      return client.get<NotificationPreferenceSchema[]>(
        "/api/communications/preferences",
      );
    },

    async getPayableEntities() {
      return client.get<PayableEntitySchema[]>(
        "/api/wallets/profile/payable-entities",
      );
    },

    async getOperationStatus(idempotencyKey: string, operation: string) {
      return client.get<OperationStatusSchema>(
        `/api/operations/${encodePathSegment(idempotencyKey)}?operation=${encodeURIComponent(operation)}`,
      );
    },

    async verifyActionChallenge(
      challengeId: string,
      payload: ActionChallengeVerifySchema,
    ) {
      return client.post<ActionChallengeSchema>(
        `/api/security/action-challenges/${encodePathSegment(challengeId)}/verify`,
        payload,
      );
    },

    async cancelActionChallenge(challengeId: string) {
      return client.delete<ActionChallengeSchema>(
        `/api/security/action-challenges/${encodePathSegment(challengeId)}`,
      );
    },

    async createBranchDeposit(
      branchId: string,
      payload: DepositCreateSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        `/api/wallets/branch/deposit/${encodePathSegment(branchId)}`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async createBranchTransfer(
      branchId: string,
      payload: TransferCreateSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        `/api/wallets/branch/transfer/${encodePathSegment(branchId)}`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async createCboDeposit(
      cboId: string,
      payload: DepositCreateSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        `/api/wallets/cbo/deposit/${encodePathSegment(cboId)}`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async createCboTransfer(
      cboId: string,
      payload: TransferCreateSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        `/api/wallets/cbo/transfer/${encodePathSegment(cboId)}`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async createGroupDeposit(
      groupId: string,
      payload: DepositCreateSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        `/api/wallets/group/deposit/${encodePathSegment(groupId)}`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async createGroupTransfer(
      groupId: string,
      payload: TransferCreateSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        `/api/wallets/group/transfer/${encodePathSegment(groupId)}`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async requestBranchTransactionReversal(
      transactionId: string,
      payload: ReversalRequestCreateSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<ReversalRequestSchema>(
        `/api/wallets/branch/transactions/${encodePathSegment(transactionId)}/request-reversal`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async listPendingBranchReversals(branchId: string) {
      return client.get<ReversalRequestSchema[]>(
        `/api/wallets/branch/reversal-requests/${encodePathSegment(branchId)}/pending`,
      );
    },

    async approveBranchReversalRequest(
      branchId: string,
      requestId: string,
      payload: ReversalApprovalSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        `/api/wallets/branch/reversal-requests/${encodePathSegment(branchId)}/${encodePathSegment(requestId)}/approve`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async rejectBranchReversalRequest(
      branchId: string,
      requestId: string,
      payload: ReversalRejectionSchema,
    ) {
      return client.post<ReversalRequestSchema>(
        `/api/wallets/branch/reversal-requests/${encodePathSegment(branchId)}/${encodePathSegment(requestId)}/reject`,
        payload,
      );
    },

    async getPayoutSchedule(cycleId: string) {
      return client.get<PayoutScheduleSchema>(
        `/api/finance/mgr/mgr-cycles/${encodePathSegment(cycleId)}/payout-schedule`,
      );
    },

    async listGroupMgrRules(groupId: string) {
      return client.get<MGRRuleVersionSchema[]>(
        `/api/finance/mgr/groups/${encodePathSegment(groupId)}/mgr-rules`,
      );
    },

    async getPendingMgrCycles() {
      return client.get<MerryGoRoundCycleSchema[]>(
        "/api/finance/mgr/mgr-cycles/pending",
      );
    },

    async getWeeklyCycleStatus(weeklyCycleId: string) {
      return client.get<WeeklyCycleStatusSchema>(
        `/api/finance/mgr/weekly-cycles/${encodePathSegment(weeklyCycleId)}/status`,
      );
    },

    async listWeeklyMgrViolations(weeklyCycleId: string) {
      return client.get<MGRViolationSchema[]>(
        `/api/finance/mgr/weekly-cycles/${encodePathSegment(weeklyCycleId)}/violations`,
      );
    },

    async createMgrLeaderMandate(
      groupId: string,
      payload: MGRLeaderMandateCreateSchema,
    ) {
      return client.post<MGRLeaderMandateSchema>(
        `/api/finance/mgr/groups/${encodePathSegment(groupId)}/leader-payment-mandates`,
        payload,
      );
    },

    async listMemberMgrLeaderMandates(
      groupId: string,
      memberProfileId: string,
    ) {
      const query = `?member_profile_id=${encodeURIComponent(memberProfileId)}`;
      return client.get<MGRLeaderMandateDiscoverySchema[]>(
        `/api/finance/mgr/groups/${encodePathSegment(groupId)}/leader-payment-mandates${query}`,
      );
    },

    async listMyMgrLeaderMandates(status?: string) {
      const query = status ? `?status=${encodeURIComponent(status)}` : "";
      return client.get<MGRLeaderMandateSchema[]>(
        `/api/finance/mgr/me/leader-payment-mandates${query}`,
      );
    },

    async revokeMgrLeaderMandate(mandateId: string) {
      return client.post<MGRLeaderMandateSchema>(
        `/api/finance/mgr/leader-payment-mandates/${encodePathSegment(mandateId)}/revoke`,
        {},
      );
    },

    async leaderPayMgrContribution(
      contributionId: string,
      payload: MGRLeaderContributionCreateSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<MGRPaymentSchema>(
        `/api/finance/mgr/weekly-contributions/${encodePathSegment(contributionId)}/leader-pay`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async markAllAnnouncementsRead() {
      return client.post<MessageOut>(
        "/api/communications/announcements/mark-all-as-read",
      );
    },

    async markAnnouncementRead(announcementId: string) {
      return client.post<null>(
        `/api/communications/announcements/${encodePathSegment(announcementId)}/read`,
      );
    },

    async payMgrContribution(
      contributionId: string,
      payload: MGRContributionCreateSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<MGRPaymentSchema>(
        `/api/finance/mgr/weekly-contributions/${encodePathSegment(contributionId)}/pay`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async listSavingsProducts() {
      return client.get<SavingsAccountTypeSchema[]>(
        "/api/finance/savings/savings-products",
      );
    },

    async listMySavingsAccounts() {
      return client.get<SavingsAccountSchema[]>(
        "/api/finance/savings/savings-accounts/me",
      );
    },

    async depositToSavings(
      accountId: string,
      payload: SavingsTransactionSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        `/api/finance/savings/savings-accounts/${encodePathSegment(accountId)}/deposit`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async withdrawFromSavings(
      accountId: string,
      payload: SavingsTransactionSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        `/api/finance/savings/savings-accounts/${encodePathSegment(accountId)}/withdraw`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async createFixedDeposit(
      payload: FixedDepositCreateSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<FixedDepositSchema>(
        "/api/finance/savings/fixed-deposits",
        payload,
        idempotencyHeaders(options),
      );
    },

    async listFixedDepositProducts() {
      return client.get<FixedDepositTypeSchema[]>(
        "/api/finance/savings/fixed-deposit-products",
      );
    },

    async listMyFixedDeposits() {
      return client.get<FixedDepositSchema[]>(
        "/api/finance/savings/fixed-deposits/me",
      );
    },

    async quoteFixedDepositWithdrawal(depositId: string) {
      return client.post<FixedDepositWithdrawalQuoteSchema>(
        `/api/finance/savings/fixed-deposits/${encodePathSegment(depositId)}/withdrawal-quote`,
        {},
      );
    },

    async withdrawFixedDeposit(
      depositId: string,
      payload: FixedDepositWithdrawSchema,
      options?: IdempotencyOptions,
    ) {
      return client.put<FixedDepositSchema>(
        `/api/finance/savings/fixed-deposits/${encodePathSegment(depositId)}/withdraw`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async listLoanProducts() {
      return client.get<LoanProductSchema[]>("/api/finance/loans/products");
    },

    async listMyLoanApplications() {
      return client.get<LoanApplicationSchema[]>(
        "/api/finance/loans/applications/me",
      );
    },

    async createLoanApplication(payload: LoanApplicationCreateSchema) {
      return client.post<LoanApplicationSchema>(
        "/api/finance/loans/applications",
        payload,
      );
    },

    async updateLoanApplication(
      applicationId: string,
      payload: LoanApplicationUpdateSchema,
    ) {
      return client.put<LoanApplicationSchema>(
        `/api/finance/loans/applications/${encodePathSegment(applicationId)}`,
        payload,
      );
    },

    async submitLoanApplication(applicationId: string) {
      return client.post<LoanApplicationSchema>(
        `/api/finance/loans/applications/${encodePathSegment(applicationId)}/submit`,
        {},
      );
    },

    async listMyGuaranteeRequests() {
      return client.get<LoanGuarantorSchema[]>(
        "/api/finance/loans/guarantees/me",
      );
    },

    async respondToGuaranteeRequest(
      guarantorRequestId: string,
      payload: GuarantorActionSchema,
    ) {
      return client.post<LoanGuarantorSchema>(
        `/api/finance/loans/guarantees/${encodePathSegment(guarantorRequestId)}/respond`,
        payload,
      );
    },

    async listMyLoans() {
      return client.get<LoanSchema[]>("/api/finance/loans/loans/me");
    },

    async getLoanDetails(loanId: string) {
      return client.get<LoanSchema>(
        `/api/finance/loans/loans/${encodePathSegment(loanId)}`,
      );
    },

    async repayLoan(
      loanId: string,
      payload: LoanRepaymentCreateSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<LoanRepaymentSchema>(
        `/api/finance/loans/loans/${encodePathSegment(loanId)}/repay`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async listLoanRepayments(loanId: string) {
      return client.get<LoanRepaymentSchema[]>(
        `/api/finance/loans/loans/${encodePathSegment(loanId)}/repayments`,
      );
    },

    async searchLoanGuarantorCandidates(query: string) {
      return client.get<LoanGuarantorCandidateSchema[]>(
        `/api/finance/loans/guarantor-candidates?q=${encodeURIComponent(query)}`,
      );
    },

    async payCboContribution(
      contributionId: string,
      payload: ContributionPaySchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        `/api/org/contributions/${encodePathSegment(contributionId)}/pay`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async payToEntity(
      payload: PayToEntitySchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        "/api/wallets/profile/pay-to-entity",
        payload,
        idempotencyHeaders(options),
      );
    },

    async payRegistrationFee(
      payload: PayRegistrationFeeSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<RegistrationPaymentIntentSchema>(
        "/api/wallets/profile/pay-reg-fee",
        payload,
        idempotencyHeaders(options),
      );
    },

    async getRegistrationFeeStatus(intentId: string) {
      return client.get<RegistrationPaymentIntentSchema>(
        `/api/wallets/profile/registration-fee/${encodePathSegment(intentId)}`,
      );
    },

    async processWeeklyPayout(
      weeklyCycleId: string,
      payload: MGRPayoutProcessSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<TransactionSchema>(
        `/api/finance/mgr/weekly-cycles/${encodePathSegment(weeklyCycleId)}/process-payout`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async rejectMoneyRequest(requestId: string) {
      return client.post<MoneyRequestSchema>(
        `/api/wallets/profile/money-requests/${encodePathSegment(requestId)}/reject`,
      );
    },

    async removeBranchAdmin(branchId: string, payload: AssignRoleSchema) {
      return client.delete<MessageOut>(
        `/api/org/roles/branches/${encodePathSegment(branchId)}/remove-admin`,
        { body: payload },
      );
    },

    async removeCboAdmin(cboId: string, payload: AssignRoleSchema) {
      return client.delete<MessageOut>(
        `/api/org/roles/cbos/${encodePathSegment(cboId)}/remove-admin`,
        { body: payload },
      );
    },

    async removeFoundationAdmin(payload: AssignRoleSchema) {
      return client.delete<MessageOut>(
        "/api/org/roles/foundation/remove-admin",
        {
          body: payload,
        },
      );
    },

    async removeGroupMember(groupId: string, payload: AssignMemberSchema) {
      return client.post<MessageOut>(
        `/api/org/groups/${encodePathSegment(groupId)}/remove-member`,
        payload,
      );
    },

    async removeGroupLeader(groupId: string, payload: AssignRoleSchema) {
      return client.delete<MessageOut>(
        `/api/org/roles/groups/${encodePathSegment(groupId)}/remove-leader`,
        { body: payload },
      );
    },

    async replaceBranchAdmin(branchId: string, payload: ReplaceRoleSchema) {
      return client.post<RoleReplacementSuccessSchema>(
        `/api/org/roles/branches/${encodePathSegment(branchId)}/replace-admin`,
        payload,
      );
    },

    async replaceCboAdmin(cboId: string, payload: ReplaceRoleSchema) {
      return client.post<RoleReplacementSuccessSchema>(
        `/api/org/roles/cbos/${encodePathSegment(cboId)}/replace-admin`,
        payload,
      );
    },

    async replaceFoundationAdmin(payload: ReplaceRoleSchema) {
      return client.post<RoleReplacementSuccessSchema>(
        "/api/org/roles/foundation/replace-admin",
        payload,
      );
    },

    async replaceGroupLeader(groupId: string, payload: ReplaceRoleSchema) {
      return client.post<RoleReplacementSuccessSchema>(
        `/api/org/roles/groups/${encodePathSegment(groupId)}/replace-leader`,
        payload,
      );
    },

    async requestMoney(payload: RequestMoneySchema) {
      return client.post<MoneyRequestSchema>(
        "/api/wallets/profile/request-money",
        payload,
      );
    },

    async resolveWeeklyMgrViolation(
      weeklyCycleId: string,
      violationId: string,
      payload: MGRViolationResolveSchema,
    ) {
      return client.post<MGRViolationSchema>(
        `/api/finance/mgr/weekly-cycles/${encodePathSegment(weeklyCycleId)}/violations/${encodePathSegment(violationId)}/resolve`,
        payload,
      );
    },

    async resetPassword(payload: ResetPasswordSchema) {
      return client.post<MessageOut>("/api/users/auth/reset-password", payload);
    },

    async respondToInvitation(
      invitationId: string,
      payload: InvitationRespondSchema,
    ) {
      return client.post<InvitationSchema>(
        `/api/communications/invitations/${encodePathSegment(invitationId)}/respond`,
        payload,
      );
    },

    async runBulkProfileTransactions(
      requests: ProfileBulkTransactionRequest[],
    ): Promise<ProfileBulkTransactionResult[]> {
      const results: ProfileBulkTransactionResult[] = [];

      for (const request of requests) {
        const result =
          request.type === "deposit"
            ? await this.deposit(request.payload)
            : request.type === "withdraw"
              ? await this.withdraw(request.payload)
              : request.type === "send_money"
                ? await this.sendMoney(request.payload)
                : request.type === "request_money"
                  ? await this.requestMoney(request.payload)
                  : await this.payToEntity(request.payload);

        results.push({
          id: request.id,
          result,
          type: request.type,
        });
      }

      return results;
    },

    async searchMembers(query: string) {
      return client.get<UserDetailSchema[]>(
        `/api/org/members/search?q=${encodeURIComponent(query)}`,
      );
    },

    async sendMessage(payload: MessageCreateSchema) {
      return client.post<MessageSchema>(
        "/api/communications/messages",
        payload,
      );
    },

    async sendMoney(payload: SendMoneySchema, options?: IdempotencyOptions) {
      return client.post<TransactionSchema>(
        "/api/wallets/profile/send-money",
        payload,
        idempotencyHeaders(options),
      );
    },

    async quoteSendMoney(payload: SendMoneyQuoteSchema) {
      return client.post<SendMoneyQuoteResponseSchema>(
        "/api/wallets/profile/send-money/quote",
        payload,
      );
    },

    async setWalletPin(payload: SetPinSchema) {
      return client.post<MessageOut>("/api/wallets/profile/set-pin", payload);
    },

    async startMgrCycle(cycleId: string) {
      return client.post<MerryGoRoundCycleSchema>(
        `/api/finance/mgr/mgr-cycles/${encodePathSegment(cycleId)}/start`,
      );
    },

    async updateAnnouncement(
      announcementId: string,
      payload: AnnouncementUpdateSchema,
    ) {
      return client.put<AnnouncementSchema>(
        `/api/communications/admin/announcements/${encodePathSegment(announcementId)}`,
        payload,
      );
    },

    async updateBranch(branchId: string, payload: BranchUpdateSchema) {
      return client.put<BranchSchema>(
        `/api/org/branches/${encodePathSegment(branchId)}`,
        payload,
      );
    },

    async updateCbo(cboId: string, payload: CBOUpdateSchema) {
      return client.put<CBOSchema>(
        `/api/org/cbos/${encodePathSegment(cboId)}`,
        payload,
      );
    },

    async updateGroup(groupId: string, payload: GroupUpdateSchema) {
      return client.put<GroupSchema>(
        `/api/org/groups/${encodePathSegment(groupId)}`,
        payload,
      );
    },

    async updateMgrCycle(
      cycleId: string,
      payload: MerryGoRoundCycleUpdateSchema,
    ) {
      return client.put<MerryGoRoundCycleSchema>(
        `/api/finance/mgr/mgr-cycles/${encodePathSegment(cycleId)}`,
        payload,
      );
    },

    async updateDocument(documentId: string, payload: DocumentUpdateRequest) {
      return client.put<DocumentSchema>(
        `/api/users/documents/${encodePathSegment(documentId)}`,
        payload,
      );
    },

    async uploadUpdateDocument(documentId: string, formData: FormData) {
      return client.put<DocumentSchema>(
        `/api/users/documents/${encodePathSegment(documentId)}/upload`,
        formData,
      );
    },

    async updateMyPassword(payload: UpdatePasswordSchema) {
      return client.post<MessageOut>(
        "/api/users/profiles/me/update-password",
        payload,
      );
    },

    async updateMyProfile(payload: ProfileUpdateSchema) {
      return client.put<ProfileSchema>("/api/users/profiles/me", payload);
    },

    async updateMyLocation(payload: LocationUpdateSchema) {
      return client.put<LocationSchema>(
        "/api/users/profiles/me/location",
        payload,
      );
    },

    async updateMyEmergencyContact(
      contactId: string,
      payload: EmergencyContactUpdateSchema,
    ) {
      return client.put<EmergencyContactSchema>(
        `/api/users/contacts/me/emergency-contacts/${encodePathSegment(contactId)}`,
        payload,
      );
    },

    async updateMyNextOfKin(contactId: string, payload: NextOfKinUpdateSchema) {
      return client.put<NextOfKinSchema>(
        `/api/users/contacts/me/next-of-kin/${encodePathSegment(contactId)}`,
        payload,
      );
    },

    async updateNotificationPreferences(
      payload: NotificationPreferenceUpdateSchema,
    ) {
      return client.put<NotificationPreferenceSchema[]>(
        "/api/communications/preferences",
        payload,
      );
    },

    async verifyWalletPin(payload: VerifyPinSchema) {
      return client.post<MessageOut>(
        "/api/wallets/profile/verify-pin",
        payload,
      );
    },

    async withdraw(
      payload: UserWithdrawalSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<WithdrawalRequestSchema>(
        "/api/wallets/profile/withdraw",
        payload,
        idempotencyHeaders(options),
      );
    },

    async getWithdrawalStatus(withdrawalId: string) {
      return client.get<WithdrawalRequestSchema>(
        `/api/wallets/profile/withdrawals/${encodePathSegment(withdrawalId)}`,
      );
    },

    async completeCashWithdrawal(
      withdrawalId: string,
      payload: CashWithdrawalCompleteSchema,
      options?: IdempotencyOptions,
    ) {
      return client.post<WithdrawalRequestSchema>(
        `/api/wallets/profile/withdrawals/${encodePathSegment(withdrawalId)}/complete-cash`,
        payload,
        idempotencyHeaders(options),
      );
    },

    async login(payload: LoginSchema): Promise<AuthFlowResult> {
      const response = await client.requestWithMeta<
        TokenSchema | DeviceVerificationRequiredSchema | Login2FARequiredSchema
      >("/api/users/auth/login", {
        body: payload,
        method: "POST",
      });

      if (response.status === 202) {
        const devicePayload =
          response.payload as DeviceVerificationRequiredSchema;
        return {
          kind: "device_verification_required",
          message: devicePayload.message,
          verificationToken: devicePayload.verification_token,
        };
      }

      if (response.status === 203) {
        const twoFactorPayload = response.payload as Login2FARequiredSchema;
        return {
          kind: "two_factor_required",
          message: twoFactorPayload.message,
          tempToken: twoFactorPayload.temp_token,
        };
      }

      return authSuccessFromPayload(response.payload as TokenSchema);
    },

    async refreshTokens(refreshToken: string): Promise<TokenPair> {
      const payload = await client.post<{ access: string; refresh?: string }>(
        "/api/token/refresh",
        { refresh: refreshToken },
      );

      return {
        accessToken: payload.access,
        expiresAt: Date.now() + accessTokenTtlMs,
        refreshToken: payload.refresh ?? refreshToken,
      };
    },

    async verifyDevice(payload: VerifyDeviceSchema) {
      const tokenPayload = await client.post<TokenSchema>(
        "/api/users/auth/verify-device",
        payload,
      );
      return authSuccessFromPayload(tokenPayload);
    },

    async verifyLogin2FA(payload: TwoFactorVerificationSchema) {
      const tokenPayload = await client.post<TokenSchema>(
        "/api/users/auth/verify-login-2fa",
        payload,
      );
      return authSuccessFromPayload(tokenPayload);
    },
  };
}
