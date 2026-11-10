import { useCallback, useEffect } from "react";
import { useRouter, type Href } from "expo-router";
import { MobileLoading } from "@undugu/ui-kit";
import {
  MobileBusinessScreen,
  getAdminEntryRoute,
  useMobileSession,
  type MobileBusinessDestination,
  type MobileBusinessScreenName,
} from "@undugu/mobile-runtime";

/** The app owns paths; shared screens request destinations through callbacks. */
export function BusinessRoute({
  screen,
}: {
  screen: MobileBusinessScreenName;
}) {
  const router = useRouter();
  const { state, audience } = useMobileSession();
  const authorized =
    audience === "admin" &&
    state.kind === "business" &&
    state.audience === "admin" &&
    state.session?.audience === "admin";
  const navigate = useCallback(
    (next: MobileBusinessDestination) => {
      if (next === "switch-workspace") {
        router.replace("/login" as Href);
        return;
      }
      router.replace((next === "home" ? "/workspace" : `/${next}`) as Href);
    },
    [router],
  );
  useEffect(() => {
    if (authorized || state.kind === "restoring") return;
    const destination =
      audience !== "admin" || state.kind === "business"
        ? "/welcome"
        : getAdminEntryRoute(state);
    if (destination !== "/loading") router.replace(destination as Href);
  }, [authorized, state, audience, router]);
  if (!authorized) return <MobileLoading label="Checking authorized session" />;
  return (
    <MobileBusinessScreen
      audience="admin"
      screen={screen}
      onNavigate={navigate}
    />
  );
}
