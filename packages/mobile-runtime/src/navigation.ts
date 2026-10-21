import type { MobileSessionState } from "./session";

export function getClientEntryRoute(
  state: MobileSessionState,
): "/loading" | "/login" | "/join" | "/onboarding" | "/member" {
  switch (state.kind) {
    case "restoring":
      return "/loading";
    case "signed_out":
      return "/login";
    case "challenge":
      return state.audience === "onboarding" ? "/join" : "/login";
    case "onboarding":
      return "/onboarding";
    case "client":
      return "/member";
    case "admin":
      return "/login";
  }
}

export function getAdminEntryRoute(
  state: MobileSessionState,
): "/loading" | "/login" | "/workspace" {
  switch (state.kind) {
    case "restoring":
      return "/loading";
    case "signed_out":
      return "/login";
    case "challenge":
      return "/login";
    case "admin":
      return "/workspace";
    case "onboarding":
    case "client":
      return "/login";
  }
}
