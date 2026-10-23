import { describe, expect, it } from "vitest";
import {
  getAdminEntryRoute,
  getClientEntryRoute,
} from "./navigation";
import type { MobileSessionState } from "./session";

describe("mobile app audience routing", () => {
  it("shows the invite-or-login entry screen when no session is available", () => {
    const signedOut: MobileSessionState = { kind: "signed_out" };

    expect(getClientEntryRoute(signedOut)).toBe("/welcome");
    expect(getAdminEntryRoute(signedOut)).toBe("/welcome");
  });

  it("resumes Client onboarding only in the Client app", () => {
    const onboarding: MobileSessionState = {
      kind: "onboarding",
      status: {
        email: "member@example.test",
        email_verified: true,
        membership_status: "pending",
        missing_fields: ["first_name"],
        onboarding_state: "profile_incomplete",
        profile: {},
        profile_complete: false,
      },
    };

    expect(getClientEntryRoute(onboarding)).toBe("/onboarding");
    expect(getAdminEntryRoute(onboarding)).toBe("/login");
  });

  it("resumes scoped staff onboarding only in the Admin app", () => {
    const onboarding: MobileSessionState = {
      kind: "staff_onboarding",
      status: {
        email: "staff@example.test",
        email_verified: true,
        invited_role: "branch_admin",
        invited_scope_id: "branch-1",
        invited_scope_name: "North Branch",
        invited_scope_type: "branch",
        missing_fields: ["first_name", "last_name", "phone"],
        onboarding_state: "profile_incomplete",
        profile: {},
        profile_complete: false,
      },
    };

    expect(getAdminEntryRoute(onboarding)).toBe("/staff-onboarding");
    expect(getClientEntryRoute(onboarding)).toBe("/login");
  });

  it("routes authenticated app sessions to their own starting surfaces", () => {
    const member = {
      kind: "client",
      member: {
        profile_id: "profile-1",
        profile: {},
        membership: {
          id: "membership-1",
          status: "active",
          cbo: { id: "cbo-1", name: "Community" },
        },
      },
    } satisfies MobileSessionState;
    const admin = {
      kind: "admin",
      selectedAssignmentId: "assignment-1",
      workspace: {
        assignments: [],
        selected_assignment_id: "assignment-1",
      },
    } satisfies MobileSessionState;

    expect(getClientEntryRoute(member)).toBe("/member");
    expect(getAdminEntryRoute(member)).toBe("/login");
    expect(getAdminEntryRoute(admin)).toBe("/workspace");
    expect(getClientEntryRoute(admin)).toBe("/login");
  });

  it("routes every authenticated account through security setup before workspace access", () => {
    const securitySetup: MobileSessionState = {
      kind: "security_setup",
      source: "app",
      status: {
        allowed_factors: ["totp", "passkey"],
        is_mfa_setup_complete: false,
        is_wallet_pin_setup: false,
        local_biometrics_enabled: false,
        recovery_codes_remaining: 0,
        registered_factors: [],
        role: "branch_admin",
      },
    };

    expect(getClientEntryRoute(securitySetup)).toBe("/security-setup");
    expect(getAdminEntryRoute(securitySetup)).toBe("/security-setup");
  });

  it("holds locally protected sessions at biometric re-entry", () => {
    const biometricReentry: MobileSessionState = {
      kind: "biometric_reentry",
    };

    expect(getClientEntryRoute(biometricReentry)).toBe("/security-reentry");
    expect(getAdminEntryRoute(biometricReentry)).toBe("/security-reentry");
  });

  it("keeps app-specific challenges inside their matching login flow", () => {
    const clientChallenge: MobileSessionState = {
      audience: "client",
      flow: {
        kind: "two_factor_required",
        message: "Verify your sign in.",
        tempToken: "temporary-token",
      },
      kind: "challenge",
    };
    const onboardingChallenge: MobileSessionState = {
      audience: "onboarding",
      flow: { message: "Check your email.", tempToken: "temporary-token" },
      kind: "challenge",
    };

    expect(getClientEntryRoute(clientChallenge)).toBe("/login");
    expect(getAdminEntryRoute(clientChallenge)).toBe("/login");
    expect(getClientEntryRoute(onboardingChallenge)).toBe("/join");
    expect(getAdminEntryRoute(onboardingChallenge)).toBe("/join");
  });
});
