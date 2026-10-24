import { MobileFeatureState } from "@undugu/ui-kit";
import { AdminTabScreen } from "../components/AdminTabScreen";

export default function AdminGrowScreen() {
  return (
    <AdminTabScreen
      activeTab="grow"
      subtitle="Scoped growth and investment programs."
      title="Grow"
    >
      {() => (
        <MobileFeatureState
          description="Savings, investments, fixed deposits, shareholding and lending views will be added after their scoped mobile APIs are available."
          kind="coming-soon"
          title="Grow is coming soon"
        />
      )}
    </AdminTabScreen>
  );
}
