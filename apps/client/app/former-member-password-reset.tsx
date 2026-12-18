import {
  formerMemberPasswordRecoveryEnabled,
  FormerMemberPasswordResetScreen,
} from "@undugu/mobile-runtime";
import { Redirect, router, type Href, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

export default function Screen() {
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  if (!formerMemberPasswordRecoveryEnabled())
    return <Redirect href={"/login" as Href} />;
  return (
    <FormerMemberPasswordResetScreen
      focused={focused}
      onBack={() => router.replace("/login")}
    />
  );
}
