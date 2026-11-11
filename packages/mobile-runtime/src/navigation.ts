import type { MobileSessionState } from "./session";
import type { OnboardingStateResponse } from "@undugu/contracts";

export type OnboardingStep = "profile" | "kyc" | "security" | "summary";
export type OnboardingStepPath =
  | "/onboarding"
  | "/staff-onboarding"
  | "/kyc-setup"
  | "/security-setup"
  | "/onboarding-summary";

export function getOnboardingStep(
  status: OnboardingStateResponse | null,
): OnboardingStep | null {
  if (
    !status?.legal_current ||
    !status.email_verified ||
    !status.capabilities?.profile
  )
    return null;
  if (!status.gates.profile_complete) return "profile";
  if (
    status.gates.totp_verified &&
    status.gates.recovery_codes_acknowledged &&
    status.gates.wallet_pin_configured &&
    status.capabilities.complete
  )
    return "summary";
  if (
    status.gates.totp_verified ||
    !status.capabilities.kyc ||
    (status.kyc_status && status.kyc_status !== "not_submitted")
  )
    return "security";
  return "kyc";
}

export function getAllowedOnboardingStep(
  status: OnboardingStateResponse | null,
  requested: OnboardingStep,
): OnboardingStep | null {
  const current = getOnboardingStep(status);
  if (!current || !status) return null;
  if (!status.gates.profile_complete) return "profile";
  if (requested === "summary" && current !== "summary") return current;
  if (requested === "kyc" && !status.capabilities?.kyc) return current;
  if (requested === "security" && !status.capabilities?.totp) return current;
  return requested;
}

export function getOnboardingStepPath(
  step: OnboardingStep,
  audience: "client" | "admin",
): OnboardingStepPath {
  return step === "profile"
    ? audience === "client"
      ? "/onboarding"
      : "/staff-onboarding"
    : step === "kyc"
      ? "/kyc-setup"
      : step === "security"
        ? "/security-setup"
        : "/onboarding-summary";
}

function entry(
  state: MobileSessionState,
  audience: "client" | "admin",
):
  | "/loading"
  | "/welcome"
  | "/join"
  | "/member"
  | "/workspace"
  | OnboardingStepPath {
  if (state.kind === "restoring") return "/loading";
  if (state.kind === "business" && state.audience === audience)
    return audience === "client" ? "/member" : "/workspace";
  if (state.kind === "completion_recovery" && state.audience === audience)
    return "/join";
  if (state.kind === "continuation" && state.audience === audience) {
    const step = getOnboardingStep(state.status);
    return step ? getOnboardingStepPath(step, audience) : "/join";
  }
  return "/welcome";
}
export const getClientEntryRoute = (state: MobileSessionState) =>
  entry(state, "client");
export const getAdminEntryRoute = (state: MobileSessionState) =>
  entry(state, "admin");
