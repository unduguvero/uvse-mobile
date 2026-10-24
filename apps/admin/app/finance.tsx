import { MobileActionTile, MobileFeatureState, MobileSectionTitle } from "@undugu/ui-kit";
import { View } from "react-native";
import { AdminTabScreen } from "../components/AdminTabScreen";

export default function AdminFinanceScreen() {
  return (
    <AdminTabScreen
      activeTab="finance"
      subtitle="Finance information is limited to your active management scope."
      title="Finance"
    >
      {({ assignment }) => (
        <>
          <View className="gap-1">
            <MobileSectionTitle title={assignment?.scope_name ?? "Assigned scope"} />
          </View>
          <View className="gap-3">
            <MobileSectionTitle title="Scoped actions" />
            <View className="flex-row gap-3">
              <MobileActionTile
                description="Not enabled in Admin mobile"
                icon="arrow-up-outline"
                label="Transfer"
              />
              <MobileActionTile
                description="Not enabled in Admin mobile"
                icon="add-outline"
                label="Deposit"
              />
            </View>
            <View className="flex-row gap-3">
              <MobileActionTile
                description="Not enabled in Admin mobile"
                icon="remove-outline"
                label="Withdraw"
              />
              <MobileActionTile
                description="Not enabled in Admin mobile"
                icon="people-outline"
                label="MGR"
              />
            </View>
          </View>
          <MobileFeatureState
            description="Scoped wallet, transaction, approval and MGR APIs are not enabled for the Admin mobile audience. The screen does not create requests or simulate successful operations."
            kind="unavailable"
            title="Admin finance is not enabled"
          />
        </>
      )}
    </AdminTabScreen>
  );
}
