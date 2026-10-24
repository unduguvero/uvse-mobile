import { MobileAppearanceControl, MobileFeatureState, MobileSectionTitle, MobileSettingsRow } from "@undugu/ui-kit";
import { useMobileAppearance } from "@undugu/mobile-runtime";
import { router, type Href } from "expo-router";
import { ClientTabScreen } from "../components/ClientTabScreen";
import { View } from "react-native";

export default function ClientSettingsScreen() {
  const appearance = useMobileAppearance();

  return (
    <ClientTabScreen
      activeTab="settings"
      subtitle="Manage your personal account and app preferences."
      title="Settings"
    >
      {() => (
        <>
          <View className="gap-3">
            <MobileSectionTitle title="Profile" />
            <MobileSettingsRow
              description="Personal details, location and KYC"
              disabled
              icon="person-outline"
              label="Profile details"
            />
            <MobileSettingsRow
              description="Your data and account deletion options"
              icon="person-remove-outline"
              label="Account and privacy"
              onPress={() => router.push("/account" as Href)}
            />
          </View>
          <View className="gap-3">
            <MobileSectionTitle title="Security" />
            <MobileSettingsRow
              description="Change your individual transaction PIN"
              icon="key-outline"
              label="Wallet PIN"
              onPress={() => router.push("/wallet-pin")}
            />
            <MobileSettingsRow
              description="MFA factors, trusted devices and active sessions"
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
        </>
      )}
    </ClientTabScreen>
  );
}
