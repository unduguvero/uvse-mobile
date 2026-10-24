import { ApiError } from "@undugu/api";
import type {
  AccountDeletionCancellationResultSchema,
  AccountDeletionStatusSchema,
  ActiveLegalDocumentsSchema,
  AdminHomeDashboardSchema,
  AdminMobileMembershipCandidatePageSchema,
  AdminWorkspaceContextSchema,
  BulkOnboardingInvitationPreviewSchema,
  BulkOnboardingInvitationRequestSchema,
  BulkOnboardingInvitationResultSchema,
  CboMembershipApprovalCreateSchema,
  ClientActionChallengeCreateSchema,
  ClientActionChallengeSchema,
  ClientActionChallengeVerifySchema,
  ClientMemberSelfSchema,
  ClientHomeDashboardSchema,
  ClientOnboardingStatusSchema,
  DarajaWalletTopUpCreateSchema,
  DarajaWalletTopUpPendingSchema,
  DarajaWalletTopUpStatusSchema,
  ForgotPasswordSchema,
  NumberMatchingChallengeRequestSchema,
  NumberMatchingChallengeResponseSchema,
  NumberMatchingStatusSchema,
  NumberMatchingApprovalSchema,
  OnboardingInvitationCodeRegistrationSchema,
  OnboardingInvitationCreateSchema,
  OnboardingInvitationSchema,
  OnboardingInvitationRegistrationSchema,
  OnboardingAssetUploadSchema,
  OnboardingProfileUpdateSchema,
  LegalConsentAcceptanceSchema,
  MFAPreferencesRequestSchema,
  PersonalWalletPINRequestSchema,
  RecoveryCodesResponseSchema,
  ResetPasswordSchema,
  PushDeviceRegistrationSchema,
  StepUpPushGrantSchema,
  StepUpGrantSchema,
  StepUpVerificationSchema,
  SecuritySetupStatusSchema,
  SetupMFARequestSchema,
  SetupMFAResponseSchema,
  WalletPINChangeSchema,
  WalletPINResetConfirmSchema,
  WalletPINResetRequestSchema,
  StaffOnboardingStatusSchema,
} from "@undugu/contracts";
import type { AuthFlowResult, AppAuthAudience } from "@undugu/api";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createMobileIdempotencyKey } from "./idempotency";
import {
  createMobileApiServices,
  type MobileApiServices,
} from "./services";

export { createMobileIdempotencyKey } from "./idempotency";
export type { LegalConsentAcceptanceSchema } from "@undugu/contracts";

type VerificationFlow = Extract<
  AuthFlowResult,
  { kind: "device_verification_required" | "two_factor_required" }
>;

export type MobileSessionState =
  | { kind: "restoring" }
  | { kind: "signed_out" }
  | {
      kind: "challenge";
      audience: "onboarding";
      flow: { tempToken: string; message: string };
    }
  | { kind: "challenge"; audience: AppAuthAudience; flow: VerificationFlow }
  | { kind: "onboarding"; status: ClientOnboardingStatusSchema }
  | { kind: "staff_onboarding"; status: StaffOnboardingStatusSchema }
  | {
      kind: "security_setup";
      source: "app" | "member_onboarding";
      status: SecuritySetupStatusSchema;
    }
  | { kind: "biometric_reentry" }
  | { kind: "client"; member: ClientMemberSelfSchema }
  | {
      kind: "admin";
      selectedAssignmentId: string | null;
      workspace: AdminWorkspaceContextSchema;
    };

export function canInviteMemberFromWorkspace(
  assignment:
    | AdminWorkspaceContextSchema["assignments"][number]
    | undefined,
): assignment is AdminWorkspaceContextSchema["assignments"][number] {
  return (
    assignment !== undefined &&
    ((assignment.scope_type === "cbo" && assignment.role === "cbo_admin") ||
      (assignment.scope_type === "group" && assignment.role === "group_leader"))
  );
}

