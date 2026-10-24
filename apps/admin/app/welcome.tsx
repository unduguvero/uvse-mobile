import { MobileWelcome } from "@undugu/ui-kit";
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
