import type { ClientHomeDashboardSchema } from "@undugu/contracts";
import {
  createMobileIdempotencyKey,
  useMobileSession,
} from "@undugu/mobile-runtime";
import {
  MobileActionTile,
  MobileClientWalletTopUpSheet,
  MobileDashboardValue,
  MobileFeatureState,
  MobileGradientCard,
  MobileNotice,
  MobileSectionTitle,
  MobileSettingsRow,
  MobileSurface,
} from "@undugu/ui-kit";
import { useEffect, useMemo, useState } from "react";
import { ClientTabScreen } from "../components/ClientTabScreen";
import { Text, View } from "react-native";
import { typography } from "@undugu/design-tokens";

function formatMoney(value: { amount: number; currency: string }) {
  return new Intl.NumberFormat("en-KE", {
    currency: value.currency,
    maximumFractionDigits: 2,
    style: "currency",
  }).format(value.amount);
}

function formatActivityDate(value: string) {
  return new Date(value).toLocaleString();
}

export default function ClientMemberScreen() {
  const {
    cancelClientActionChallenge,
    createClientActionChallenge,
    createDarajaWalletTopUp,
    error,
    getClientHomeDashboard,
    getDarajaWalletTopUpStatus,
    getPendingDarajaWalletTopUp,
    verifyClientActionChallenge,
  } = useMobileSession();
  const [dashboard, setDashboard] =
    useState<ClientHomeDashboardSchema | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isTopUpVisible, setIsTopUpVisible] = useState(false);
  const topUpActions = useMemo(
    () => ({
      cancelChallenge: cancelClientActionChallenge,
      createChallenge: createClientActionChallenge,
      createTopUp: createDarajaWalletTopUp,
      getPendingTopUp: getPendingDarajaWalletTopUp,
      getTopUpStatus: getDarajaWalletTopUpStatus,
      verifyChallenge: verifyClientActionChallenge,
    }),
    [
      cancelClientActionChallenge,
      createClientActionChallenge,
      createDarajaWalletTopUp,
      getDarajaWalletTopUpStatus,
      getPendingDarajaWalletTopUp,
      verifyClientActionChallenge,
    ],
  );

  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    setLoadFailed(false);
    void getClientHomeDashboard()
      .then((result) => {
        if (isCurrent) setDashboard(result);
      })
      .catch(() => {
        if (isCurrent) setLoadFailed(true);
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [getClientHomeDashboard]);

  return (
    <ClientTabScreen
      activeTab="home"
      subtitle="Your wallet, recent activity and community savings in one place."
      title="Welcome back"
    >
      {(member) => {
        const profile = dashboard?.member.profile ?? member.profile;
        const membership = dashboard?.member.membership ?? member.membership;
        const fullName =
          `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim();

        return (
          <>
            {loadFailed && error ? (
              <MobileNotice message={error} tone="error" />
            ) : null}

            <MobileGradientCard className="gap-5">
              <View className="flex-row items-center justify-between">
                <Text
                  className="text-xs uppercase tracking-widest text-radiantDawn"
                  style={{
                    fontFamily: typography.fonts.body,
                    fontWeight: "700",
                  }}
                >
                  Personal wallet
                </Text>
                <Text
                  className="rounded-full bg-white/15 px-3 py-1 text-xs text-ivory"
                  style={{
                    fontFamily: typography.fonts.body,
                    fontWeight: "700",
                  }}
                >
                  {dashboard?.personal_wallet?.balance.currency ?? "KES"}
                </Text>
              </View>
              <MobileDashboardValue
                label={fullName ? `Welcome, ${fullName}` : "Available balance"}
                value={
                  dashboard?.personal_wallet
                    ? formatMoney(dashboard.personal_wallet.balance)
                    : isLoading
                      ? "Loading balance"
                      : "Wallet not available"
                }
              />
              {!dashboard?.personal_wallet && !isLoading ? (
                <Text
                  className="text-sm leading-5 text-radiantDawn"
                  style={{ fontFamily: typography.fonts.body }}
                >
                  A personal wallet has not been provisioned for this account.
                </Text>
              ) : null}
            </MobileGradientCard>

            <View className="gap-3">
              <MobileSectionTitle title="Quick actions" />
              <View className="flex-row gap-3">
                <MobileActionTile
                  description="Not available in mobile yet"
                  icon="arrow-up-outline"
                  label="Send"
                />
                <MobileActionTile
                  description="Not available in mobile yet"
                  icon="arrow-down-outline"
                  label="Request"
                />
                <MobileActionTile
                  description="Request a secure Safaricom payment prompt"
                  icon="add-outline"
                  label="Top up"
                  onPress={() => setIsTopUpVisible(true)}
                />
              </View>
              <Text
                className="text-xs leading-5 text-seaGrey dark:text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                Send and request actions will be enabled when their secure
                authorization and settlement flows are ready.
              </Text>
            </View>

            <View className="gap-3">
              <MobileSectionTitle title="Your community" />
              <MobileSurface>
                <Text
                  className="text-base text-basaltBlack dark:text-ivory"
                  style={{ fontFamily: typography.fonts.heading }}
                >
                  {membership.group
                    ? membership.group.name
                    : membership.cbo.name}
                </Text>
                <Text
                  className="text-sm leading-5 text-seaGrey dark:text-radiantDawn"
                  style={{ fontFamily: typography.fonts.body }}
                >
                  {membership.group
                    ? `Group member in ${membership.cbo.name}`
                    : "Direct CBO membership"}
                </Text>
              </MobileSurface>
            </View>

            <View className="gap-3">
              <MobileSectionTitle title="Community savings and shares" />
              {isLoading ? (
                <MobileFeatureState
                  description="Loading the current CBO and Branch totals."
                  kind="loading"
                  title="Loading community totals"
                />
              ) : dashboard ? (
                <MobileSurface>
                  <MobileSettingsRow
                    description="Managed CBO savings account"
                    icon="wallet-outline"
                    label={`${membership.cbo.name} savings · ${formatMoney(dashboard.cbo_savings)}`}
                  />
                  <MobileSettingsRow
                    description="Combined CBO savings within your Branch"
                    icon="wallet-outline"
                    label={`Branch savings · ${formatMoney(dashboard.branch_savings)}`}
                  />
                  <MobileSettingsRow
                    description="Recorded shares held by CBO members"
                    icon="stats-chart-outline"
                    label={`${membership.cbo.name} shareholding · ${formatMoney(dashboard.cbo_shareholding)}`}
                  />
                  <MobileSettingsRow
                    description="Recorded shares held across the Branch"
                    icon="stats-chart-outline"
                    label={`Branch shareholding · ${formatMoney(dashboard.branch_shareholding)}`}
                  />
                </MobileSurface>
              ) : (
                <MobileFeatureState
                  description="Community totals are unavailable right now. Retry after reconnecting."
                  kind={loadFailed ? "error" : "unavailable"}
                  title="Community totals unavailable"
                />
              )}
            </View>

            <View className="gap-3">
              <MobileSectionTitle title="Recent activity" />
              {isLoading ? (
                <MobileFeatureState
                  description="Loading your latest personal wallet activity."
                  kind="loading"
                  title="Loading activity"
                />
              ) : dashboard?.recent_activity.length ? (
                dashboard.recent_activity.map((activity) => (
                  <MobileSettingsRow
                    description={[
                      activity.status,
                      formatActivityDate(activity.created_at),
                      activity.amount ? formatMoney(activity.amount) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    icon="swap-horizontal-outline"
                    key={activity.id}
                    label={activity.title}
                  />
                ))
              ) : (
                <MobileFeatureState
                  description="Personal wallet transactions will appear here after your first transaction."
                  kind={dashboard ? "empty" : "unavailable"}
                  title={dashboard ? "No recent activity" : "Activity unavailable"}
                />
              )}
            </View>

            <MobileClientWalletTopUpSheet
              actions={topUpActions}
              createIdempotencyKey={createMobileIdempotencyKey}
              initialPhoneNumber={profile.phone}
              onClose={() => setIsTopUpVisible(false)}
              visible={isTopUpVisible}
            />
          </>
        );
      }}
    </ClientTabScreen>
  );
}
