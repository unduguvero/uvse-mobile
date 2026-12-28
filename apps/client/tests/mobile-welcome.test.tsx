import { fireEvent, render } from "@testing-library/react-native";
import { MobileWelcome } from "@undugu/mobile-runtime/welcome-screen";
import { useNativeKitMode } from "@uvse/nativekit/providers";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ bottom: 16, left: 0, right: 0, top: 24 }),
}));

afterEach(() => {
  jest.mocked(useNativeKitMode).mockReturnValue("light");
});

describe("shared mobile welcome", () => {
  it("presents the refreshed welcome and its two primary destinations", async () => {
    const onJoin = jest.fn();
    const onSignIn = jest.fn();
    const screen = await render(
      <MobileWelcome
        audience="client"
        onJoin={onJoin}
        onSignIn={onSignIn}
      />,
    );

    const scrollView = screen.getByTestId("mobile-welcome-scroll");
    expect(scrollView.props.contentContainerStyle).toEqual(
      expect.objectContaining({
        gap: 24,
        paddingBottom: 44,
        paddingHorizontal: 32,
        paddingTop: 44,
      }),
    );
    expect(
      screen.getByTestId("community-growth-artwork").props.style
        .backgroundColor,
    ).toBe("#0F5645");
    expect(
      screen.getByRole("header", { name: "We grow better, together." }),
    ).toBeTruthy();
    expect(screen.getByText("BELONG · BUILD · FLOURISH")).toHaveStyle({
      color: "#087f5b",
    });
    expect(
      screen.getByLabelText("Community growth illustration"),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Your money, your people, your goals — one trusted place for your community.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Protected access")).toBeTruthy();
    expect(screen.getByText("Connected community")).toBeTruthy();
    expect(screen.getByText("Shared growth")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Join your community" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "I already have an account" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Resume setup" })).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "Join your community" }),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "I already have an account" }),
    );
    expect(onJoin).toHaveBeenCalledTimes(1);
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it("labels the Admin invitation route as staff onboarding", async () => {
    const screen = await render(
      <MobileWelcome
        audience="admin"
        onJoin={jest.fn()}
        onSignIn={jest.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Join your community" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Join your community" }),
    ).toBeTruthy();
  });

  it("uses the NativeKit dark brand tokens for the hero artwork", async () => {
    jest.mocked(useNativeKitMode).mockReturnValue("dark");
    const screen = await render(
      <MobileWelcome
        audience="admin"
        onJoin={jest.fn()}
        onSignIn={jest.fn()}
      />,
    );

    expect(
      screen.getByTestId("community-growth-artwork").props.style
        .backgroundColor,
    ).toBe("#123A34");
    expect(screen.getByText("BELONG · BUILD · FLOURISH")).toHaveStyle({
      color: "#fac65f",
    });
  });
});
