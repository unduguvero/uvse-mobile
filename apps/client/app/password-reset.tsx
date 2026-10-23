import { MobilePasswordRecovery } from "@undugu/mobile-runtime";
import { router, useLocalSearchParams } from "expo-router";

export default function ClientPasswordResetScreen() {
  const params = useLocalSearchParams<{ token?: string | string[] }>();
  const token =
    typeof params.token === "string" ? params.token : (params.token?.[0] ?? "");

  return (
    <MobilePasswordRecovery
      onBackToLogin={() => router.replace("/login")}
      token={token}
    />
  );
}
