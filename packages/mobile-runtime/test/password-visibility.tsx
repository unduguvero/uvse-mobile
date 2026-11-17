import { fireEvent, render } from "@testing-library/react-native";
import { PasswordField, TextField } from "@uvse/nativekit/components/inputs";

export function passwordVisibility() {
  it("keeps password visibility local and independently toggleable", async () => {
    const screen = await render(
      <>
        <PasswordField label="Password" value="private-password" />
        <PasswordField label="Confirm password" value="private-password" />
      </>,
    );
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
    const showButtons = screen.getAllByRole("button", { name: "Show password" });
    await fireEvent.press(showButtons[0]!);
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(false);
    expect(
      screen.getByLabelText("Confirm password").props.secureTextEntry,
    ).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Hide password" }));
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
  });
  it("does not add visibility controls to ordinary fields and respects disabled secret inputs", async () => {
    const screen = await render(
      <>
        <TextField label="Email address" value="example@example.test" />
        <PasswordField label="Password" value="secret" editable={false} />
      </>,
    );
    expect(
      screen.queryByRole("button", { name: "Show email address" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Show password" }).props
        .accessibilityState.disabled,
    ).toBe(true);
    await fireEvent.press(
      screen.getByRole("button", { name: "Show password" }),
    );
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
  });
}
