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
const enrollmentId = "00000000-0000-4000-8000-000000000101";
const bundleId = "00000000-0000-4000-8000-000000000102";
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
          enrollment_id: enrollmentId,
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
        return Response.json({ bundle_id: bundleId, codes: recovery });
      }
      if (path === base + "/totp/prove")
        return Response.json({ verified: true });
      if (path === base + "/recovery/regenerate") {
        verified = true;
        acknowledged = false;
        version++;
        return Response.json({ bundle_id: enrollmentId, codes: recovery });
      }
      if (path === base + "/recovery/acknowledge") {
        expect(JSON.parse(String(init?.body))).toEqual({
          bundle_id: bundleId,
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
          : "Add another layer of security.",
      ),
    ).toBeTruthy(),
  );
  return { ...env, screen };
}
async function enroll(screen: Awaited<ReturnType<typeof mount>>["screen"]) {
  await fireEvent.press(
    screen.getByRole("button", { name: "Set up authenticator" }),
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Authenticator setup key").props.value).toBe(
      secret,
    ),
  );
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
  expect(
    fetchImpl.mock.calls.filter(([url]) =>
      String(url).endsWith("/totp/confirm"),
    ),
  ).toHaveLength(1);
  expect(screen.queryByText(secret)).toBeNull();
  expect(screen.getByText(recovery[0]!)).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Hide recovery codes" }),
  );
  expect(screen.queryByText(recovery[0]!)).toBeNull();
  await fireEvent.press(
    screen.getByRole("button", { name: "Show recovery codes" }),
  );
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
it("does not issue a second recovery bundle when authenticator confirmation is tapped twice", async () => {
  const gate = deferred<void>();
  const { screen, fetchImpl } = await mount({ confirmGate: gate.promise });
  await fireEvent.press(
    screen.getByRole("button", { name: "Set up authenticator" }),
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Authenticator setup key").props.value).toBe(
      secret,
    ),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Authenticator code"),
    "123456",
  );
  const confirmButton = screen.getByRole("button", {
    name: "Verify authenticator",
  });
  await fireEvent.press(confirmButton);
  await fireEvent.press(confirmButton);
  expect(
    fetchImpl.mock.calls.filter(([url]) =>
      String(url).endsWith("/totp/confirm"),
    ),
  ).toHaveLength(1);
  await act(async () => gate.resolve());
  await waitFor(() =>
    expect(screen.getByText("Save your recovery codes")).toBeTruthy(),
  );
  expect(
    fetchImpl.mock.calls.filter(([url]) =>
      String(url).endsWith("/totp/confirm"),
    ),
  ).toHaveLength(1);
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
      await waitFor(() =>
        expect(
          screen.getByLabelText("Authenticator setup key").props.value,
        ).toBe(secret),
      );
      await fireEvent.changeText(
        screen.getByLabelText("Authenticator code"),
        "123456",
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Verify authenticator" }),
      );
    }
    await fireEvent.press(screen.getByRole("button", { name: "Need help?" }));
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Cancel setup on this device",
      }),
    );
    await waitFor(() =>
      expect(screen.getByText("Your invitation starts here.")).toBeTruthy(),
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
        name: "Replace recovery codes",
      }),
    ).toBeTruthy(),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Replace recovery codes" }),
  );
  await waitFor(() =>
    expect(screen.getByText("Save replacement recovery codes")).toBeTruthy(),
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
  await waitFor(() =>
    expect(screen.getByLabelText("Authenticator setup key").props.value).toBe(
      secret,
    ),
  );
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
  await fireEvent.press(screen.getByRole("button", { name: "Need help?" }));
  await fireEvent.press(
    screen.getByRole("button", {
      name: "Cancel setup on this device",
    }),
  );
  await waitFor(() =>
    expect(screen.getByText("Your invitation starts here.")).toBeTruthy(),
  );
  await act(async () => gate.resolve());
  expect(screen.queryByText("Security setup saved")).toBeNull();
  expect(await storage.get()).toBeNull();
});

