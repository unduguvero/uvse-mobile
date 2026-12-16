import {
  formerMemberReceiptsEnabled,
  MobileReturningLogin,
} from "@undugu/mobile-runtime";
import { router, type Href } from "expo-router";
import { useCallback } from "react";

export default function Screen() {
  const onAuthenticated = useCallback(() => router.replace("/member"), []);
  return (
    <MobileReturningLogin
      onAuthenticated={onAuthenticated}
      onBack={() => router.back()}
      onJoin={() => router.replace("/join" as Href)}
      onFormerMemberReceipts={
        formerMemberReceiptsEnabled()
          ? () => router.replace("/former-member-receipts" as Href)
          : undefined
      }
      onRecovery={() => router.push("/factor-recovery" as Href)}
      onResumeSetup={() => router.replace("/resume-setup" as Href)}
    />
  );
}
