import { describe, expect, it } from "vitest";
import { getClientEntryRoute, getAdminEntryRoute } from "./navigation";
import type { MobileSessionState } from "./session";
describe("restricted onboarding navigation", () => {
  it("requires a restored session before routing to a workspace", () => {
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

it("routes matching business sessions and retained confirmation intent", () => {
  expect(
    getClientEntryRoute({
      kind: "business",
      audience: "client",
      session: null,
    }),
  ).toBe("/member");
  expect(
    getAdminEntryRoute({ kind: "business", audience: "admin", session: null }),
  ).toBe("/workspace");
  expect(
    getClientEntryRoute({ kind: "business", audience: "admin", session: null }),
  ).toBe("/welcome");
  expect(
    getClientEntryRoute({ kind: "completion_recovery", audience: "client" }),
  ).toBe("/join");
});
