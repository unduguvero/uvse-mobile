import { LoadingScreen } from "@uvse/nativekit/components/feedback";
import { getClientEntryRoute, useMobileSession } from "@undugu/mobile-runtime";
import { Redirect, type Href } from "expo-router";

export default function ClientEntryRoute() {
  const { state } = useMobileSession();
  const target = getClientEntryRoute(state);
  if (target === "/loading") {
    return <LoadingScreen title="Restoring your Client session" />;
  }
  return <Redirect href={target as Href} />;
}
