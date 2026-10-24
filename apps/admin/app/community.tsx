import { MobileFeatureState, MobileSectionTitle, MobileSettingsRow, MobileSurface } from "@undugu/ui-kit";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { typography } from "@undugu/design-tokens";
import { AdminTabScreen } from "../components/AdminTabScreen";
import { canInviteMemberFromWorkspace } from "@undugu/mobile-runtime";

export default function AdminCommunityScreen() {
  return (
    <AdminTabScreen
      activeTab="community"
      subtitle="View and manage people only inside your assigned scope."
      title="Community"
    >
      {({ assignment }) => (
        <>
          <MobileSurface>
            <MobileSectionTitle title="Current scope" />
            <Text
              className="text-base text-basaltBlack dark:text-ivory"
              style={{ fontFamily: typography.fonts.heading }}
            >
              {assignment?.scope_name ?? "No active assignment"}
            </Text>
            <Text
              className="text-sm capitalize text-seaGrey dark:text-radiantDawn"
              style={{ fontFamily: typography.fonts.body }}
            >
              {assignment
                ? `${assignment.scope_type.replaceAll("_", " ")} · ${assignment.role.replaceAll("_", " ")}`
                : "Select an authorized workspace."}
            </Text>
          </MobileSurface>
          {canInviteMemberFromWorkspace(assignment) ? (
            <MobileSettingsRow
              description="Invitation is bound to your assigned CBO or Group"
              icon="person-add-outline"
              label="Invite a Member"
              onPress={() => router.push("/invite-member")}
            />
          ) : null}
          {assignment?.scope_type === "cbo" &&
          assignment.role === "cbo_admin" ? (
            <MobileSettingsRow
              description="Review eligible applicants in this CBO"
              icon="checkmark-done-outline"
              label="Membership approvals"
              onPress={() => router.push("/approvals")}
            />
          ) : null}
          <View className="gap-3">
            <MobileSectionTitle title="People and groups" />
            <MobileFeatureState
              description="A scoped member and group directory is not available through the Admin mobile contract."
              kind="unavailable"
              title="Directory unavailable"
            />
          </View>
          <View className="gap-3">
            <MobileSectionTitle title="Announcements" />
            <MobileFeatureState
              description="Community announcements are not exposed to the Admin mobile audience with read-state tracking."
              kind="unavailable"
              title="Announcements unavailable"
            />
          </View>
        </>
      )}
    </AdminTabScreen>
  );
}
