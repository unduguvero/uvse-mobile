import { LoadingScreen } from "@uvse/nativekit/components/feedback";
import { getAdminEntryRoute, useMobileSession } from "@undugu/mobile-runtime";
import { Redirect, type Href } from "expo-router";

export default function AdminEntryRoute() {
  const { state } = useMobileSession();
  const target = getAdminEntryRoute(state);
  if (target === "/loading") {
    return <LoadingScreen title="Restoring your Admin session" />;
  }
  return <Redirect href={target as Href} />;
}
