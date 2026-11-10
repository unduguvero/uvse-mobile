import { MobileWelcome } from "@undugu/ui-kit";
import { router, type Href } from "expo-router";

export default function AdminWelcomeScreen() {
  return (
    <MobileWelcome
      audience="admin"
      onJoin={() => router.push("/join")}
      onSignIn={() => router.push("/login")}
      onResumeSetup={() => router.push("/resume-setup" as Href)}
    />
  );
}
