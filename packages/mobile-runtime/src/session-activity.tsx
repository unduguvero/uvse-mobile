import {
  PasswordField as NativePasswordField,
  TextField as NativeTextField,
  TOTPInput as NativeTOTPInput,
} from "@uvse/nativekit/components/inputs";
import type { ComponentProps } from "react";
import { TextInput as NativeTextInput, type TextInputProps } from "react-native";
import { useMobileSessionActivity } from "./session-activity-context";

type NativeTextFieldProps = ComponentProps<typeof NativeTextField>;
type NativePasswordFieldProps = ComponentProps<typeof NativePasswordField>;
type NativeTOTPInputProps = ComponentProps<typeof NativeTOTPInput>;

export function SessionTextField({
  onChange,
  onChangeText,
  ...props
}: NativeTextFieldProps) {
  const recordActivity = useMobileSessionActivity();
  return (
    <NativeTextField
      {...props}
      onChange={(event) => {
        if (!onChangeText) recordActivity();
        onChange?.(event);
      }}
      onChangeText={(value) => {
        recordActivity();
        onChangeText?.(value);
      }}
    />
  );
}

export function SessionPasswordField({
  onChange,
  onChangeText,
  ...props
}: NativePasswordFieldProps) {
  const recordActivity = useMobileSessionActivity();
  return (
    <NativePasswordField
      {...props}
      onChange={(event) => {
        if (!onChangeText) recordActivity();
        onChange?.(event);
      }}
      onChangeText={(value) => {
        recordActivity();
        onChangeText?.(value);
      }}
    />
  );
}

export function SessionTOTPInput({
  onChange,
  ...props
}: NativeTOTPInputProps) {
  const recordActivity = useMobileSessionActivity();
  return (
    <NativeTOTPInput
      {...props}
      onChange={(value) => {
        recordActivity();
        onChange(value);
      }}
    />
  );
}

export function SessionTextInput({
  onChange,
  onChangeText,
  ...props
}: TextInputProps) {
  const recordActivity = useMobileSessionActivity();
  return (
    <NativeTextInput
      {...props}
      onChange={(event) => {
        if (!onChangeText) recordActivity();
        onChange?.(event);
      }}
      onChangeText={(value) => {
        recordActivity();
        onChangeText?.(value);
      }}
    />
  );
}
