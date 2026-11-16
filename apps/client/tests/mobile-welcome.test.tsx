import { fireEvent, render } from "@testing-library/react-native";
import { MobileWelcome } from "@undugu/ui-kit";

describe("shared mobile welcome", () => {
  it("presents the refreshed welcome and keeps the three setup destinations", async () => {
    const onJoin = jest.fn();
    const onSignIn = jest.fn();
    const onResumeSetup = jest.fn();
    const screen = await render(
      <MobileWelcome
        audience="client"
        onJoin={onJoin}
        onResumeSetup={onResumeSetup}
        onSignIn={onSignIn}
      />,
    );

    expect(
      screen.getByRole("header", { name: "We grow better, together." }),
    ).toBeTruthy();
    expect(screen.getByText("BELONG · BUILD · FLOURISH")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Join your community" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "I already have an account" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Resume setup" })).toBeTruthy();
    expect(
      screen.getByTestId("client-welcome-join").props.style,
    ).toEqual(
      expect.objectContaining({
        backgroundColor: expect.any(String),
        borderRadius: 14,
        minHeight: 56,
      }),
    );
    expect(
      screen.getByTestId("client-welcome-sign-in").props.style,
    ).toEqual(
      expect.objectContaining({
        backgroundColor: expect.any(String),
        borderColor: expect.any(String),
      }),
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Join your community" }),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "I already have an account" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Resume setup" }));

    expect(onJoin).toHaveBeenCalledTimes(1);
    expect(onSignIn).toHaveBeenCalledTimes(1);
    expect(onResumeSetup).toHaveBeenCalledTimes(1);
  });

  it("labels the Admin invitation route as staff onboarding", async () => {
    const screen = await render(
      <MobileWelcome
        audience="admin"
        onJoin={jest.fn()}
        onResumeSetup={jest.fn()}
        onSignIn={jest.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Use a staff invitation" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Join your community" }),
    ).toBeNull();
  });
});
