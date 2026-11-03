import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { AppState, Linking } from "react-native";
import {
  MobileInvitationScreen,
  MobileSessionProvider,
  createMobileServices,
} from "@undugu/mobile-runtime";
import { createMemorySessionStorage } from "@undugu/auth";
import type { OnboardingStateResponse } from "@undugu/contracts";

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000001"),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
  setItemAsync: jest.fn(async () => undefined),
}));
// This complete native security journey crosses several async render/network stages.
jest.setTimeout(15000);

const audience = "client" as const;
const secret = "JBSWY3DPEHPK3PXP";
const recovery = Array.from({ length: 10 }, (_, i) => `recovery-code-${i}`);
const continuation = {
  access_token: "C".repeat(43),
  audience,
  purpose: "onboarding",
  session_id: "00000000-0000-4000-8000-000000000001",
  user_id: "00000000-0000-4000-8000-000000000002",
  expires_at: "2099-01-01T00:00:00Z",
  next_action: "verify_totp",
};
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
function harness(
  options: {
    enrollmentGate?: Promise<void>;
    confirmGate?: Promise<void>;
    pinGate?: Promise<void>;
    configured?: boolean;
    acknowledged?: boolean;
    confirmError?: boolean;
  } = {},
) {
  let verified = !!options.configured,
    acknowledged = !!options.acknowledged,
    pin = false,
    version = 1;
  const state = (): OnboardingStateResponse => ({
    user_id: continuation.user_id,
    audience,
    purpose: "onboarding",
    email_verified: true,
    legal_current: true,
    state_version: version,
    next_action: "verify_totp",
    verification: null,
    allowed_actions: ["verify_totp"],
    profile: {
      first_name: "Amina",
      middle_name: null,
      last_name: "Member",
      phone: "+254712345678",
      email: "member@example.test",
      email_verified: true,
      revision: 1,
    },
    gates: {
      email_verified: true,
      privacy_policy_current: true,
      terms_of_service_current: true,
      profile_complete: true,
      totp_verified: verified,
      recovery_codes_acknowledged: acknowledged,
      wallet_pin_configured: pin,
    },
    capabilities: {
      profile: true,
      kyc: false,
      totp: true,
      wallet_pin: true,
      complete: false,
    },
  });
  const fetchImpl = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const base = `/api/v1/onboarding/${audience}`;
      if (path === "/api/v1/legal/current")
        return Response.json({ documents: [] });
      if (path === base + "/state") return Response.json(state());
      if (path === base + "/totp/enrollment") {
        await options.enrollmentGate;
        return Response.json({
          enrollment_id: "enrollment",
          expires_at: "2099-01-01T00:00:00Z",
          secret,
          otpauth_uri: `otpauth://totp/Undugu?secret=${secret}`,
        });
      }
      if (path === base + "/totp/confirm") {
        await options.confirmGate;
        if (options.confirmError)
          return Response.json(
            {
              error: {
                code: "totp_invalid",
                message: "Authenticator code is incorrect",
                request_id: "request",
              },
            },
            { status: 422 },
          );
        verified = true;
        version++;
        return Response.json({ bundle_id: "bundle", codes: recovery });
      }
      if (path === base + "/totp/prove")
        return Response.json({ verified: true });
      if (path === base + "/recovery/regenerate") {
        verified = true;
        acknowledged = false;
        version++;
        return Response.json({ bundle_id: "replacement", codes: recovery });
      }
      if (path === base + "/recovery/acknowledge") {
        expect(JSON.parse(String(init?.body))).toEqual({
          bundle_id: "bundle",
          acknowledged: true,
        });
        acknowledged = true;
        version++;
        return Response.json(state());
      }
      if (path === base + "/wallet-pin") {
        await options.pinGate;
        expect(JSON.parse(String(init?.body))).toEqual({
          pin: "123456",
          confirmation: "123456",
        });
        pin = true;
        version++;
        return Response.json(state());
      }
      if (path === "/api/v1/auth/logout")
        return new Response(null, { status: 204 });
      throw new Error(`Unexpected request ${path}`);
    },
  );
  const storage = createMemorySessionStorage(continuation);
  const services = createMobileServices(audience, {
    baseUrl: "https://api.example",
    storage,
    fetchImpl,
  });
  return { services, storage, fetchImpl };
}
async function mount(options: Parameters<typeof harness>[0] = {}) {
  jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
  const env = harness(options);
  const screen = await render(
    <MobileSessionProvider audience={audience} services={env.services}>
      <MobileInvitationScreen />
    </MobileSessionProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByText(
        options.configured
          ? "Verify your authenticator"
          : "Secure your account",
      ),
    ).toBeTruthy(),
  );
  return { ...env, screen };
}
async function enroll(screen: Awaited<ReturnType<typeof mount>>["screen"]) {
  await fireEvent.press(
    screen.getByRole("button", { name: "Set up authenticator" }),
  );
  await waitFor(() => expect(screen.getByText(secret)).toBeTruthy());
  await fireEvent.changeText(
    screen.getByLabelText("Authenticator code"),
    "123456",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Verify authenticator" }),
  );
  await waitFor(() =>
    expect(screen.getByText("Save your recovery codes")).toBeTruthy(),
  );
}
it("enrolls TOTP, explicitly acknowledges the displayed bundle, then sets a mandatory six-digit PIN", async () => {
  const { screen, storage, fetchImpl } = await mount();
  await enroll(screen);
  expect(screen.queryByText(secret)).toBeNull();
  expect(screen.getByText(recovery[0]!)).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Continue to Wallet PIN" }).props
      .accessibilityState.disabled,
  ).toBe(true);
  await fireEvent.press(
    screen.getByRole("checkbox", {
      name: "I saved these recovery codes somewhere safe",
    }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Continue to Wallet PIN" }),
  );
  await waitFor(() =>
    expect(screen.getByText("Set your Wallet PIN")).toBeTruthy(),
  );
  expect(screen.queryByText(recovery[0]!)).toBeNull();
  await fireEvent.changeText(
    screen.getByLabelText("Wallet PIN (6 digits)"),
    "123456",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Confirm Wallet PIN"),
    "123456",
  );
  expect(
    screen.getByLabelText("Wallet PIN (6 digits)").props.secureTextEntry,
  ).toBe(true);
  await fireEvent.press(
    screen.getByRole("button", { name: "Save Wallet PIN" }),
  );
  await waitFor(() =>
    expect(screen.getByText("Security setup saved")).toBeTruthy(),
  );
  const saved = JSON.stringify(await storage.get());
  expect(saved).not.toContain(secret);
  expect(saved).not.toContain("recovery-code");
  expect(saved).not.toContain("123456");
  expect(
    fetchImpl.mock.calls.every(([url]) =>
      String(url).startsWith("https://api.example/api/v1/"),
    ),
  ).toBe(true);
});
it.each(["enrollment", "recovery"] as const)(
  "does not reveal late %s material after local session removal",
  async (stage) => {
    const gate = deferred<void>();
    const { screen, storage } = await mount(
      stage === "enrollment"
        ? { enrollmentGate: gate.promise }
        : { confirmGate: gate.promise },
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Set up authenticator" }),
    );
    if (stage === "recovery") {
      await waitFor(() => expect(screen.getByText(secret)).toBeTruthy());
      await fireEvent.changeText(
        screen.getByLabelText("Authenticator code"),
        "123456",
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Verify authenticator" }),
      );
    }
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Remove setup session from this device",
      }),
    );
    await waitFor(() =>
      expect(screen.getByText("Join with an invitation")).toBeTruthy(),
    );
    await act(async () => gate.resolve());
    expect(screen.queryByText(secret)).toBeNull();
    expect(screen.queryByText(recovery[0]!)).toBeNull();
    expect(await storage.get()).toBeNull();
  },
);
it("requires fresh authenticator proof before replacing a lost recovery bundle", async () => {
  const { screen, fetchImpl } = await mount({ configured: true });
  expect(screen.queryByText(secret)).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Set up authenticator" }),
  ).toBeNull();
  await fireEvent.changeText(
    screen.getByLabelText("Authenticator code"),
    "654321",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Verify authenticator" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", {
        name: "Generate replacement recovery codes",
      }),
    ).toBeTruthy(),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Generate replacement recovery codes" }),
  );
  await waitFor(() =>
    expect(screen.getByText("Save your recovery codes")).toBeTruthy(),
  );
  expect(
    fetchImpl.mock.calls.some(([url]) =>
      String(url).endsWith("/totp/enrollment"),
    ),
  ).toBe(false);
});

