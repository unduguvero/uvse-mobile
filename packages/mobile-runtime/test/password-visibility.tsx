import { act, fireEvent, render } from "@testing-library/react-native";
import { AppState } from "react-native";
import { MobileField } from "@undugu/ui-kit";

export function passwordVisibility() {
  it("keeps password visibility local, independently toggleable, and remasks on background", async () => {
    const listeners: Array<(state: "background") => void> = [];
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_event, listener) => {
        listeners.push(listener);
        return { remove: jest.fn() };
      });
    const screen = await render(
      <>
        <MobileField
          label="Password"
          value="private-password"
          secureTextEntry
        />
        <MobileField
          label="Confirm password"
          value="private-password"
          secureTextEntry
        />
      </>,
    );
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
    await fireEvent.press(
      screen.getByRole("button", { name: "Show Password" }),
    );
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(false);
    expect(
      screen.getByLabelText("Confirm password").props.secureTextEntry,
    ).toBe(true);
    expect(screen.getByRole("button", { name: "Hide Password" })).toBeTruthy();
    await act(async () =>
      listeners.forEach((listener) => listener("background")),
    );
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
    expect(screen.queryByLabelText(/private-password/)).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "Show Password" }),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Hide Password" }),
    );
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
  });
  it("does not add visibility controls to ordinary fields and respects disabled secret inputs", async () => {
    const screen = await render(
      <>
        <MobileField label="Email address" value="example@example.test" />
        <MobileField
          label="Password"
          value="secret"
          secureTextEntry
          editable={false}
        />
      </>,
    );
    expect(
      screen.queryByRole("button", { name: "Show Email address" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Show Password" }).props
        .accessibilityState.disabled,
    ).toBe(true);
    await fireEvent.press(
      screen.getByRole("button", { name: "Show Password" }),
    );
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
  });
}
