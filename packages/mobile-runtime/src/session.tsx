import { ApiError } from "@undugu/api";
import type {
  ActiveLegalDocumentsSchema,
  AdminMobileMembershipCandidatePageSchema,
  AdminWorkspaceContextSchema,
  CboMembershipApprovalCreateSchema,
  ClientMemberSelfSchema,
  ClientOnboardingStatusSchema,
  OnboardingInvitationCodeRegistrationSchema,
  OnboardingInvitationCreateSchema,
  OnboardingInvitationSchema,
  OnboardingInvitationRegistrationSchema,
  OnboardingAssetUploadSchema,
  OnboardingProfileUpdateSchema,
  LegalConsentAcceptanceSchema,
  StaffOnboardingStatusSchema,
} from "@undugu/contracts";
import type { AuthFlowResult, AppAuthAudience } from "@undugu/api";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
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
    email: string,
  ) => Promise<OnboardingInvitationSchema>;
  completeOnboarding: (
    legalConsents: LegalConsentAcceptanceSchema[],
    idempotencyKey: string,
  ) => Promise<void>;
  error: string | null;
  getActiveLegalDocuments: () => Promise<ActiveLegalDocumentsSchema>;
  isBusy: boolean;
  loadMembershipCandidates: (
    query?: string,
    page?: number,
  ) => Promise<AdminMobileMembershipCandidatePageSchema>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  redeemInvitationCode: (
    email: string,
    code: string,
  ) => Promise<"registration_required" | "verification_required">;
  resendOnboardingVerification: () => Promise<string>;
  selectWorkspace: (assignmentId: string) => Promise<void>;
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

  const refresh = useCallback(async () => {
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
            if (audience === "client") {
              const member = await services.appApi.getClientMemberSelf();
              setState({ kind: "client", member });
            } else {
              const workspace =
                await services.appApi.getAdminWorkspaceContext();
              const savedAssignment =
                await services.readSelectedWorkspace();
              const selectedAssignmentId = workspace.assignments.some(
                (assignment) =>
                  assignment.assignment_id === savedAssignment,
              )
                ? savedAssignment
                : workspace.selected_assignment_id ?? null;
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
  }, [audience, services]);

  const loadActiveLegalDocuments = useCallback(
    () => services.anonymousApi.getActiveLegalDocuments(),
    [services],
  );

  useEffect(() => {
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
          throw requestError;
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
      async createMemberInvitation(email) {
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
        const normalizedEmail = email.trim();
        if (!normalizedEmail) {
          throw new Error("A Member email address is required.");
        }
        const payload: OnboardingInvitationCreateSchema = {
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
            await refresh();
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
          const status = await services.onboardingApi.completeMemberOnboarding(
            legalConsents,
            idempotencyKey,
          );
          setState({ kind: "onboarding", status });
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      error,
      getActiveLegalDocuments: loadActiveLegalDocuments,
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
              user_agent: `Undugu${audience === "client" ? "Client" : "Admin"}/${process.env.EXPO_PUBLIC_APP_VERSION ?? "0.1.0"}`,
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
            await refresh();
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
      async logout() {
        setError(null);
        const isStaffOnboarding =
          state.kind === "staff_onboarding" ||
          (state.kind === "challenge" &&
            state.audience === "onboarding" &&
            audience === "admin");
        const isMemberOnboarding =
          state.kind === "onboarding" ||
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
          setState({ kind: "signed_out" });
        }
      },
      refresh,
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
      async selectWorkspace(assignmentId) {
        if (audience !== "admin" || state.kind !== "admin") {
          throw new Error("An authorized Admin workspace is required.");
        }
        const exists = state.workspace.assignments.some(
          (assignment) => assignment.assignment_id === assignmentId,
        );
        if (!exists) {
          throw new Error("That workspace is no longer assigned to your account.");
        }
        await services.writeSelectedWorkspace(assignmentId);
        setState({ ...state, selectedAssignmentId: assignmentId });
      },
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
          await refresh();
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
    }),
    [audience, error, isBusy, loadActiveLegalDocuments, refresh, services, state],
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
