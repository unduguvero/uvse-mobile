import {
  formerMemberPasswordRecoveryEnabled,
  FormerMemberPasswordResetScreen,
} from "@undugu/mobile-runtime";
import { Redirect, router, type Href } from "expo-router";

export default function Screen() {
  if (!formerMemberPasswordRecoveryEnabled())
    return <Redirect href={"/login" as Href} />;
  return <FormerMemberPasswordResetScreen onBack={() => router.replace("/login")} />;
}