it("continues the same authenticator enrollment after returning from the authenticator app", async () => {
  let onChange: ((state: import("react-native").AppStateStatus) => void) | undefined;
  const listener = jest.spyOn(AppState, "addEventListener").mockImplementation((type, callback) => {
    if (type === "change") onChange = callback;
    return { remove: jest.fn() };
  });
  const { screen, fetchImpl, storage } = await mount();
  try {
    await fireEvent.press(screen.getByRole("button", { name: "Set up authenticator" }));
    await waitFor(() => expect(screen.getByLabelText("Authenticator setup key").props.value).toBe(secret));
    await act(async () => onChange?.("background"));
    expect(screen.queryByLabelText("Authenticator setup key")).toBeNull();
    await act(async () => onChange?.("active"));
    expect(screen.queryByRole("button", { name: "Set up authenticator" })).toBeNull();
    expect(screen.queryByLabelText("Authenticator setup key")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Show setup key" }));
    expect(screen.getByLabelText("Authenticator setup key").props.value).toBe(secret);
    const code = screen.getByLabelText("Authenticator code");
    await fireEvent.changeText(code, "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Verify authenticator" }));
    await waitFor(() => expect(screen.getByText("Save your recovery codes")).toBeTruthy());
    const requests = fetchImpl.mock.calls;
    expect(requests.filter(([url]) => String(url).endsWith("/totp/enrollment"))).toHaveLength(1);
    const confirmation = requests.find(([url]) => String(url).endsWith("/totp/confirm"));
    expect(JSON.parse(String(confirmation?.[1]?.body))).toEqual({ enrollment_id: enrollmentId, code: "123456" });
    expect(JSON.stringify(await storage.get())).not.toContain(secret);
  } finally {
    listener.mockRestore();
  }
});

it("clears one-time material when the app backgrounds and ignores its delayed replacement", async () => {
  let onChange:
    ((state: import("react-native").AppStateStatus) => void) | undefined;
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

const mockCopySecurityText = jest.fn();
const mockChooseRecoveryFolder = jest.fn();
jest.mock("expo-clipboard", () => ({
  setStringAsync: (...args: unknown[]) => mockCopySecurityText(...args),
}));
jest.mock("expo-file-system", () => ({
  Directory: { pickDirectoryAsync: () => mockChooseRecoveryFolder() },
}));

it("copies the authenticator key only on request with sensitive clipboard options", async () => {
  mockCopySecurityText.mockReset().mockResolvedValue(true);
  const { screen } = await mount();
  await fireEvent.press(
    screen.getByRole("button", { name: "Set up authenticator" }),
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Authenticator setup key").props.value).toBe(
      secret,
    ),
  );
  expect(mockCopySecurityText).not.toHaveBeenCalled();
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Copy setup key" }).props
        .accessibilityState.disabled,
    ).toBe(false),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Copy setup key" }));
  await waitFor(() =>
    expect(mockCopySecurityText).toHaveBeenCalledWith(secret, {
      android: { isSensitive: true },
      ios: { localOnly: true, expiresAt: expect.any(Date) },
    }),
  );
  expect(screen.queryByText(recovery[0]!)).toBeNull();
});

it("copies recovery codes without checking the saved box or acknowledging the bundle", async () => {
  mockCopySecurityText.mockReset().mockResolvedValue(true);
  const { screen, fetchImpl } = await mount();
  await enroll(screen);
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Copy recovery codes" }).props
        .accessibilityState.disabled,
    ).toBe(false),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Copy recovery codes" }),
  );
  await waitFor(() =>
    expect(mockCopySecurityText).toHaveBeenCalledWith(
      recovery.join("\n") + "\n",
      expect.any(Object),
    ),
  );
  expect(
    screen.getByRole("checkbox", {
      name: "I saved these recovery codes somewhere safe",
    }).props.accessibilityState.checked,
  ).toBe(false);
  expect(
    fetchImpl.mock.calls.some(([url]) =>
      String(url).endsWith("/recovery/acknowledge"),
    ),
  ).toBe(false);
});

