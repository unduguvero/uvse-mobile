import { MobileWelcome } from "@undugu/ui-kit";
import { router, type Href } from "expo-router";

export default function ClientWelcomeScreen() {
  return (
    <MobileWelcome
      audience="client"
      onJoin={() => router.push("/join")}
      onSignIn={() => router.push("/login")}
      onResumeSetup={() => router.push("/resume-setup" as Href)}
    />
  );
}
