import { describe, expect, it } from "vitest";
import { getClientEntryRoute, getAdminEntryRoute } from "./navigation";
import type { MobileSessionState } from "./session";
describe("restricted onboarding navigation", () => {
  it("has no business landing route", () => {
    expect(getClientEntryRoute({ kind: "restoring" })).toBe("/loading");
    expect(getAdminEntryRoute({ kind: "signed_out" })).toBe("/welcome");
  });
  it("routes only the matching continuation to setup", () => {
    const state: MobileSessionState = {
      kind: "continuation",
      audience: "client",
      status: null,
    };
    expect(getClientEntryRoute(state)).toBe("/join");
    expect(getAdminEntryRoute(state)).toBe("/welcome");
  });
});
