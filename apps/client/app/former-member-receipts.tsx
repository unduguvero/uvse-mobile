import {
  formerMemberReceiptsEnabled,
  FormerMemberReceiptsScreen,
} from "@undugu/mobile-runtime";
import { Button } from "@uvse/nativekit/components/buttons";
import { StateCard } from "@uvse/nativekit/components/feedback";
import { Surface } from "@uvse/nativekit/components/layouts";
import { useFocusEffect, router } from "expo-router";
import { useCallback, useRef, useState } from "react";

export default function Screen() {
  const [focused, setFocused] = useState(false);
  const focusGuard = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focusGuard.current = true;
      setFocused(true);
      return () => {
        focusGuard.current = false;
        setFocused(false);
      };
    }, []),
  );

  if (!formerMemberReceiptsEnabled())
    return (
      <Surface level="canvas" style={{ flex: 1, justifyContent: "center", gap: 16, padding: 24 }}>
        <StateCard
          state="unauthorized"
          title="Receipt access is not enabled"
          message="Sign in to the Client to continue."
        />
        <Button fullWidth onPress={() => router.replace("/login")}>
          Go to sign in
        </Button>
      </Surface>
    );

  return (
    <FormerMemberReceiptsScreen
      focused={focused}
      focusGuard={focusGuard}
      onBack={() => router.replace("/login")}
    />
  );
}
