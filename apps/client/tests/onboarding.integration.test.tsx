import {
  render,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import {
  getClientEntryRoute,
  MobileLoading,
  MobileSessionProvider,
  useMobileSession,
} from "@undugu/mobile-runtime";
import ClientLoginScreen from "../app/login";
import MemberScreen from "../app/member";
import MemberInvitationScreen from "../app/join";
import MemberOnboardingScreen from "../app/onboarding";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({
    email: "member@example.test",
    token: "invitation-token",
  }),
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

function ClientApplication({
  signedOutRoute,
}: {
  signedOutRoute: "/join" | "/login";
}) {
  const { state } = useMobileSession();
  const route =
    state.kind === "signed_out"
      ? signedOutRoute
      : getClientEntryRoute(state);

  switch (route) {
    case "/loading":
      return <MobileLoading label="Restoring your Client session" />;
    case "/join":
      return <MemberInvitationScreen />;
    case "/onboarding":
      return <MemberOnboardingScreen />;
    case "/member":
      return <MemberScreen />;
    default:
      return <ClientLoginScreen />;
  }
}

async function renderClientApplication(signedOutRoute: "/join" | "/login") {
  return render(
    <MobileSessionProvider audience="client">
      <ClientApplication signedOutRoute={signedOutRoute} />
    </MobileSessionProvider>,
  );
}

function jsonResponse(payload: unknown, status = 200) {
  return Response.json(payload, { status });
}

describe("Client onboarding application", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    await Promise.all(
      [
        "undugu.auth.tokens.client",
        "undugu.auth.tokens.onboarding",
        "undugu.auth.onboarding.challenge",
      ].map((key) => SecureStore.deleteItemAsync(key)),
    );
    jest.clearAllMocks();
  });

  it("recovers an invitation after restart and completes the pending-membership journey", async () => {
    const user = userEvent.setup();
    let invitationAttempts = 0;
    let profileComplete = false;
    let onboardingCompleted = false;
    const profile = {
      first_name: "",
      last_name: "",
      phone: "",
    };
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      if (url.endsWith("/api/users/auth/invitations/accept")) {
        invitationAttempts += 1;
        if (invitationAttempts === 1) {
          throw new TypeError("Network request failed");
        }
        return jsonResponse({
          message: "Check your email for a verification code.",
          temp_token: "pending-onboarding-token",
        });
      }
      if (url.endsWith("/api/client/onboarding/verify-registration")) {
        return jsonResponse({
          access: "onboarding-access",
          audience: "onboarding",
          refresh: "onboarding-refresh",
          user: { id: "member-user" },
        });
      }
      if (url.endsWith("/api/client/onboarding/status")) {
        return jsonResponse({
          email_verified: true,
          membership_status: "pending",
          missing_fields: profileComplete ? [] : ["first_name", "last_name", "phone"],
          onboarding_state: onboardingCompleted
            ? "pending_membership"
            : "profile_incomplete",
          profile: { ...profile },
          profile_complete: profileComplete,
        });
      }
      if (url.endsWith("/api/client/onboarding/profile")) {
        Object.assign(profile, JSON.parse(String(init?.body)));
        profileComplete = true;
        return jsonResponse(profile);
      }
      if (url.endsWith("/api/client/onboarding/complete")) {
        onboardingCompleted = true;
        return jsonResponse({
          email_verified: true,
          membership_status: "pending",
          missing_fields: [],
          onboarding_state: "pending_membership",
          profile: { ...profile },
          profile_complete: true,
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const firstLaunch = await renderClientApplication("/join");
    await firstLaunch.findByText("Join as a Member");
    await user.type(firstLaunch.getByLabelText("Username"), "member_one");
    await user.type(
      firstLaunch.getByLabelText("Create password"),
      "a-long-test-password",
    );
    await user.press(firstLaunch.getByRole("button", { name: "Accept invitation" }));
    await firstLaunch.findByText("Network request failed");

    await user.press(firstLaunch.getByRole("button", { name: "Accept invitation" }));
    await firstLaunch.findByText("Verify your email");
    expect(
      await SecureStore.getItemAsync("undugu.auth.onboarding.challenge"),
    ).toBe("pending-onboarding-token");

    await firstLaunch.unmount();
    const resumedLaunch = await renderClientApplication("/login");
    await resumedLaunch.findByText("Verify your email");
    const verificationCode = resumedLaunch.getByLabelText(
      "Email verification code",
    );
    await user.type(verificationCode, "123456");
    await waitFor(() =>
      expect(
        resumedLaunch.getByLabelText("Email verification code").props.value,
      ).toBe("123456"),
    );
    await user.press(resumedLaunch.getByRole("button", { name: "Verify and continue" }));
    await resumedLaunch.findByText("Complete your profile");
    expect(
      await SecureStore.getItemAsync("undugu.auth.onboarding.challenge"),
    ).toBeNull();
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.onboarding"),
    ).toContain("onboarding-access");

    await user.type(resumedLaunch.getByLabelText("First name"), "Miriam");
    await user.type(resumedLaunch.getByLabelText("Last name"), "Member");
    await user.type(resumedLaunch.getByLabelText("Phone number"), "+254700000001");
    await user.press(resumedLaunch.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(profileComplete).toBe(true));
    await user.press(resumedLaunch.getByRole("button", { name: "Complete onboarding" }));
    await waitFor(() =>
      expect(resumedLaunch.getByText("Approval pending")).toBeTruthy(),
    );
    expect(
      resumedLaunch.getByText(/Membership status: pending/),
    ).toBeTruthy();
    expect(invitationAttempts).toBe(2);
  }, 15_000);

  it("clears an expired onboarding session and explains how to resume", async () => {
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.onboarding",
      JSON.stringify({
        accessToken: "expired-onboarding-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "onboarding-refresh",
      }),
    );
    globalThis.fetch = jest.fn(async (_input: RequestInfo | URL) =>
      jsonResponse({ detail: "Onboarding session expired." }, 401),
    ) as typeof fetch;

    const app = await renderClientApplication("/join");
    await app.findByText(
      "Your onboarding session has expired. Reopen your invitation to continue.",
    );
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.onboarding"),
    ).toBeNull();
    expect(
      await SecureStore.getItemAsync("undugu.auth.onboarding.challenge"),
    ).toBeNull();
  });

  it("opens the personal Member home after Client sign-in with audience-specific tokens", async () => {
    const user = userEvent.setup();
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/client/auth/login")) {
        return jsonResponse({
          access: "client-access",
          audience: "client",
          refresh: "client-refresh",
          user: { id: "member-user" },
        });
      }
      if (url.endsWith("/api/client/member/me")) {
        return jsonResponse({
          membership: {
            cbo: { id: "cbo-1", name: "Community" },
            id: "membership-1",
            status: "active",
          },
          profile: {
            first_name: "Miriam",
            last_name: "Member",
            phone: "+254700000001",
          },
          profile_id: "profile-1",
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await renderClientApplication("/login");
    await app.findByText("Undugu Client");
    await user.type(app.getByLabelText("Email address"), "member@example.test");
    await user.type(app.getByLabelText("Password"), "member-test-password");
    await user.press(app.getByRole("button", { name: "Sign in" }));

    await app.findByText("Member home");
    expect(app.getByText("Miriam Member")).toBeTruthy();
    expect(app.getByText("Direct Member of Community.")).toBeTruthy();
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.client"),
    ).toContain("client-access");
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.onboarding"),
    ).toBeNull();
  });
});
