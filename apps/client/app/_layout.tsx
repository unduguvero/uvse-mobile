import { MobileSessionProvider } from "@undugu/mobile-runtime";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";

export default function ClientRootLayout() {
  const colorScheme = useColorScheme();
  return (
    <MobileSessionProvider audience="client">
      <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="welcome" />
        <Stack.Screen name="login" />
        <Stack.Screen name="join" />
        <Stack.Screen name="invitation-code" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="member" />
      </Stack>
    </MobileSessionProvider>
  );
}
