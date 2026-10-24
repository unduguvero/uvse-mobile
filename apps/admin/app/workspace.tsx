import type { AdminHomeDashboardSchema } from "@undugu/contracts";
import { canInviteMemberFromWorkspace, useMobileSession } from "@undugu/mobile-runtime";
import {
  MobileActionTile,
  MobileDashboardValue,
  MobileFeatureState,
  MobileGradientCard,
  MobileNotice,
  MobileSectionTitle,
  MobileSettingsRow,
  MobileSurface,
} from "@undugu/ui-kit";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { typography } from "@undugu/design-tokens";
import { AdminTabScreen } from "../components/AdminTabScreen";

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

export default function AdminWorkspaceHomeScreen() {
  const { error, getAdminHomeDashboard } = useMobileSession();
  const [dashboard, setDashboard] =
    useState<AdminHomeDashboardSchema | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    setLoadFailed(false);
    void getAdminHomeDashboard()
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
  }, [getAdminHomeDashboard]);

  return (
    <AdminTabScreen
      activeTab="home"
      subtitle="Operational information stays within your assigned role and workspace."
      title="Workspace overview"
    >
      {({ assignment }) => {
        const activeAssignment = dashboard?.assignment ?? assignment;
        const isCboAdmin =
          activeAssignment?.scope_type === "cbo" &&
          activeAssignment.role === "cbo_admin";
        const canInvite = canInviteMemberFromWorkspace(activeAssignment);

        return (
          <>
            {loadFailed && error ? (
              <MobileNotice message={error} tone="error" />
            ) : null}

            <MobileGradientCard className="gap-5">
              <Text
                className="text-xs uppercase tracking-widest text-radiantDawn"
                style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
              >
                Active workspace
              </Text>
              <MobileDashboardValue
                label="Assigned scope"
                value={activeAssignment?.scope_name ?? "No active assignment"}
              />
              <Text
                className="text-sm capitalize text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                {activeAssignment
                  ? `${activeAssignment.scope_type.replaceAll("_", " ")} · ${activeAssignment.role.replaceAll("_", " ")}`
                  : "Choose an assigned workspace to continue."}
              </Text>
              <Text
                className="text-xs leading-5 text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                {activeAssignment ? "Wallets and activity below are limited to this scope." : ""}
              </Text>
            </MobileGradientCard>

            <View className="gap-3">
              <MobileSectionTitle title="Management actions" />
              {canInvite || isCboAdmin ? (
                <View className="gap-3">
                  {isCboAdmin ? (
                    <MobileSettingsRow
                      description="Review eligible applicants in your CBO"
                      icon="person-add-outline"
                      label="Membership approvals"
                      onPress={() => router.push("/approvals")}
                    />
                  ) : null}
                  {canInvite ? (
                    <MobileSettingsRow
                      description="Send a scoped membership invitation"
                      icon="mail-outline"
                      label="Invite a Member"
                      onPress={() => router.push("/invite-member")}
                    />
                  ) : null}
                </View>
              ) : (
                <MobileFeatureState
                  description="Management actions vary by assigned scope. Only server-supported and authorized actions appear here."
                  kind="empty"
                  title="No quick actions for this scope"
                />
              )}
            </View>

            <View className="gap-3">
              <MobileSectionTitle title="Workspace wallets" />
              {isLoading ? (
                <MobileFeatureState
                  description="Loading wallets for the selected Admin assignment."
                  kind="loading"
                  title="Loading scoped wallets"
                />
              ) : dashboard?.wallets.length ? (
                <MobileSurface>
                  {dashboard.wallets.map((wallet) => (
                    <MobileSettingsRow
                      description={`${wallet.scope_name ?? activeAssignment?.scope_name ?? "Assigned scope"} · ${formatMoney(wallet.balance)}`}
                      icon="wallet-outline"
                      key={wallet.id}
                      label={wallet.label}
                    />
                  ))}
                </MobileSurface>
              ) : (
                <MobileFeatureState
                  description={
                    loadFailed
                      ? "Scoped wallet data could not be loaded. Retry after reconnecting."
                      : "No managed wallets are provisioned within this assignment."
                  }
                  kind={loadFailed ? "error" : dashboard ? "empty" : "unavailable"}
                  title={loadFailed ? "Wallets unavailable" : "No scoped wallets"}
                />
              )}
            </View>

            <View className="gap-3">
              <MobileSectionTitle title="Recent activity" />
              {isLoading ? (
                <MobileFeatureState
                  description="Loading scoped ledger and membership activity."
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
                    icon={
                      activity.kind === "membership"
                        ? "people-outline"
                        : "swap-horizontal-outline"
                    }
                    key={`${activity.kind}-${activity.id}`}
                    label={activity.title}
                  />
                ))
              ) : (
                <MobileFeatureState
                  description={
                    loadFailed
                      ? "Scoped activity could not be loaded. Retry after reconnecting."
                      : "No recent managed-wallet transactions or membership events are recorded in this scope."
                  }
                  kind={loadFailed ? "error" : dashboard ? "empty" : "unavailable"}
                  title={loadFailed ? "Activity unavailable" : "No recent activity"}
                />
              )}
            </View>

            <View className="gap-3">
              <MobileSectionTitle title="Financial actions" />
              <View className="flex-row gap-3">
                <MobileActionTile
                  description="No scoped Admin payment action is enabled here."
                  icon="swap-horizontal-outline"
                  label="Transfer"
                />
                <MobileActionTile
                  description="No scoped Admin payment action is enabled here."
                  icon="add-outline"
                  label="Deposit"
                />
              </View>
              <MobileFeatureState
                description="Admin money movement requires scope-specific intent, authorization and audit flows; no action is simulated here."
                kind="unavailable"
                title="Financial actions are disabled"
              />
            </View>
          </>
        );
      }}
    </AdminTabScreen>
  );
}
