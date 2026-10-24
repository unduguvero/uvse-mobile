import { MobileLoading } from "@undugu/ui-kit";
import { MobileAccountDeletion, useMobileSession } from "@undugu/mobile-runtime";
import { router } from "expo-router";
import { useEffect } from "react";

export default function ClientAccountSettingsScreen() {
  const { state } = useMobileSession();

  useEffect(() => {
    if (state.kind === "signed_out" || state.kind === "onboarding") {
      router.replace("/login");
    }
  }, [state.kind]);

  if (state.kind === "restoring") {
    return <MobileLoading label="Restoring your Client session" />;
  }
  if (state.kind !== "client") return null;
  return <MobileAccountDeletion />;
}