interface MobileSessionContextValue {
  acceptInvitation: (
    payload: OnboardingInvitationRegistrationSchema,
  ) => Promise<void>;
  acceptInvitationWithCode: (
    payload: OnboardingInvitationCodeRegistrationSchema,
  ) => Promise<void>;
  acceptStaffInvitation: (
    payload: OnboardingInvitationRegistrationSchema,
  ) => Promise<void>;
  approveMembershipCandidate: (
    profileId: string,
    invitationCorrelationId: string,
    targetGroupId?: string,
    referrerProfileId?: string | null,
  ) => Promise<void>;
  createMemberInvitation: (
    payload: OnboardingInvitationCreateSchema,
  ) => Promise<OnboardingInvitationSchema>;
  createBulkMemberInvitations: (
    csvText: string,
    idempotencyKey: string,
  ) => Promise<BulkOnboardingInvitationResultSchema>;
  completeOnboarding: (
    legalConsents: LegalConsentAcceptanceSchema[],
    idempotencyKey: string,
  ) => Promise<void>;
  error: string | null;
  getActiveLegalDocuments: () => Promise<ActiveLegalDocumentsSchema>;
  getAdminHomeDashboard: () => Promise<AdminHomeDashboardSchema>;
  getClientHomeDashboard: () => Promise<ClientHomeDashboardSchema>;
  createClientActionChallenge: (
    payload: ClientActionChallengeCreateSchema,
  ) => Promise<ClientActionChallengeSchema>;
  verifyClientActionChallenge: (
    challengeId: string,
    payload: ClientActionChallengeVerifySchema,
  ) => Promise<ClientActionChallengeSchema>;
  cancelClientActionChallenge: (
    challengeId: string,
  ) => Promise<ClientActionChallengeSchema>;
  createDarajaWalletTopUp: (
    payload: DarajaWalletTopUpCreateSchema,
    idempotencyKey: string,
  ) => Promise<DarajaWalletTopUpStatusSchema>;
  getPendingDarajaWalletTopUp: () => Promise<DarajaWalletTopUpPendingSchema>;
  getDarajaWalletTopUpStatus: (
    intentId: string,
  ) => Promise<DarajaWalletTopUpStatusSchema>;
  getAccountDeletionStatus: () => Promise<AccountDeletionStatusSchema | null>;
  requestAccountDeletion: (
    stepUpToken: string,
    idempotencyKey: string,
  ) => Promise<AccountDeletionStatusSchema>;
  cancelAccountDeletion: (
    token: string,
  ) => Promise<AccountDeletionCancellationResultSchema>;
  completeSecurityOnboarding: () => Promise<void>;
  requestPasswordReset: (
    payload: ForgotPasswordSchema,
  ) => Promise<{ message: string }>;
  resetPassword: (payload: ResetPasswordSchema) => Promise<{ message: string }>;
  registerTrustedPushDevice: (
    payload: PushDeviceRegistrationSchema,
  ) => Promise<{ registered: boolean }>;
  createNumberMatchingChallenge: (
    payload: NumberMatchingChallengeRequestSchema,
  ) => Promise<NumberMatchingChallengeResponseSchema>;
  approveNumberMatchingChallenge: (
    payload: NumberMatchingApprovalSchema,
  ) => Promise<{ approved: boolean }>;
  getNumberMatchingChallengeStatus: (
    challengeId: string,
  ) => Promise<NumberMatchingStatusSchema>;
  grantStepUpAfterPush: (payload: StepUpPushGrantSchema) => Promise<StepUpGrantSchema>;
  verifyStepUp: (payload: StepUpVerificationSchema) => Promise<StepUpGrantSchema>;
  changePersonalWalletPin: (
    payload: WalletPINChangeSchema,
    stepUpToken: string,
  ) => Promise<{ changed: boolean }>;
  requestWalletPinReset: (
    payload: WalletPINResetRequestSchema,
  ) => Promise<{ expires_in_seconds: number; reset_token: string }>;
  confirmWalletPinReset: (
    payload: WalletPINResetConfirmSchema,
  ) => Promise<{ reset: boolean }>;
  generateRecoveryCodes: () => Promise<RecoveryCodesResponseSchema>;
  unlockLocalSession: () => Promise<void>;
  isBusy: boolean;
  loadMembershipCandidates: (
    query?: string,
    page?: number,
  ) => Promise<AdminMobileMembershipCandidatePageSchema>;
  previewMemberInvitations: (
    csvText: string,
  ) => Promise<BulkOnboardingInvitationPreviewSchema>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: (skipBiometricReentry?: boolean) => Promise<void>;
  saveMfaPreferences: (
    payload: MFAPreferencesRequestSchema,
  ) => Promise<void>;
  redeemInvitationCode: (
    email: string,
    code: string,
  ) => Promise<"registration_required" | "verification_required">;
  resendOnboardingVerification: () => Promise<string>;
  selectWorkspace: (
    assignmentId: string,
    password: string,
    totpCode: string,
  ) => Promise<void>;
  setPersonalWalletPin: (
    payload: PersonalWalletPINRequestSchema,
  ) => Promise<void>;
  setupMfaFactor: (
    payload: SetupMFARequestSchema,
  ) => Promise<SetupMFAResponseSchema>;
  state: MobileSessionState;
  uploadOnboardingAsset: (
    kind: OnboardingAssetUploadSchema["kind"],
    file: Blob,
    filename: string,
    idempotencyKey: string,
  ) => Promise<void>;
  updateOnboardingProfile: (
    payload: OnboardingProfileUpdateSchema,
  ) => Promise<void>;
  verify: (code: string) => Promise<void>;
}

const MobileSessionContext = createContext<MobileSessionContextValue | null>(null);

function isExpiredSession(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "The request could not be completed. Check your connection and try again.";
}

