import { MobileWelcome } from "@undugu/mobile-runtime/welcome-screen";
import { router, type Href } from "expo-router";
import adminBrandLogo from "../assets/brand.png";

export default function AdminWelcomeScreen() {
  return (
    <MobileWelcome
      audience="admin"
      brandLogo={adminBrandLogo}
      onJoin={() => router.push("/join")}
      onSignIn={() => router.push("/login")}
      onResumeSetup={() => router.push("/resume-setup" as Href)}
    />
  );
}
