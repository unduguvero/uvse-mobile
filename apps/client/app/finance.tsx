import { MobileActionTile, MobileFeatureState, MobileSectionTitle } from "@undugu/ui-kit";
import { ClientTabScreen } from "../components/ClientTabScreen";
import { View } from "react-native";

export default function ClientFinanceScreen() {
  return (
    <ClientTabScreen
      activeTab="finance"
      subtitle="Manage your personal transactions and financial actions."
      title="Finance"
    >
      {() => (
        <>
          <View className="gap-3">
            <MobileSectionTitle title="Financial actions" />
            <View className="flex-row gap-3">
              <MobileActionTile
                description="Not enabled in the Client app"
                icon="arrow-up-outline"
                label="Send"
              />
              <MobileActionTile
                description="Not enabled in the Client app"
                icon="arrow-down-outline"
                label="Request"
              />
            </View>
            <View className="flex-row gap-3">
              <MobileActionTile
                description="Not enabled in the Client app"
                icon="add-outline"
                label="Deposit"
              />
              <MobileActionTile
                description="Not enabled in the Client app"
                icon="remove-outline"
                label="Withdraw"
              />
            </View>
          </View>
          <MobileFeatureState
            description="Transaction history, search, quotes, step-up authorization and submission remain available through the supported web experience. This mobile screen does not simulate or submit financial actions."
            kind="unavailable"
            title="Mobile finance APIs are not enabled"
          />
        </>
      )}
    </ClientTabScreen>
  );
}
