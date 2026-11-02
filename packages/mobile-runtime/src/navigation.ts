import type { MobileSessionState } from "./session";
function entry(
  state: MobileSessionState,
  audience: "client" | "admin",
): "/loading" | "/welcome" | "/join" {
  if (state.kind === "restoring") return "/loading";
  if (state.kind === "continuation" && state.audience === audience)
    return "/join";
  return "/welcome";
}
export const getClientEntryRoute = (state: MobileSessionState) =>
  entry(state, "client");
export const getAdminEntryRoute = (state: MobileSessionState) =>
  entry(state, "admin");
