import { ApiError } from "@undugu/api";
import type {
  ContinuationResponse,
  OnboardingStateResponse,
  OpenApiOperations,
  ProfileWriteRequest,
} from "@undugu/contracts";
import type { MobileAudience } from "@undugu/auth";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createMobileServices, type MobileApiServices } from "./services";
export type MobileSessionState =
  | { kind: "restoring" }
  | { kind: "signed_out" }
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
  const responseOrder = useRef(0);
  const latestSnapshot = useRef({ version: 0, order: 0 });
  const mounted = useRef(false);
  const isCurrent = (epoch: number) =>
    mounted.current && generation.current === epoch;
  function invalidate() {
    generation.current += 1;
    responseOrder.current = 0;
    latestSnapshot.current = { version: 0, order: 0 };
    return generation.current;
  }
  async function clear() {
    if (!mounted.current) return;
    const epoch = invalidate();
    setError(null);
    setState({ kind: "signed_out" });
    try {
      await services.continuation.clear();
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
      if (failure instanceof ApiError && failure.status === 401) {
        errorEpoch = invalidate();
        setState({ kind: "signed_out" });
        try {
          await services.continuation.clear();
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
        failure instanceof ApiError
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
    setState({ kind: "signed_out" });
    return guarded(epoch, async () => {
      await services.continuation.clear();
      if (!isCurrent(epoch)) return;
      const response = await command();
      if (!isCurrent(epoch)) return;
      await services.continuation.set(response, () => isCurrent(epoch));
      if (!isCurrent(epoch)) return;
      setState({ kind: "continuation", audience, status: null });
      await readState(epoch);
    });
  }
  useEffect(() => {
    mounted.current = true;
    const epoch = invalidate();
    let hadSession = false;
    void (async () => {
      try {
        const saved = await services.continuation.get();
        if (!isCurrent(epoch)) return;
        if (!saved) {
          setState({ kind: "signed_out" });
          return;
        }
        hadSession = true;
        await readState(epoch);
      } catch (failure) {
        if (!isCurrent(epoch)) return;
        let errorEpoch = epoch;
        const unauthorized =
          failure instanceof ApiError && failure.status === 401;
        if (unauthorized) {
          errorEpoch = invalidate();
          setState({ kind: "signed_out" });
          try {
            await services.continuation.clear();
          } catch {
            if (isCurrent(errorEpoch))
              setError(
                "The saved setup session could not be removed. Please retry.",
              );
            return;
          }
        }
        if (!isCurrent(errorEpoch)) return;
        setState(
          unauthorized || !hadSession
            ? { kind: "signed_out" }
            : { kind: "continuation", audience, status: null },
        );
        setError(
          "Setup could not be restored. Resume with your credentials or retry when connected.",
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
  return {
    audience,
    state,
    error,
    services,
    register: (body: Registration, key: string) =>
      authenticate(() => services.api.register(body, key)),
    resume: (body: Resume) => authenticate(() => services.api.resume(body)),
    refresh: () => {
      const epoch = generation.current;
      return guarded(epoch, () => readState(epoch));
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
  return (
    <MobileSessionContext.Provider value={value}>
      {children}
    </MobileSessionContext.Provider>
  );
}
export function useMobileSession() {
  const value = useContext(MobileSessionContext);
  if (!value) throw new Error("MobileSessionProvider is required.");
  return value;
}
