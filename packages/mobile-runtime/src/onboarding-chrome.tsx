import { Check, Moon, ShieldCheck, Sparkles, Sun, type LucideIcon } from "lucide-react-native";
import { GradientBackground } from "@uvse/nativekit-charts";
import { Icon } from "@uvse/nativekit-icons";
import { PatternBackdrop } from "@uvse/nativekit-patterns";
import { NKText } from "@uvse/nativekit/components/layouts";
import { SlideIn } from "@uvse/nativekit/components/motion";
import { useNativeKitMode, useNativeKitTheme } from "@uvse/nativekit/providers";
import { useState, type ReactNode } from "react";
import {
  Pressable,
  View,
  type TextInputProps,
} from "react-native";
import { useOptionalMobileAppearance } from "./appearance";
import { SessionTextInput as TextInput } from "./session-activity";

export function OnboardingBrandBar({
  audience,
}: {
  audience: "admin" | "client";
}) {
  const theme = useNativeKitTheme();
  const dark = useNativeKitMode() === "dark";
  const appearance = useOptionalMobileAppearance();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
      <View
        accessible
        accessibilityLabel={`Undugu Vero ${audience} logo`}
        style={{ width: 40, height: 40, borderRadius: 14, overflow: "hidden" }}
      >
        <GradientBackground
          colors={dark ? ["#1A6650", "#104638"] : ["#1C6B54", "#104638"]}
          radius={14}
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <PatternBackdrop
            pattern="topographic"
            intensity="ambient"
            opacity={0.03}
            colors={[theme.colors.accent]}
            mode="inherit"
            style={{ borderRadius: 14 }}
          />
          <Icon component={Sparkles} color="#F6C453" size={21} />
        </GradientBackground>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <NKBrandName />
        <BrandTagline audience={audience} />
      </View>
      {appearance ? <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Switch to ${dark ? "light" : "dark"} mode`}
        onPress={() => {
          void appearance.setMode(dark ? "light" : "dark");
        }}
        style={{
          width: 36,
          height: 36,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 1,
          borderColor: theme.colors.border,
          borderRadius: 11,
          backgroundColor: theme.colors.surface,
        }}
      >
        <Icon
          component={dark ? Sun : Moon}
          color={theme.colors.onSecondary}
          size={17}
        />
      </Pressable> : null}
    </View>
  );
}

export type OnboardingFeedbackTone = "danger" | "warning" | "info";
export type OnboardingFeedbackHandler = (
  message: string | null,
  tone?: OnboardingFeedbackTone,
) => void;

export function OnboardingFeedback({
  message,
  tone = "danger",
}: {
  message: string | null;
  tone?: OnboardingFeedbackTone;
}) {
  const theme = useNativeKitTheme();
  if (!message) return null;
  return (
    <View
      testID="onboarding-feedback"
      accessibilityRole="alert"
      style={{
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 10,
        backgroundColor: theme.colors.secondary,
        paddingHorizontal: 10,
        paddingVertical: 7,
      }}
    >
      <NKText
        variant="caption"
        tone={tone === "danger" ? "danger" : "muted"}
        style={{ fontSize: 11, lineHeight: 15 }}
      >
        {message}
      </NKText>
    </View>
  );
}

function NKBrandName() {
  const theme = useNativeKitTheme();
  return (
    <TextLabel style={{ color: theme.colors.foreground, fontSize: 12 }}>
      UNDUGU VERO
    </TextLabel>
  );
}

function BrandTagline({ audience }: { audience: "admin" | "client" }) {
  const theme = useNativeKitTheme();
  return (
    <TextLabel style={{ color: theme.colors.muted, fontSize: 9 }}>
      {`${audience.toUpperCase()} · ACCOUNT SETUP`}
    </TextLabel>
  );
}

function TextLabel({
  children,
  style,
}: {
  children: string;
  style: { color: string; fontSize: number };
}) {
  return (
    <NKText
      numberOfLines={1}
      style={{ ...style, fontWeight: "700", letterSpacing: 0.9 }}
      variant="label"
    >
      {children}
    </NKText>
  );
}

export function OnboardingField({
  accessibilityLabel,
  label,
  onBlur,
  onFocus,
  style,
  trailing,
  ...props
}: TextInputProps & { label: string; trailing?: ReactNode }) {
  const theme = useNativeKitTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <NKText
        style={{ color: theme.colors.foreground, fontSize: 10, lineHeight: 12 }}
        variant="label"
      >
        {label}
      </NKText>
      <View
        style={{
          height: 40,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          justifyContent: "center",
          paddingHorizontal: 12,
          borderWidth: 1,
          borderRadius: 10,
          borderColor: focused ? theme.colors.focus : theme.colors.border,
          backgroundColor: theme.colors.canvas,
        }}
      >
        <TextInput
          {...props}
          key={label}
          accessibilityLabel={accessibilityLabel ?? label}
          autoCorrect={false}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          placeholderTextColor={theme.colors.muted}
          style={[
            {
              flex: 1,
              minHeight: 36,
              paddingVertical: 0,
              color: theme.colors.foreground,
              fontFamily: theme.typography.body,
              fontSize: 12,
              lineHeight: 16,
            },
            style,
          ]}
        />
        {trailing}
      </View>
    </View>
  );
}

export function OnboardingCheckbox({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  const theme = useNativeKitTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 32 }}
    >
      <View
        style={{
          width: 16,
          height: 16,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 3,
          borderWidth: 1,
          borderColor: checked ? theme.colors.primary : theme.colors.borderStrong,
          backgroundColor: checked ? theme.colors.primary : "transparent",
        }}
      >
        {checked ? <Check color={theme.colors.onPrimary} size={12} /> : null}
      </View>
      <NKText style={{ flex: 1, fontSize: 10, lineHeight: 14 }} tone="muted">
        {label}
      </NKText>
    </Pressable>
  );
}

export function OnboardingNote({
  children,
  icon: IconComponent = ShieldCheck,
}: {
  children: ReactNode;
  icon?: LucideIcon;
}) {
  const theme = useNativeKitTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        padding: 12,
        borderRadius: 10,
        backgroundColor: theme.colors.secondary,
      }}
    >
      <Icon component={IconComponent} color={theme.colors.primary} size={16} />
      <NKText style={{ flex: 1, fontSize: 10, lineHeight: 14 }} tone="muted">
        {children}
      </NKText>
    </View>
  );
}

export function OnboardingSectionLabel({
  icon: IconComponent,
  children,
}: {
  icon: LucideIcon;
  children: string;
}) {
  const theme = useNativeKitTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <Icon component={IconComponent} color={theme.colors.primary} size={13} />
      <NKText
        style={{ fontSize: 9, lineHeight: 12, letterSpacing: 0.8 }}
        variant="label"
        tone="success"
      >
        {children}
      </NKText>
    </View>
  );
}

export function OnboardingProgressHeader({
  label,
  step,
  total = 7,
  testID,
}: {
  label: string;
  step: number;
  total?: number;
  testID?: string;
}) {
  const theme = useNativeKitTheme();
  const progress = Math.max(0, Math.min(total, step));
  return (
    <SlideIn style={{ gap: 0, marginTop: 18, marginBottom: -8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <NKText style={{ color: theme.colors.muted, fontSize: 10, lineHeight: 13 }} variant="label">
          Step {progress} of {total}
        </NKText>
        <NKText style={{ color: theme.colors.foreground, fontSize: 10, lineHeight: 13 }} variant="label">
          {label}
        </NKText>
      </View>
      <View
        testID={testID}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Account setup progress"
        accessibilityValue={{
          min: 1,
          max: total,
          now: progress,
          text: `Step ${progress} of ${total}: ${label}`,
        }}
        style={{
          height: 6,
          overflow: "hidden",
          borderRadius: 99,
          backgroundColor: theme.colors.inset,
        }}
      >
        <GradientBackground
          colors={[theme.colors.primary, theme.colors.accent]}
          radius={99}
          style={{ height: "100%", width: `${(progress / total) * 100}%` }}
        >
          <View style={{ height: "100%" }} />
        </GradientBackground>
      </View>
      <View style={{ marginTop: 10, flexDirection: "row", gap: 6 }}>
        {Array.from({ length: total }, (_, index) => {
          const number = index + 1;
          const color =
            number < progress
              ? theme.colors.primary
              : number === progress
                ? theme.colors.accent
                : theme.colors.inset;
          return (
            <View
              key={number}
              accessibilityElementsHidden
              importantForAccessibility="no"
              style={{
                flex: 1,
                height: 4,
                borderRadius: 99,
                backgroundColor: color,
              }}
            />
          );
        })}
      </View>
    </SlideIn>
  );
}
