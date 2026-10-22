import type { MobileSessionState } from "./session";

export function getClientEntryRoute(
  state: MobileSessionState,
): "/loading" | "/welcome" | "/login" | "/join" | "/onboarding" | "/member" {
  switch (state.kind) {
    case "restoring":
      return "/loading";
    case "signed_out":
      return "/welcome";
    case "challenge":
      return state.audience === "onboarding" ? "/join" : "/login";
    case "onboarding":
      return "/onboarding";
    case "client":
      return "/member";
    case "admin":
      return "/login";
    case "staff_onboarding":
      return "/login";
  }
}

export function getAdminEntryRoute(
  state: MobileSessionState,
): "/loading" | "/welcome" | "/login" | "/join" | "/staff-onboarding" | "/workspace" {
  switch (state.kind) {
    case "restoring":
      return "/loading";
    case "signed_out":
      return "/welcome";
    case "challenge":
      return state.audience === "onboarding" ? "/join" : "/login";
    case "admin":
      return "/workspace";
    case "staff_onboarding":
      return "/staff-onboarding";
    case "onboarding":
    case "client":
      return "/login";
  }
}
