import {
  MobileButton,
  MobileHeading,
  MobileNotice,
  MobileScreen,
  useMobileTheme,
  useMobileSession,
} from "@undugu/mobile-runtime";
import { router } from "expo-router";
import { useEffect } from "react";
import { Text, View } from "react-native";

export default function ClientMemberScreen() {
  const { error, isBusy, logout, refresh, state } = useMobileSession();
  const theme = useMobileTheme();

  useEffect(() => {
    if (state.kind === "signed_out" || state.kind === "onboarding") {
      router.replace("/");
    }
  }, [state.kind]);

  if (state.kind !== "client") {
    return null;
  }
  const { membership, profile } = state.member;

  return (
    <MobileScreen>
      <MobileHeading
        subtitle="Your personal Member space. Management tools are not shown here."
        title="Member home"
      />
      {error ? <MobileNotice message={error} tone="error" /> : null}
      <View style={{ gap: 8 }}>
        <Text
          accessibilityRole="header"
          style={{ color: theme.colors.text, fontSize: 20, fontWeight: "600" }}
        >
          {`${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim()}
        </Text>
        <Text style={{ color: theme.colors.muted }}>{profile.phone ?? ""}</Text>
      </View>
      <MobileNotice
        message={
          membership.group
            ? `Member of ${membership.group.name}, within ${membership.cbo.name}.`
            : `Direct Member of ${membership.cbo.name}.`
        }
        tone="success"
      />
      <MobileButton
        label="Refresh my membership"
        loading={isBusy}
        onPress={() => void refresh()}
        variant="secondary"
      />
      <MobileButton
        label="Manage transaction PIN"
        onPress={() => router.push("./wallet-pin")}
        variant="secondary"
      />
      <MobileButton
        label="Account settings"
        onPress={() => router.push("./account")}
        variant="secondary"
      />
      <MobileButton label="Sign out" onPress={() => void logout()} />
    </MobileScreen>
  );
}
