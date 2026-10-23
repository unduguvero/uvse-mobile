import { MobileWalletPinManagement } from "@undugu/mobile-runtime";
import { router } from "expo-router";

export default function ClientWalletPinScreen() {
  return (
    <MobileWalletPinManagement
      onDone={() => router.replace("/member")}
    />
  );
}
