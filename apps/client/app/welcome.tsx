import { MobileWelcome } from "@undugu/mobile-runtime/welcome-screen";
import { router } from "expo-router";

export default function ClientWelcomeScreen() {
  return (
    <MobileWelcome
      audience="client"
      onJoin={() => router.push("/join")}
      onSignIn={() => router.push("/login")}
    />
  );
}
