import { MobileOnboardingFlow, useMobileSession } from "@undugu/mobile-runtime";
import { router } from "expo-router";
import { useEffect } from "react";

export default function MemberOnboardingScreen() {
  const { state } = useMobileSession();

  useEffect(() => {
    if (state.kind === "signed_out") {
      router.replace("/login");
    } else if (state.kind === "client") {
      router.replace("/member");
    }
  }, [state.kind]);

  if (state.kind !== "onboarding") return null;
  return <MobileOnboardingFlow status={state.status} />;
}
