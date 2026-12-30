import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { AppState } from "react-native";
import type { AppStateStatus } from "react-native";
import {
  formerMemberPasswordRecoveryEnabled,
  FormerMemberPasswordResetScreen,
} from "@undugu/mobile-runtime";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
jest.setTimeout(20_000);
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const mockSession = { current: undefined as unknown };
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

function buildSession() {
  const authentication = {
    startFormerMemberPasswordReset: jest.fn(async () => ({
      challenge_id: "00000000-0000-4000-8000-000000000020",
      expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    })),
    confirmFormerMemberPasswordReset: jest.fn(async () => undefined),
  };
  const sessionManager = { set: jest.fn(), clear: jest.fn() };
  mockSession.current = {
    audience: "client",
    services: { authentication, sessionManager },
  };
  return { authentication, sessionManager };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((success, failure) => {
    resolve = success;
    reject = failure;
  });
  return { promise, resolve, reject };
}

describe("Client former-member password recovery", () => {
  it("keeps the sandbox entry disabled unless its build flag is exactly enabled", () => {
    const previous = process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_PASSWORD_RECOVERY;
    try {
      delete process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_PASSWORD_RECOVERY;
      expect(formerMemberPasswordRecoveryEnabled()).toBe(false);
      process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_PASSWORD_RECOVERY = "true";
      expect(formerMemberPasswordRecoveryEnabled()).toBe(false);
      process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_PASSWORD_RECOVERY = "1";
      expect(formerMemberPasswordRecoveryEnabled()).toBe(true);
    } finally {
      if (previous === undefined)
        delete process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_PASSWORD_RECOVERY;
      else process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_PASSWORD_RECOVERY = previous;
    }
  });

  it("sends a generic request, requires a valid code and password match, then returns to sign-in", async () => {
    const { authentication, sessionManager } = buildSession();
    const onBack = jest.fn();
    const screen = await render(
      <FormerMemberPasswordResetScreen onBack={onBack} />,
    );

    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "former@example.test",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Send former-member reset code" }),
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Password reset code")).toBeTruthy(),
    );
    expect(
      screen.getByText(/If this account is eligible, a reset code has been sent/),
    ).toBeTruthy();
    expect(authentication.startFormerMemberPasswordReset).toHaveBeenCalledWith({
      audience: "client",
      email: "former@example.test",
    });

    await fireEvent.changeText(
      screen.getByLabelText("Password reset code"),
      "246810",
    );
    await fireEvent.changeText(
      screen.getByLabelText("New password"),
      "short7!",
    );
    await fireEvent.changeText(
      screen.getByLabelText("Confirm new password"),
      "short7!",
    );
    expect(
      screen.getByRole("button", { name: "Update former-member password" }).props
        .accessibilityState.disabled,
    ).toBe(true);

    await fireEvent.changeText(
      screen.getByLabelText("New password"),
      "minimum8",
    );
    await fireEvent.changeText(
      screen.getByLabelText("Confirm new password"),
      "minimum8",
    );
    expect(
      screen.getByRole("button", { name: "Update former-member password" }).props
        .accessibilityState.disabled,
    ).toBe(false);
    await fireEvent.press(
      screen.getByRole("button", { name: "Update former-member password" }),
    );
    await waitFor(() =>
      expect(authentication.confirmFormerMemberPasswordReset).toHaveBeenCalledWith({
        challenge_id: "00000000-0000-4000-8000-000000000020",
        code: "246810",
        new_password: "minimum8",
      }),
    );
    expect(
      screen.getByText(
        "Password updated. Sign in with your new password and authenticator.",
      ),
    ).toBeTruthy();
    expect(sessionManager.set).not.toHaveBeenCalled();
    expect(sessionManager.clear).not.toHaveBeenCalled();

    await fireEvent.press(
      screen.getByRole("button", { name: "Back to sign in" }),
    );
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText("Password reset code")).toBeNull();
  });

  it("clears entered data on blur while retaining only an unexpired challenge", async () => {
    buildSession();
    const screen = await render(
      <FormerMemberPasswordResetScreen focused onBack={jest.fn()} />,
    );
    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "former@example.test",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Send former-member reset code" }),
    );
    await waitFor(() => expect(screen.getByLabelText("Password reset code")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Password reset code"), "246810");
    await fireEvent.changeText(screen.getByLabelText("New password"), "minimum8");
    await fireEvent.changeText(
      screen.getByLabelText("Confirm new password"),
      "minimum8",
    );

    await screen.rerender(
      <FormerMemberPasswordResetScreen focused={false} onBack={jest.fn()} />,
    );
    expect(screen.getByLabelText("Password reset code").props.value).toBe("");
    expect(screen.getByLabelText("New password").props.value).toBe("");
    expect(screen.getByLabelText("Confirm new password").props.value).toBe("");

    await screen.rerender(
      <FormerMemberPasswordResetScreen focused onBack={jest.fn()} />,
    );
    expect(screen.getByLabelText("Password reset code").props.value).toBe("");
    expect(screen.getByLabelText("New password").props.value).toBe("");
    expect(screen.getByLabelText("Confirm new password").props.value).toBe("");
  });

  it("abandons an in-flight reset on app background and ignores its late success", async () => {
    const { authentication } = buildSession();
    const pending = deferred<undefined>();
    authentication.confirmFormerMemberPasswordReset.mockReturnValueOnce(
      pending.promise,
    );
    let appStateListener: ((state: AppStateStatus) => void) | undefined;
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_event, listener) => {
        appStateListener = listener;
        return { remove: jest.fn() };
      });
    const screen = await render(
      <FormerMemberPasswordResetScreen focused onBack={jest.fn()} />,
    );
    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "former@example.test",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Send former-member reset code" }),
    );
    await waitFor(() => expect(screen.getByLabelText("Password reset code")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Password reset code"), "246810");
    await fireEvent.changeText(screen.getByLabelText("New password"), "minimum8");
    await fireEvent.changeText(
      screen.getByLabelText("Confirm new password"),
      "minimum8",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Update former-member password" }),
    );
    expect(screen.getByLabelText("Password reset code").props.value).toBe("");
    expect(screen.getByLabelText("New password").props.value).toBe("");
    expect(screen.getByLabelText("Confirm new password").props.value).toBe("");

    expect(appStateListener).toBeDefined();
    await act(async () => appStateListener?.("background"));
    expect(
      screen.getByText(/could not confirm whether the password changed/i),
    ).toBeTruthy();
    expect(screen.queryByLabelText("Password reset code")).toBeNull();

    await act(async () => appStateListener?.("active"));
    await fireEvent.press(
      screen.getByRole("button", { name: "Start another reset" }),
    );
    expect(screen.getByLabelText("Email address").props.editable).not.toBe(false);

    await act(async () => pending.resolve(undefined));
    expect(screen.getByLabelText("Email address").props.value).toBe("");
    expect(
      screen.queryByText(/Password updated\. Sign in with your new password/),
    ).toBeNull();
  });

  it("shows an uncertain result after a lost confirmation response", async () => {
    const { authentication } = buildSession();
    authentication.confirmFormerMemberPasswordReset.mockRejectedValueOnce(
      new Error("connection interrupted"),
    );
    const screen = await render(
      <FormerMemberPasswordResetScreen focused onBack={jest.fn()} />,
    );
    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "former@example.test",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Send former-member reset code" }),
    );
    await waitFor(() => expect(screen.getByLabelText("Password reset code")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Password reset code"), "246810");
    await fireEvent.changeText(screen.getByLabelText("New password"), "minimum8");
    await fireEvent.changeText(
      screen.getByLabelText("Confirm new password"),
      "minimum8",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Update former-member password" }),
    );

    await waitFor(() =>
      expect(
        screen.getByText(/could not confirm whether the password changed/i),
      ).toBeTruthy(),
    );
    expect(screen.queryByText("Password was not updated")).toBeNull();
    expect(screen.queryByLabelText("Password reset code")).toBeNull();
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("clears the challenge and entered values when its expiry arrives", async () => {
    jest.useFakeTimers();
    const { authentication } = buildSession();
    authentication.startFormerMemberPasswordReset.mockResolvedValueOnce({
      challenge_id: "00000000-0000-4000-8000-000000000020",
      expires_at: new Date(Date.now() + 1_000).toISOString(),
    });
    const screen = await render(
      <FormerMemberPasswordResetScreen focused onBack={jest.fn()} />,
    );
    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "former@example.test",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Send former-member reset code" }),
    );
    expect(screen.getByLabelText("Password reset code")).toBeTruthy();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1_001);
    });
    expect(screen.getByText("Reset code expired")).toBeTruthy();
    expect(screen.queryByLabelText("Password reset code")).toBeNull();
    expect(screen.getByLabelText("Email address").props.value).toBe("");
  });
});
