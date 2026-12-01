import { useCallback, useEffect } from "react";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { LoadingScreen } from "@uvse/nativekit/components/feedback";
import {
  MobileBusinessScreen,
  getClientEntryRoute,
  useMobileSession,
  type MobileBusinessNavigation,
  type MobileFinanceAction,
  type MobileBusinessScreenName,
} from "@undugu/mobile-runtime";

function isFinanceAction(value: string | undefined): value is MobileFinanceAction {
  return value === "deposit" || value === "transfer" || value === "withdrawal";
}

/** The app owns paths; shared screens request destinations through callbacks. */
export function BusinessRoute({
  screen,
}: {
  screen: MobileBusinessScreenName;
}) {
  const router = useRouter();
  const params = useLocalSearchParams<{ financeAction?: string; growCategory?: string }>();
  const { state, audience } = useMobileSession();
  const financeAction = Array.isArray(params.financeAction)
    ? params.financeAction[0]
    : params.financeAction;
  const growCategory = params.growCategory === "contributions" ? "contributions" : params.growCategory === "goals" ? "goals" : undefined;
  const initialFinanceAction = isFinanceAction(financeAction)
    ? financeAction
    : undefined;
  const authorized =
    audience === "client" &&
    state.kind === "business" &&
    state.audience === "client" &&
    state.session?.audience === "client";
  const navigate = useCallback(
    ((next, options) => {
      if (options?.financeAction) {
        router.replace({
          pathname: "/finance",
          params: { financeAction: options.financeAction },
        } as Href);
        return;
      }
      if (next === "grow" && options?.growCategory) {
        router.replace({ pathname: "/grow", params: { growCategory: options.growCategory } } as Href);
        return;
      }
      router.replace((next === "home" ? "/member" : `/${next}`) as Href);
    }) satisfies MobileBusinessNavigation,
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
      initialFinanceAction={screen === "finance" ? initialFinanceAction : undefined}
      initialGrowCategory={screen === "grow" ? growCategory : undefined}
      onNavigate={navigate}
    />
  );
}
