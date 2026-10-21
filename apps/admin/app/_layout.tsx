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
        <Stack.Screen name="login" />
        <Stack.Screen name="workspace" />
        <Stack.Screen name="approvals" />
      </Stack>
    </MobileSessionProvider>
  );
}
