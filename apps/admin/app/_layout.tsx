import "../styles";
import {
  mobileFontAssets,
  MobileAppearanceProvider,
  MobileSessionProvider,
} from "@undugu/mobile-runtime";
import { MobileNativeKitProvider } from "@undugu/mobile-runtime/nativekit-provider";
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
import { ActivityIndicator, Platform, Text, View, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import adminBrandLogo from "../assets/brand.png";

const adminBrand = {
  accessibilityLabel: "Undugu Vero Admin logo",
  logo: adminBrandLogo,
  logoDark: adminBrandLogo,
  name: "Undugu Vero Admin",
  shortName: "UV Admin",
};

const fontAssets = {
  ...mobileFontAssets,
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

export default function AdminRootLayout() {
  const colorScheme = useColorScheme();
  const [webFontsLoaded, webFontError] = useFonts(
    Platform.OS === "web" ? fontAssets : {},
  );
  const fontsLoaded = Platform.OS !== "web" || webFontsLoaded;
  const fontError = Platform.OS === "web" ? webFontError : null;

  if (fontError) {
    return (
      <View
        accessibilityRole="alert"
        className="flex-1 items-center justify-center bg-whiteChalk px-8 dark:bg-blindForest"
      >
        <Text className="text-center text-basaltBlack dark:text-ivory">
          Undugu Vero could not load its bundled typefaces. Restart the app or
          rebuild the native project.
        </Text>
      </View>
    );
  }
  if (!fontsLoaded) {
    return (
      <View className="flex-1 items-center justify-center bg-whiteChalk px-8 dark:bg-blindForest">
        <ActivityIndicator accessibilityLabel="Loading Undugu Vero" />
        <Text className="mt-4 text-basaltBlack dark:text-ivory">Loading Undugu Vero</Text>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <MobileAppearanceProvider>
        <MobileNativeKitProvider brand={adminBrand}>
          <MobileSessionProvider audience="admin">
          <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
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
