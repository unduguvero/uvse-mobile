import { NativeKitUIProvider } from "@uvse/nativekit/ui-provider";
import { BrandProvider, type BrandIdentity } from "@uvse/nativekit/components/people";
import type { ThemeOverride } from "@uvse/nativekit/theme";
import type { ReactNode } from "react";
import { Platform, useColorScheme } from "react-native";
import { useMobileAppearance } from "./appearance";

// Native font families are registered by each app's expo-font config plugin.
// Expo web registers individual static files under their PostScript aliases.
const lightColors: NonNullable<ThemeOverride["colors"]> = {
  canvas: "#F7F8F5",
  surface: "#FFFFFF",
  raised: "#FFFFFF",
  inset: "#EFF4EE",
  foreground: "#1C2E28",
  muted: "#788980",
  primary: "#174D3F",
  onPrimary: "#FFFFFF",
  secondary: "#E0EFE6",
  onSecondary: "#174D3F",
  accent: "#FAC65F",
  onAccent: "#1C2E28",
  border: "#E8EDE7",
  borderStrong: "#65786F",
  focus: "#174D3F",
  skeleton: "#EFF4EE",
  overlay: "rgba(14, 31, 25, 0.58)",
};

const darkColors: NonNullable<ThemeOverride["colors"]> = {
  canvas: "#0F1B18",
  surface: "#192B24",
  raised: "#22382E",
  inset: "#213F32",
  foreground: "#ECF4EB",
  muted: "#99B2A4",
  primary: "#2E8064",
  onPrimary: "#FFFFFF",
  secondary: "#213F32",
  onSecondary: "#ECF4EB",
  accent: "#F2BD55",
  onAccent: "#1C2E28",
  border: "#2D463A",
  borderStrong: "#557464",
  focus: "#F2BD55",
  skeleton: "#22382E",
  overlay: "rgba(0, 10, 6, 0.72)",
};

const webTypographyOverrides: NonNullable<ThemeOverride["typography"]> = {
  heading: "IBMPlexSans_700Bold",
  body: "Inter_400Regular",
  label: "Inter_600SemiBold",
  mono: "FiraCode_400Regular",
  display: "IBMPlexSans_700Bold",
  numeric: "FiraCode_500Medium",
};

const webNativeKitOverrides: Record<"light" | "dark", ThemeOverride> = {
  light: { colors: lightColors, typography: webTypographyOverrides },
  dark: { colors: darkColors, typography: webTypographyOverrides },
};

const nativeNativeKitOverrides: Record<"light" | "dark", ThemeOverride> = {
  light: { colors: lightColors },
  dark: { colors: darkColors },
};

export function MobileNativeKitProvider({
  brand,
  children,
}: {
  brand: BrandIdentity;
  children: ReactNode;
}) {
  const { mode } = useMobileAppearance();
  const systemMode = useColorScheme();
  const paletteMode =
    mode === "system" ? (systemMode === "dark" ? "dark" : "light") : mode;
  const overrides =
    Platform.OS === "web"
      ? webNativeKitOverrides[paletteMode]
      : nativeNativeKitOverrides[paletteMode];

  return (
    <NativeKitUIProvider
      mode={mode}
      palette="uvse"
      overrides={overrides}
    >
      <BrandProvider identity={brand}>{children}</BrandProvider>
    </NativeKitUIProvider>
  );
}
