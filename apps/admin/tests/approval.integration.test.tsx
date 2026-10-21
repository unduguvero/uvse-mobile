import {
  render,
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
import AdminLoginScreen from "../app/login";
import AdminWorkspaceScreen from "../app/workspace";

type AdminRoute = "/login" | "/workspace" | "/approvals" | "/";

declare global {
  var __unduguTestNavigate: ((route: AdminRoute) => void) | undefined;
}

jest.mock("expo-router", () => ({
  router: {
    push: (route: AdminRoute) => globalThis.__unduguTestNavigate?.(route),
    replace: (route: AdminRoute) => globalThis.__unduguTestNavigate?.(route),
  },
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
  initialRoute?: "/login" | "/approvals";
}) {
  const { state } = useMobileSession();
  const [route, setRoute] = useState<AdminRoute>(initialRoute);
  globalThis.__unduguTestNavigate = setRoute;

  if (state.kind === "restoring") {
    return <MobileLoading label="Restoring your Admin session" />;
  }
  if (state.kind !== "admin") {
    return <AdminLoginScreen />;
  }
  return route === "/approvals" ? (
    <AdminMembershipApprovalsScreen />
  ) : (
    <AdminWorkspaceScreen />
  );
}

async function renderAdminApplication(
  initialRoute: "/login" | "/approvals" = "/login",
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

describe("Admin membership approval application", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    globalThis.__unduguTestNavigate = undefined;
    await Promise.all(
      [
        "undugu.auth.tokens.admin",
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
});
