import { MobileLoading } from "@undugu/ui-kit";
import { MobileAccountDeletion, useMobileSession } from "@undugu/mobile-runtime";
import { router } from "expo-router";
import { useEffect } from "react";

export default function AdminAccountSettingsScreen() {
  const { state } = useMobileSession();

  useEffect(() => {
    if (state.kind === "signed_out" || state.kind === "staff_onboarding") {
      router.replace("/login");
    }
  }, [state.kind]);

  if (state.kind === "restoring") {
    return <MobileLoading label="Restoring your Admin session" />;
  }
  if (state.kind !== "admin") return null;
  return <MobileAccountDeletion />;
}
