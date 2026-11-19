import type { ComponentType, ReactNode } from "react";
import { View } from "react-native";

export function GradientBackground({
  children,
}: {
  children: ReactNode;
  colors?: readonly [string, string];
  radius?: number;
}) {
  return <View>{children}</View>;
}

export function PatternBackdrop() {
  return null;
}

export function UVSESymbol({
  accessibleLabel,
}: {
  accessibleLabel?: string;
  size?: number;
  tone?: string;
}) {
  return <View accessibilityLabel={accessibleLabel} />;
}

export function Icon({
  color,
  component,
}: {
  component: ComponentType;
  color?: string;
  size?: number;
}) {
  void component;
  return <View testID={color ? `nativekit-icon-${color.replace("#", "")}` : undefined} />;
}