it("keeps an incorrect authenticator code unverified and never displays recovery material", async () => {
  const { screen, storage } = await mount({ confirmError: true });
  await fireEvent.press(
    screen.getByRole("button", { name: "Set up authenticator" }),
  );
  await waitFor(() => expect(screen.getByText(secret)).toBeTruthy());
  await fireEvent.changeText(
    screen.getByLabelText("Authenticator code"),
    "000000",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Verify authenticator" }),
  );
  await waitFor(() =>
    expect(screen.getByText("Authenticator code is incorrect")).toBeTruthy(),
  );
  expect(screen.queryByText(recovery[0]!)).toBeNull();
  expect(screen.queryByText("Set your Wallet PIN")).toBeNull();
  expect(JSON.stringify(await storage.get())).not.toContain(secret);
});

it("cannot restore pending PIN setup after local session removal", async () => {
  const gate = deferred<void>();
  const { screen, storage } = await mount({ pinGate: gate.promise });
  await enroll(screen);
  await fireEvent.press(
    screen.getByRole("checkbox", {
      name: "I saved these recovery codes somewhere safe",
    }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Continue to Wallet PIN" }),
  );
  await waitFor(() =>
    expect(screen.getByText("Set your Wallet PIN")).toBeTruthy(),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Wallet PIN (6 digits)"),
    "123456",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Confirm Wallet PIN"),
    "123456",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Save Wallet PIN" }),
  );
  await fireEvent.press(
    screen.getByRole("button", {
      name: "Remove setup session from this device",
    }),
  );
  await waitFor(() =>
    expect(screen.getByText("Join with an invitation")).toBeTruthy(),
  );
  await act(async () => gate.resolve());
  expect(screen.queryByText("Security setup saved")).toBeNull();
  expect(await storage.get()).toBeNull();
});

it("clears one-time material when the app backgrounds and ignores its delayed replacement", async () => {
  let onChange:
    | ((state: import("react-native").AppStateStatus) => void)
    | undefined;
  const listener = jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation((type, callback) => {
      if (type === "change") onChange = callback;
      return { remove: jest.fn() };
    });
  const gate = deferred<void>();
  const { screen } = await mount({ enrollmentGate: gate.promise });
  await fireEvent.press(
    screen.getByRole("button", { name: "Set up authenticator" }),
  );
  await act(async () => onChange?.("background"));
  await act(async () => gate.resolve());
  expect(screen.queryByText(secret)).toBeNull();
  expect(screen.queryByText(recovery[0]!)).toBeNull();
  listener.mockRestore();
});
