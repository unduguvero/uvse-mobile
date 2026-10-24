import {
  render,
  waitFor,
  userEvent,
} from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import {
  MobileLoading,
  MobileSecuritySetup,
  MobileSessionProvider,
  useMobileSession,
} from "@undugu/mobile-runtime";
import { useState } from "react";
import AdminMembershipApprovalsScreen from "../app/approvals";
import AdminMemberInvitationScreen from "../app/invite-member";
import AdminLoginScreen from "../app/login";
import AdminWelcomeScreen from "../app/welcome";
import StaffInvitationCodeScreen from "../app/invitation-code";
import StaffInvitationScreen from "../app/join";
import StaffOnboardingScreen from "../app/staff-onboarding";
import AdminWorkspaceScreen from "../app/workspace";
import AdminWorkspaceSwitcherScreen from "../app/workspace-switcher";

type AdminRoute =
  | "/login"
  | "/workspace"
  | "/approvals"
  | "/invite-member"
  | "/join"
  | "/welcome"
  | "/invitation-code"
  | "/staff-onboarding"
  | "/workspace-switcher"
  | "/";

declare global {
  var __unduguTestNavigate: ((route: AdminRoute) => void) | undefined;
  var __unduguTestParams: { email?: string; token?: string } | undefined;
}

jest.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  randomUUID: jest.fn(() => "1ccf0a6d-8ef6-4de3-90fb-703067c32e13"),
  digestStringAsync: jest.fn(async () => "a".repeat(64)),
}));

jest.mock("expo-application", () => ({
  getAndroidId: jest.fn(() => "test-android-id"),
  getIosIdForVendorAsync: jest.fn(async () => "test-ios-id"),
}));

jest.mock("expo-device", () => ({
  isDevice: true,
  manufacturer: "Test Manufacturer",
  osVersion: "1.0",
}));

jest.mock("expo-local-authentication", () => ({
  authenticateAsync: jest.fn(async () => ({ success: true })),
  hasHardwareAsync: jest.fn(async () => true),
  isEnrolledAsync: jest.fn(async () => true),
}));

jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn(async () => {}),
}));

jest.mock("expo-print", () => ({
  printAsync: jest.fn(async () => {}),
  printToFileAsync: jest.fn(async () => ({ uri: "file:///recovery-codes.pdf" })),
}));

jest.mock("expo-sharing", () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => {}),
}));

jest.mock("react-native-passkey", () => ({
  Passkey: {
    create: jest.fn(),
    isSupported: jest.fn(() => false),
  },
}));

jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(async () => ({
    assets: [],
    canceled: true,
  })),
}));

jest.mock("expo-router", () => ({
  router: {
    push: (target: AdminRoute | "./invite-member" | { pathname: AdminRoute }) => {
      const route = typeof target === "string" ? target : target.pathname;
      globalThis.__unduguTestNavigate?.(
        route === "./invite-member" ? "/invite-member" : route,
      );
    },
    replace: (route: AdminRoute) => globalThis.__unduguTestNavigate?.(route),
  },
  useLocalSearchParams: () => globalThis.__unduguTestParams ?? {},
}));

