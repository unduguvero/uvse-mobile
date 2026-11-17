import { NativeKitUIProvider } from "@uvse/nativekit/ui-provider";
import type { ThemeOverride } from "@uvse/nativekit/theme";
import { typography } from "@undugu/design-tokens";
import type { ReactNode } from "react";
import { useMobileAppearance } from "./appearance";

const nativeKitOverrides: ThemeOverride = {
  typography: {
    heading: typography.fonts.heading,
    body: typography.fonts.body,
    label: typography.fonts.body,
    mono: typography.fonts.mono,
    display: typography.fonts.heading,
    numeric: typography.fonts.heading,
  },
};

export function MobileNativeKitProvider({ children }: { children: ReactNode }) {
  const { mode } = useMobileAppearance();

  return (
    <NativeKitUIProvider
      mode={mode}
      palette="uvse"
      overrides={nativeKitOverrides}
    >
      {children}
    </NativeKitUIProvider>
  );
}
