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

import {
  getOnboardingStep,
  getAllowedOnboardingStep,
  getOnboardingStepPath,
} from "./navigation";
import type { OnboardingStateResponse } from "@undugu/contracts";
const setup = (
  overrides: Partial<OnboardingStateResponse> = {},
): OnboardingStateResponse => ({
  user_id: "user",
  audience: "client",
  purpose: "onboarding",
  legal_current: true,
  email_verified: true,
  state_version: 1,
  verification: null,
  next_action: "complete_profile",
  allowed_actions: [],
  gates: {
    profile_complete: false,
    totp_verified: false,
    recovery_codes_acknowledged: false,
    wallet_pin_configured: false,
  },
  capabilities: {
    profile: true,
    kyc: true,
    totp: true,
    wallet_pin: true,
    complete: true,
  },
  ...overrides,
});
it("proceeds from a saved profile to security without collecting identity documents during onboarding", () => {
  expect(getOnboardingStep(setup())).toBe("profile");
  expect(getOnboardingStep(setup({ legal_current: false }))).toBeNull();
  expect(getOnboardingStep(setup({ email_verified: false }))).toBeNull();
  expect(
    getOnboardingStep(
      setup({ gates: { profile_complete: true }, kyc_status: "not_submitted" }),
    ),
  ).toBe("security");
  for (const kyc_status of [
    "skipped",
    "pending_verification",
    "verified",
    "rejected",
    "needs_changes",
  ])
    expect(
      getOnboardingStep(
        setup({ gates: { profile_complete: true }, kyc_status }),
      ),
    ).toBe("security");
  expect(
    getOnboardingStep(
      setup({
        gates: {
          profile_complete: true,
          totp_verified: true,
          recovery_codes_acknowledged: true,
          wallet_pin_configured: true,
        },
      }),
    ),
  ).toBe("summary");
});
it("guards direct links with mandatory server prerequisites without making optional KYC a security gate", () => {
  expect(getAllowedOnboardingStep(setup(), "summary")).toBe("profile");
  const profile = setup({
    gates: { profile_complete: true },
    kyc_status: "not_submitted",
  });
  expect(getAllowedOnboardingStep(profile, "security")).toBe("security");
  expect(getAllowedOnboardingStep(profile, "kyc")).toBe("security");
  expect(getAllowedOnboardingStep(profile, "summary")).toBe("security");
  expect(getAllowedOnboardingStep(profile, "profile")).toBe("profile");
  expect(getOnboardingStepPath("profile", "client")).toBe("/onboarding");
  expect(getOnboardingStepPath("profile", "admin")).toBe("/staff-onboarding");
  expect(getOnboardingStepPath("kyc", "admin")).toBe("/kyc-setup");
  expect(getOnboardingStepPath("security", "client")).toBe("/security-setup");
  expect(getOnboardingStepPath("summary", "client")).toBe(
    "/onboarding-summary",
  );
  expect(
    getClientEntryRoute({
      kind: "continuation",
      audience: "client",
      status: profile,
    }),
  ).toBe("/security-setup");
});