export function MobileSessionProvider({
  audience,
  children,
}: {
  audience: AppAuthAudience;
  children: React.ReactNode;
}) {
  const [services] = useState<MobileApiServices>(() =>
    createMobileApiServices(audience),
  );
  const [state, setState] = useState<MobileSessionState>({ kind: "restoring" });
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [biometricUnlocked, setBiometricUnlocked] = useState(false);
  const hasRestoredRef = useRef(false);

  const refresh = useCallback(async (skipBiometricReentry = false) => {
    setError(null);
    setIsBusy(true);
    setState({ kind: "restoring" });

    try {
      const appTokens = await services.appTokenManager.getTokens();
      if (appTokens) {
        try {
          const accessToken =
            await services.appTokenManager.getValidAccessToken();
          if (accessToken) {
            const securityStatus =
              await services.securityApi.getSecuritySetupStatus(audience);
            if (!securityStatus.is_mfa_setup_complete) {
              setState({
                kind: "security_setup",
                source: "app",
                status: securityStatus,
              });
              return;
            }
            if (
              securityStatus.local_biometrics_enabled &&
              !biometricUnlocked &&
              !skipBiometricReentry
            ) {
              setState({ kind: "biometric_reentry" });
              return;
            }
            if (audience === "client") {
              const member = await services.appApi.getClientMemberSelf();
              setState({ kind: "client", member });
            } else {
              const workspace =
                await services.appApi.getAdminWorkspaceContext();
              const selectedAssignmentId =
                workspace.selected_assignment_id ?? null;
              setState({
                kind: "admin",
                selectedAssignmentId,
                workspace,
              });
            }
            return;
          }
        } catch (sessionError) {
          if (!isExpiredSession(sessionError)) {
            throw sessionError;
          }
          await services.appTokenManager.clear();
        }
      }

      if (audience === "client") {
        const onboardingTokens =
          await services.onboardingTokenManager.getTokens();
        if (onboardingTokens) {
          try {
            const accessToken =
              await services.onboardingTokenManager.getValidAccessToken();
            if (accessToken) {
              const status =
                await services.onboardingApi.getMemberOnboardingStatus();
              if (status.onboarding_state === "pending_membership") {
                const securityStatus =
                  await services.memberPreapprovalSecurityApi
                    .getMemberPreapprovalSecuritySetupStatus();
                if (!securityStatus.is_mfa_setup_complete) {
                  setState({
                    kind: "security_setup",
                    source: "member_onboarding",
                    status: securityStatus,
                  });
                  return;
                }
              }
              setState({ kind: "onboarding", status });
              return;
            }
          } catch (sessionError) {
            if (!isExpiredSession(sessionError)) {
              throw sessionError;
            }
            await services.onboardingTokenManager.clear();
            await services.clearPendingOnboardingToken();
            setError(
              "Your onboarding session has expired. Reopen your invitation to continue.",
            );
          }
        }

        const pendingTempToken =
          await services.readPendingOnboardingToken();
        if (pendingTempToken) {
          setState({
            audience: "onboarding",
            flow: {
              message: "Continue verifying the email address on your invitation.",
              tempToken: pendingTempToken,
            },
            kind: "challenge",
          });
          return;
        }
      } else {
        const onboardingTokens =
          await services.adminOnboardingTokenManager.getTokens();
        if (onboardingTokens) {
          try {
            const accessToken =
              await services.adminOnboardingTokenManager.getValidAccessToken();
            if (accessToken) {
              const status =
                await services.adminOnboardingApi.getStaffOnboardingStatus();
              setState({ kind: "staff_onboarding", status });
              return;
            }
          } catch (sessionError) {
            if (!isExpiredSession(sessionError)) {
              throw sessionError;
            }
            await services.adminOnboardingTokenManager.clear();
            await services.clearPendingOnboardingToken();
            setError(
              "Your staff onboarding session has expired. Reopen your invitation to continue.",
            );
          }
        }

        const pendingTempToken =
          await services.readPendingOnboardingToken();
        if (pendingTempToken) {
          setState({
            audience: "onboarding",
            flow: {
              message: "Continue verifying the email address on your invitation.",
              tempToken: pendingTempToken,
            },
            kind: "challenge",
          });
          return;
        }
      }

      setState({ kind: "signed_out" });
    } catch (sessionError) {
      setState({ kind: "signed_out" });
      setError(errorMessage(sessionError));
    } finally {
      setIsBusy(false);
    }
  }, [audience, biometricUnlocked, services]);

  const loadActiveLegalDocuments = useCallback(
    () => services.anonymousApi.getActiveLegalDocuments(),
    [services],
  );

  const runSecurityRequest = useCallback(
    async <T,>(
      request: () => Promise<T>,
      refreshStatus = true,
    ): Promise<T> => {
      setError(null);
      setIsBusy(true);
      try {
        const result = await request();
        if (refreshStatus) {
          const status =
            state.kind === "security_setup" &&
            state.source === "member_onboarding"
              ? await services.memberPreapprovalSecurityApi
                  .getMemberPreapprovalSecuritySetupStatus()
              : await services.securityApi.getSecuritySetupStatus(audience);
          setState({
            kind: "security_setup",
            source:
              state.kind === "security_setup" &&
              state.source === "member_onboarding"
                ? "member_onboarding"
                : "app",
            status,
          });
        }
        return result;
      } catch (requestError) {
        setError(errorMessage(requestError));
        throw requestError;
      } finally {
        setIsBusy(false);
      }
    },
    [audience, services, state],
  );

  const getClientHomeDashboard = useCallback(async () => {
    if (audience !== "client" || state.kind !== "client") {
      throw new Error("An active Client membership is required.");
    }
    setError(null);
    try {
      return await services.appApi.getClientHomeDashboard();
    } catch (requestError) {
      setError(errorMessage(requestError));
      throw requestError;
    }
  }, [audience, services, state]);

  const runClientRequest = useCallback(
    async <T,>(request: () => Promise<T>): Promise<T> => {
      if (audience !== "client" || state.kind !== "client") {
        throw new Error("An active Client membership is required.");
      }
      setError(null);
      try {
        return await request();
      } catch (requestError) {
        setError(errorMessage(requestError));
        throw requestError;
      }
    },
    [audience, state],
  );

  const createClientActionChallenge = useCallback(
    (payload: ClientActionChallengeCreateSchema) =>
      runClientRequest(() =>
        services.appApi.createClientActionChallenge(payload),
      ),
    [runClientRequest, services],
  );

  const verifyClientActionChallenge = useCallback(
    (challengeId: string, payload: ClientActionChallengeVerifySchema) =>
      runClientRequest(() =>
        services.appApi.verifyClientActionChallenge(challengeId, payload),
      ),
    [runClientRequest, services],
  );

  const cancelClientActionChallenge = useCallback(
    (challengeId: string) =>
      runClientRequest(() =>
        services.appApi.cancelClientActionChallenge(challengeId),
      ),
    [runClientRequest, services],
  );

  const createDarajaWalletTopUp = useCallback(
    (payload: DarajaWalletTopUpCreateSchema, idempotencyKey: string) =>
      runClientRequest(() =>
        services.appApi.createDarajaWalletTopUp(payload, { idempotencyKey }),
      ),
    [runClientRequest, services],
  );

  const getPendingDarajaWalletTopUp = useCallback(
    () =>
      runClientRequest(() =>
        services.appApi.getPendingDarajaWalletTopUp(),
      ),
    [runClientRequest, services],
  );

  const getDarajaWalletTopUpStatus = useCallback(
    (intentId: string) =>
      runClientRequest(() =>
        services.appApi.getDarajaWalletTopUpStatus(intentId),
      ),
    [runClientRequest, services],
  );

  const getAdminHomeDashboard = useCallback(async () => {
    if (audience !== "admin" || state.kind !== "admin") {
      throw new Error("An authorized Admin workspace is required.");
    }
    if (
      !state.workspace.assignments.some(
        (assignment) =>
          assignment.assignment_id === state.selectedAssignmentId,
      )
    ) {
      throw new Error("Select an authorized workspace to view its dashboard.");
    }
    setError(null);
    try {
      return await services.appApi.getAdminHomeDashboard();
    } catch (requestError) {
      setError(errorMessage(requestError));
      throw requestError;
    }
  }, [audience, services, state]);

  useEffect(() => {
    if (hasRestoredRef.current) return;
    hasRestoredRef.current = true;
    void refresh();
  }, [refresh]);

  const value = useMemo<MobileSessionContextValue>(
    () => ({
      async acceptInvitation(payload) {
        setError(null);
        setIsBusy(true);
        try {
          const response =
            await services.anonymousApi.acceptMemberInvitation(payload);
          await services.appTokenManager.clear();
          await services.savePendingOnboardingToken(response.temp_token);
          setState({
            audience: "onboarding",
            flow: {
              message: response.message,
              tempToken: response.temp_token,
            },
            kind: "challenge",
          });
        } catch (requestError) {
          setError(errorMessage(requestError));
        } finally {
          setIsBusy(false);
        }
      },
      async acceptStaffInvitation(payload) {
        if (audience !== "admin") {
          throw new Error("Staff invitations must be accepted in the Admin app.");
        }
        setError(null);
        setIsBusy(true);
        try {
          const response =
            await services.anonymousApi.acceptStaffInvitation(payload);
          await services.appTokenManager.clear();
          await services.adminOnboardingTokenManager.clear();
          await services.savePendingOnboardingToken(response.temp_token);
          setState({
            audience: "onboarding",
            flow: {
              message: response.message,
              tempToken: response.temp_token,
            },
            kind: "challenge",
          });
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      async acceptInvitationWithCode(payload) {
        setError(null);
        setIsBusy(true);
        try {
          const response =
            audience === "admin"
              ? await services.anonymousApi.acceptStaffInvitationWithCode(payload)
              : await services.anonymousApi.acceptMemberInvitationWithCode(payload);
          await services.appTokenManager.clear();
          if (audience === "admin") {
            await services.adminOnboardingTokenManager.clear();
          } else {
            await services.onboardingTokenManager.clear();
          }
          await services.savePendingOnboardingToken(response.temp_token);
          setState({
            audience: "onboarding",
            flow: {
              message: response.message,
              tempToken: response.temp_token,
            },
            kind: "challenge",
          });
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      async redeemInvitationCode(email, code) {
        setError(null);
        setIsBusy(true);
        try {
          const payload = { code: code.trim(), email: email.trim() };
          const response =
            audience === "admin"
              ? await services.anonymousApi.redeemStaffInvitationCode(payload)
              : await services.anonymousApi.redeemMemberInvitationCode(payload);
          if (response.state === "verification_required") {
            if (!response.temp_token) {
              throw new Error("The invitation resume session was not created.");
            }
            await services.appTokenManager.clear();
            if (audience === "admin") {
              await services.adminOnboardingTokenManager.clear();
            } else {
              await services.onboardingTokenManager.clear();
            }
            await services.savePendingOnboardingToken(response.temp_token);
            setState({
              audience: "onboarding",
              flow: {
                message: response.message,
                tempToken: response.temp_token,
              },
              kind: "challenge",
            });
          }
          return response.state;
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      async approveMembershipCandidate(
        profileId,
        invitationCorrelationId,
        targetGroupId,
        referrerProfileId,
      ) {
        if (audience !== "admin" || state.kind !== "admin") {
          throw new Error("An authorized Admin workspace is required.");
        }
        const selectedWorkspace = state.workspace.assignments.find(
          (assignment) =>
            assignment.assignment_id === state.selectedAssignmentId,
        );
        if (
          !selectedWorkspace ||
          selectedWorkspace.scope_type !== "cbo" ||
          selectedWorkspace.role !== "cbo_admin"
        ) {
          throw new Error("Select an authorized CBO workspace to approve members.");
        }
        const payload: CboMembershipApprovalCreateSchema = {
          invitation_correlation_id: invitationCorrelationId,
          profile_id: profileId,
          referrer_profile_id: referrerProfileId ?? undefined,
          target_group_id: targetGroupId,
        };
        const savedKey = await services.getApprovalIdempotencyKey(
          selectedWorkspace.scope_id,
          payload,
        );
        const idempotencyKey = savedKey ?? createMobileIdempotencyKey();
        if (!savedKey) {
          await services.saveApprovalIdempotencyKey(
            selectedWorkspace.scope_id,
            payload,
            idempotencyKey,
          );
        }
        await services.appApi.approveAdminMobileCboMembership(
          selectedWorkspace.scope_id,
          payload,
          idempotencyKey,
        );
        await services.clearApprovalIdempotencyKey(
          selectedWorkspace.scope_id,
          payload,
        );
      },
      async createMemberInvitation(invitationDetails) {
        if (audience !== "admin" || state.kind !== "admin") {
          throw new Error("An authorized Admin workspace is required.");
        }
        const selectedWorkspace = state.workspace.assignments.find(
          (assignment) =>
            assignment.assignment_id === state.selectedAssignmentId,
        );
        if (!canInviteMemberFromWorkspace(selectedWorkspace)) {
          throw new Error(
            "Select an authorized CBO Admin or Group Leader workspace to invite Members.",
          );
        }
        const normalizedEmail = invitationDetails.email.trim();
        if (!normalizedEmail) {
          throw new Error("A Member email address is required.");
        }
        const payload: OnboardingInvitationCreateSchema = {
          ...invitationDetails,
          email: normalizedEmail,
          scope_id: selectedWorkspace.scope_id,
          scope_type: selectedWorkspace.scope_type,
          target_role: "member",
        };
        setError(null);
        setIsBusy(true);
        try {
          return await services.appApi.createOnboardingInvitation(payload);
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      async previewMemberInvitations(csvText) {
        if (audience !== "admin" || state.kind !== "admin") {
          throw new Error("An authorized Admin workspace is required.");
        }
        const selectedWorkspace = state.workspace.assignments.find(
          (assignment) =>
            assignment.assignment_id === state.selectedAssignmentId,
        );
        if (!canInviteMemberFromWorkspace(selectedWorkspace)) {
          throw new Error(
            "Select an authorized CBO Admin or Group Leader workspace to invite Members.",
          );
        }
        const payload: BulkOnboardingInvitationRequestSchema = {
          csv_text: csvText,
          scope_id: selectedWorkspace.scope_id,
          scope_type: selectedWorkspace.scope_type,
          target_role: "member",
        };
        setError(null);
        setIsBusy(true);
        try {
          return await services.appApi.previewBulkOnboardingInvitations(payload);
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      async createBulkMemberInvitations(csvText, idempotencyKey) {
        if (audience !== "admin" || state.kind !== "admin") {
          throw new Error("An authorized Admin workspace is required.");
        }
        const selectedWorkspace = state.workspace.assignments.find(
          (assignment) =>
            assignment.assignment_id === state.selectedAssignmentId,
        );
        if (!canInviteMemberFromWorkspace(selectedWorkspace)) {
          throw new Error(
            "Select an authorized CBO Admin or Group Leader workspace to invite Members.",
          );
        }
        const payload: BulkOnboardingInvitationRequestSchema = {
          csv_text: csvText,
          scope_id: selectedWorkspace.scope_id,
          scope_type: selectedWorkspace.scope_type,
          target_role: "member",
        };
        setError(null);
        setIsBusy(true);
        try {
          return await services.appApi.createBulkOnboardingInvitations(
            payload,
            idempotencyKey,
          );
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      async completeOnboarding(legalConsents, idempotencyKey) {
        if (state.kind === "staff_onboarding") {
          setError(null);
          setIsBusy(true);
          try {
            const result =
              await services.adminOnboardingApi.completeStaffInvitationOnboarding(
                legalConsents,
                idempotencyKey,
              );
            if (result.kind !== "authenticated") {
              throw new Error("Staff onboarding did not return an Admin session.");
            }
            await services.adminOnboardingTokenManager.clear();
            await services.clearPendingOnboardingToken();
            await services.appTokenManager.setTokens(result.tokens);
            await refresh(true);
          } catch (requestError) {
            setError(errorMessage(requestError));
            throw requestError;
          } finally {
            setIsBusy(false);
          }
          return;
        }
        if (state.kind !== "onboarding") {
          throw new Error("An active onboarding session is required.");
        }
        setError(null);
        setIsBusy(true);
        try {
          const result = await services.onboardingApi.completeMemberOnboarding(
            legalConsents,
            idempotencyKey,
          );
          if (result.kind !== "authenticated") {
            throw new Error("Member onboarding did not return a Client session.");
          }
          await services.onboardingTokenManager.clear();
          await services.clearPendingOnboardingToken();
          await services.appTokenManager.setTokens(result.tokens);
          await refresh(true);
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      error,
      getActiveLegalDocuments: loadActiveLegalDocuments,
      getAdminHomeDashboard,
      getClientHomeDashboard,
      createClientActionChallenge,
      verifyClientActionChallenge,
      cancelClientActionChallenge,
      createDarajaWalletTopUp,
      getPendingDarajaWalletTopUp,
      getDarajaWalletTopUpStatus,
      getAccountDeletionStatus() {
        return services.securityApi.getAccountDeletionStatus();
      },
      requestAccountDeletion(stepUpToken, idempotencyKey) {
        return runSecurityRequest(
          () =>
            services.securityApi.requestAccountDeletion(
              stepUpToken,
              idempotencyKey,
            ),
          false,
        );
      },
      async cancelAccountDeletion(token) {
        setError(null);
        try {
          return await services.anonymousApi.cancelAccountDeletion(token);
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        }
      },
      async completeSecurityOnboarding() {
        const preapproval =
          state.kind === "security_setup" &&
          state.source === "member_onboarding";
        await runSecurityRequest(async () => {
          if (preapproval) {
            await services.memberPreapprovalSecurityApi
              .completeMemberPreapprovalSecurityOnboarding({
                acknowledged_recovery_codes: true,
              });
          } else {
            await services.securityApi.completeSecurityOnboarding(audience, {
              acknowledged_recovery_codes: true,
            });
          }
          await refresh(true);
        }, false);
      },
      generateRecoveryCodes: () =>
        runSecurityRequest(() =>
          state.kind === "security_setup" &&
          state.source === "member_onboarding"
            ? services.memberPreapprovalSecurityApi
                .generateMemberPreapprovalRecoveryCodes()
            : services.securityApi.generateRecoveryCodes(audience),
        ),
      isBusy,
      async loadMembershipCandidates(query, page = 1) {
        if (audience !== "admin" || state.kind !== "admin") {
          throw new Error("An authorized Admin workspace is required.");
        }
        const selectedWorkspace = state.workspace.assignments.find(
          (assignment) =>
            assignment.assignment_id === state.selectedAssignmentId,
        );
        if (
          !selectedWorkspace ||
          selectedWorkspace.scope_type !== "cbo" ||
          selectedWorkspace.role !== "cbo_admin"
        ) {
          throw new Error("Select an authorized CBO workspace to view candidates.");
        }
        return services.appApi.getAdminMobileMembershipCandidates(
          selectedWorkspace.scope_id,
          { page, pageSize: 20, query },
        );
      },
      async login(email, password) {
        setError(null);
        setIsBusy(true);
        try {
          const result = await services.anonymousApi.loginForAudience(
            audience,
            {
              additional_data: {},
              email: email.trim(),
              password,
              user_agent: `UnduguVero${audience === "client" ? "Client" : "Admin"}/${process.env.EXPO_PUBLIC_APP_VERSION ?? "0.1.0"}`,
            },
          );
          if (result.kind === "authenticated") {
            if (audience === "client") {
              await services.onboardingTokenManager.clear();
              await services.clearPendingOnboardingToken();
            } else {
              await services.adminOnboardingTokenManager.clear();
              await services.clearPendingOnboardingToken();
            }
            await services.appTokenManager.setTokens(result.tokens);
            setBiometricUnlocked(true);
            await refresh(true);
          } else {
            setState({ audience, flow: result, kind: "challenge" });
          }
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      async requestPasswordReset(payload) {
        setError(null);
        setIsBusy(true);
        try {
          return await services.anonymousApi.forgotPassword({
            email: payload.email.trim(),
          });
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      async resetPassword(payload) {
        setError(null);
        setIsBusy(true);
        try {
          return await services.anonymousApi.resetPassword(payload);
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      verifyStepUp(payload) {
        return runSecurityRequest(
          () => services.securityApi.verifyStepUp(audience, payload),
          false,
        );
      },
      changePersonalWalletPin(payload, stepUpToken) {
        return runSecurityRequest(
          () =>
            services.securityApi.changePersonalWalletPin(
              audience,
              payload,
              stepUpToken,
            ),
          false,
        );
      },
      requestWalletPinReset(payload) {
        return runSecurityRequest(
          () => services.securityApi.requestWalletPinReset(audience, payload),
          false,
        );
      },
      confirmWalletPinReset(payload) {
        return runSecurityRequest(
          () => services.securityApi.confirmWalletPinReset(audience, payload),
          false,
        );
      },
      registerTrustedPushDevice(payload) {
        return runSecurityRequest(
          () => services.securityApi.registerTrustedPushDevice(audience, payload),
          false,
        );
      },
      createNumberMatchingChallenge(payload) {
        return runSecurityRequest(
          () => services.securityApi.createNumberMatchingChallenge(audience, payload),
          false,
        );
      },
      approveNumberMatchingChallenge(payload) {
        return runSecurityRequest(
          () =>
            services.securityApi.approveNumberMatchingChallenge(
              audience,
              payload,
            ),
          false,
        );
      },
      getNumberMatchingChallengeStatus(challengeId) {
        return runSecurityRequest(
          () =>
            services.securityApi.getNumberMatchingChallengeStatus(
              audience,
              challengeId,
            ),
          false,
        );
      },
      grantStepUpAfterPush(payload) {
        return runSecurityRequest(
          () => services.securityApi.grantStepUpAfterPush(audience, payload),
          false,
        );
      },
      async logout() {
        setError(null);
        const isStaffOnboarding =
          state.kind === "staff_onboarding" ||
          (state.kind === "challenge" &&
            state.audience === "onboarding" &&
            audience === "admin");
        const isMemberOnboarding =
          state.kind === "onboarding" ||
          (state.kind === "security_setup" &&
            state.source === "member_onboarding") ||
          (state.kind === "challenge" &&
            state.audience === "onboarding" &&
            audience === "client");
        const tokenManager = isStaffOnboarding
          ? services.adminOnboardingTokenManager
          : isMemberOnboarding
            ? services.onboardingTokenManager
            : services.appTokenManager;
        const tokens = await tokenManager.getTokens();
        try {
          if (tokens) {
            if (isStaffOnboarding) {
              await services.adminOnboardingApi.logoutAdminOnboarding({
                all_sessions: false,
                refresh: tokens.refreshToken,
              });
            } else if (isMemberOnboarding) {
              await services.onboardingApi.logoutMemberOnboarding({
                all_sessions: false,
                refresh: tokens.refreshToken,
              });
            } else {
              await services.appApi.logoutForAudience(audience, {
                all_sessions: false,
                refresh: tokens.refreshToken,
              });
            }
          }
        } catch (requestError) {
          setError(errorMessage(requestError));
        } finally {
          await tokenManager.clear();
          if (audience === "admin") {
            await services.adminOnboardingTokenManager.clear();
            await services.clearPendingOnboardingToken();
          } else {
            await services.onboardingTokenManager.clear();
            await services.clearPendingOnboardingToken();
          }
          setBiometricUnlocked(false);
          setState({ kind: "signed_out" });
        }
      },
      refresh,
      saveMfaPreferences: async (payload) => {
        await runSecurityRequest(() =>
          state.kind === "security_setup" &&
          state.source === "member_onboarding"
            ? services.memberPreapprovalSecurityApi
                .saveMemberPreapprovalMfaPreferences(payload)
            : services.securityApi.saveMfaPreferences(audience, payload),
        );
        if (payload.local_biometrics_enabled) {
          setBiometricUnlocked(true);
        }
      },
      async unlockLocalSession() {
        setError(null);
        setIsBusy(true);
        try {
          if (!(await services.hasLocalBiometricBinding())) {
            throw new Error(
              "Biometric app re-entry is not available on this device. Sign in again.",
            );
          }
          setBiometricUnlocked(true);
          await refresh(true);
        } catch (requestError) {
          setError(errorMessage(requestError));
        } finally {
          setIsBusy(false);
        }
      },
      async resendOnboardingVerification() {
        if (
          state.kind !== "challenge" ||
          state.audience !== "onboarding"
        ) {
          throw new Error("There is no active invitation email verification.");
        }
        setError(null);
        setIsBusy(true);
        try {
          const payload = { temp_token: state.flow.tempToken };
          const response =
            audience === "admin"
              ? await services.anonymousApi.resendStaffInvitationVerification(payload)
              : await services.anonymousApi.resendMemberInvitationVerification(payload);
          return response.message;
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      async selectWorkspace(assignmentId, password, totpCode) {
        if (audience !== "admin" || state.kind !== "admin") {
          throw new Error("An authorized Admin workspace is required.");
        }
        const exists = state.workspace.assignments.some(
          (assignment) => assignment.assignment_id === assignmentId,
        );
        if (!exists) {
          throw new Error("That workspace is no longer assigned to your account.");
        }
        setError(null);
        setIsBusy(true);
        try {
          const { step_up_token: stepUpToken } =
            await services.securityApi.verifyStepUp("admin", {
              password,
              scope: `admin.workspace.switch:${assignmentId}`,
              totp_code: totpCode,
            });
          const workspace = await services.appApi.selectAdminWorkspace(
            assignmentId,
            stepUpToken,
          );
          setState({
            kind: "admin",
            selectedAssignmentId:
              workspace.selected_assignment_id ?? null,
            workspace,
          });
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      setPersonalWalletPin: async (payload) => {
        await runSecurityRequest(() =>
          state.kind === "security_setup" &&
          state.source === "member_onboarding"
            ? services.memberPreapprovalSecurityApi
                .setMemberPreapprovalWalletPin(payload)
            : services.securityApi.setPersonalWalletPin(audience, payload),
        );
      },
      setupMfaFactor: (payload) =>
        runSecurityRequest(() =>
          state.kind === "security_setup" &&
          state.source === "member_onboarding"
            ? services.memberPreapprovalSecurityApi
                .setupMemberPreapprovalMfaFactor(payload)
            : services.securityApi.setupMfaFactor(audience, payload),
        ),
      state,
      async updateOnboardingProfile(payload) {
        if (state.kind === "staff_onboarding") {
          setError(null);
          setIsBusy(true);
          try {
            await services.adminOnboardingApi.updateStaffOnboardingProfile(payload);
            const status =
              await services.adminOnboardingApi.getStaffOnboardingStatus();
            setState({ kind: "staff_onboarding", status });
          } catch (requestError) {
            setError(errorMessage(requestError));
            throw requestError;
          } finally {
            setIsBusy(false);
          }
          return;
        }
        if (state.kind !== "onboarding") {
          throw new Error("An active onboarding session is required.");
        }
        setError(null);
        setIsBusy(true);
        try {
          await services.onboardingApi.updateMemberOnboardingProfile(payload);
          const status =
            await services.onboardingApi.getMemberOnboardingStatus();
          setState({ kind: "onboarding", status });
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      async uploadOnboardingAsset(kind, file, filename, idempotencyKey) {
        if (state.kind === "staff_onboarding") {
          setError(null);
          setIsBusy(true);
          try {
            await services.adminOnboardingApi.uploadStaffOnboardingAsset(
              kind,
              file,
              filename,
              idempotencyKey,
            );
            const status =
              await services.adminOnboardingApi.getStaffOnboardingStatus();
            setState({ kind: "staff_onboarding", status });
          } catch (requestError) {
            setError(errorMessage(requestError));
            throw requestError;
          } finally {
            setIsBusy(false);
          }
          return;
        }
        if (state.kind !== "onboarding") {
          throw new Error("An active onboarding session is required.");
        }
        setError(null);
        setIsBusy(true);
        try {
          await services.onboardingApi.uploadMemberOnboardingAsset(
            kind,
            file,
            filename,
            idempotencyKey,
          );
          const status =
            await services.onboardingApi.getMemberOnboardingStatus();
          setState({ kind: "onboarding", status });
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      async verify(code) {
        if (state.kind !== "challenge") {
          throw new Error("There is no active verification challenge.");
        }
        setError(null);
        setIsBusy(true);
        try {
          if (state.audience === "onboarding") {
            const onboarding =
              audience === "admin"
                ? await services.anonymousApi.verifyStaffInvitation({
                    code: code.trim(),
                    temp_token: state.flow.tempToken,
                  })
                : await services.anonymousApi.verifyMemberInvitation({
                    code: code.trim(),
                    temp_token: state.flow.tempToken,
                  });
            await services.appTokenManager.clear();
            const onboardingTokenManager =
              audience === "admin"
                ? services.adminOnboardingTokenManager
                : services.onboardingTokenManager;
            await onboardingTokenManager.setTokens(onboarding.tokens);
            await services.clearPendingOnboardingToken();
            await refresh();
            return;
          }

          const result =
            state.flow.kind === "two_factor_required"
              ? await services.anonymousApi.verifyLogin2FAForAudience(
                  audience,
                  { code: code.trim(), temp_token: state.flow.tempToken },
                )
              : await services.anonymousApi.verifyDeviceForAudience(
                  audience,
                  {
                    code: code.trim(),
                    verification_token: state.flow.verificationToken,
                  },
                );
          if (result.kind !== "authenticated") {
            throw new Error("The verification response did not authenticate this session.");
          }
          if (audience === "client") {
            await services.onboardingTokenManager.clear();
            await services.clearPendingOnboardingToken();
          }
          await services.appTokenManager.setTokens(result.tokens);
          setBiometricUnlocked(true);
          await refresh(true);
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
    }),
    [
      audience,
      error,
      getAdminHomeDashboard,
      getClientHomeDashboard,
      createClientActionChallenge,
      verifyClientActionChallenge,
      cancelClientActionChallenge,
      createDarajaWalletTopUp,
      getPendingDarajaWalletTopUp,
      getDarajaWalletTopUpStatus,
      isBusy,
      loadActiveLegalDocuments,
      refresh,
      runSecurityRequest,
      services,
      state,
    ],
  );

  return (
    <MobileSessionContext.Provider value={value}>
      {children}
    </MobileSessionContext.Provider>
  );
}

export function useMobileSession() {
  const value = useContext(MobileSessionContext);
  if (!value) {
    throw new Error("useMobileSession must be used inside MobileSessionProvider.");
  }
  return value;
}
