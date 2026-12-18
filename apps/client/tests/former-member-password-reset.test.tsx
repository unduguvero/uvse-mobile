import { fireEvent, render, waitFor } from "@testing-library/react-native";
import {
  formerMemberPasswordRecoveryEnabled,
  FormerMemberPasswordResetScreen,
} from "@undugu/mobile-runtime";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
jest.setTimeout(20_000);

const mockSession = { current: undefined as unknown };
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

function buildSession() {
  const authentication = {
    startFormerMemberPasswordReset: jest.fn(async () => ({
      challenge_id: "00000000-0000-4000-8000-000000000020",
      expires_at: "2099-01-01T00:10:00Z",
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
    expect(screen.getByText(
      "If this is an eligible former-member account, a reset code has been sent to its verified email.",
    )).toBeTruthy();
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
});
