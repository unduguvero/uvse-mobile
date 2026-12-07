import { ApiError, type PrivateImage, type PrivateKycDocument } from "@undugu/api";
import type {
  AdditionalAdminAssignmentRequest,
  ContinuationResponse,
  OnboardingStateResponse,
  OpenApiOperations,
  ProfileWriteRequest,
  KycDocumentType,
  BusinessSessionView,
  AuthenticatedSessionResponse,
  CompletionRecoveryView,
  CreateInvitationRequest,
  AdminCommunityResponse,
  FinanceOverviewResponse,
  ClientCommunityResponse,
  ClientInvitationListResponse,
  ClientInvitationResponse,
  AdminStaffResponse,
  AdminStaffStateView,
  AdminPeopleResponse,
  AdminMembershipStateView,
  AdminExecutiveStateView,
  ExecutiveOffice,
  AdminApprovalsResponse,
  OrganizationUpdateRequest,
  OrganizationArchiveRequest,
  OrganizationKind,
} from "@undugu/contracts";
import {
  businessPair,
  safeBusinessSessionView,
  type MobileAudience,
  type StoredMobileSession,
} from "@undugu/auth";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { MobileSessionLock } from "./session-lock";
import { createMobileServices, type MobileApiServices } from "./services";
import { createMobileIdempotencyKey } from "./idempotency";
export type MobileSessionState =
  | { kind: "restoring" }
  | { kind: "signed_out" }
  | { kind: "resume_required"; audience: MobileAudience }
  | {
      kind: "business";
      audience: MobileAudience;
      session: BusinessSessionView | null;
    }
  | { kind: "completion_recovery"; audience: MobileAudience }
  | {
      kind: "continuation";
      audience: MobileAudience;
      status: OnboardingStateResponse | null;
    };
type Registration =
  OpenApiOperations["/api/v1/auth/register"]["post"]["requestBody"];
type Resume =
  OpenApiOperations["/api/v1/auth/onboarding/resume"]["post"]["requestBody"];
type Consent =
  OpenApiOperations["/api/v1/onboarding/{audience}/consent"]["post"]["requestBody"];
