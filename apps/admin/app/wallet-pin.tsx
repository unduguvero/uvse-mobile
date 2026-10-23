import { MobileWalletPinManagement } from "@undugu/mobile-runtime";
import { router } from "expo-router";

export default function AdminWalletPinScreen() {
  return (
    <MobileWalletPinManagement
      onDone={() => router.replace("/workspace")}
    />
  );
}
