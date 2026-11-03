import type { MobileSessionState } from "./session";
function entry(
  state: MobileSessionState,
  audience: "client" | "admin",
): "/loading" | "/welcome" | "/join" | "/member" | "/workspace" {
  if (state.kind === "restoring") return "/loading";
  if (state.kind === "business" && state.audience === audience)
    return audience === "client" ? "/member" : "/workspace";
  if (state.kind === "completion_recovery" && state.audience === audience)
    return "/join";
  if (state.kind === "continuation" && state.audience === audience)
    return "/join";
  return "/welcome";
}
export const getClientEntryRoute = (state: MobileSessionState) =>
  entry(state, "client");
export const getAdminEntryRoute = (state: MobileSessionState) =>
  entry(state, "admin");
