import { MobileLoading } from "@undugu/ui-kit";
import "../global.css";
import { MobilePushNotificationRouter, mobileFontAssets, MobileAppearanceProvider, MobileSessionProvider } from "@undugu/mobile-runtime";
import { router, Stack } from "expo-router";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { Text, View, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

export default function AdminRootLayout() {
  const colorScheme = useColorScheme();
  const [fontsLoaded, fontError] = useFonts(mobileFontAssets);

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
    return <MobileLoading label="Loading Undugu Vero" />;
  }

  return (
    <SafeAreaProvider>
      <MobileAppearanceProvider>
        <MobileSessionProvider audience="admin">
          <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
          <MobilePushNotificationRouter
            onApprovalRequest={({ challengeId, choices }) => {
              router.push(
                `./push-approval?challenge_id=${encodeURIComponent(challengeId)}&choices=${encodeURIComponent(choices.join(","))}`,
              );
            }}
          />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="welcome" />
            <Stack.Screen name="login" />
            <Stack.Screen name="password-reset" />
            <Stack.Screen name="join" />
            <Stack.Screen name="invitation-code" />
            <Stack.Screen name="staff-onboarding" />
            <Stack.Screen name="security-setup" />
            <Stack.Screen name="security-reentry" />
            <Stack.Screen name="workspace" />
            <Stack.Screen name="workspace-switcher" />
            <Stack.Screen name="finance" />
            <Stack.Screen name="community" />
            <Stack.Screen name="grow" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="notifications" />
            <Stack.Screen name="account" />
            <Stack.Screen name="account-deletion/cancel" />
            <Stack.Screen name="wallet-pin" />
            <Stack.Screen name="push-approval" />
            <Stack.Screen name="approvals" />
            <Stack.Screen name="invite-member" />
          </Stack>
        </MobileSessionProvider>
      </MobileAppearanceProvider>
    </SafeAreaProvider>
  );
}
