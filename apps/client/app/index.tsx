import { MobileLoading } from "@undugu/ui-kit";
import { getClientEntryRoute, useMobileSession } from "@undugu/mobile-runtime";
import { Redirect, type Href } from "expo-router";

export default function ClientEntryRoute() {
  const { state } = useMobileSession();
  const target = getClientEntryRoute(state);
  if (target === "/loading") {
    return <MobileLoading label="Restoring your Client session" />;
  }
  return <Redirect href={target as Href} />;
}
