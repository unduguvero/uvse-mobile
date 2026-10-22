import {
  render,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import { router } from "expo-router";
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
import MemberInvitationCodeScreen from "../app/invitation-code";
import MemberOnboardingScreen from "../app/onboarding";
import ClientWelcomeScreen from "../app/welcome";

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
      if (url.endsWith("/api/legal/documents/active")) {
        return jsonResponse(activeLegalDocuments);
      }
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
          assets: [],
          email: "member@example.test",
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
          assets: [],
          email: "member@example.test",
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
    await user.press(
      await firstLaunch.findByRole("checkbox", {
        name: "Accept Privacy Policy, version 1.0.0",
      }),
    );
    await user.press(
      firstLaunch.getByRole("checkbox", {
        name: "Accept Terms of Service, version 1.0.0",
      }),
    );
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
    await user.press(
      resumedLaunch.getByRole("button", {
        name: "Save profile and continue",
      }),
    );
    await waitFor(() => expect(profileComplete).toBe(true));
    await resumedLaunch.findByText("Identity documents");
    expect(
      resumedLaunch.getByRole("button", { name: "Choose avatar: optional" }),
    ).toBeTruthy();
    await user.press(resumedLaunch.getByRole("button", { name: "Back to profile" }));
    await resumedLaunch.findByText("Complete your profile");
    await user.press(
      resumedLaunch.getByRole("button", { name: "Save profile and continue" }),
    );
    await resumedLaunch.findByText("Identity documents");
    await user.press(resumedLaunch.getByRole("button", { name: "Review details" }));
    await user.press(
      await resumedLaunch.findByRole("checkbox", {
        name: "Accept Privacy Policy, version 1.0.0",
      }),
    );
    await user.press(
      resumedLaunch.getByRole("checkbox", {
        name: "Accept Terms of Service, version 1.0.0",
      }),
    );
    await user.press(resumedLaunch.getByRole("button", { name: "Complete onboarding" }));
    await waitFor(() =>
      expect(resumedLaunch.getByText("Approval pending")).toBeTruthy(),
    );
    expect(
      resumedLaunch.getByText(/Membership status: pending/),
    ).toBeTruthy();
    expect(invitationAttempts).toBe(2);
  }, 30_000);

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

  it("offers invitation-code recovery before account creation", async () => {
    const user = userEvent.setup();
    const requests: Array<{ url: string; body: string }> = [];
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      requests.push({
        url,
        body: typeof init?.body === "string" ? init.body : "",
      });
      if (url.endsWith("/api/legal/documents/active")) {
        return jsonResponse(activeLegalDocuments);
      }
      if (url.endsWith("/api/users/auth/invitations/redeem")) {
        return jsonResponse({
          message: "Invitation verified.",
          state: "registration_required",
        });
      }
      if (url.endsWith("/api/users/auth/invitations/accept-code")) {
        return jsonResponse({
          message: "Registration started. Check your email.",
          temp_token: "member-code-temp-token",
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await render(
      <MobileSessionProvider audience="client">
        <MemberInvitationCodeScreen />
      </MobileSessionProvider>,
    );
    await app.findByText("Verify invitation code");
    await user.type(app.getByLabelText("Invitation code"), "ABCD2345EFGH");
    await user.press(app.getByRole("button", { name: "Verify code" }));
    await app.findByText("Create your Member account");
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
    await user.type(app.getByLabelText("Username"), "member_code");
    await user.type(app.getByLabelText("Create password"), "member-test-password");
    await user.press(app.getByRole("button", { name: "Accept invitation" }));

    await waitFor(() =>
      expect(requests.map(({ url }) => url)).toEqual([
        "https://api.example.test/api/legal/documents/active",
        "https://api.example.test/api/users/auth/invitations/redeem",
        "https://api.example.test/api/users/auth/invitations/accept-code",
      ]),
    );
    const redemptionRequest = requests.find(({ url }) =>
      url.endsWith("/api/users/auth/invitations/redeem"),
    );
    expect(JSON.parse(redemptionRequest?.body ?? "{}")).toEqual({
      code: "ABCD2345EFGH",
      email: "member@example.test",
    });
    expect(
      await SecureStore.getItemAsync("undugu.auth.onboarding.challenge"),
    ).toBe("member-code-temp-token");
  });

  it("presents the Invite and Log in choices on first launch", async () => {
    const user = userEvent.setup();
    const app = await render(<ClientWelcomeScreen />);

    expect(app.getByRole("button", { name: "Invite" })).toBeTruthy();
    expect(app.getByRole("button", { name: "Log in" })).toBeTruthy();
    await user.press(app.getByRole("button", { name: "Invite" }));
    expect(router.push).toHaveBeenCalledWith("/join");
    await user.press(app.getByRole("button", { name: "Log in" }));
    expect(router.push).toHaveBeenCalledWith("/login");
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
