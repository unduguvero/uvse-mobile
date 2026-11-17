import { NativeKitUIProvider } from "@uvse/nativekit/ui-provider";
import { BrandProvider, type BrandIdentity } from "@uvse/nativekit/components/people";
import type { ThemeOverride } from "@uvse/nativekit/theme";
import type { ReactNode } from "react";
import { Platform } from "react-native";
import { useMobileAppearance } from "./appearance";

// Native font families are registered by each app's expo-font config plugin.
// Expo web registers individual static files under their PostScript aliases.
const webNativeKitOverrides: ThemeOverride = {
  typography: {
    heading: "IBMPlexSans_700Bold",
    body: "Inter_400Regular",
    label: "Inter_600SemiBold",
    mono: "FiraCode_400Regular",
    display: "IBMPlexSans_700Bold",
    numeric: "FiraCode_500Medium",
  },
};

export function MobileNativeKitProvider({
  brand,
  children,
}: {
  brand: BrandIdentity;
  children: ReactNode;
}) {
  const { mode } = useMobileAppearance();

  return (
    <NativeKitUIProvider
      mode={mode}
      palette="uvse"
      overrides={Platform.OS === "web" ? webNativeKitOverrides : undefined}
    >
      <BrandProvider identity={brand}>{children}</BrandProvider>
    </NativeKitUIProvider>
  );
}
