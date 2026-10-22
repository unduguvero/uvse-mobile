import {
  render,
  waitFor,
  userEvent,
} from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import {
  MobileLoading,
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

type AdminRoute =
  | "/login"
  | "/workspace"
  | "/approvals"
  | "/invite-member"
  | "/join"
  | "/welcome"
  | "/invitation-code"
  | "/staff-onboarding"
  | "/";

declare global {
  var __unduguTestNavigate: ((route: AdminRoute) => void) | undefined;
  var __unduguTestParams: { email?: string; token?: string } | undefined;
}

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "1ccf0a6d-8ef6-4de3-90fb-703067c32e13"),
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
  if (state.kind !== "admin") {
    return <AdminLoginScreen />;
  }
  if (route === "/approvals") {
    return <AdminMembershipApprovalsScreen />;
  }
  if (route === "/invite-member") {
    return <AdminMemberInvitationScreen />;
  }
  return <AdminWorkspaceScreen />;
}

async function renderAdminApplication(
  initialRoute:
    | "/login"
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
    await app.findByText("Undugu Admin");
    await user.type(app.getByLabelText("Work email"), "admin@example.test");
    await user.type(app.getByLabelText("Password"), "admin-test-password");
    await user.press(app.getByRole("button", { name: "Sign in" }));
    await app.findByText("Admin workspaces");
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.admin"),
    ).toContain("admin-access");
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.client"),
    ).toBeNull();

    await user.press(
      app.getByRole("button", {
        name: "Review eligible Member applications",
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
    await app.findByText("Undugu Admin");
    await user.type(app.getByLabelText("Work email"), "admin@example.test");
    await user.type(app.getByLabelText("Password"), "admin-test-password");
    await user.press(app.getByRole("button", { name: "Sign in" }));
    await app.findByText("Admin workspaces");
    await user.press(app.getByRole("button", { name: "Invite a Member" }));
    await app.findByText(/Invite a Member to Community/);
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
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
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
    await app.findByText("Admin workspaces");
    await user.press(app.getByRole("button", { name: "Invite a Member" }));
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
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      requests.push(`${init?.method ?? "GET"} ${url}`);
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
    await app.findByText("Accept staff invitation");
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
    await app.findByText("Verify your email");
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
      await app.findByRole("button", { name: "Review details" }),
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
    await app.findByText("Admin workspaces");

    expect(requests).toEqual(expect.arrayContaining([
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/invitations/accept"),
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/invitations/verify-registration"),
      expect.stringContaining("PATCH https://api.example.test/api/admin/onboarding/profile"),
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/complete"),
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
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      requests.push(`${method} ${url}`);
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
    await app.findByText("Verify your email");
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
      await app.findByRole("button", { name: "Review details" }),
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
    await app.findByText("Admin workspaces");

    expect(requests).toEqual(expect.arrayContaining([
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/invitations/redeem"),
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/invitations/accept-code"),
      expect.stringContaining("POST https://api.example.test/api/admin/onboarding/invitations/verify-registration"),
      expect.stringContaining("GET https://api.example.test/api/admin/workspaces/current"),
    ]));
  }, 30_000);

  it("presents the Invite and Log in choices on first launch", async () => {
    const user = userEvent.setup();
    const app = await renderAdminApplication("/welcome");

    await app.findByRole("button", { name: "Invite" });
    expect(app.getByRole("button", { name: "Log in" })).toBeTruthy();
    await user.press(app.getByRole("button", { name: "Invite" }));
    await app.findByText("Accept staff invitation");
    expect(app.getByLabelText("Work email")).toBeTruthy();
  });
});
