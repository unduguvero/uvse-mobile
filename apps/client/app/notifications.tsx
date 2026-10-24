import { MobileFeatureState } from "@undugu/ui-kit";
import { ClientTabScreen } from "../components/ClientTabScreen";

export default function ClientNotificationsScreen() {
  return (
    <ClientTabScreen
      activeTab="settings"
      subtitle="Notifications and community announcements."
      title="Notifications"
    >
      {() => (
        <MobileFeatureState
          description="The Client API does not expose notification read state, filtering or deletion. No local read/unread state is fabricated."
          kind="unavailable"
          title="Notification center is not enabled"
        />
      )}
    </ClientTabScreen>
  );
}
