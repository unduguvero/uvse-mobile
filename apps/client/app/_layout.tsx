import {
  MobilePushNotificationRouter,
  MobileSessionProvider,
} from "@undugu/mobile-runtime";
import { router, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";

export default function ClientRootLayout() {
  const colorScheme = useColorScheme();
  return (
    <MobileSessionProvider audience="client">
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
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="security-setup" />
        <Stack.Screen name="security-reentry" />
        <Stack.Screen name="member" />
        <Stack.Screen name="account" />
        <Stack.Screen name="account-deletion/cancel" />
        <Stack.Screen name="wallet-pin" />
        <Stack.Screen name="push-approval" />
      </Stack>
    </MobileSessionProvider>
  );
}