function validateState(
  status: OnboardingStateResponse,
  audience: MobileAudience,
) {
  if (status.audience !== audience || status.purpose !== "onboarding")
    throw new Error("The API returned an invalid onboarding state.");
  return status;
}
function useSessionValue(
  audience: MobileAudience,
  services: MobileApiServices,
) {
  const [state, setState] = useState<MobileSessionState>({ kind: "restoring" });
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const credentials = useRef<StoredMobileSession | null>(null);
  const completionIntent = useRef<StoredMobileSession | null>(null);
  const [completionPending, setCompletionPending] = useState(false);
  const responseOrder = useRef(0);
  const materialOrder = useRef(0);
  const latestSnapshot = useRef({ version: 0, order: 0 });
  const mounted = useRef(false);
  const isCurrent = (epoch: number) =>
    mounted.current && generation.current === epoch;
  function invalidate() {
    generation.current += 1;
    responseOrder.current = 0;
    materialOrder.current = 0;
    latestSnapshot.current = { version: 0, order: 0 };
    return generation.current;
  }
  async function clear() {
    if (!mounted.current) return;
    const epoch = invalidate();
    credentials.current = null;
    completionIntent.current = null;
    setCompletionPending(false);
    setError(null);
    setState({ kind: "signed_out" });
    try {
      await services.sessionManager.clear();
    } catch (failure) {
      if (!isCurrent(epoch)) return;
      setError("The saved setup session could not be removed. Please retry.");
      throw failure;
    }
  }
  async function guarded<T>(
    epoch: number,
    command: () => Promise<T>,
  ): Promise<T | undefined> {
    if (!isCurrent(epoch)) return;
    setError(null);
    try {
      const result = await command();
      return isCurrent(epoch) ? result : undefined;
    } catch (failure) {
      if (!isCurrent(epoch)) return;
      let errorEpoch = epoch;
      let resumeRequired = false;
      if (
        failure instanceof ApiError &&
        failure.status === 401 &&
        completionIntent.current?.confirmation
      ) {
        invalidate();
        setState({ kind: "completion_recovery", audience });
        setError(
          "Your confirmation may have completed. Recover its initial session with your password and a new authenticator code.",
        );
        throw failure;
      }
      if (failure instanceof ApiError && failure.status === 401) {
        resumeRequired = credentials.current?.purpose === "onboarding";
        errorEpoch = invalidate();
        credentials.current = null;
        completionIntent.current = null;
        setState(
          resumeRequired ? { kind: "resume_required", audience } : { kind: "signed_out" },
        );
        try {
          await services.sessionManager.clear();
        } catch (cleanupFailure) {
          if (!isCurrent(errorEpoch)) return;
          setError(
            "The saved setup session could not be removed. Please retry.",
          );
          throw cleanupFailure;
        }
      }
      if (!isCurrent(errorEpoch)) return;
      setError(
        resumeRequired
          ? "Your setup session expired. Resume setup with the password you created."
          : failure instanceof ApiError
            ? failure.message
            : "Unable to connect. Please retry.",
      );
      throw failure;
    }
  }
  function acceptState(
    epoch: number,
    order: number,
    response: OnboardingStateResponse,
  ) {
    if (!isCurrent(epoch)) return;
    const status = validateState(response, audience);
    if (
      credentials.current?.purpose !== "onboarding" ||
      status.user_id !== credentials.current.user_id
    )
      throw new Error("The API returned an invalid setup subject.");
    if (!Number.isSafeInteger(status.state_version) || status.state_version < 1)
      throw new Error("The API returned an invalid onboarding version.");
    const previous = latestSnapshot.current;
    if (
      status.state_version < previous.version ||
      (status.state_version === previous.version && order < previous.order)
    )
      return;
    latestSnapshot.current = { version: status.state_version, order };
    setState({ kind: "continuation", audience, status });
    return status;
  }
  async function readState(epoch: number) {
    const order = ++responseOrder.current;
    const response = await services.api.state(audience);
    return acceptState(epoch, order, response);
  }
  async function authenticate(command: () => Promise<ContinuationResponse>) {
    if (!mounted.current) return;
    const epoch = invalidate();
    credentials.current = null;
    completionIntent.current = null;
    setCompletionPending(false);
    setState({ kind: "signed_out" });
    return guarded(epoch, async () => {
      await services.sessionManager.clear();
      if (!isCurrent(epoch)) return;
      const response = await command();
      if (!isCurrent(epoch)) return;
      const saved = await services.sessionManager.set(response, () =>
        isCurrent(epoch),
      );
      if (!saved || !isCurrent(epoch)) return;
      credentials.current = { ...response, purpose: "onboarding" };
      setState({ kind: "continuation", audience, status: null });
      await readState(epoch);
    });
  }
  function validateBusiness(response: unknown, expectedUser: string) {
    const saved = credentials.current;
    return safeBusinessSessionView(
      response,
      {
        audience,
        user_id: expectedUser,
        ...(saved?.purpose === "business"
          ? { session_id: saved.session_id }
          : {}),
        ...(saved?.purpose === "business" && "selected_context" in saved
          ? { selected_context: saved.selected_context }
          : {}),
      },
      Date.now(),
    );
  }
  async function readBusiness(epoch: number) {
    const saved = await services.sessionManager.get();
    if (!isCurrent(epoch)) return;
    if (!saved || saved.purpose !== "business")
      throw new ApiError(
        "Sign in again.",
        401,
        "authentication_required",
        null,
      );
    const response = await services.api.businessState(audience);
    if (!isCurrent(epoch)) return;
    const session = validateBusiness(response, saved.user_id);
    if (session.session_id !== saved.session_id)
      throw new Error("The API returned a different session.");
    setState({ kind: "business", audience, session });
    return session;
  }
  async function adoptBusiness(
    epoch: number,
    response: unknown,
    expectedUser: string,
  ) {
    if (!isCurrent(epoch)) return;
    const pair = businessPair(
      response,
      { audience, user_id: expectedUser },
      Date.now(),
    );
    const session = validateBusiness(response, expectedUser);
    const adopted = invalidate();
    setState({ kind: "restoring" });
    try {
      const saved = await services.sessionManager.set(pair, () =>
        isCurrent(adopted),
      );
      if (!saved) throw new Error("The session save was superseded.");
      if (!isCurrent(adopted)) return;
      credentials.current = pair;
      completionIntent.current = null;
      setCompletionPending(false);
      setState({ kind: "business", audience, session });
    } catch (failure) {
      if (isCurrent(adopted)) {
        setState({ kind: "completion_recovery", audience });
        setError(
          "The authorized session could not be saved. Recover the initial session or remove this device's setup record.",
        );
      }
      throw failure;
    }
  }
  async function adoptWorkspaceSwitch(
    epoch: number,
    response: AuthenticatedSessionResponse,
    expectedUser: string,
    expectedContext: Parameters<typeof services.authentication.switchWorkspace>[0]["context"],
  ) {
    if (!isCurrent(epoch)) return;
    const pair = businessPair(
      response,
      { audience, user_id: expectedUser },
      Date.now(),
    );
    if (
      pair.selected_context.kind !== expectedContext.kind ||
      pair.selected_context.id !== expectedContext.id
    )
      throw new Error("The API returned a different workspace.");
    const session = safeBusinessSessionView(
      response,
      { audience, user_id: expectedUser },
      Date.now(),
    );
    const adopted = invalidate();
    credentials.current = null;
    setState({ kind: "restoring" });
    try {
      const saved = await services.sessionManager.set(pair, () =>
        isCurrent(adopted),
      );
      if (!saved) throw new Error("The replacement session save was superseded.");
      if (!isCurrent(adopted)) return;
      credentials.current = pair;
      setState({ kind: "business", audience, session });
    } catch (failure) {
      if (isCurrent(adopted)) {
        credentials.current = null;
        try {
          await services.sessionManager.clear();
        } catch {
          // The old server-side session has already been revoked. Memory stays empty.
        }
        if (isCurrent(adopted)) {
          setState({ kind: "signed_out" });
          setError("Workspace changed. Sign in again to continue on this device.");
        }
      }
      throw failure;
    }
  }
  useEffect(() => {
    mounted.current = true;
    const epoch = invalidate();
    let hadSession = false;
    let business = false;
    void (async () => {
      try {
        const saved = await services.sessionManager.get();
        if (!isCurrent(epoch)) return;
        if (!saved) {
          setState({ kind: "signed_out" });
          return;
        }
        credentials.current = saved;
        hadSession = true;
        business = saved.purpose === "business";
        if (saved.purpose === "onboarding" && saved.confirmation) {
          completionIntent.current = saved;
          setCompletionPending(true);
        }
        if (business) await readBusiness(epoch);
        else await readState(epoch);
      } catch (failure) {
        if (!isCurrent(epoch)) return;
        if (
          failure instanceof ApiError &&
          failure.status === 401 &&
          completionIntent.current?.confirmation
        ) {
          invalidate();
          setState({ kind: "completion_recovery", audience });
          setError(
            "Recover your initial authorized session with your password and a new authenticator code.",
          );
          return;
        }
        let errorEpoch = epoch;
        const unauthorized =
          failure instanceof ApiError && failure.status === 401;
        const resumeRequired =
          unauthorized && credentials.current?.purpose === "onboarding";
        if (unauthorized) {
          errorEpoch = invalidate();
          credentials.current = null;
          completionIntent.current = null;
          setState(
            resumeRequired
              ? { kind: "resume_required", audience }
              : { kind: "signed_out" },
          );
          try {
            await services.sessionManager.clear();
          } catch {
            if (isCurrent(errorEpoch))
              setError("The saved session could not be removed. Please retry.");
            return;
          }
        }
        if (!isCurrent(errorEpoch)) return;
        setState(
          resumeRequired
            ? { kind: "resume_required", audience }
            : unauthorized || !hadSession
              ? { kind: "signed_out" }
            : business
              ? { kind: "business", audience, session: null }
              : { kind: "continuation", audience, status: null },
        );
        setError(
          resumeRequired
            ? "Your setup session expired. Resume setup with the password you created."
            : "Your session could not be restored. Retry when connected.",
        );
      }
    })();
    return () => {
      mounted.current = false;
      invalidate();
    };
  }, [audience, services]);
  async function applyResponse(
    epoch: number,
    response: Promise<OnboardingStateResponse>,
  ) {
    const order = ++responseOrder.current;
    const result = await response;
    acceptState(epoch, order, result);
  }
  async function material<T>(command: () => Promise<T>) {
    const epoch = generation.current;
    const ticket = ++materialOrder.current;
    return guarded(epoch, async () => {
      const result = await command();
      if (!isCurrent(epoch) || materialOrder.current !== ticket) return;
      return result;
    });
  }
  return {
    audience,
    state,
    completionPending,
    error,
    services,
    register: (body: Registration, key: string) =>
      authenticate(() => services.api.register(body, key)),
    resume: (body: Resume) => authenticate(() => services.api.resume(body)),
    refresh: () => {
      const epoch = generation.current;
      return guarded<OnboardingStateResponse | BusinessSessionView | undefined>(
        epoch,
        () =>
          state.kind === "business" ? readBusiness(epoch) : readState(epoch),
      );
    },
    acceptConsent: (body: Consent) => {
      const epoch = generation.current;
      return guarded(epoch, () =>
        applyResponse(epoch, services.api.consent(audience, body)),
      );
    },
    sendVerification: () => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        const challenge = await services.api.sendVerification(audience);
        if (!isCurrent(epoch)) return;
        await readState(epoch);
        return challenge;
      });
    },
    confirmVerification: (challenge_id: string, code: string) => {
      const epoch = generation.current;
      return guarded(epoch, () =>
        applyResponse(
          epoch,
          services.api.confirmVerification(audience, { challenge_id, code }),
        ),
      );
    },
    saveProfile: (body: ProfileWriteRequest) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        await services.api.saveProfile(audience, body);
        if (isCurrent(epoch)) await readState(epoch);
      });
    },
    saveBusinessProfile: (body: ProfileWriteRequest) => {
      const epoch = generation.current;
      if (state.kind !== "business" || state.audience !== audience)
        return Promise.reject(new Error("An active business session is required."));
      return guarded(epoch, async () => {
        const result = await services.api.saveBusinessProfile(audience, body);
        if (isCurrent(epoch)) await readBusiness(epoch);
        return result;
      });
    },
    readBusinessProfileAvatarVersion: () => {
      const epoch = generation.current;
      if (state.kind !== "business" || state.audience !== audience)
        return Promise.reject(new Error("An active business session is required."));
      return guarded(epoch, () => services.api.readBusinessProfileAvatarVersion(audience));
    },
    readBusinessProfileAvatar: (avatarId: string) => {
      const epoch = generation.current;
      if (state.kind !== "business" || state.audience !== audience)
        return Promise.reject(new Error("An active business session is required."));
      return guarded(epoch, () => services.api.readBusinessProfileAvatar(audience, avatarId));
    },
    uploadBusinessProfileAvatar: (expectedRevision: number, image: PrivateImage) => {
      const epoch = generation.current;
      if (state.kind !== "business" || state.audience !== audience)
        return Promise.reject(new Error("An active business session is required."));
      return guarded(epoch, () => services.api.uploadBusinessProfileAvatar(
        audience, expectedRevision, image, createMobileIdempotencyKey(),
      ));
    },
    removeBusinessProfileAvatar: (expectedRevision: number) => {
      const epoch = generation.current;
      if (state.kind !== "business" || state.audience !== audience)
        return Promise.reject(new Error("An active business session is required."));
      return guarded(epoch, () => services.api.removeBusinessProfileAvatar(audience, expectedRevision));
    },
    startTotp: () => material(() => services.api.startTotp(audience)),
    cancelTotp: (enrollment_id: string) => {
      const epoch = generation.current;
      materialOrder.current += 1;
      return guarded(epoch, () =>
        applyResponse(
          epoch,
          services.api.cancelTotp(audience, { enrollment_id }),
        ),
      );
    },
    confirmTotp: (enrollment_id: string, code: string) => {
      const epoch = generation.current;
      return material(async () => {
        const result = await services.api.confirmTotp(audience, {
          enrollment_id,
          code,
        });
        if (isCurrent(epoch)) await readState(epoch);
        return result;
      });
    },
    proveTotp: (code: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        const result = await services.api.proveTotp(audience, { code });
        if (isCurrent(epoch)) await readState(epoch);
        return result;
      });
    },
    acknowledgeRecovery: (bundle_id: string) => {
      const epoch = generation.current;
      return guarded(epoch, () =>
        applyResponse(
          epoch,
          services.api.acknowledgeRecovery(audience, {
            bundle_id,
            acknowledged: true,
          }),
        ),
      );
    },
    regenerateRecovery: () => {
      const epoch = generation.current;
      return material(async () => {
        const result = await services.api.regenerateRecovery(audience);
        if (isCurrent(epoch)) await readState(epoch);
        return result;
      });
    },
    createPin: (pin: string, confirmation: string) => {
      const epoch = generation.current;
      return guarded(epoch, () =>
        applyResponse(
          epoch,
          services.api.createPin(audience, { pin, confirmation }),
        ),
      );
    },
    readKyc: () => {
      const epoch = generation.current;
      return guarded(epoch, () =>
        credentials.current?.purpose === "business"
          ? services.api.businessKyc(audience)
          : services.api.kyc(audience),
      );
    },
    skipKyc: (expectedRevision: number) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        const business = credentials.current?.purpose === "business";
        const result = await (business
          ? services.api.skipBusinessKyc(audience, expectedRevision)
          : services.api.skipKyc(audience, expectedRevision));
        if (isCurrent(epoch) && !business) await readState(epoch);
        return result;
      });
    },
    uploadKyc: (
      documentType: KycDocumentType,
      expectedRevision: number,
      document: PrivateKycDocument,
      replaceSubmission = false,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        const business = credentials.current?.purpose === "business";
        const result = await (business
          ? services.api.uploadBusinessKyc(
              audience,
              documentType,
              expectedRevision,
              document,
              replaceSubmission,
            )
          : services.api.uploadKyc(
              audience,
              documentType,
              expectedRevision,
              document,
              replaceSubmission,
            ));
        if (isCurrent(epoch) && !business) await readState(epoch);
        return result;
      });
    },
    submitKyc: (body: Parameters<typeof services.api.submitKyc>[1]) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        const business = credentials.current?.purpose === "business";
        const result = await (business
          ? services.api.submitBusinessKyc(audience, body)
          : services.api.submitKyc(audience, body));
        if (isCurrent(epoch) && !business) await readState(epoch);
        return result;
      });
    },
    removeKycDocument: (assetId: string, expectedRevision: number) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        const business = credentials.current?.purpose === "business";
        const result = await (business
          ? services.api.removeBusinessKycDocument(
              audience,
              assetId,
              expectedRevision,
            )
          : services.api.removeKycDocument(
              audience,
              assetId,
              expectedRevision,
            ));
        if (isCurrent(epoch) && !business) await readState(epoch);
        return result;
      });
    },
    readSummary: () => {
      const epoch = generation.current;
      return guarded(epoch, () => services.api.summary(audience));
    },
    confirmSummary: (version: number, key: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        const intent = completionIntent.current?.confirmation;
        const saved = await services.sessionManager.prepareConfirmation(
          {
            key: intent?.key ?? key,
            state_version: intent?.state_version ?? version,
          },
          () => isCurrent(epoch),
        );
        if (!saved || !isCurrent(epoch)) return;
        completionIntent.current = saved;
        credentials.current = saved;
        setCompletionPending(true);
        try {
          const response = await services.api.confirmSummary(
            audience,
            saved.confirmation!.state_version,
            saved.confirmation!.key,
          );
          await adoptBusiness(epoch, response, saved.user_id);
        } catch (failure) {
          if (!isCurrent(epoch)) return;
          if (
            failure instanceof ApiError &&
            failure.status < 500 &&
            failure.status !== 401 &&
            failure.status !== 429
          ) {
            await services.sessionManager.clearConfirmation(() =>
              isCurrent(epoch),
            );
            if (isCurrent(epoch)) {
              completionIntent.current = null;
              setCompletionPending(false);
            }
          } else setState({ kind: "completion_recovery", audience });
          throw failure;
        }
      });
    },
    startCompletionRecovery: (password: string) => {
      const epoch = generation.current;
      return material(async () => {
        const intent = completionIntent.current;
        if (!intent?.confirmation)
          throw new Error("No pending confirmation is saved on this device.");
        const result = await services.api.startCompletionRecovery(
          audience,
          intent.access_token,
          intent.confirmation.key,
          password,
        );
        return isCurrent(epoch) ? result : undefined;
      });
    },
    finishCompletionRecovery: (
      challenge: CompletionRecoveryView,
      code: string,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        const intent = completionIntent.current;
        if (
          !intent?.confirmation ||
          challenge.audience !== audience ||
          challenge.purpose !== "activation_recovery"
        )
          throw new Error("Completion recovery unavailable.");
        const response = await services.api.finishCompletionRecovery(
          audience,
          challenge,
          code,
        );
        await adoptBusiness(epoch, response, intent.user_id);
      });
    },
    retrySetup: () => {
      const epoch = generation.current;
      return guarded(epoch, () => readState(epoch));
    },
    readWorkspace: () => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        const saved = credentials.current;
        if (!saved || saved.purpose !== "business")
          throw new Error("Authorized session unavailable.");
        const workspace = await services.api.workspace(audience);
        if (!isCurrent(epoch)) return;
        const session = validateBusiness(workspace.session, saved.user_id);
        if (workspace.session.session_id !== saved.session_id)
          throw new Error("The API returned a different session.");
        return { ...workspace, session };
      });
    },
    readCommunity: (
      cursor?: string,
      limit = 50,
      search?: string,
      kind?: OrganizationKind,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (credentials.current?.purpose !== "business")
          throw new Error("Authorized session unavailable.");
        if (audience === "client")
          return services.community.readClientCommunity(cursor, limit) as Promise<ClientCommunityResponse>;
        return services.community.readAdminCommunity(
          cursor,
          limit,
          search,
          kind,
        ) as Promise<AdminCommunityResponse>;
      });
    },
    readFinance: (
      organizationId?: string,
      cursor?: string,
      limit = 50,
      search?: string,
      direction?: "debit" | "credit",
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (credentials.current?.purpose !== "business")
          throw new Error("Authorized session unavailable.");
        if (audience === "client")
          return services.finance.readClientFinance(
            cursor,
            limit,
            search,
            direction,
          ) as Promise<FinanceOverviewResponse>;
        return services.finance.readAdminFinance(
          organizationId,
          cursor,
          limit,
          search,
          direction,
        ) as Promise<FinanceOverviewResponse>;
      });
    },
    readClientInvitations: (cursor?: string, limit = 50) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "client" || credentials.current?.purpose !== "business")
          throw new Error("Client invitations are unavailable.");
        return services.community.readClientInvitations(cursor, limit) as Promise<ClientInvitationListResponse>;
      });
    },
    readAdminStaff: (organizationId: string, cursor?: string, limit = 50) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Scoped staff management is unavailable.");
        return services.community.readAdminStaff(organizationId, cursor, limit) as Promise<AdminStaffResponse>;
      });
    },
    revokeAdminStaff: (assignmentId: string, expectedVersion: number, key: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Scoped staff management is unavailable.");
        return services.community.revokeAdminStaff(assignmentId, expectedVersion, key) as Promise<AdminStaffStateView>;
      });
    },
    changeAdminStaffRole: (
      assignmentId: string,
      expectedVersion: number,
      organizationId: string,
      role: OpenApiOperations["/api/v1/admin/community/staff/{assignment_id}/role-change"]["post"]["requestBody"]["role"],
      key: string,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Scoped staff management is unavailable.");
        return services.community.changeAdminStaffRole(
          assignmentId,
          expectedVersion,
          organizationId,
          role,
          key,
        ) as Promise<AdminStaffStateView>;
      });
    },
    readAdminPeople: (organizationId: string, cursor?: string, limit = 50, search?: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Scoped people management is unavailable.");
        return services.community.readAdminPeople(organizationId, cursor, limit, search) as Promise<AdminPeopleResponse>;
      });
    },
    endAdminMembership: (membershipId: string, expectedVersion: number, key: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Scoped membership management is unavailable.");
        return services.community.endAdminMembership(membershipId, expectedVersion, key) as Promise<AdminMembershipStateView>;
      });
    },
    suspendAdminMembership: (membershipId: string, expectedVersion: number, key: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Scoped membership management is unavailable.");
        return services.community.suspendAdminMembership(
          membershipId,
          expectedVersion,
          key,
        ) as Promise<AdminMembershipStateView>;
      });
    },
    reactivateAdminMembership: (membershipId: string, expectedVersion: number, key: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Scoped membership management is unavailable.");
        return services.community.reactivateAdminMembership(
          membershipId,
          expectedVersion,
          key,
        ) as Promise<AdminMembershipStateView>;
      });
    },
    createAdminGroupTransfer: (
      membershipId: string,
      destinationGroupId: string,
      expectedVersion: number,
      key: string,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Group transfers are unavailable.");
        return services.community.createAdminGroupTransfer(
          membershipId,
          destinationGroupId,
          expectedVersion,
          key,
        );
      });
    },
    appointAdminExecutive: (
      organizationId: string,
      membershipId: string,
      office: ExecutiveOffice,
      expectedVersion: number | null,
      key: string,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Executive appointments are unavailable.");
        return services.community.appointAdminExecutive(
          organizationId,
          membershipId,
          office,
          expectedVersion,
          key,
        ) as Promise<AdminExecutiveStateView>;
      });
    },
    demoteAdminExecutive: (appointmentId: string, expectedVersion: number, key: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Executive appointments are unavailable.");
        return services.community.demoteAdminExecutive(
          appointmentId,
          expectedVersion,
          key,
        ) as Promise<AdminExecutiveStateView>;
      });
    },
    readAdminApprovals: (
      organizationId: string,
      cursor?: string,
      limit = 50,
      placementCursor?: string,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Membership approvals are unavailable.");
        return services.community.readAdminApprovals(
          organizationId,
          cursor,
          limit,
          placementCursor,
        ) as Promise<AdminApprovalsResponse>;
      });
    },
    decideAdminMembership: (
      membershipId: string,
      decision: "approve" | "reject",
      expectedVersion: number,
      key: string,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Membership approvals are unavailable.");
        return services.community.decideAdminMembership(membershipId, decision, expectedVersion, key) as Promise<AdminMembershipStateView>;
      });
    },
    decideAdminGroupPlacementRequest: (
      requestId: string,
      decision: "approve" | "reject",
      expectedVersion: number,
      key: string,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Group placement review is unavailable.");
        return services.community.decideAdminGroupPlacementRequest(
          requestId,
          decision,
          expectedVersion,
          key,
        );
      });
    },
    readAdminFactorRecoveryQueue: (organizationId: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Recovery review is unavailable.");
        return services.community.readAdminFactorRecoveryQueue(organizationId);
      });
    },
    readAdminFactorRecoveryEvidence: (caseId: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Recovery evidence is unavailable.");
        return services.community.readAdminFactorRecoveryEvidence(caseId);
      });
    },
    reviewAdminFactorRecovery: (
      caseId: string,
      body: Parameters<typeof services.community.reviewAdminFactorRecovery>[1],
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || credentials.current?.purpose !== "business")
          throw new Error("Recovery review is unavailable.");
        return services.community.reviewAdminFactorRecovery(caseId, body);
      });
    },
    respondClientInvitation: (
      invitationId: string,
      action: "accept" | "decline",
      expectedRevision: number,
      key: string,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "client" || credentials.current?.purpose !== "business")
          throw new Error("Client invitations are unavailable.");
        return services.community.respondClientInvitation(
          invitationId,
          action,
          expectedRevision,
          key,
        ) as Promise<ClientInvitationResponse>;
      });
    },
    createOrganization: (
      body: Parameters<typeof services.api.createOrganization>[0],
      key: string,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, () => services.api.createOrganization(body, key));
    },
    updateOrganization: (
      organizationId: string,
      body: OrganizationUpdateRequest,
      key: string,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, () =>
        services.api.updateOrganization(organizationId, body, key),
      );
    },
    archiveOrganization: (
      organizationId: string,
      body: OrganizationArchiveRequest,
      key: string,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, () =>
        services.api.archiveOrganization(organizationId, body, key),
      );
    },
    readAdminInvitations: (organizationId: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin")
          throw new Error("Invitation management is unavailable.");
        return services.api.listAdminInvitations(organizationId);
      });
    },
    createAdminInvitation: (body: CreateInvitationRequest, key: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin")
          throw new Error("Invitation management is unavailable.");
        return services.api.createAdminInvitation(body, key);
      });
    },
    changeAdminInvitation: (
      invitationId: string,
      action: "reissue" | "resend" | "revoke",
      key: string,
    ) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin")
          throw new Error("Invitation management is unavailable.");
        return services.api.changeAdminInvitation(invitationId, action, key);
      });
    },
    proveBusinessTotp: (code: string) => {
      const epoch = generation.current;
      return guarded(epoch, () =>
        services.api.proveBusinessTotp(audience, code),
      );
    },
    acceptAdditionalAdminAssignment: (body: AdditionalAdminAssignmentRequest, code: string, key: string) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        if (audience !== "admin" || state.kind !== "business" || state.session?.audience !== "admin")
          throw new Error("Sign in to UVSE Admin before accepting a workspace assignment.");
        await services.api.proveBusinessTotp("admin", code);
        if (!isCurrent(epoch)) return;
        return services.api.acceptAdditionalAdminAssignment(body, key);
      });
    },
    authentication: services.authentication,
    completeReturningLogin: (
      response: AuthenticatedSessionResponse,
      expectedUser: string,
    ) => {
      if (!mounted.current) return Promise.resolve();
      const epoch = invalidate();
      credentials.current = null;
      completionIntent.current = null;
      setCompletionPending(false);
      setError(null);
      setState({ kind: "signed_out" });
      return guarded(epoch, async () => {
        await services.sessionManager.clear();
        if (isCurrent(epoch))
          await adoptBusiness(epoch, response, expectedUser);
      });
    },
    readOwnSessions: () => {
      const epoch = generation.current;
      return guarded(epoch, () => services.authentication.ownSessions(audience));
    },
    readOwnWorkspaces: () => {
      const epoch = generation.current;
      return guarded(epoch, () => services.authentication.ownWorkspaces(audience));
    },
    switchWorkspace: async (
      context: Parameters<typeof services.authentication.switchWorkspace>[0]["context"],
      code: string,
    ) => {
      const epoch = generation.current;
      const saved = credentials.current;
      if (
        state.kind !== "business" ||
        state.audience !== audience ||
        !saved ||
        saved.purpose !== "business"
      )
        throw new Error("Sign in to switch workspaces.");
      try {
        const result = await guarded(epoch, () =>
          services.authentication.switchWorkspace({
            audience,
            context,
            code,
          }),
        );
        if (result && isCurrent(epoch)) {
          await adoptWorkspaceSwitch(epoch, result, saved.user_id, context);
          return true;
        }
        return false;
      } catch (failure) {
        if (
          isCurrent(epoch) &&
          (!(failure instanceof ApiError) || failure.status >= 500)
        ) {
          const failed = invalidate();
          credentials.current = null;
          setState({ kind: "signed_out" });
          try {
            await services.sessionManager.clear();
          } catch {
            // A failed remote response is ambiguous; never reuse the old pair.
          }
          if (isCurrent(failed))
            setError("The workspace change may have completed. Sign in again.");
        }
        throw failure;
      }
    },
    revokeSession: (session_id: string) => {
      const epoch = generation.current;
      return guarded(epoch, () =>
        services.authentication.revokeSession(session_id, audience),
      );
    },
    logoutAllSessions: async () => {
      const epoch = generation.current;
      await guarded(epoch, () => services.authentication.logoutAll(audience));
      if (isCurrent(epoch)) await clear();
    },
    readPendingAdminKyc: (organization_id: string, limit = 50) => {
      if (audience !== "admin")
        return Promise.reject(new Error("This feature is admin-only."));
      const epoch = generation.current;
      return guarded(epoch, () =>
        services.api.pendingAdminKyc(organization_id, limit),
      );
    },
    readAdminAudit: (organization_id: string, limit = 50) => {
      if (audience !== "admin")
        return Promise.reject(new Error("This feature is admin-only."));
      const epoch = generation.current;
      return guarded(epoch, () => services.api.adminAudit(organization_id, limit));
    },
    readNotifications: (limit = 50) => {
      if (
        state.kind !== "business" ||
        state.session?.audience !== audience ||
        state.session.purpose !== "business"
      )
        return Promise.reject(new Error("Sign in to read notifications."));
      const epoch = generation.current;
      return guarded(epoch, () => services.api.notifications(audience, limit));
    },
    markNotificationRead: (notification_id: string) => {
      if (
        state.kind !== "business" ||
        state.session?.audience !== audience ||
        state.session.purpose !== "business"
      )
        return Promise.reject(new Error("Sign in to update notifications."));
      const epoch = generation.current;
      return guarded(epoch, () =>
        services.api.markNotificationRead(audience, notification_id),
      );
    },
    archiveNotification: (notification_id: string) => {
      if (
        state.kind !== "business" ||
        state.session?.audience !== audience ||
        state.session.purpose !== "business"
      )
        return Promise.reject(new Error("Sign in to update notifications."));
      const epoch = generation.current;
      return guarded(epoch, () =>
        services.api.archiveNotification(audience, notification_id),
      );
    },
    markAllNotificationsRead: () => {
      if (
        state.kind !== "business" ||
        state.session?.audience !== audience ||
        state.session.purpose !== "business"
      )
        return Promise.reject(new Error("Sign in to update notifications."));
      const epoch = generation.current;
      return guarded(epoch, () => services.api.markAllNotificationsRead(audience));
    },
    readAdminKyc: (subject_id: string) => {
      if (audience !== "admin")
        return Promise.reject(new Error("This feature is admin-only."));
      const epoch = generation.current;
      return guarded(epoch, () => services.api.adminKyc(subject_id));
    },
    reviewAdminKyc: (
      subject_id: string,
      body: Parameters<typeof services.api.reviewAdminKyc>[1],
    ) => {
      if (audience !== "admin")
        return Promise.reject(new Error("This feature is admin-only."));
      const epoch = generation.current;
      return guarded(epoch, () =>
        services.api.reviewAdminKyc(subject_id, body),
      );
    },
    reviewAdminKraPin: (
      subject_id: string,
      body: Parameters<typeof services.api.reviewAdminKraPin>[1],
    ) => {
      if (audience !== "admin")
        return Promise.reject(new Error("This feature is admin-only."));
      const epoch = generation.current;
      return guarded(epoch, () =>
        services.api.reviewAdminKraPin(subject_id, body),
      );
    },
    downloadAdminKycDocument: (asset_id: string) => {
      if (audience !== "admin")
        return Promise.reject(new Error("This feature is admin-only."));
      const epoch = generation.current;
      return guarded(epoch, () =>
        services.api.downloadAdminKycDocument(asset_id),
      );
    },
    changeWalletPin: (body: Parameters<typeof services.api.changePin>[1]) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        const result = await services.api.changePin(audience, body);
        if (isCurrent(epoch)) await readBusiness(epoch);
        return result;
      });
    },
    resetWalletPin: (body: Parameters<typeof services.api.resetPin>[1]) => {
      const epoch = generation.current;
      return guarded(epoch, async () => {
        const result = await services.api.resetPin(audience, body);
        if (isCurrent(epoch)) await readBusiness(epoch);
        return result;
      });
    },
    async logout() {
      const epoch = generation.current;
      await guarded(epoch, () => services.api.logout(audience));
      if (isCurrent(epoch)) await clear();
    },
    clearLocal: clear,
  };
}
const MobileSessionContext = createContext<ReturnType<
  typeof useSessionValue
> | null>(null);
export function MobileSessionProvider({
  audience,
  children,
  services: injected,
}: {
  audience: MobileAudience;
  children: ReactNode;
  services?: MobileApiServices;
}) {
  const services = useMemo(
    () => injected ?? createMobileServices(audience),
    [audience, injected],
  );
  const value = useSessionValue(audience, services);
  const businessSession =
    value.state.kind === "business" ? value.state.session : null;
  return (
    <MobileSessionContext.Provider value={value}>
      <MobileSessionLock
        active={businessSession?.purpose === "business"}
        onSignIn={value.logout}
        sessionId={businessSession?.session_id ?? null}
      >
        {children}
      </MobileSessionLock>
    </MobileSessionContext.Provider>
  );
}
export function useMobileSession() {
  const value = useContext(MobileSessionContext);
  if (!value) throw new Error("MobileSessionProvider is required.");
  return value;
}
