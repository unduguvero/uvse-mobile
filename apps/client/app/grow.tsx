import { MobileFeatureState } from "@undugu/ui-kit";
import { ClientTabScreen } from "../components/ClientTabScreen";

export default function ClientGrowScreen() {
  return (
    <ClientTabScreen
      activeTab="grow"
      subtitle="Explore savings, investment and lending opportunities."
      title="Grow"
    >
      {() => (
        <MobileFeatureState
          description="Investment, fixed-deposit, shareholding and loan products will be introduced after their mobile contracts and eligibility rules are ready."
          kind="coming-soon"
          title="Grow is coming soon"
        />
      )}
    </ClientTabScreen>
  );
}
