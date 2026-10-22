import { MobileSessionProvider } from "@undugu/mobile-runtime";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";

export default function AdminRootLayout() {
  const colorScheme = useColorScheme();
  return (
    <MobileSessionProvider audience="admin">
      <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="welcome" />
        <Stack.Screen name="login" />
        <Stack.Screen name="join" />
        <Stack.Screen name="invitation-code" />
        <Stack.Screen name="staff-onboarding" />
        <Stack.Screen name="workspace" />
        <Stack.Screen name="approvals" />
        <Stack.Screen name="invite-member" />
      </Stack>
    </MobileSessionProvider>
  );
}
