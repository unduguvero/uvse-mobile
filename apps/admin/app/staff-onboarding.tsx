import { MobileOnboardingFlow, useMobileSession } from "@undugu/mobile-runtime";
import { router } from "expo-router";
import { useEffect } from "react";

export default function StaffOnboardingScreen() {
  const { state } = useMobileSession();

  useEffect(() => {
    if (state.kind === "signed_out") {
      router.replace("/login");
    } else if (state.kind === "admin") {
      router.replace("/workspace");
    }
  }, [state.kind]);

  if (state.kind !== "staff_onboarding") return null;
  return <MobileOnboardingFlow status={state.status} />;
}
