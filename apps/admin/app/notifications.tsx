import { MobileFeatureState } from "@undugu/ui-kit";
import { AdminTabScreen } from "../components/AdminTabScreen";

export default function AdminNotificationsScreen() {
  return (
    <AdminTabScreen
      activeTab="settings"
      subtitle="Scoped notices and communications."
      title="Notifications"
    >
      {() => (
        <MobileFeatureState
          description="The Admin mobile API does not expose a notification inbox with read/unread state, filters or deletion."
          kind="unavailable"
          title="Notification center is not enabled"
        />
      )}
    </AdminTabScreen>
  );
}
