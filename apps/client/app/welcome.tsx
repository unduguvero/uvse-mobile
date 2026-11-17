import { MobileWelcome } from "@undugu/mobile-runtime/welcome-screen";
import { router, type Href } from "expo-router";
import clientBrandLogo from "../assets/brand-light.png";
import clientBrandLogoDark from "../assets/brand-dark.png";

export default function ClientWelcomeScreen() {
  return (
    <MobileWelcome
      audience="client"
      brandLogo={clientBrandLogo}
      brandLogoDark={clientBrandLogoDark}
      onJoin={() => router.push("/join")}
      onSignIn={() => router.push("/login")}
      onResumeSetup={() => router.push("/resume-setup" as Href)}
    />
  );
}
