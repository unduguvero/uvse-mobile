import { useCallback, useEffect } from "react";
import { useRouter, type Href } from "expo-router";
import { LoadingScreen } from "@uvse/nativekit/components/feedback";
import {
  MobileBusinessScreen,
  getClientEntryRoute,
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
    audience === "client" &&
    state.kind === "business" &&
    state.audience === "client" &&
    state.session?.audience === "client";
  const navigate = useCallback(
    (next: MobileBusinessDestination) => {
      router.replace((next === "home" ? "/member" : `/${next}`) as Href);
    },
    [router],
  );
  useEffect(() => {
    if (authorized || state.kind === "restoring") return;
    const destination =
      audience !== "client" || state.kind === "business"
        ? "/welcome"
        : getClientEntryRoute(state);
    if (destination !== "/loading") router.replace(destination as Href);
  }, [authorized, state, audience, router]);
  if (!authorized) return <LoadingScreen title="Checking authorized session" />;
  return (
    <MobileBusinessScreen
      audience="client"
      screen={screen}
      onNavigate={navigate}
    />
  );
}
