import { ApiError } from "@undugu/api";
import type {
  AdminMobileMembershipCandidatePageSchema,
  AdminWorkspaceContextSchema,
  CboMembershipApprovalCreateSchema,
  ClientMemberSelfSchema,
  ClientOnboardingStatusSchema,
  OnboardingInvitationRegistrationSchema,
  OnboardingProfileUpdateSchema,
} from "@undugu/contracts";
import type { AuthFlowResult, AppAuthAudience } from "@undugu/api";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  createMobileApiServices,
  type MobileApiServices,
} from "./services";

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
  | { kind: "client"; member: ClientMemberSelfSchema }
  | {
      kind: "admin";
      selectedAssignmentId: string | null;
      workspace: AdminWorkspaceContextSchema;
    };

interface MobileSessionContextValue {
  acceptInvitation: (
    payload: OnboardingInvitationRegistrationSchema,
  ) => Promise<void>;
  approveMembershipCandidate: (
    profileId: string,
    invitationCorrelationId: string,
    targetGroupId?: string,
    referrerProfileId?: string | null,
  ) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  error: string | null;
  isBusy: boolean;
  loadMembershipCandidates: (
    query?: string,
    page?: number,
  ) => Promise<AdminMobileMembershipCandidatePageSchema>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  resendOnboardingVerification: () => Promise<string>;
  selectWorkspace: (assignmentId: string) => Promise<void>;
  state: MobileSessionState;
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
      }

      setState({ kind: "signed_out" });
    } catch (sessionError) {
      setState({ kind: "signed_out" });
      setError(errorMessage(sessionError));
    } finally {
      setIsBusy(false);
    }
  }, [audience, services]);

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
      async completeOnboarding() {
        if (state.kind !== "onboarding") {
          throw new Error("An active onboarding session is required.");
        }
        setError(null);
        setIsBusy(true);
        try {
          const status = await services.onboardingApi.completeMemberOnboarding();
          setState({ kind: "onboarding", status });
        } catch (requestError) {
          setError(errorMessage(requestError));
          throw requestError;
        } finally {
          setIsBusy(false);
        }
      },
      error,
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
        const tokenManager =
          state.kind === "onboarding"
            || (state.kind === "challenge" &&
              state.audience === "onboarding")
            ? services.onboardingTokenManager
            : services.appTokenManager;
        const tokens = await tokenManager.getTokens();
        try {
          if (tokens) {
            if (state.kind === "onboarding") {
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
          if (audience === "client") {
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
          throw new Error("There is no active Member email verification.");
        }
        setError(null);
        setIsBusy(true);
        try {
          const response =
            await services.anonymousApi.resendMemberInvitationVerification({
              temp_token: state.flow.tempToken,
            });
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
      async verify(code) {
        if (state.kind !== "challenge") {
          throw new Error("There is no active verification challenge.");
        }
        setError(null);
        setIsBusy(true);
        try {
          if (state.audience === "onboarding") {
            const onboarding = await services.anonymousApi.verifyMemberInvitation({
              code: code.trim(),
              temp_token: state.flow.tempToken,
            });
            await services.appTokenManager.clear();
            await services.onboardingTokenManager.setTokens(onboarding.tokens);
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
    [audience, error, isBusy, refresh, services, state],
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

export function createMobileIdempotencyKey(): string {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) {
    throw new Error("Secure random generation is unavailable on this device.");
  }

  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return [
    hex.slice(0, 4).join(""),
    hex.slice(4, 6).join(""),
    hex.slice(6, 8).join(""),
    hex.slice(8, 10).join(""),
    hex.slice(10, 16).join(""),
  ].join("-");
}
