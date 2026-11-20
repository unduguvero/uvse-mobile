import { MobileWelcome } from "@undugu/mobile-runtime/welcome-screen";
import { router } from "expo-router";

export default function AdminWelcomeScreen() {
  return (
    <MobileWelcome
      audience="admin"
      onJoin={() => router.push("/join")}
      onSignIn={() => router.push("/login")}
    />
  );
}
