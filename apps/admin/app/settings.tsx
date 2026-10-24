import { MobileAppearanceControl, MobileFeatureState, MobileNotice, MobileSectionTitle, MobileSettingsRow } from "@undugu/ui-kit";
import { router, type Href } from "expo-router";
import { Linking, Platform, View } from "react-native";
import { useState } from "react";
import { useMobileAppearance } from "@undugu/mobile-runtime";
import { AdminTabScreen } from "../components/AdminTabScreen";

export default function AdminSettingsScreen() {
  const [linkError, setLinkError] = useState<string | null>(null);
  const appearance = useMobileAppearance();

  async function openClientApp() {
    setLinkError(null);
    try {
      const scheme = "undugu-client://";
      await Linking.openURL(scheme);
    } catch {
      setLinkError(
        "Undugu Vero Client could not be opened. Check that it is installed and try again.",
      );
    }
  }

  return (
    <AdminTabScreen
      activeTab="settings"
      subtitle="Manage your staff workspace and personal account."
      title="Settings"
    >
      {() => (
        <>
          {linkError ? <MobileNotice message={linkError} tone="error" /> : null}
          <View className="gap-3">
            <MobileSectionTitle title="Workspace" />
            <MobileSettingsRow
              description="Additional assignments require server-verified step-up"
              icon="swap-horizontal-outline"
              label="Switch workspace"
              onPress={() => router.push("/workspace-switcher" as Href)}
            />
          </View>
          <View className="gap-3">
            <MobileSectionTitle title="Profile and security" />
            <MobileSettingsRow
              description="Personal account and privacy controls"
              icon="person-outline"
              label="Personal account"
              onPress={() => router.push("/account" as Href)}
            />
            <MobileSettingsRow
              description="Change your individual transaction PIN"
              icon="key-outline"
              label="Wallet PIN"
              onPress={() => router.push("/wallet-pin")}
            />
            <MobileSettingsRow
              description="MFA factors, sessions and devices"
              disabled
              icon="shield-checkmark-outline"
              label="Security management"
            />
          </View>
          <View className="gap-3">
            <MobileSectionTitle title="Preferences" />
            <MobileAppearanceControl
              error={appearance.error}
              mode={appearance.mode}
              onModeChange={appearance.setMode}
            />
            <MobileSettingsRow
              description="Notification preferences and delivery history"
              icon="notifications-outline"
              label="Notifications"
              onPress={() => router.push("/notifications" as Href)}
            />
          </View>
          <View className="gap-3">
            <MobileSectionTitle title="Support" />
            <MobileFeatureState
              description="Support tickets and follow-up will be available in a future release."
              kind="coming-soon"
              title="Help desk is coming soon"
            />
          </View>
          <View className="gap-3">
            <MobileSectionTitle title="Personal Member account" />
            {Platform.OS === "web" ? (
              <MobileFeatureState
                description="Install Undugu Vero Client on this device to open your separate Member account."
                kind="unavailable"
                title="Client app is a separate installation"
              />
            ) : (
              <MobileSettingsRow
                description="Opens the separately installed Client app"
                icon="open-outline"
                label="Open Undugu Vero Client"
                onPress={() => void openClientApp()}
              />
            )}
          </View>
        </>
      )}
    </AdminTabScreen>
  );
}