it("exports codes.txt across the native folder picker, hides plaintext, then acknowledges the same bundle only after fresh proof", async () => {
  const listeners = new Set<
    (value: import("react-native").AppStateStatus) => void
  >();
  const subscription = jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation((event, callback) => {
      if (event === "change") listeners.add(callback);
      return {
        remove: () => {
          listeners.delete(callback);
        },
      };
    });
  const chosen = deferred<{
    list(): [];
    createFile(
      name: string,
      mime: string,
    ): { write(value: string): Promise<void>; delete(): void };
  }>();
  const write = jest.fn(async (_value: string) => undefined);
  const createFile = jest.fn((name: string, mime: string) => {
    expect(name).toBe("codes.txt");
    expect(mime).toBe("text/plain");
    return { write, delete: jest.fn() };
  });
  mockChooseRecoveryFolder.mockReset().mockReturnValue(chosen.promise);
  try {
    const { screen, fetchImpl, storage } = await mount();
    await enroll(screen);
    await fireEvent.press(
      screen.getByRole("button", { name: "Download codes.txt" }),
    );
    await waitFor(() => expect(mockChooseRecoveryFolder).toHaveBeenCalled());
    expect(
      screen.getByRole("checkbox", {
        name: "I saved these recovery codes somewhere safe",
      }).props.accessibilityState,
    ).toEqual({ checked: false, disabled: true });
    await act(async () => {
      for (const listener of listeners) listener("background");
    });
    expect(screen.queryByText(recovery[0]!)).toBeNull();
    await act(async () => {
      chosen.resolve({ list: () => [], createFile });
    });
    await waitFor(() =>
      expect(write).toHaveBeenCalledWith(recovery.join("\n") + "\n"),
    );
    await act(async () => {
      for (const listener of listeners) listener("active");
    });
    await waitFor(() =>
      expect(
        screen.getByText("Recovery codes saved to codes.txt."),
      ).toBeTruthy(),
    );
    expect(screen.queryByText(recovery[0]!)).toBeNull();
    expect(
      fetchImpl.mock.calls.some(([url]) =>
        String(url).endsWith("/recovery/acknowledge"),
      ),
    ).toBe(false);
    await fireEvent.changeText(
      screen.getByLabelText("Authenticator code"),
      "654321",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Verify authenticator" }),
    );
    await waitFor(() =>
      expect(screen.queryByLabelText("Authenticator code")).toBeNull(),
    );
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
    expect(JSON.stringify(await storage.get())).not.toContain("recovery-code-");
  } finally {
    subscription.mockRestore();
  }
});

it.each(["cancel", "failure"] as const)(
  "does not claim recovery codes were saved after picker %s",
  async (outcome) => {
    mockChooseRecoveryFolder
      .mockReset()
      .mockRejectedValue(
        outcome === "cancel"
          ? { code: "ERR_PICKER_CANCELLED" }
          : new Error("private provider detail"),
      );
    const { screen, fetchImpl } = await mount();
    await enroll(screen);
    await fireEvent.press(
      screen.getByRole("button", { name: "Download codes.txt" }),
    );
    await waitFor(() => expect(mockChooseRecoveryFolder).toHaveBeenCalled());
    await waitFor(() =>
      expect(
        screen.getByText(
          outcome === "cancel"
            ? "Download cancelled. No file was saved."
            : "Unable to save codes.txt. Choose a writable folder and retry.",
        ),
      ).toBeTruthy(),
    );
    expect(
      screen.getByRole("checkbox", {
        name: "I saved these recovery codes somewhere safe",
      }).props.accessibilityState.checked,
    ).toBe(false);
    expect(screen.queryByText("Recovery codes saved to codes.txt.")).toBeNull();
    expect(
      fetchImpl.mock.calls.some(([url]) =>
        String(url).endsWith("/recovery/acknowledge"),
      ),
    ).toBe(false);
  },
);

it("does not write recovery codes when the setup view unmounts while choosing a folder", async () => {
  const chosen = deferred<{ list(): []; createFile(): never }>();
  const createFile = jest.fn((): never => {
    throw new Error("Must not create after unmount");
  });
  mockChooseRecoveryFolder.mockReset().mockReturnValue(chosen.promise);
  const { screen } = await mount();
  await enroll(screen);
  await fireEvent.press(
    screen.getByRole("button", { name: "Download codes.txt" }),
  );
  await waitFor(() => expect(mockChooseRecoveryFolder).toHaveBeenCalled());
  await screen.unmount();
  await act(async () => {
    chosen.resolve({ list: () => [], createFile });
  });
  expect(createFile).not.toHaveBeenCalled();
});