jest.mock("expo-secure-store", () => {
  const values = new Map<string, string>();
  return {
    deleteItemAsync: jest.fn(async (key: string) => {
      values.delete(key);
    }),
    getItemAsync: jest.fn(async (key: string) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
  };
});

function AdminApplication({
  initialRoute = "/login",
}: {
  initialRoute?:
    | "/login"
    | "/workspace-switcher"
    | "/approvals"
    | "/invite-member"
    | "/join"
    | "/welcome"
    | "/invitation-code";
}) {
  const { state } = useMobileSession();
  const [route, setRoute] = useState<AdminRoute>(initialRoute);
  globalThis.__unduguTestNavigate = setRoute;

  if (state.kind === "restoring") {
    return <MobileLoading label="Restoring your Admin session" />;
  }
  if (route === "/join") {
    return <StaffInvitationScreen />;
  }
  if (route === "/welcome") {
    return <AdminWelcomeScreen />;
  }
  if (route === "/invitation-code") {
    return <StaffInvitationCodeScreen />;
  }
  if (state.kind === "challenge" && state.audience === "onboarding") {
    return <StaffInvitationScreen />;
  }
  if (state.kind === "staff_onboarding") {
    return <StaffOnboardingScreen />;
  }
  if (state.kind === "security_setup") {
    return <MobileSecuritySetup />;
  }
  if (state.kind !== "admin") {
    return <AdminLoginScreen />;
  }
  if (route === "/approvals") {
    return <AdminMembershipApprovalsScreen />;
  }
  if (route === "/invite-member") {
    return <AdminMemberInvitationScreen />;
  }
  if (route === "/workspace-switcher") {
    return <AdminWorkspaceSwitcherScreen />;
  }
  return <AdminWorkspaceScreen />;
}

async function renderAdminApplication(
  initialRoute:
    | "/login"
    | "/workspace-switcher"
    | "/approvals"
    | "/invite-member"
    | "/join"
    | "/welcome"
    | "/invitation-code" = "/login",
) {
  return render(
    <MobileSessionProvider audience="admin">
      <AdminApplication initialRoute={initialRoute} />
    </MobileSessionProvider>,
  );
}

function jsonResponse(payload: unknown, status = 200) {
  return Response.json(payload, { status });
}

type AdminSecurityRole =
  | "foundation_admin"
  | "branch_admin"
  | "cbo_admin"
  | "group_leader";

function completedAdminSecurityStatus(role: AdminSecurityRole) {
  return {
    allowed_factors: ["totp", "passkey"],
    default_factor_type: "totp",
    is_mfa_setup_complete: true,
    is_wallet_pin_setup: true,
    local_biometrics_enabled: false,
    recovery_codes_remaining: 8,
    registered_factors: [{
      factor_id: "factor-1",
      factor_type: "totp",
      is_primary_default: true,
      is_verified: true,
    }],
    role,
  };
}

function createIncompleteAdminSecurityStatus() {
  return {
    allowed_factors: ["totp", "passkey"] as const,
    default_factor_type: null,
    is_mfa_setup_complete: false,
    is_wallet_pin_setup: false,
    local_biometrics_enabled: false,
    recovery_codes_remaining: 0,
    registered_factors: [] as Array<{
      factor_id: string;
      factor_type: "totp";
      is_primary_default: boolean;
      is_verified: boolean;
    }>,
    role: "branch_admin" as const,
  };
}

function respondToAdminSecurityRequest(
  url: string,
  body: string,
  status: ReturnType<typeof createIncompleteAdminSecurityStatus>,
) {
  if (url.endsWith("/api/admin/onboarding/security/status")) {
    return jsonResponse(status);
  }
  if (url.endsWith("/api/admin/onboarding/security/setup-mfa")) {
    const payload = body
      ? JSON.parse(body) as {
        factor_id?: string;
        verification_code?: string;
      }
      : {};
    if (!payload.verification_code) {
      return jsonResponse({
        factor_id: "factor-1",
        factor_type: "totp",
        otpauth_uri: "otpauth://totp/Undugu%20Vero:admin",
        secret: "TEST-ADMIN-SECRET",
      });
    }
    status.registered_factors = [{
      factor_id: "factor-1",
      factor_type: "totp",
      is_primary_default: false,
      is_verified: true,
    }];
    return jsonResponse({
      factor_id: "factor-1",
      factor_type: "totp",
      is_verified: true,
    });
  }
  if (url.endsWith("/api/admin/onboarding/security/preferences")) {
    status.registered_factors[0]!.is_primary_default = true;
    return jsonResponse({
      default_factor_id: "factor-1",
      default_factor_type: "totp",
      local_biometrics_enabled: false,
    });
  }
  if (url.endsWith("/api/admin/onboarding/security/wallet-pin")) {
    status.is_wallet_pin_setup = true;
    return jsonResponse({ saved: true });
  }
  if (url.endsWith("/api/admin/onboarding/security/generate-recovery-codes")) {
    status.recovery_codes_remaining = 8;
    return jsonResponse({
      codes: [
        "AAAA-BBBB-CCCC-DDDD",
        "EEEE-FFFF-GGGG-HHHH",
        "IIII-JJJJ-KKKK-LLLL",
        "MMMM-NNNN-OOOO-PPPP",
        "QQQQ-RRRR-SSSS-TTTT",
        "UUUU-VVVV-WWWW-XXXX",
        "YYYY-ZZZZ-1111-2222",
        "3333-4444-5555-6666",
      ],
      remaining: 8,
    });
  }
  if (url.endsWith("/api/admin/onboarding/security/complete")) {
    status.is_mfa_setup_complete = true;
    return jsonResponse({ is_mfa_setup_complete: true });
  }
  return null;
}

async function completeAdminSecuritySetup(
  app: Awaited<ReturnType<typeof render>>,
  user: ReturnType<typeof userEvent.setup>,
) {
  await app.findByText("Set up sign-in security");
  expect(
    app.queryByRole("button", { name: "SMS verification code" }),
  ).toBeNull();
  await user.press(app.getByRole("button", { name: "Authenticator app" }));
  await app.findByText(/Add this secret to your authenticator app/);
  await user.type(app.getByLabelText("Verification code"), "123456");
  await user.press(app.getByRole("button", { name: "Verify factor" }));
  await app.findByText("Choose your security preferences");
  await user.press(app.getByRole("button", { name: "Save and continue" }));
  await app.findByText("Create a transaction PIN");
  await user.type(app.getByLabelText("Six-digit PIN"), "123456");
  await user.type(app.getByLabelText("Confirm PIN"), "123456");
  await user.press(app.getByRole("button", { name: "Save PIN" }));
  await app.findByText("Save your recovery codes");
  await app.findByText("AAAA-BBBB-CCCC-DDDD");
  await user.press(app.getByRole("button", { name: "I saved these codes" }));
  await user.press(
    app.getByRole("button", { name: "Complete security setup" }),
  );
}

const activeLegalDocuments = {
  documents: [
    {
      body: [
        {
          _type: "block",
          children: [{ _type: "span", marks: [], text: "Privacy terms." }],
          markDefs: [],
          style: "normal",
        },
      ],
      content_hash: `sha256:${"a".repeat(64)}`,
      effective_at: "2025-01-01T00:00:00Z",
      id: "legalDocument-privacy-1",
      kind: "privacy" as const,
      title: "Privacy Policy",
      version: "1.0.0",
    },
    {
      body: [
        {
          _type: "block",
          children: [{ _type: "span", marks: [], text: "Terms of use." }],
          markDefs: [],
          style: "normal",
        },
      ],
      content_hash: `sha256:${"b".repeat(64)}`,
      effective_at: "2025-01-01T00:00:00Z",
      id: "legalDocument-terms-1",
      kind: "terms" as const,
      title: "Terms of Service",
      version: "1.0.0",
    },
  ],
};

const cboWorkspace = {
  assignments: [
    {
      assignment_id: "assignment-cbo",
      created_at: "2026-10-21T00:00:00Z",
      role: "cbo_admin",
      scope_id: "cbo-1",
      scope_name: "Community",
      scope_type: "cbo",
      start_date: "2026-10-21",
    },
  ],
  selected_assignment_id: "assignment-cbo",
};

const candidate = {
  display_name: "Miriam Member",
  invitation_correlation_id: "invitation-1",
  invitation_scope_id: "cbo-1",
  invitation_scope_type: "cbo",
  profile_id: "profile-1",
  username: "miriam_member",
};

describe("Admin mobile application", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    globalThis.__unduguTestNavigate = undefined;
    globalThis.__unduguTestParams = undefined;
    await Promise.all(
      [
        "undugu.auth.tokens.admin",
        "undugu.auth.tokens.admin-onboarding",
        "undugu.auth.onboarding.challenge",
        "undugu.admin.selected-workspace",
        "undugu.admin.approval.cbo-1.profile-1.invitation-1..",
      ].map((key) => SecureStore.deleteItemAsync(key)),
    );
    jest.clearAllMocks();
  });

  it("keeps the approval idempotency key when a network failure makes the result uncertain", async () => {
    const user = userEvent.setup();
    const approvalKeys: string[] = [];
    let approvalAttempts = 0;
    let candidateReads = 0;
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      if (url.endsWith("/api/admin/onboarding/security/status")) {
        return jsonResponse(completedAdminSecurityStatus("cbo_admin"));
      }
      if (url.endsWith("/api/admin/auth/login")) {
        return jsonResponse({
          access: "admin-access",
          audience: "admin",
          refresh: "admin-refresh",
          user: { id: "admin-user" },
        });
      }
      if (url.endsWith("/api/admin/workspaces/current")) {
        return jsonResponse(cboWorkspace);
      }
      if (url.includes("/eligible-candidates")) {
        candidateReads += 1;
        return jsonResponse(
          candidateReads === 1
            ? { count: 1, page: 1, page_size: 20, results: [candidate] }
            : { count: 0, page: 1, page_size: 20, results: [] },
        );
      }
      if (url.endsWith("/api/admin/memberships/cbos/cbo-1/approve")) {
        approvalKeys.push(new Headers(init?.headers).get("Idempotency-Key") ?? "");
        approvalAttempts += 1;
        if (approvalAttempts === 1) {
          return jsonResponse({ detail: "Approval outcome is unknown." }, 503);
        }
        return jsonResponse({ id: "approval-1" }, 201);
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await renderAdminApplication();
    await app.findByText("Undugu Vero Admin");
    await user.type(app.getByLabelText("Work email"), "admin@example.test");
    await user.type(app.getByLabelText("Password"), "admin-test-password");
    await user.press(app.getByRole("button", { name: "Sign in" }));
    await app.findByText("Workspace overview");
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.admin"),
    ).toContain("admin-access");
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.client"),
    ).toBeNull();

    await user.press(
      app.getByRole("button", {
      name: /Membership approvals/,
      }),
    );
    await app.findByText("Miriam Member");
    await user.press(app.getByRole("button", { name: "Approve membership" }));
    await app.findByText("Approval outcome is unknown.");

    await user.press(app.getByRole("button", { name: "Approve membership" }));
    await app.findByText("Membership approved for Miriam Member.");
    expect(approvalKeys).toHaveLength(2);
    expect(approvalKeys[0]).toBeTruthy();
    expect(approvalKeys[1]).toBe(approvalKeys[0]);
  }, 30_000);

  it("switches workspaces only after target-bound password and MFA verification", async () => {
    const user = userEvent.setup();
    const targetAssignmentId = "assignment-group";
    const assignments = [
      {
        ...cboWorkspace.assignments[0]!,
        assignment_id: "assignment-cbo",
        role: "cbo_admin",
        scope_id: "cbo-1",
        scope_name: "Community CBO",
        scope_type: "cbo",
      },
      {
        ...cboWorkspace.assignments[0]!,
        assignment_id: targetAssignmentId,
        role: "group_leader",
        scope_id: "group-1",
        scope_name: "Community Group",
        scope_type: "group",
      },
    ];
    const requests: Array<{ body: string; headers: Headers; url: string }> = [];
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.admin",
      JSON.stringify({
        accessToken: "admin-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "admin-refresh",
      }),
    );
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? init.body : "";
      requests.push({ body, headers: new Headers(init?.headers), url });
      if (url.endsWith("/api/admin/onboarding/security/status")) {
        return jsonResponse(completedAdminSecurityStatus("cbo_admin"));
      }
      if (url.endsWith("/api/admin/workspaces/current")) {
        return jsonResponse({
          assignments,
          selected_assignment_id: "assignment-cbo",
        });
      }
      if (url.endsWith("/api/admin/onboarding/security/step-up/verify")) {
        return jsonResponse({
          expires_in_seconds: 300,
          step_up_token: "target-bound-step-up-token",
        });
      }
      if (url.endsWith("/api/admin/workspaces/select")) {
        return jsonResponse({
          assignments,
          selected_assignment_id: targetAssignmentId,
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await renderAdminApplication("/workspace-switcher");
    await app.findByText("Switch workspace");
    await user.press(
      app.getByRole("button", { name: /Switch to Community Group/ }),
    );
    await app.findByText("Verify workspace switch");
    await user.type(
      app.getByLabelText("Account password"),
      "admin-test-password",
    );
    await user.type(app.getByLabelText("Authenticator code"), "123456");
    await user.press(app.getByRole("button", { name: "Verify and switch" }));
    await app.findByText("Workspace overview");
    await app.findByLabelText(
      "Switch workspace. Current workspace: Community Group",
    );

    const verificationRequest = requests.find((request) =>
      request.url.endsWith("/api/admin/onboarding/security/step-up/verify"),
    );
    expect(JSON.parse(verificationRequest?.body ?? "{}")).toMatchObject({
      password: "admin-test-password",
      scope: `admin.workspace.switch:${targetAssignmentId}`,
      totp_code: "123456",
    });
    const selectionRequest = requests.find((request) =>
      request.url.endsWith("/api/admin/workspaces/select"),
    );
    expect(selectionRequest?.body).toBe(
      JSON.stringify({ assignment_id: targetAssignmentId }),
    );
    expect(
      selectionRequest?.headers.get("X-Step-Up-Token"),
    ).toBe("target-bound-step-up-token");
  });

  it("does not load applications from an unassigned scope or non-CBO role", async () => {
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.admin",
      JSON.stringify({
        accessToken: "admin-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "admin-refresh",
      }),
    );
    const candidateRequests: string[] = [];
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/admin/onboarding/security/status")) {
        return jsonResponse(completedAdminSecurityStatus("branch_admin"));
      }
      if (url.endsWith("/api/admin/workspaces/current")) {
        return jsonResponse({
          assignments: [
            {
              ...cboWorkspace.assignments[0],
              assignment_id: "assignment-branch",
              role: "branch_admin",
              scope_id: "branch-1",
              scope_name: "North Branch",
              scope_type: "branch",
            },
          ],
          selected_assignment_id: "assignment-branch",
        });
      }
      if (url.includes("/eligible-candidates")) {
        candidateRequests.push(url);
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await renderAdminApplication("/approvals");
    await app.findByText(
      "Select an authorized CBO Admin workspace before reviewing applications.",
    );
    await app.findByText("Select an authorized CBO workspace to view candidates.");
    expect(candidateRequests).toEqual([]);
  });

  it("creates a Member invitation in the selected CBO scope", async () => {
    const user = userEvent.setup();
    let invitationRequest: { body: string; authorization: string | null } | null =
      null;
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      if (url.endsWith("/api/admin/onboarding/security/status")) {
        return jsonResponse(completedAdminSecurityStatus("cbo_admin"));
      }
      if (url.endsWith("/api/admin/auth/login")) {
        return jsonResponse({
          access: "admin-access",
          audience: "admin",
          refresh: "admin-refresh",
          user: { id: "admin-user" },
        });
      }
      if (url.endsWith("/api/admin/workspaces/current")) {
        return jsonResponse(cboWorkspace);
      }
      if (url.endsWith("/api/admin/auth/invitations")) {
        invitationRequest = {
          body: typeof init?.body === "string" ? init.body : "",
          authorization: new Headers(init?.headers).get("Authorization"),
        };
        return jsonResponse({
          correlation_id: "invitation-1",
          delivery_status: "delivered",
          expires_at: "2026-10-28T00:00:00Z",
          id: "invitation-1",
          recipient_email: "invitee@example.test",
          referrer_profile_id: null,
          scope_object_id: "cbo-1",
          scope_type: "cbo",
          status: "pending",
          target_role: "member",
        }, 201);
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await renderAdminApplication();
    await app.findByText("Undugu Vero Admin");
    await user.type(app.getByLabelText("Work email"), "admin@example.test");
    await user.type(app.getByLabelText("Password"), "admin-test-password");
    await user.press(app.getByRole("button", { name: "Sign in" }));
    await app.findByText("Workspace overview");
    await user.press(app.getByRole("button", { name: /Invite a Member/ }));
    await app.findByText(/Invite Members to Community/);
    await user.type(
      app.getByLabelText("Member email address"),
      "invitee@example.test",
    );
    await user.press(app.getByRole("button", { name: "Send invitation" }));
    await app.findByText("Invitation email sent to invitee@example.test.");

    expect(invitationRequest).toEqual({
      body: JSON.stringify({
        email: "invitee@example.test",
        scope_id: "cbo-1",
        scope_type: "cbo",
        target_role: "member",
      }),
      authorization: "Bearer admin-access",
    });
  }, 30_000);

  it("does not offer Member invitations from a parent or unsupported workspace", async () => {
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.admin",
      JSON.stringify({
        accessToken: "admin-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "admin-refresh",
      }),
    );
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/api/admin/onboarding/security/status")) {
        return jsonResponse(completedAdminSecurityStatus("branch_admin"));
      }
      if (String(input).endsWith("/api/admin/workspaces/current")) {
        return jsonResponse({
          assignments: [{
            ...cboWorkspace.assignments[0],
            assignment_id: "assignment-branch",
            role: "branch_admin",
            scope_id: "branch-1",
            scope_name: "North Branch",
            scope_type: "branch",
          }],
          selected_assignment_id: "assignment-branch",
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await renderAdminApplication("/invite-member");
    await app.findByText(
      "Select an assigned CBO Admin or Group Leader workspace to create a Member invitation.",
    );
    expect(app.queryByLabelText("Member email address")).toBeNull();
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it("binds a Group Leader's invitation to the selected Group", async () => {
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.admin",
      JSON.stringify({
        accessToken: "admin-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "admin-refresh",
      }),
    );
    let invitationBody = "";
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      if (url.endsWith("/api/admin/onboarding/security/status")) {
        return jsonResponse(completedAdminSecurityStatus("group_leader"));
      }
      if (url.endsWith("/api/admin/workspaces/current")) {
        return jsonResponse({
          assignments: [{
            ...cboWorkspace.assignments[0],
            assignment_id: "assignment-group",
            role: "group_leader",
            scope_id: "group-1",
            scope_name: "North Group",
            scope_type: "group",
          }],
          selected_assignment_id: "assignment-group",
        });
      }
      if (url.endsWith("/api/admin/auth/invitations")) {
        invitationBody = typeof init?.body === "string" ? init.body : "";
        return jsonResponse({
          correlation_id: "invitation-group-1",
          delivery_status: "delivered",
          expires_at: "2026-10-28T00:00:00Z",
          id: "invitation-group-1",
          recipient_email: "group-member@example.test",
          referrer_profile_id: null,
          scope_object_id: "group-1",
          scope_type: "group",
          status: "pending",
          target_role: "member",
        }, 201);
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const user = userEvent.setup();
    const app = await renderAdminApplication();
    await app.findByText("Workspace overview");
    await user.press(app.getByRole("button", { name: /Invite a Member/ }));
    await user.type(
      app.getByLabelText("Member email address"),
      "group-member@example.test",
    );
    await user.press(app.getByRole("button", { name: "Send invitation" }));
    await app.findByText("Invitation email sent to group-member@example.test.");

    expect(invitationBody).toBe(JSON.stringify({
      email: "group-member@example.test",
      scope_id: "group-1",
      scope_type: "group",
      target_role: "member",
    }));
  });

  it("accepts a staff invitation, completes the profile, then opens Admin workspace", async () => {
    globalThis.__unduguTestParams = {
      email: "branch-admin@example.test",
      token: "staff-invitation-token",
    };
    const requests: string[] = [];
    const securityStatus = createIncompleteAdminSecurityStatus();
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? init.body : "";
      requests.push(`${init?.method ?? "GET"} ${url}`);
      const securityResponse = respondToAdminSecurityRequest(
        url,
        body,
        securityStatus,
      );
      if (securityResponse) return securityResponse;
      if (url.endsWith("/api/legal/documents/active")) {
        return jsonResponse(activeLegalDocuments);
      }
      if (url.endsWith("/api/admin/onboarding/invitations/accept")) {
        return jsonResponse({
          message: "Check your email for a verification code.",
          temp_token: "staff-challenge",
        }, 201);
      }
      if (url.endsWith("/api/admin/onboarding/invitations/verify-registration")) {
        return jsonResponse({
          access: "staff-onboarding-access",
          audience: "onboarding",
          assignments: [],
          refresh: "staff-onboarding-refresh",
          selected_assignment_id: null,
          user: {
            date_joined: "2026-10-22T00:00:00Z",
            email: "branch-admin@example.test",
            id: "staff-user",
            is_active: true,
            role: "member",
            username: "branch_admin",
          },
        });
      }
      if (url.endsWith("/api/admin/onboarding/status")) {
        return jsonResponse({
          assets: [],
          email: "branch-admin@example.test",
          email_verified: true,
          invited_role: "branch_admin",
          invited_scope_id: "branch-1",
          invited_scope_name: "North Branch",
          invited_scope_type: "branch",
          missing_fields: requests.some((request) =>
            request.includes("/api/admin/onboarding/profile"),
          ) ? [] : ["first_name", "last_name", "phone"],
          onboarding_state: "profile_incomplete",
          profile: {
            first_name: requests.some((request) =>
              request.includes("/api/admin/onboarding/profile"),
            ) ? "Amina" : null,
            last_name: requests.some((request) =>
              request.includes("/api/admin/onboarding/profile"),
            ) ? "Admin" : null,
            phone: requests.some((request) =>
              request.includes("/api/admin/onboarding/profile"),
            ) ? "+254712345678" : null,
          },
          profile_complete: requests.some((request) =>
            request.includes("/api/admin/onboarding/profile"),
          ),
        });
      }
      if (url.endsWith("/api/admin/onboarding/profile")) {
        return jsonResponse({
          first_name: "Amina",
          last_name: "Admin",
          phone: "+254712345678",
        });
      }
      if (url.endsWith("/api/admin/onboarding/complete")) {
        return jsonResponse({
          access: "staff-admin-access",
          audience: "admin",
          assignments: [{
            assignment_id: "branch-assignment",
            created_at: "2026-10-22T00:00:00Z",
            role: "branch_admin",
            scope_id: "branch-1",
            scope_name: "North Branch",
            scope_type: "branch",
            start_date: "2026-10-22",
          }],
          refresh: "staff-admin-refresh",
          selected_assignment_id: "branch-assignment",
          user: {
            date_joined: "2026-10-22T00:00:00Z",
            email: "branch-admin@example.test",
            id: "staff-user",
            is_active: true,
            role: "branch_admin",
            username: "branch_admin",
          },
        });
      }
      if (url.endsWith("/api/admin/workspaces/current")) {
        return jsonResponse({
          assignments: [{
            assignment_id: "branch-assignment",
            created_at: "2026-10-22T00:00:00Z",
            role: "branch_admin",
            scope_id: "branch-1",
            scope_name: "North Branch",
            scope_type: "branch",
            start_date: "2026-10-22",
          }],
          selected_assignment_id: "branch-assignment",
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const user = userEvent.setup();
    const app = await renderAdminApplication("/join");
    await app.findByText("Join Undugu Vero Admin");
    await user.press(
      await app.findByRole("checkbox", {
        name: "Accept Privacy Policy, version 1.0.0",
      }),
    );
    await user.press(
      app.getByRole("checkbox", {
        name: "Accept Terms of Service, version 1.0.0",
      }),
    );
    await user.type(app.getByLabelText("Invited work email"), "branch-admin@example.test");
    await user.type(app.getByLabelText("Username"), "branch_admin");
    await user.type(app.getByLabelText("Create password"), "staff-test-password");
    await user.press(app.getByRole("button", { name: "Accept invitation" }));
    await app.findByText("Enter Security Code");
    await user.type(app.getByLabelText("Email verification code"), "123456");
    await user.press(app.getByRole("button", { name: "Verify and continue" }));
    await app.findByText("Complete staff profile");
    await user.type(app.getByLabelText("First name"), "Amina");
    await user.type(app.getByLabelText("Last name"), "Admin");
    await user.type(app.getByLabelText("Phone number"), "+254712345678");
    await user.press(
      app.getByRole("button", { name: "Save profile and continue" }),
    );
    await app.findByText("Identity documents");
    expect(
      app.getByRole("button", { name: "Choose avatar: optional" }),
    ).toBeTruthy();
    await user.press(app.getByRole("button", { name: "Back to profile" }));
    await app.findByText("Complete staff profile");
    await user.press(
      app.getByRole("button", { name: "Save profile and continue" }),
    );
    await app.findByText("Identity documents");
    await waitFor(() =>
      expect(requests).toContainEqual(
        expect.stringContaining("PATCH https://api.example.test/api/admin/onboarding/profile"),
      ),
    );
    await user.press(
      await app.findByRole("button", { name: "Skip KYC and review" }),
    );
    await user.press(
      await app.findByRole("checkbox", {
        name: "Accept Privacy Policy, version 1.0.0",
      }),
    );
    await user.press(
      app.getByRole("checkbox", {
        name: "Accept Terms of Service, version 1.0.0",
      }),
    );
    await waitFor(() =>
      expect(
        app.getByRole("button", {
          name: "Complete onboarding and open workspace",
        }),
      ).toBeEnabled(),
    );
    await user.press(
      app.getByRole("button", { name: "Complete onboarding and open workspace" }),
    );
    await completeAdminSecuritySetup(app, user);
    await app.findByText("Workspace overview");

    expect(requests).toEqual(expect.arrayContaining([
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/invitations/accept"),
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/invitations/verify-registration"),
      expect.stringContaining("PATCH https://api.example.test/api/admin/onboarding/profile"),
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/complete"),
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/security/complete"),
      expect.stringContaining("GET https://api.example.test/api/admin/workspaces/current"),
    ]));
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.admin"),
    ).toContain("staff-admin-access");
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.admin-onboarding"),
    ).toBeNull();
  }, 30_000);

  it("accepts a staff invitation code and resumes through the assigned workspace", async () => {
    globalThis.__unduguTestParams = { email: "branch-admin@example.test" };
    const requests: string[] = [];
    const securityStatus = createIncompleteAdminSecurityStatus();
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = typeof init?.body === "string" ? init.body : "";
      requests.push(`${method} ${url}`);
      const securityResponse = respondToAdminSecurityRequest(
        url,
        body,
        securityStatus,
      );
      if (securityResponse) return securityResponse;
      if (url.endsWith("/api/admin/onboarding/invitations/redeem")) {
        return jsonResponse({
          message: "Invitation verified. Create your account to continue.",
          state: "registration_required",
        });
      }
      if (url.endsWith("/api/legal/documents/active")) {
        return jsonResponse(activeLegalDocuments);
      }
      if (url.endsWith("/api/admin/onboarding/invitations/accept-code")) {
        return jsonResponse({
          message: "Registration started. Check your email.",
          temp_token: "staff-code-temp-token",
        });
      }
      if (url.endsWith("/api/admin/onboarding/invitations/verify-registration")) {
        return jsonResponse({
          access: "staff-onboarding-access",
          audience: "onboarding",
          assignments: [],
          refresh: "staff-onboarding-refresh",
          selected_assignment_id: null,
          user: {
            date_joined: "2026-10-22T00:00:00Z",
            email: "branch-admin@example.test",
            id: "staff-user",
            is_active: true,
            role: "member",
            username: "branch_admin",
          },
        });
      }
      if (url.endsWith("/api/admin/onboarding/status")) {
        const profileSaved = requests.some((request) =>
          request.includes("PATCH https://api.example.test/api/admin/onboarding/profile"),
        );
        return jsonResponse({
          assets: [],
          email: "branch-admin@example.test",
          email_verified: true,
          invited_role: "branch_admin",
          invited_scope_id: "branch-1",
          invited_scope_name: "North Branch",
          invited_scope_type: "branch",
          missing_fields: profileSaved ? [] : ["first_name", "last_name", "phone"],
          onboarding_state: "profile_incomplete",
          profile: {
            first_name: profileSaved ? "Amina" : null,
            last_name: profileSaved ? "Admin" : null,
            phone: profileSaved ? "+254712345678" : null,
          },
          profile_complete: profileSaved,
        });
      }
      if (url.endsWith("/api/admin/onboarding/profile")) {
        return jsonResponse({
          first_name: "Amina",
          last_name: "Admin",
          phone: "+254712345678",
        });
      }
      if (url.endsWith("/api/admin/onboarding/complete")) {
        return jsonResponse({
          access: "staff-admin-access",
          audience: "admin",
          assignments: [{
            assignment_id: "branch-assignment",
            created_at: "2026-10-22T00:00:00Z",
            role: "branch_admin",
            scope_id: "branch-1",
            scope_name: "North Branch",
            scope_type: "branch",
            start_date: "2026-10-22",
          }],
          refresh: "staff-admin-refresh",
          selected_assignment_id: "branch-assignment",
          user: {
            date_joined: "2026-10-22T00:00:00Z",
            email: "branch-admin@example.test",
            id: "staff-user",
            is_active: true,
            role: "branch_admin",
            username: "branch_admin",
          },
        });
      }
      if (url.endsWith("/api/admin/workspaces/current")) {
        return jsonResponse({
          assignments: [{
            assignment_id: "branch-assignment",
            created_at: "2026-10-22T00:00:00Z",
            role: "branch_admin",
            scope_id: "branch-1",
            scope_name: "North Branch",
            scope_type: "branch",
            start_date: "2026-10-22",
          }],
          selected_assignment_id: "branch-assignment",
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const user = userEvent.setup();
    const app = await renderAdminApplication("/invitation-code");
    await app.findByText("Verify invitation code");
    await user.type(app.getByLabelText("Invitation code"), "ABCD2345EFGH");
    await user.press(app.getByRole("button", { name: "Verify code" }));
    await app.findByText("Create your staff account");
    await user.press(
      await app.findByRole("checkbox", {
        name: "Accept Privacy Policy, version 1.0.0",
      }),
    );
    await user.press(
      app.getByRole("checkbox", {
        name: "Accept Terms of Service, version 1.0.0",
      }),
    );
    await user.type(app.getByLabelText("Username"), "branch_admin");
    await user.type(app.getByLabelText("Create password"), "staff-test-password");
    await user.press(app.getByRole("button", { name: "Accept invitation" }));
    await app.findByText("Enter Security Code");
    await user.type(app.getByLabelText("Email verification code"), "123456");
    await user.press(app.getByRole("button", { name: "Verify and continue" }));
    await app.findByText("Complete staff profile");
    await user.type(app.getByLabelText("First name"), "Amina");
    await user.type(app.getByLabelText("Last name"), "Admin");
    await user.type(app.getByLabelText("Phone number"), "+254712345678");
    await user.press(
      app.getByRole("button", { name: "Save profile and continue" }),
    );
    await user.press(
      await app.findByRole("button", { name: "Skip KYC and review" }),
    );
    await user.press(
      await app.findByRole("checkbox", {
        name: "Accept Privacy Policy, version 1.0.0",
      }),
    );
    await user.press(
      app.getByRole("checkbox", {
        name: "Accept Terms of Service, version 1.0.0",
      }),
    );
    await waitFor(() =>
      expect(
        app.getByRole("button", { name: "Complete onboarding and open workspace" }),
      ).toBeEnabled(),
    );
    await user.press(
      app.getByRole("button", { name: "Complete onboarding and open workspace" }),
    );
    await completeAdminSecuritySetup(app, user);
    await app.findByText("Workspace overview");

    expect(requests).toEqual(expect.arrayContaining([
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/invitations/redeem"),
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/invitations/accept-code"),
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/invitations/verify-registration"),
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/security/complete"),
      expect.stringContaining("GET https://api.example.test/api/admin/workspaces/current"),
    ]));
  }, 30_000);

  it("creates single and bulk invitations with optional profile details", async () => {
    const user = userEvent.setup();
    const requests: Array<{ body: string; headers: Headers; url: string }> = [];
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.admin",
      JSON.stringify({
        accessToken: "admin-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "admin-refresh",
      }),
    );
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? init.body : "";
      if (init?.method === "POST") {
        requests.push({ body, headers: new Headers(init.headers), url });
      }
      if (url.endsWith("/api/admin/onboarding/security/status")) {
        return jsonResponse(completedAdminSecurityStatus("cbo_admin"));
      }
      if (url.endsWith("/api/admin/workspaces/current")) {
        return jsonResponse(cboWorkspace);
      }
      if (url.endsWith("/api/admin/auth/invitations")) {
        return jsonResponse({
          correlation_id: "single-invitation-correlation",
          delivery_status: "delivered",
          expires_at: "2026-10-30T00:00:00Z",
          id: "single-invitation",
          recipient_email: "amina@example.test",
          referrer_profile_id: null,
          scope_object_id: "cbo-1",
          scope_type: "cbo",
          status: "pending",
          target_role: "member",
        }, 201);
      }
      if (url.endsWith("/api/admin/auth/invitations/bulk/preview")) {
        return jsonResponse({
          invalid_count: 0,
          rows: [{
            email: "bulk@example.test",
            errors: [],
            first_name: "Amina",
            last_name: "Member",
            normalized_email: "bulk@example.test",
            phone: "+254700000009",
            row_number: 2,
            valid: true,
          }],
          valid_count: 1,
        });
      }
      if (url.endsWith("/api/admin/auth/invitations/bulk")) {
        return jsonResponse({
          delivery_failed_count: 0,
          invalid_count: 0,
          issued_count: 1,
          rows: [{
            errors: [],
            invitation_id: "bulk-invitation",
            row_number: 2,
            status: "issued",
          }],
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await renderAdminApplication("/invite-member");
    await app.findByText("Invite Members");
    await user.type(
      app.getByLabelText("Member email address"),
      "amina@example.test",
    );
    await user.type(app.getByLabelText("First name (optional)"), "Amina");
    await user.type(app.getByLabelText("Last name (optional)"), "Member");
    await user.type(
      app.getByLabelText("Phone number (optional)"),
      "+254700000009",
    );
    await user.press(app.getByRole("button", { name: "Send invitation" }));
    await app.findByText("Invitation email sent to amina@example.test.");
    const singleRequest = requests.find(({ url }) =>
      url.endsWith("/api/admin/auth/invitations"),
    );
    expect(JSON.parse(singleRequest?.body ?? "{}")).toMatchObject({
      email: "amina@example.test",
      first_name: "Amina",
      last_name: "Member",
      phone: "+254700000009",
      scope_id: "cbo-1",
      scope_type: "cbo",
      target_role: "member",
    });

    await user.press(
      app.getByRole("button", { name: "Switch to bulk invitations" }),
    );
    const csv =
      "email,first_name,last_name,phone\nbulk@example.test,Amina,Member,+254700000009";
    await user.type(app.getByLabelText("CSV contents"), csv);
    await user.press(app.getByRole("button", { name: "Preview invitations" }));
    await app.findByText("Valid rows: 1. Invalid rows: 0.");
    await user.press(app.getByRole("button", { name: "Send valid invitations" }));
    await app.findByText(/Invitations issued: 1/);

    const bulkRequest = requests.find(({ url }) =>
      url.endsWith("/api/admin/auth/invitations/bulk"),
    );
    expect(JSON.parse(bulkRequest?.body ?? "{}")).toMatchObject({
      csv_text: csv,
      scope_id: "cbo-1",
      scope_type: "cbo",
      target_role: "member",
    });
    expect(bulkRequest?.headers.get("Idempotency-Key")).toBeTruthy();
  }, 30_000);

  it("presents the Join and Log in choices on first launch", async () => {
    const user = userEvent.setup();
    const app = await renderAdminApplication("/welcome");

    await app.findByText("Undugu Vero Admin");
    await app.findByRole("button", { name: "Join" });
    expect(app.getByRole("button", { name: "Sign in" })).toBeTruthy();
    await user.press(app.getByRole("button", { name: "Join" }));
    await app.findByText("Join Undugu Vero Admin");
    expect(app.getByLabelText("Work email")).toBeTruthy();
  });

  it("lets an Admin reveal the password and join from the login screen", async () => {
    const user = userEvent.setup();
    const app = await renderAdminApplication();

    await app.findByText("Undugu Vero Admin");
    const password = app.getByLabelText("Password");
    expect(password.props.secureTextEntry).toBe(true);
    await user.press(app.getByRole("button", { name: "Show password" }));
    expect(password.props.secureTextEntry).toBe(false);
    expect(app.getByRole("link", { name: "Forgot password?" })).toBeTruthy();
    expect(app.getByRole("link", { name: "Join" })).toBeTruthy();
  });
});
