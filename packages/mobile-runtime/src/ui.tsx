import { nativeTheme } from "@undugu/design-tokens";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
  type TextInputProps,
} from "react-native";
import type { ComponentProps } from "react";

export function useMobileTheme() {
  const colorScheme = useColorScheme();
  return nativeTheme[colorScheme === "light" ? "light" : "dark"];
}

export function MobileScreen({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ComponentProps<typeof ScrollView>["contentContainerStyle"];
}) {
  const theme = useMobileTheme();
  return (
    <ScrollView
      contentContainerStyle={[
        {
          flexGrow: 1,
          gap: 20,
          padding: 24,
          paddingBottom: 48,
          paddingTop: 36,
        },
        style,
      ]}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.colors.background, flex: 1 }}
    >
      {children}
    </ScrollView>
  );
}

export function MobileHeading({
  subtitle,
  title,
}: {
  subtitle?: string;
  title: string;
}) {
  const theme = useMobileTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text
        accessibilityRole="header"
        style={{
          color: theme.colors.text,
          fontSize: 30,
          fontWeight: "700",
          lineHeight: 38,
        }}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text
          style={{
            color: theme.colors.muted,
            fontSize: 16,
            lineHeight: 23,
          }}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

export function MobileField({
  label,
  ...props
}: TextInputProps & { label: string }) {
  const theme = useMobileTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text
        style={{
          color: theme.colors.text,
          fontWeight: "600",
          fontSize: 14,
        }}
      >
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        placeholderTextColor={theme.colors.muted}
        style={{
          backgroundColor: theme.colors.input,
          borderColor: theme.colors.border,
          borderRadius: theme.radii.control,
          borderWidth: 1,
          color: theme.colors.text,
          fontSize: 16,
          minHeight: 52,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}
        {...props}
      />
    </View>
  );
}

export function MobileButton({
  disabled = false,
  label,
  loading = false,
  onPress,
  variant = "primary",
}: {
  disabled?: boolean;
  label: string;
  loading?: boolean;
  onPress: () => void;
  variant?: "primary" | "secondary";
}) {
  const theme = useMobileTheme();
  const primary = variant === "primary";
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: primary ? theme.colors.primary : theme.colors.surfaceRaised,
        borderColor: theme.colors.border,
        borderRadius: 999,
        borderWidth: primary ? 0 : 1,
        flexDirection: "row",
        gap: 10,
        justifyContent: "center",
        minHeight: 52,
        opacity: disabled || loading ? 0.6 : 1,
        paddingHorizontal: 18,
        paddingVertical: 14,
      }}
    >
      {loading ? (
        <ActivityIndicator
          accessibilityLabel="Working"
          color={primary ? theme.colors.onPrimary : theme.colors.text}
        />
      ) : null}
      <Text
        style={{
          color: primary ? theme.colors.onPrimary : theme.colors.text,
          fontWeight: "600",
          fontSize: 15,
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function MobileNotice({
  message,
  tone = "info",
}: {
  message: string;
  tone?: "error" | "info" | "success";
}) {
  const theme = useMobileTheme();
  const foreground =
    tone === "error"
      ? theme.colors.danger
      : tone === "success"
        ? theme.colors.success
        : theme.colors.text;
  return (
    <View
      accessibilityRole={tone === "error" ? "alert" : "text"}
      style={{
        backgroundColor: theme.colors.surfaceRaised,
        borderColor: tone === "error" ? theme.colors.danger : theme.colors.border,
        borderRadius: theme.radii.card,
        borderWidth: 1,
        padding: 14,
      }}
    >
      <Text
        style={{
          color: foreground,
          fontSize: 14,
          lineHeight: 21,
        }}
      >
        {message}
      </Text>
    </View>
  );
}

export function MobileLoading({ label }: { label: string }) {
  const theme = useMobileTheme();
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="progressbar"
      style={{
        alignItems: "center",
        backgroundColor: theme.colors.background,
        flex: 1,
        gap: 12,
        justifyContent: "center",
      }}
    >
      <ActivityIndicator color={theme.colors.primary} />
      <Text style={{ color: theme.colors.muted }}>{label}</Text>
    </View>
  );
}
