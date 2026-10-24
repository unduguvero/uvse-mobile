import {
  render,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import {
  getClientEntryRoute,
  MobileBiometricReentry,
  MobileAccountDeletion,
  MobileAccountDeletionCancellation,
  MobileLoading,
  MobileNumberMatchingApproval,
  MobilePasswordRecovery,
  MobilePushNotificationRouter,
  MobileSecuritySetup,
  MobileSessionProvider,
  MobileWalletPinManagement,
  useMobileSession,
} from "@undugu/mobile-runtime";
import ClientLoginScreen from "../app/login";
import MemberScreen from "../app/member";
import MemberInvitationScreen from "../app/join";
import MemberInvitationCodeScreen from "../app/invitation-code";
import MemberOnboardingScreen from "../app/onboarding";
import ClientWelcomeScreen from "../app/welcome";
import { Linking, Text } from "react-native";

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
    case "/security-setup":
      return <MobileSecuritySetup />;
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

type NativePasskeyResult = {
  authenticatorAttachment: string;
  clientExtensionResults: Record<string, never>;
  id: string;
  rawId: string;
  response: {
    attestationObject: string;
    clientDataJSON: string;
    publicKey: string;
    publicKeyAlgorithm: number;
    transports: string[];
  };
  type: string;
};

function nativePasskeyMock() {
  return jest.requireMock("react-native-passkey") as {
    Passkey: {
      create: jest.Mock<Promise<NativePasskeyResult>, [Record<string, unknown>]>;
      isSupported: jest.Mock<boolean, []>;
    };
  };
}

function numberMatchingNotificationResponse(
  data: Record<string, unknown>,
): Notifications.NotificationResponse {
  return {
    actionIdentifier: "expo.modules.notifications.actions.DEFAULT",
    notification: {
      date: Date.now(),
      request: {
        identifier: "push-request",
        content: {
          body: null,
          categoryIdentifier: null,
          data,
          sound: null,
          subtitle: null,
          threadIdentifier: null,
          title: "Security approval request",
        },
        trigger: null,
      },
    },
  };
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
  const originalEasProjectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID = "test-eas-project";
    jest.mocked(Notifications.getLastNotificationResponse).mockReturnValue(null);
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    if (originalEasProjectId === undefined) {
      delete process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
    } else {
      process.env.EXPO_PUBLIC_EAS_PROJECT_ID = originalEasProjectId;
    }
    await Promise.all(
      [
        "undugu.auth.tokens.client",
        "undugu.auth.tokens.onboarding",
        "undugu.auth.onboarding.challenge",
        "undugu.auth.tokens.admin",
        "undugu.auth.tokens.admin-onboarding",
        "undugu.security.biometric-binding",
      ].map((key) => SecureStore.deleteItemAsync(key)),
    );
    jest.clearAllMocks();
    jest.restoreAllMocks();
    nativePasskeyMock().Passkey.isSupported.mockReturnValue(false);
    nativePasskeyMock().Passkey.create.mockReset();
  });

  it("requires step-up and confirmation before scheduling account deletion", async () => {
    const user = userEvent.setup();
    const requests: Array<{
      body: unknown;
      headers: Headers;
      method: string;
      url: string;
    }> = [];
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.client",
      JSON.stringify({
        accessToken: "client-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "client-refresh",
      }),
    );
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body =
        typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      requests.push({
        body,
        headers: new Headers(init?.headers),
        method,
        url,
      });
      if (url.endsWith("/api/client/onboarding/security/status")) {
        return jsonResponse({
          allowed_factors: ["totp"],
          is_mfa_setup_complete: true,
          is_wallet_pin_setup: true,
          local_biometrics_enabled: false,
          recovery_codes_remaining: 8,
          registered_factors: [],
          role: "member",
        });
      }
      if (url.endsWith("/api/client/member/me")) {
        return jsonResponse({
          membership: {
            cbo: { id: "cbo-1", name: "Community" },
            id: "membership-1",
            status: "active",
          },
          profile: { first_name: "Miriam", last_name: "Member", phone: "" },
          profile_id: "profile-1",
        });
      }
      if (url.endsWith("/api/v1/users/me/deletion/")) {
        return jsonResponse(
          {
            code: "ACCOUNT_DELETION_NOT_FOUND",
            error: "No account-deletion request exists.",
          },
          404,
        );
      }
      if (
        url.endsWith(
          "/api/client/onboarding/security/step-up/verify",
        )
      ) {
        return jsonResponse({
          expires_in_seconds: 300,
          step_up_token: "step-up-token",
        });
      }
      if (url.endsWith("/api/v1/users/me/") && method === "DELETE") {
        return jsonResponse(
          {
            cancellation_email_sent: true,
            last_error_code: "",
            request_id: "deletion-1",
            requested_at: "2026-10-23T12:00:00Z",
            scheduled_for: "2026-11-22T12:00:00Z",
            status: "pending",
          },
          202,
        );
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    function AccountApplication() {
      const { state } = useMobileSession();
      return state.kind === "client" ? (
        <MobileAccountDeletion />
      ) : (
        <Text>{state.kind}</Text>
      );
    }

    const app = await render(
      <MobileSessionProvider audience="client">
        <AccountApplication />
      </MobileSessionProvider>,
    );

    await user.type(app.getByLabelText("Account password"), "account-password");
    await user.type(app.getByLabelText("Authenticator code"), "123456");
    await user.type(app.getByLabelText("Confirmation"), "DELETE");
    await user.press(
      app.getByRole("button", { name: "Schedule account deletion" }),
    );

    await waitFor(() => {
      expect(
        app.getByText(/scheduled for deletion on/),
      ).toBeTruthy();
    });
    const verification = requests.find((request) =>
      request.url.endsWith("/api/client/onboarding/security/step-up/verify"),
    );
    const deletionRequest = requests.find(
      (request) =>
        request.method === "DELETE" &&
        request.url.endsWith("/api/v1/users/me/"),
    );
    expect(verification?.body).toEqual({
      password: "account-password",
      scope: "account.delete",
      totp_code: "123456",
    });
    expect(deletionRequest?.body).toEqual({ confirmation: "DELETE" });
    expect(deletionRequest?.headers.get("X-Step-Up-Token")).toBe(
      "step-up-token",
    );
    expect(deletionRequest?.headers.get("Idempotency-Key")).toBe(
      "1ccf0a6d-8ef6-4de3-90fb-703067c32e13",
    );
  });

  it("posts a cancellation-link fragment token in the request body", async () => {
    const token = "a".repeat(64);
    const requests: Array<{ body: unknown; url: string }> = [];
    let cancellationAttempts = 0;
    jest
      .spyOn(Linking, "getInitialURL")
      .mockResolvedValue(
        `undugu-client:///account-deletion/cancel#token=${token}`,
      );
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      requests.push({
        body:
          typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
        url,
      });
      if (url.endsWith("/api/v1/users/me/deletion/cancel/")) {
        cancellationAttempts += 1;
        if (cancellationAttempts === 1) {
          return jsonResponse({ detail: "Temporary cancellation failure." }, 503);
        }
        return jsonResponse({ cancelled: true });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await render(
      <MobileSessionProvider audience="client">
        <MobileAccountDeletionCancellation />
      </MobileSessionProvider>,
    );

    await waitFor(() => {
      expect(Linking.getInitialURL).toHaveBeenCalled();
      expect(requests).toHaveLength(1);
    });
    await waitFor(() => {
      expect(app.getByRole("button", { name: "Retry cancellation" })).toBeTruthy();
    });
    await userEvent.setup().press(
      app.getByRole("button", { name: "Retry cancellation" }),
    );
    await waitFor(() => {
      expect(
        app.getByText("Your deletion request was cancelled. You may sign in again."),
      ).toBeTruthy();
    });
    expect(requests).toEqual([
      {
        body: { token },
        url: "https://api.example.test/api/v1/users/me/deletion/cancel/",
      },
      {
        body: { token },
        url: "https://api.example.test/api/v1/users/me/deletion/cancel/",
      },
    ]);
    expect(requests.every((request) => !request.url.includes(token))).toBe(true);
  });

  it("registers this device for trusted push approvals", async () => {
    const user = userEvent.setup();
    const requests: Array<{ body: unknown; url: string }> = [];
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.client",
      JSON.stringify({
        accessToken: "client-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "client-refresh",
      }),
    );
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      if (url.endsWith("/api/client/onboarding/security/status")) {
        return jsonResponse({
          allowed_factors: ["totp"],
          is_mfa_setup_complete: true,
          is_wallet_pin_setup: true,
          local_biometrics_enabled: false,
          recovery_codes_remaining: 8,
          registered_factors: [],
          role: "member",
        });
      }
      if (url.endsWith("/api/client/member/me")) {
        return jsonResponse({
          membership: {
            cbo: { id: "cbo-1", name: "Community" },
            id: "membership-1",
            status: "active",
          },
          profile: { first_name: "Miriam", last_name: "Member", phone: "" },
          profile_id: "profile-1",
        });
      }
      if (
        url.endsWith(
          "/api/client/onboarding/security/push/devices/register",
        )
      ) {
        requests.push({
          body: JSON.parse(String(init?.body)),
          url,
        });
        return jsonResponse({ registered: true });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await render(
      <MobileSessionProvider audience="client">
        <MobileWalletPinManagement onDone={() => {}} />
      </MobileSessionProvider>,
    );
    await user.press(
      app.getByRole("button", { name: "Enable trusted-device push approvals" }),
    );

    await waitFor(() => {
      expect(requests).toHaveLength(1);
    });
    expect(requests[0]?.body).toEqual({
      platform: expect.stringMatching(/^(ios|android)$/),
      push_token: "test-push-token",
    });
    expect(Notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({
      projectId: "test-eas-project",
    });
    expect(
      app.getByText(
        "This device can approve requests initiated on another trusted device.",
      ),
    ).toBeTruthy();
  }, 15_000);

  it("routes a number-matching notification that launched the app", async () => {
    const request = {
      challenge_id: "challenge-123",
      choices: ["14", "52", "87"],
      type: "number_matching",
    };
    const approvalResponse = numberMatchingNotificationResponse(request);
    const onApprovalRequest = jest.fn();
    jest
      .mocked(Notifications.getLastNotificationResponse)
      .mockReturnValue(approvalResponse);

    const coldStart = await render(
      <MobilePushNotificationRouter onApprovalRequest={onApprovalRequest} />,
    );
    await waitFor(() => {
      expect(onApprovalRequest).toHaveBeenCalledWith({
        challengeId: "challenge-123",
        choices: ["14", "52", "87"],
      });
    });
    expect(coldStart).toBeTruthy();
  });

  it("routes number-matching notifications received while the app is open", async () => {
    const approvalResponse = numberMatchingNotificationResponse({
      challenge_id: "challenge-123",
      choices: ["14", "52", "87"],
      type: "number_matching",
    });
    jest.mocked(Notifications.getLastNotificationResponse).mockReturnValue(null);
    const onApprovalRequest = jest.fn();
    await render(
      <MobilePushNotificationRouter onApprovalRequest={onApprovalRequest} />,
    );
    const addListener = jest.mocked(
      Notifications.addNotificationResponseReceivedListener,
    );
    await waitFor(() => expect(addListener).toHaveBeenCalled());
    const listener = addListener.mock.calls.at(-1)?.[0];
    expect(listener).toBeDefined();
    listener?.(approvalResponse);
    expect(onApprovalRequest).toHaveBeenCalledWith({
      challengeId: "challenge-123",
      choices: ["14", "52", "87"],
    });
  });

  it("approves a number-matching request only after choosing a displayed number", async () => {
    const user = userEvent.setup();
    const approvals: unknown[] = [];
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.client",
      JSON.stringify({
        accessToken: "client-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "client-refresh",
      }),
    );
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      if (url.endsWith("/api/client/onboarding/security/status")) {
        return jsonResponse({
          allowed_factors: ["totp"],
          is_mfa_setup_complete: true,
          is_wallet_pin_setup: true,
          local_biometrics_enabled: false,
          recovery_codes_remaining: 8,
          registered_factors: [],
          role: "member",
        });
      }
      if (url.endsWith("/api/client/member/me")) {
        return jsonResponse({
          membership: {
            cbo: { id: "cbo-1", name: "Community" },
            id: "membership-1",
            status: "active",
          },
          profile: { first_name: "Miriam", last_name: "Member", phone: "" },
          profile_id: "profile-1",
        });
      }
      if (
        url.endsWith(
          "/api/client/onboarding/security/push/challenges/approve",
        )
      ) {
        approvals.push(JSON.parse(String(init?.body)));
        return jsonResponse({ approved: true });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await render(
      <MobileSessionProvider audience="client">
        <MobileNumberMatchingApproval
          challengeId="challenge-123"
          choices={["14", "52", "87"]}
          onCancel={() => {}}
        />
      </MobileSessionProvider>,
    );
    await app.findByText(
      "Choose the two-digit number shown on the other device.",
    );
    const matchingChoice = app.getByRole("button", { name: "52" });
    await waitFor(() => expect(matchingChoice).toBeEnabled());
    await user.press(matchingChoice);

    await app.findByText(
      "The request was approved. Return to the device where you started it.",
    );
    expect(approvals).toEqual([
      { challenge_id: "challenge-123", selected_number: "52" },
    ]);
  });

  it("recovers an invitation, skips optional KYC, and enters the invited workspace after security setup", async () => {
    const user = userEvent.setup();
    let invitationAttempts = 0;
    let profileComplete = false;
    let onboardingCompleted = false;
    const profile = {
      first_name: "",
      last_name: "",
      phone: "",
    };
    const securityStatus = {
      allowed_factors: ["totp"] as const,
      default_factor_type: "totp" as const,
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
      role: "member" as const,
    };
    const recoveryCodes = [
      "AAAA-BBBB-CCCC-DDDD",
      "EEEE-FFFF-GGGG-HHHH",
      "IIII-JJJJ-KKKK-LLLL",
      "MMMM-NNNN-OOOO-PPPP",
      "QQQQ-RRRR-SSSS-TTTT",
      "UUUU-VVVV-WWWW-XXXX",
      "YYYY-ZZZZ-1111-2222",
      "3333-4444-5555-6666",
    ];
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
          membership_status: onboardingCompleted ? "active" : "pending",
          missing_fields: profileComplete ? [] : ["first_name", "last_name", "phone"],
          onboarding_state: onboardingCompleted
            ? "active"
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
          access: "client-access",
          audience: "client",
          refresh: "client-refresh",
          user: { id: "member-user" },
        });
      }
      if (url.endsWith("/api/client/onboarding/security/status")) {
        return jsonResponse(securityStatus);
      }
      if (url.endsWith("/api/client/onboarding/security/setup-mfa")) {
        const payload = JSON.parse(String(init?.body)) as {
          verification_code?: string;
        };
        if (payload.verification_code) {
          securityStatus.registered_factors = [
            {
              factor_id: "member-factor",
              factor_type: "totp",
              is_primary_default: false,
              is_verified: true,
            },
          ];
          return jsonResponse({
            factor_id: "member-factor",
            factor_type: "totp",
            is_verified: true,
          });
        }
        return jsonResponse({
          factor_id: "member-factor",
          factor_type: "totp",
          otpauth_uri: "otpauth://totp/Undugu%20Vero:member",
          secret: "TEST-SECRET",
        });
      }
      if (url.endsWith("/api/client/onboarding/security/preferences")) {
        securityStatus.registered_factors[0]!.is_primary_default = true;
        return jsonResponse({
          default_factor_id: "member-factor",
          default_factor_type: "totp",
          local_biometrics_enabled: false,
        });
      }
      if (url.endsWith("/api/client/onboarding/security/wallet-pin")) {
        securityStatus.is_wallet_pin_setup = true;
        return jsonResponse({ saved: true });
      }
      if (
        url.endsWith(
          "/api/client/onboarding/security/generate-recovery-codes",
        )
      ) {
        securityStatus.recovery_codes_remaining = 8;
        return jsonResponse({ codes: recoveryCodes, remaining: 8 });
      }
      if (url.endsWith("/api/client/onboarding/security/complete")) {
        securityStatus.is_mfa_setup_complete = true;
        return jsonResponse({ is_mfa_setup_complete: true });
      }
      if (url.endsWith("/api/client/member/me")) {
        return jsonResponse({
          membership: {
            cbo: { id: "cbo-1", name: "Community" },
            group: { id: "group-1", name: "Community Group" },
            id: "membership-1",
            status: "active",
          },
          profile: { ...profile },
          profile_id: "member-profile",
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const firstLaunch = await renderClientApplication("/join");
    await firstLaunch.findByText("Join Undugu Vero Client");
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
    await firstLaunch.findByText("Enter Security Code");
    expect(
      await SecureStore.getItemAsync("undugu.auth.onboarding.challenge"),
    ).toBe("pending-onboarding-token");

    await firstLaunch.unmount();
    const resumedLaunch = await renderClientApplication("/login");
    await resumedLaunch.findByText("Enter Security Code");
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
    expect(
      resumedLaunch.getByRole("button", {
        name: "Choose KRA PIN document: optional",
      }),
    ).toBeTruthy();
    await user.press(resumedLaunch.getByRole("button", { name: "Back to profile" }));
    await resumedLaunch.findByText("Complete your profile");
    await user.press(
      resumedLaunch.getByRole("button", { name: "Save profile and continue" }),
    );
    await resumedLaunch.findByText("Identity documents");
    await user.press(
      resumedLaunch.getByRole("button", { name: "Skip KYC and review" }),
    );
    await resumedLaunch.findByText("Review and consent");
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
    await resumedLaunch.findByText("Set up sign-in security");
    await user.press(
      resumedLaunch.getByRole("button", { name: "Authenticator app" }),
    );
    await resumedLaunch.findByText(/Add this secret to your authenticator app/);
    await user.type(
      resumedLaunch.getByLabelText("Verification code"),
      "123456",
    );
    await user.press(
      resumedLaunch.getByRole("button", { name: "Verify factor" }),
    );
    await resumedLaunch.findByText("Choose your security preferences");
    await user.press(
      resumedLaunch.getByRole("button", { name: "Save and continue" }),
    );
    await resumedLaunch.findByText("Create a transaction PIN");
    await user.type(resumedLaunch.getByLabelText("Six-digit PIN"), "123456");
    await user.type(resumedLaunch.getByLabelText("Confirm PIN"), "123456");
    await user.press(resumedLaunch.getByRole("button", { name: "Save PIN" }));
    await resumedLaunch.findByText("Save your recovery codes");
    await resumedLaunch.findByText(recoveryCodes[0]!);
    await user.press(
      resumedLaunch.getByRole("button", { name: "I saved these codes" }),
    );
    await user.press(
      resumedLaunch.getByRole("button", { name: "Complete security setup" }),
    );
    await resumedLaunch.findByText("Welcome back");
    expect(
      resumedLaunch.getByText("Group member in Community"),
    ).toBeTruthy();
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.client"),
    ).toContain("client-access");
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.onboarding"),
    ).toBeNull();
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

  it("presents the Join and Log in choices on first launch", async () => {
    const user = userEvent.setup();
    const app = await render(<ClientWelcomeScreen />);

    expect(app.getByText("Undugu Vero Client")).toBeTruthy();
    expect(app.getByRole("button", { name: "Join" })).toBeTruthy();
    expect(app.getByRole("button", { name: "Sign in" })).toBeTruthy();
    await user.press(app.getByRole("button", { name: "Join" }));
    expect(router.push).toHaveBeenCalledWith("/join");
    await user.press(app.getByRole("button", { name: "Sign in" }));
    expect(router.push).toHaveBeenCalledWith("/login");
  });

  it("lets a Client reveal the password and opens the Join and recovery routes", async () => {
    const user = userEvent.setup();
    const app = await renderClientApplication("/login");

    await app.findByText("Undugu Vero Client");
    const password = app.getByLabelText("Password");
    expect(password.props.secureTextEntry).toBe(true);
    await user.press(app.getByRole("button", { name: "Show password" }));
    expect(password.props.secureTextEntry).toBe(false);
    expect(app.getByRole("link", { name: "Forgot password?" })).toBeTruthy();
    expect(app.getByRole("link", { name: "Join" })).toBeTruthy();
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
      if (url.endsWith("/api/client/onboarding/security/status")) {
        return jsonResponse({
          allowed_factors: ["totp", "passkey"],
          is_mfa_setup_complete: true,
          is_wallet_pin_setup: true,
          local_biometrics_enabled: false,
          recovery_codes_remaining: 8,
          registered_factors: [],
          role: "member",
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await renderClientApplication("/login");
    await app.findByText("Undugu Vero Client");
    await user.type(app.getByLabelText("Email address"), "member@example.test");
    await user.type(app.getByLabelText("Password"), "member-test-password");
    await user.press(app.getByRole("button", { name: "Sign in" }));

    await app.findByText("Welcome back");
    expect(app.getByText("Welcome, Miriam Member")).toBeTruthy();
    expect(app.getByText("Direct CBO membership")).toBeTruthy();
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.client"),
    ).toContain("client-access");
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.onboarding"),
    ).toBeNull();
  });

  it("completes the Client MFA, PIN, and recovery-code setup before workspace access", async () => {
    const user = userEvent.setup();
    const requests: Array<{ body: string; headers: Headers; url: string }> = [];
    const status = {
      allowed_factors: ["totp"] as const,
      default_factor_type: "totp" as const,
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
      role: "member" as const,
    };
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.client",
      JSON.stringify({
        accessToken: "client-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "client-refresh",
      }),
    );
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? init.body : "";
      requests.push({ body, headers: new Headers(init?.headers), url });
      if (url.endsWith("/api/client/onboarding/security/status")) {
        return jsonResponse(status);
      }
      if (url.endsWith("/api/client/onboarding/security/setup-mfa")) {
        const payload = JSON.parse(body) as {
          factor_id?: string;
          factor_type: "totp";
          verification_code?: string;
        };
        if (payload.verification_code) {
          status.registered_factors = [
            {
              factor_id: "factor-1",
              factor_type: "totp",
              is_primary_default: false,
              is_verified: true,
            },
          ];
          return jsonResponse({
            factor_id: "factor-1",
            factor_type: "totp",
            is_verified: true,
          });
        }
        return jsonResponse({
          factor_id: "factor-1",
          factor_type: "totp",
          otpauth_uri: "otpauth://totp/Undugu%20Vero:test",
          secret: "TEST-SECRET",
        });
      }
      if (url.endsWith("/api/client/onboarding/security/preferences")) {
        status.registered_factors[0]!.is_primary_default = true;
        return jsonResponse({
          default_factor_id: "factor-1",
          default_factor_type: "totp",
          local_biometrics_enabled: false,
        });
      }
      if (url.endsWith("/api/client/onboarding/security/wallet-pin")) {
        status.is_wallet_pin_setup = true;
        return jsonResponse({ saved: true });
      }
      if (
        url.endsWith(
          "/api/client/onboarding/security/generate-recovery-codes",
        )
      ) {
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
      if (url.endsWith("/api/client/onboarding/security/complete")) {
        status.is_mfa_setup_complete = true;
        return jsonResponse({ is_mfa_setup_complete: true });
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

    function SecurityApplication() {
      const { state } = useMobileSession();
      return state.kind === "security_setup" ? (
        <MobileSecuritySetup />
      ) : (
        <Text>{state.kind}</Text>
      );
    }

    const app = await render(
      <MobileSessionProvider audience="client">
        <SecurityApplication />
      </MobileSessionProvider>,
    );
    await app.findByText("Set up sign-in security");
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
    await app.findByText("client");

    const securityRequest = requests.find((request) =>
      request.url.endsWith("/api/client/onboarding/security/status"),
    );
    expect(securityRequest?.headers.get("X-Device-Telemetry")).toContain(
      `"device_id_hash":"${"a".repeat(64)}"`,
    );
    expect(
      await SecureStore.getItemAsync("undugu.auth.tokens.client"),
    ).not.toContain("123456");
    expect(
      requests.some((request) =>
        request.url.endsWith("/api/client/onboarding/security/complete"),
      ),
    ).toBe(true);
  });

  it("offers passkeys and completes native passkey registration when allowed", async () => {
    const user = userEvent.setup();
    const requests: Array<{ body: string; url: string }> = [];
    const status = {
      allowed_factors: ["totp", "passkey"] as const,
      default_factor_type: null,
      is_mfa_setup_complete: false,
      is_wallet_pin_setup: false,
      local_biometrics_enabled: false,
      recovery_codes_remaining: 0,
      registered_factors: [] as Array<{
        factor_id: string;
        factor_type: "passkey";
        is_primary_default: boolean;
        is_verified: boolean;
      }>,
      role: "member" as const,
    };
    const passkeyCredential: NativePasskeyResult = {
      authenticatorAttachment: "platform",
      clientExtensionResults: {},
      id: "native-credential-id",
      rawId: "native-credential-raw-id",
      response: {
        attestationObject: "attestation-object",
        clientDataJSON: "client-data-json",
        publicKey: "credential-public-key",
        publicKeyAlgorithm: -7,
        transports: ["internal"],
      },
      type: "public-key",
    };
    const nativePasskey = nativePasskeyMock().Passkey;
    nativePasskey.isSupported.mockReturnValue(true);
    nativePasskey.create.mockResolvedValue(passkeyCredential);
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.client",
      JSON.stringify({
        accessToken: "client-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "client-refresh",
      }),
    );
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? init.body : "";
      requests.push({ body, url });
      if (url.endsWith("/api/client/onboarding/security/status")) {
        return jsonResponse(status);
      }
      if (url.endsWith("/api/client/onboarding/security/setup-mfa")) {
        const payload = JSON.parse(body) as {
          factor_id?: string;
          factor_type: "passkey";
        };
        if (payload.factor_id) {
          status.registered_factors = [
            {
              factor_id: "passkey-factor",
              factor_type: "passkey",
              is_primary_default: false,
              is_verified: true,
            },
          ];
          return jsonResponse({
            factor_id: "passkey-factor",
            factor_type: "passkey",
            is_verified: true,
          });
        }
        return jsonResponse({
          creation_options: {
            authenticatorSelection: {
              residentKey: "preferred",
              userVerification: "required",
            },
            challenge: "server-issued-challenge",
            pubKeyCredParams: [{ alg: -7, type: "public-key" }],
            rp: { id: "passkeys.example.test", name: "Undugu Vero" },
            user: {
              displayName: "Test Member",
              id: "member-user-id",
              name: "member@example.test",
            },
          },
          factor_id: "passkey-factor",
          factor_type: "passkey",
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    function SecurityApplication() {
      const { state } = useMobileSession();
      return state.kind === "security_setup" ? (
        <MobileSecuritySetup />
      ) : (
        <Text>{state.kind}</Text>
      );
    }

    const app = await render(
      <MobileSessionProvider audience="client">
        <SecurityApplication />
      </MobileSessionProvider>,
    );
    await app.findByText("Set up sign-in security");
    await user.press(app.getByRole("button", { name: "Passkey" }));
    await app.findByText("Choose your security preferences");

    expect(nativePasskey.create).toHaveBeenCalledWith(
      expect.objectContaining({
        challenge: "server-issued-challenge",
        rp: { id: "passkeys.example.test", name: "Undugu Vero" },
        user: {
          displayName: "Test Member",
          id: "member-user-id",
          name: "member@example.test",
        },
      }),
    );
    const verificationRequest = requests.find((request) => {
      if (!request.url.endsWith("/api/client/onboarding/security/setup-mfa")) {
        return false;
      }
      return Boolean(
        (JSON.parse(request.body) as { credential_json?: unknown })
          .credential_json,
      );
    });
    expect(verificationRequest).toBeDefined();
    expect(JSON.parse(verificationRequest?.body ?? "{}")).toMatchObject({
      credential_json: {
        id: "native-credential-id",
        response: {
          attestationObject: "attestation-object",
          clientDataJSON: "client-data-json",
        },
      },
      factor_id: "passkey-factor",
      factor_type: "passkey",
    });
  });

  it("requires the device biometric binding before restoring a protected workspace", async () => {
    const user = userEvent.setup();
    const memberRequest = jest.fn();
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.client",
      JSON.stringify({
        accessToken: "client-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "client-refresh",
      }),
    );
    await SecureStore.setItemAsync(
      "undugu.security.biometric-binding",
      "device-binding",
    );
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/client/onboarding/security/status")) {
        return jsonResponse({
          allowed_factors: ["totp"],
          is_mfa_setup_complete: true,
          is_wallet_pin_setup: true,
          local_biometrics_enabled: true,
          recovery_codes_remaining: 8,
          registered_factors: [],
          role: "member",
        });
      }
      if (url.endsWith("/api/client/member/me")) {
        memberRequest();
        return jsonResponse({
          membership: {
            cbo: { id: "cbo-1", name: "Community" },
            id: "membership-1",
            status: "active",
          },
          profile: { first_name: "Miriam", last_name: "Member", phone: "" },
          profile_id: "profile-1",
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    function BiometricApplication() {
      const { state } = useMobileSession();
      return state.kind === "biometric_reentry" ? (
        <MobileBiometricReentry />
      ) : (
        <Text>{state.kind}</Text>
      );
    }

    const app = await render(
      <MobileSessionProvider audience="client">
        <BiometricApplication />
      </MobileSessionProvider>,
    );
    await app.findByText("Unlock Undugu Vero");
    expect(memberRequest).not.toHaveBeenCalled();
    await user.press(
      app.getByRole("button", { name: "Unlock with biometrics" }),
    );
    await app.findByText("client");
    expect(memberRequest).toHaveBeenCalledTimes(1);
  });

  it("validates an email before requesting a password reset", async () => {
    const user = userEvent.setup();
    jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
    const resetRequest = jest.fn();
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      if (url.endsWith("/api/users/auth/forgot-password")) {
        resetRequest(JSON.parse(String(init?.body)));
        return jsonResponse({
          message:
            "If an account with that email exists, a password reset link has been sent.",
        });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await render(
      <MobileSessionProvider audience="client">
        <MobilePasswordRecovery onBackToLogin={() => {}} token="" />
      </MobileSessionProvider>,
    );
    const submitButton = app.getByRole("button", { name: "Send reset link" });

    expect(submitButton).toBeDisabled();
    await user.type(app.getByLabelText("Email address"), "member@example.test");
    expect(submitButton).toBeEnabled();
    await user.press(submitButton);

    await waitFor(() => {
      expect(resetRequest).toHaveBeenCalledWith({
        email: "member@example.test",
      });
    });
    expect(
      app.getByText(
        "If an account with that email exists, a password reset link has been sent.",
      ),
    ).toBeTruthy();
  });

  it("submits a reset token only after password requirements and confirmation pass", async () => {
    const user = userEvent.setup();
    const resetRequest = jest.fn();
    jest
      .spyOn(Linking, "getInitialURL")
      .mockResolvedValue(
        "undugu-client://password-reset#token=signed-reset-token",
      );
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      if (url.endsWith("/api/users/auth/reset-password")) {
        resetRequest(JSON.parse(String(init?.body)));
        return jsonResponse({ message: "Your password has been reset successfully." });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await render(
      <MobileSessionProvider audience="client">
        <MobilePasswordRecovery
          onBackToLogin={() => {}}
          token=""
        />
      </MobileSessionProvider>,
    );
    const passwordField = await app.findByLabelText("New password");
    const submitButton = app.getByRole("button", { name: "Reset password" });

    expect(submitButton).toBeDisabled();
    await user.type(passwordField, "SecurePassphrase123!");
    await user.type(
      app.getByLabelText("Confirm new password"),
      "SecurePassphrase123?",
    );
    expect(submitButton).toBeDisabled();
    await user.clear(app.getByLabelText("Confirm new password"));
    await user.type(
      app.getByLabelText("Confirm new password"),
      "SecurePassphrase123!",
    );
    expect(submitButton).toBeEnabled();
    await user.press(submitButton);

    await waitFor(() => {
      expect(resetRequest).toHaveBeenCalledWith({
        confirm_password: "SecurePassphrase123!",
        new_password: "SecurePassphrase123!",
        token: "signed-reset-token",
      });
    });
    expect(
      app.getByText("Your password has been reset successfully."),
    ).toBeTruthy();
  });

  it("resets the personal transaction PIN using a single-use recovery code", async () => {
    const user = userEvent.setup();
    const requests: Array<{ body: unknown; url: string }> = [];
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.client",
      JSON.stringify({
        accessToken: "client-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "client-refresh",
      }),
    );
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      if (init?.method === "POST") {
        const body = typeof init.body === "string" ? JSON.parse(init.body) : {};
        requests.push({ body, url });
      }
      if (url.endsWith("/api/client/onboarding/security/status")) {
        return jsonResponse({
          allowed_factors: ["totp"],
          is_mfa_setup_complete: true,
          is_wallet_pin_setup: true,
          local_biometrics_enabled: false,
          recovery_codes_remaining: 8,
          registered_factors: [],
          role: "member",
        });
      }
      if (url.endsWith("/api/client/member/me")) {
        return jsonResponse({
          membership: {
            cbo: { id: "cbo-1", name: "Community" },
            id: "membership-1",
            status: "active",
          },
          profile: { first_name: "Miriam", last_name: "Member", phone: "" },
          profile_id: "profile-1",
        });
      }
      if (
        url.endsWith(
          "/api/client/onboarding/security/wallet-pin/reset/request",
        )
      ) {
        return jsonResponse({
          expires_in_seconds: 300,
          reset_token: "single-use-reset-token",
        });
      }
      if (
        url.endsWith(
          "/api/client/onboarding/security/wallet-pin/reset/confirm",
        )
      ) {
        return jsonResponse({ reset: true });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await render(
      <MobileSessionProvider audience="client">
        <MobileWalletPinManagement onDone={() => {}} />
      </MobileSessionProvider>,
    );
    await user.press(app.getByRole("button", { name: "Reset forgotten PIN" }));
    await user.type(
      app.getByLabelText("Recovery code"),
      "ABCD-EFGH-IJKL-MNOP",
    );
    await user.press(app.getByRole("button", { name: "Verify identity" }));
    await user.type(
      await app.findByLabelText("New six-digit PIN"),
      "654321",
    );
    await user.type(app.getByLabelText("Confirm new PIN"), "654321");
    await user.press(
      app.getByRole("button", { name: "Save transaction PIN" }),
    );

    await app.findByText("Your transaction PIN has been updated.");
    expect(requests).toEqual(
      expect.arrayContaining([
        {
          body: { recovery_code: "ABCD-EFGH-IJKL-MNOP" },
          url: "https://api.example.test/api/client/onboarding/security/wallet-pin/reset/request",
        },
        {
          body: {
            pin: "654321",
            pin_confirmation: "654321",
            reset_token: "single-use-reset-token",
          },
          url: "https://api.example.test/api/client/onboarding/security/wallet-pin/reset/confirm",
        },
      ]),
    );
  });

  it("requires step-up authentication before changing the personal PIN", async () => {
    const user = userEvent.setup();
    const requests: Array<{
      body: unknown;
      headers: Headers;
      url: string;
    }> = [];
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.client",
      JSON.stringify({
        accessToken: "client-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "client-refresh",
      }),
    );
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
      if (init?.method === "POST") {
        requests.push({ body, headers: new Headers(init.headers), url });
      }
      if (url.endsWith("/api/client/onboarding/security/status")) {
        return jsonResponse({
          allowed_factors: ["totp"],
          is_mfa_setup_complete: true,
          is_wallet_pin_setup: true,
          local_biometrics_enabled: false,
          recovery_codes_remaining: 8,
          registered_factors: [],
          role: "member",
        });
      }
      if (url.endsWith("/api/client/member/me")) {
        return jsonResponse({
          membership: {
            cbo: { id: "cbo-1", name: "Community" },
            id: "membership-1",
            status: "active",
          },
          profile: { first_name: "Miriam", last_name: "Member", phone: "" },
          profile_id: "profile-1",
        });
      }
      if (
        url.endsWith("/api/client/onboarding/security/step-up/verify")
      ) {
        return jsonResponse({
          expires_in_seconds: 300,
          step_up_token: "step-up-grant",
        });
      }
      if (
        url.endsWith(
          "/api/client/onboarding/security/wallet-pin/change",
        )
      ) {
        return jsonResponse({ changed: true });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await render(
      <MobileSessionProvider audience="client">
        <MobileWalletPinManagement onDone={() => {}} />
      </MobileSessionProvider>,
    );
    await user.press(app.getByRole("button", { name: "Change transaction PIN" }));
    await user.type(app.getByLabelText("Account password"), "account-password");
    await user.type(app.getByLabelText("Authenticator code"), "123456");
    await user.press(app.getByRole("button", { name: "Verify identity" }));
    await user.type(await app.findByLabelText("Current PIN"), "123456");
    await user.type(app.getByLabelText("New six-digit PIN"), "654321");
    await user.type(app.getByLabelText("Confirm new PIN"), "654321");
    await user.press(
      app.getByRole("button", { name: "Save transaction PIN" }),
    );

    await app.findByText("Your transaction PIN has been updated.");
    const stepUpRequest = requests.find(({ url }) =>
      url.endsWith("/api/client/onboarding/security/step-up/verify"),
    );
    const changeRequest = requests.find(({ url }) =>
      url.endsWith("/api/client/onboarding/security/wallet-pin/change"),
    );
    expect(stepUpRequest?.body).toEqual({
      password: "account-password",
      recovery_code: null,
      scope: "wallet.pin.change",
      totp_code: "123456",
    });
    expect(changeRequest?.body).toEqual({
      current_pin: "123456",
      pin: "654321",
      pin_confirmation: "654321",
    });
    expect(changeRequest?.headers.get("X-Step-Up-Token")).toBe("step-up-grant");
  });

  it("waits for a trusted-device push approval before changing the personal PIN", async () => {
    const user = userEvent.setup();
    let challengeStatusCalls = 0;
    const requests: Array<{
      body: unknown;
      headers: Headers;
      method: string;
      url: string;
    }> = [];
    await SecureStore.setItemAsync(
      "undugu.auth.tokens.client",
      JSON.stringify({
        accessToken: "client-access",
        expiresAt: Date.now() + 60_000,
        refreshToken: "client-refresh",
      }),
    );
    globalThis.fetch = jest.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
      requests.push({
        body,
        headers: new Headers(init?.headers),
        method: init?.method ?? "GET",
        url,
      });
      if (url.endsWith("/api/client/onboarding/security/status")) {
        return jsonResponse({
          allowed_factors: ["totp"],
          is_mfa_setup_complete: true,
          is_wallet_pin_setup: true,
          local_biometrics_enabled: false,
          recovery_codes_remaining: 8,
          registered_factors: [],
          role: "member",
        });
      }
      if (url.endsWith("/api/client/member/me")) {
        return jsonResponse({
          membership: {
            cbo: { id: "cbo-1", name: "Community" },
            id: "membership-1",
            status: "active",
          },
          profile: { first_name: "Miriam", last_name: "Member", phone: "" },
          profile_id: "profile-1",
        });
      }
      if (
        url.endsWith("/api/client/onboarding/security/push/challenges")
      ) {
        return jsonResponse({
          challenge_id: "challenge-123",
          expires_at: "2026-01-01T00:05:00Z",
          number: "52",
        });
      }
      if (
        url.endsWith(
          "/api/client/onboarding/security/push/challenges/challenge-123",
        )
      ) {
        challengeStatusCalls += 1;
        return jsonResponse({
          expires_at: "2026-01-01T00:05:00Z",
          operation: "wallet.pin.change",
          status: challengeStatusCalls === 1 ? "pending" : "approved",
        });
      }
      if (
        url.endsWith("/api/client/onboarding/security/step-up/push-grant")
      ) {
        return jsonResponse({
          expires_in_seconds: 300,
          step_up_token: "push-step-up-grant",
        });
      }
      if (
        url.endsWith("/api/client/onboarding/security/wallet-pin/change")
      ) {
        return jsonResponse({ changed: true });
      }
      return jsonResponse({ detail: "Unexpected test request." }, 404);
    }) as typeof fetch;

    const app = await render(
      <MobileSessionProvider audience="client">
        <MobileWalletPinManagement onDone={() => {}} />
      </MobileSessionProvider>,
    );
    await user.press(app.getByRole("button", { name: "Change transaction PIN" }));
    await user.press(
      app.getByRole("button", {
        name: "Approve on another trusted device",
      }),
    );
    await user.type(await app.findByLabelText("Current PIN"), "123456");
    await user.type(await app.findByLabelText("New six-digit PIN"), "654321");
    await user.type(app.getByLabelText("Confirm new PIN"), "654321");
    await user.press(
      app.getByRole("button", { name: "Save transaction PIN" }),
    );
    await app.findByText("Your transaction PIN has been updated.");

    const challengeRequest = requests.find(({ url, method }) =>
      url.endsWith("/api/client/onboarding/security/push/challenges") &&
      method === "POST",
    );
    const grantRequest = requests.find(({ url }) =>
      url.endsWith("/api/client/onboarding/security/step-up/push-grant"),
    );
    const changeRequest = requests.find(({ url }) =>
      url.endsWith("/api/client/onboarding/security/wallet-pin/change"),
    );
    expect(challengeRequest?.body).toEqual({
      operation: "wallet.pin.change",
    });
    expect(grantRequest?.body).toEqual({
      challenge_id: "challenge-123",
      scope: "wallet.pin.change",
    });
    expect(challengeStatusCalls).toBeGreaterThanOrEqual(2);
    expect(changeRequest?.headers.get("X-Step-Up-Token")).toBe(
      "push-step-up-grant",
    );
    expect(
      requests.some(({ url }) =>
        url.endsWith("/api/client/onboarding/security/step-up/verify"),
      ),
    ).toBe(false);
  });
});
