import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { createMemorySessionStorage, businessPair } from "@undugu/auth";
import type {
  AuthenticatedSessionResponse,
  BusinessSessionView,
  WorkspaceChoicesResponse,
} from "@undugu/contracts";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { MobileAppearanceProvider } from "../src/appearance";
import { MobileBusinessScreen } from "../src/business-screens";
import { createMobileServices } from "../src/services";
import { MobileSessionProvider, useMobileSession } from "../src/session";

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000001"),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
  setItemAsync: jest.fn(async () => undefined),
}));

const orgId = "00000000-0000-4000-8000-000000000003";
const oldSessionId = "00000000-0000-4000-8000-000000000001";
const newSessionId = "00000000-0000-4000-8000-000000000007";
const userId = "00000000-0000-4000-8000-000000000002";

function sessionView(
  audience: "client" | "admin",
  sessionId: string,
  contextId: string,
): BusinessSessionView {
  return {
    session_id: sessionId,
    user_id: userId,
    audience,
    purpose: "business",
    expires_at: "2099-01-01T00:15:00Z",
    role: audience === "client" ? "member" : "foundation_admin",
    organization_id: contextId,
    organization_name: contextId === orgId ? "Current foundation" : "Target foundation",
    membership_id: audience === "client" ? contextId : null,
    assignment_id: audience === "admin" ? contextId : null,
    platform_grant_id: null,
    capabilities:
      audience === "client"
        ? ["member.home.read", "memberships.read_self", "organizations.read"]
        : ["organizations.read"],
  };
}
function authenticated(
  audience: "client" | "admin",
  contextId: string,
  sessionId = newSessionId,
  accessToken = "C".repeat(43),
): AuthenticatedSessionResponse {
  return {
    ...sessionView(audience, sessionId, contextId),
    access_token: accessToken,
    token_type: "Bearer",
    refresh_token: `uvr1_${"S".repeat(43)}`,
    refresh_expires_at: "2099-01-02T00:00:00Z",
    refresh_absolute_expires_at: "2099-02-01T00:00:00Z",
    family_id: "00000000-0000-4000-8000-000000000008",
  };
}

export function workspaceSwitching(audience: "client" | "admin") {
  describe(`${audience} workspace switching`, () => {
    it("adopts only the API returned replacement pair and routes home", async () => {
      await runSwitch(audience, false);
    });

    it("clears local credentials when the switch response is ambiguous", async () => {
      await runSwitch(audience, true);
    });
  });
}

async function runSwitch(audience: "client" | "admin", loseResponse: boolean) {
  const currentId = orgId;
  const targetId = "00000000-0000-4000-8000-000000000006";
  const current = sessionView(audience, oldSessionId, currentId);
  const targetReference = {
    kind: audience === "client" ? "membership" : "admin_assignment",
    id: targetId,
  } as const;
  const choices = [
    {
      reference: targetReference,
      role: audience === "client" ? "member" : "foundation_admin",
      organization_id: targetId,
      organization_name: "Target foundation",
      organization_kind: "foundation",
      capabilities: ["organizations.read"],
    },
  ] satisfies WorkspaceChoicesResponse["items"];
  let activeView = current;
  let switchBody: unknown;
  let switchCalls = 0;
  const replacement = authenticated(audience, targetId);
  const storage = createMemorySessionStorage(
    businessPair(
      { ...replacement, ...current, session_id: oldSessionId, access_token: "B".repeat(43) },
      { audience, user_id: userId },
      Date.now(),
    ),
  );
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/v1/auth/session") return Response.json(activeView);
    if (url.pathname === "/api/v1/auth/workspaces")
      return Response.json({ items: choices });
    if (url.pathname === "/api/v1/auth/workspaces/switch") {
      switchCalls++;
      switchBody = JSON.parse(String(init?.body));
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        `Bearer ${"B".repeat(43)}`,
      );
      if (loseResponse) throw new TypeError("Network request failed");
      activeView = sessionView(audience, newSessionId, targetId);
      return Response.json(replacement);
    }
    throw new Error(`Unexpected API request: ${url.pathname}`);
  };
  const services = createMobileServices(audience, {
    baseUrl: "https://api.example",
    fetchImpl,
    storage,
  });
  const navigate = jest.fn();
  function Harness() {
    const session = useMobileSession();
    return (
      <>
        <MobileBusinessScreen
          audience={audience}
          screen="workspace-switcher"
          onNavigate={navigate}
        />
        <Text testID="active-session">
          {session.state.kind === "business"
            ? (session.state.session?.session_id ?? "missing")
            : session.state.kind}
        </Text>
      </>
    );
  }
  const screen = await render(
    <SafeAreaProvider>
      <MobileAppearanceProvider>
        <MobileSessionProvider audience={audience} services={services}>
          <Harness />
        </MobileSessionProvider>
      </MobileAppearanceProvider>
    </SafeAreaProvider>,
  );
  await waitFor(() => expect(screen.getByText("Target foundation")).toBeTruthy());
  await fireEvent.press(screen.getByRole("button", { name: "Choose workspace" }));
  await fireEvent.changeText(
    screen.getByLabelText("Fresh authenticator code"),
    "001234",
  );
  await act(async () => {
    await fireEvent.press(screen.getByRole("button", { name: "Switch workspace" }));
  });

  await waitFor(() => expect(switchCalls).toBe(1));
  expect(switchBody).toEqual({
    audience,
    context: targetReference,
    code: "001234",
  });
  if (loseResponse) {
    await waitFor(() => expect(screen.getByTestId("active-session").props.children).toBe("signed_out"));
    await expect(storage.get()).resolves.toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  } else {
    await waitFor(() => expect(screen.getByTestId("active-session").props.children).toBe(newSessionId));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("home"));
    await expect(storage.get()).resolves.toMatchObject({
      access_token: "C".repeat(43),
      selected_context: targetReference,
      session_id: newSessionId,
    });
  }
}
