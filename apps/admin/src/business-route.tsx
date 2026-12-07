import { useCallback, useEffect } from "react";
import { Platform } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { LoadingScreen } from "@uvse/nativekit/components/feedback";
import {
  MobileBusinessScreen,
  getAdminEntryRoute,
  useMobileSession,
  type MobileBusinessNavigation,
  type MobileFinanceAction,
  type MobileBusinessScreenName,
} from "@undugu/mobile-runtime";

function isFinanceAction(value: string | undefined): value is MobileFinanceAction {
  return (
    value === "approvals" ||
    value === "deposit" ||
    value === "transfer" ||
    value === "withdrawal"
  );
}

import { renderPrivatePdfPage } from "./private-kyc-pdf-preview";

/** The app owns paths; shared screens request destinations through callbacks. */
export function BusinessRoute({
  screen,
  initialFinanceAction: requestedFinanceAction,
}: {
  screen: MobileBusinessScreenName;
  initialFinanceAction?: MobileFinanceAction;
}) {
  const router = useRouter();
  const params = useLocalSearchParams<{ financeAction?: string }>();
  const { state, audience } = useMobileSession();
  const financeAction = Array.isArray(params.financeAction)
    ? params.financeAction[0]
    : params.financeAction;
  const initialFinanceAction = requestedFinanceAction ??
    (isFinanceAction(financeAction) ? financeAction : undefined);
  const authorized =
    audience === "admin" &&
    state.kind === "business" &&
    state.audience === "admin" &&
    state.session?.audience === "admin";
  const navigate = useCallback(
    ((next, options) => {
      if (options?.financeAction) {
        router.replace({
          pathname: "/finance",
          params: { financeAction: options.financeAction },
        } as Href);
        return;
      }
      router.replace((next === "home" ? "/workspace" : `/${next}`) as Href);
    }) satisfies MobileBusinessNavigation,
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
  if (!authorized) return <LoadingScreen title="Checking authorized session" />;
  return (
    <MobileBusinessScreen
      audience="admin"
      screen={screen}
      initialFinanceAction={screen === "finance" ? initialFinanceAction : undefined}
      onNavigate={navigate}
      renderKycPdfPage={screen === "kyc-review" && Platform.OS === "android" ? renderPrivatePdfPage : undefined}
    />
  );
}
