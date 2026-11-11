import { MobileFactorRecoveryScreen } from "@undugu/mobile-runtime";
import { router } from "expo-router";

export default function Screen() {
  return <MobileFactorRecoveryScreen onBack={() => router.replace("/login")} />;
}
