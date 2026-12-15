import "../styles";
import {
  MobileAppearanceProvider,
  MobileSessionProvider,
  PresentationBanner,
  useMobileAppearance,
} from "@undugu/mobile-runtime";
import { MobileNativeKitProvider } from "@undugu/mobile-runtime/nativekit-provider";
import { ErrorScreen, LoadingScreen } from "@uvse/nativekit/components/feedback";
import { NativeKitUIProvider } from "@uvse/nativekit/ui-provider";
import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import {
  IBMPlexSans_400Regular,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
} from "@expo-google-fonts/ibm-plex-sans";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import { FiraCode_400Regular, FiraCode_500Medium } from "@expo-google-fonts/fira-code";
import { StatusBar } from "expo-status-bar";
import { Platform, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import adminBrandLogo from "../assets/brand.png";

const adminBrand = {
  accessibilityLabel: "UVSE Admin logo",
  logo: adminBrandLogo,
  logoDark: adminBrandLogo,
  name: "UVSE Admin",
  shortName: "UVSE Admin",
};

const fontAssets = {
  IBMPlexSans_400Regular,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  FiraCode_400Regular,
  FiraCode_500Medium,
};

function ThemedStatusBar() {
  const appearance = useMobileAppearance();
  const systemScheme = useColorScheme();
  const isDark =
    appearance.mode === "system"
      ? systemScheme === "dark"
      : appearance.mode === "dark";
  return (
    <StatusBar style={isDark ? "light" : "dark"} />
  );
}

export default function AdminRootLayout() {
  const colorScheme = useColorScheme();
  const [webFontsLoaded, webFontError] = useFonts(
    Platform.OS === "web" ? fontAssets : {},
  );
  const fontsLoaded = Platform.OS !== "web" || webFontsLoaded;
  const fontError = Platform.OS === "web" ? webFontError : null;

  if (fontError) {
    return (
      <SafeAreaProvider>
        <NativeKitUIProvider mode={colorScheme ?? "light"} palette="uvse">
          <ErrorScreen
            title="Typefaces could not load"
            message="Restart the app or rebuild the native project to continue."
          />
        </NativeKitUIProvider>
      </SafeAreaProvider>
    );
  }
  if (!fontsLoaded) {
    return (
      <SafeAreaProvider>
        <NativeKitUIProvider mode={colorScheme ?? "light"} palette="uvse">
          <LoadingScreen title="Loading Undugu Vero" />
        </NativeKitUIProvider>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <MobileAppearanceProvider>
        <MobileNativeKitProvider brand={adminBrand}>
          <MobileSessionProvider audience="admin">
          <ThemedStatusBar />
          <PresentationBanner />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="welcome" />
            <Stack.Screen name="login" />
            <Stack.Screen name="factor-recovery" />
            <Stack.Screen name="resume-setup" />
            <Stack.Screen name="password-reset" />
            <Stack.Screen name="join" />
            <Stack.Screen name="invitation-code" />
            <Stack.Screen name="staff-onboarding" />
            <Stack.Screen name="security-setup" />
            <Stack.Screen name="kyc-setup" />
            <Stack.Screen name="onboarding-summary" />
            <Stack.Screen name="security-reentry" />
            <Stack.Screen name="workspace" />
            <Stack.Screen name="workspace-switcher" />
            <Stack.Screen name="finance" />
            <Stack.Screen name="community" />
            <Stack.Screen name="grow" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="security" />
            <Stack.Screen name="kyc-review" />
            <Stack.Screen name="audit" />
            <Stack.Screen name="notifications" />
            <Stack.Screen name="account" />
            <Stack.Screen name="account-deletion/cancel" />
            <Stack.Screen name="wallet-pin" />
            <Stack.Screen name="push-approval" />
            <Stack.Screen name="approvals" />
            <Stack.Screen name="invite-member" />
          </Stack>
          </MobileSessionProvider>
        </MobileNativeKitProvider>
      </MobileAppearanceProvider>
    </SafeAreaProvider>
  );
}
