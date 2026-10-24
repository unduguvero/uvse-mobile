import { MobileActionTile, MobileDashboardValue, MobileFeatureState, MobileGradientCard, MobileSectionTitle, MobileSettingsRow, MobileSurface } from "@undugu/ui-kit";
import { canInviteMemberFromWorkspace, useMobileSession } from "@undugu/mobile-runtime";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { typography } from "@undugu/design-tokens";
import { AdminTabScreen } from "../components/AdminTabScreen";

export default function AdminWorkspaceHomeScreen() {
  const { error } = useMobileSession();
  return (
    <AdminTabScreen
      activeTab="home"
      subtitle="Operational information stays within your assigned role and workspace."
      title="Workspace overview"
    >
      {({ assignment, state }) => {
        const isCboAdmin =
          assignment?.scope_type === "cbo" && assignment.role === "cbo_admin";
        const canInvite = canInviteMemberFromWorkspace(assignment);
        return (
          <>
            {error ? (
              <Text
                accessibilityRole="alert"
                className="rounded-control border border-fieryGlow bg-white px-4 py-3 text-sm text-basaltBlack dark:bg-norfolkGreen dark:text-ivory"
                style={{ fontFamily: typography.fonts.body }}
              >
                {error}
              </Text>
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
                value={assignment?.scope_name ?? "No active assignment"}
              />
              <Text
                className="text-sm capitalize text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                {assignment
                  ? `${assignment.scope_type.replaceAll("_", " ")} · ${assignment.role.replaceAll("_", " ")}`
                  : "Choose an assigned workspace to continue."}
              </Text>
              <Text
                className="text-xs leading-5 text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                {state.workspace.assignments.length} authorized workspace
                {state.workspace.assignments.length === 1 ? "" : "s"}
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
              <MobileSectionTitle title="Finance snapshot" />
              <MobileSurface>
                <MobileActionTile
                  description="Scoped wallet balances and ledger activity are not available in this mobile app."
                  icon="wallet-outline"
                  label="Finance data unavailable"
                />
                <MobileActionTile
                  description="No financial operation can be submitted from this screen."
                  icon="lock-closed-outline"
                  label="Actions are disabled"
                />
              </MobileSurface>
            </View>

            <View className="gap-3">
              <MobileSectionTitle title="Recent activity" />
              <MobileFeatureState
                description="Scoped transaction history is not available to the Admin mobile API."
                kind="unavailable"
                title="No transaction feed"
              />
            </View>
          </>
        );
      }}
    </AdminTabScreen>
  );
}
