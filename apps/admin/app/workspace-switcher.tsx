import { MobileButton, MobileCodeField, MobileDashboardLayout, MobileFeatureState, MobileField, MobileLoading, MobileNotice, MobileSurface, type MobileTab } from "@undugu/ui-kit";
import { useMobileSession } from "@undugu/mobile-runtime";
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, ScrollView, Text, View } from "react-native";
import { typography } from "@undugu/design-tokens";

const tabRoutes = {
  community: "/community",
  finance: "/finance",
  grow: "/grow",
  home: "/workspace",
  settings: "/settings",
} as const satisfies Record<MobileTab, string>;

export default function AdminWorkspaceSwitcherScreen() {
  const { error, isBusy, selectWorkspace, state } = useMobileSession();
  const [targetAssignmentId, setTargetAssignmentId] = useState<string | null>(
    null,
  );
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (state.kind !== "admin" && state.kind !== "restoring") {
      router.replace("/");
    }
  }, [state.kind]);

  if (state.kind !== "admin") {
    return <MobileLoading label="Loading authorized workspaces" />;
  }

  const selected = state.workspace.assignments.find(
    (assignment) => assignment.assignment_id === state.selectedAssignmentId,
  );
  const target = state.workspace.assignments.find(
    (assignment) => assignment.assignment_id === targetAssignmentId,
  );

  function closeChallenge() {
    setTargetAssignmentId(null);
    setPassword("");
    setTotpCode("");
    setLocalError(null);
  }

  async function confirmWorkspaceSwitch() {
    if (!targetAssignmentId) return;
    try {
      await selectWorkspace(targetAssignmentId, password, totpCode);
      closeChallenge();
      router.replace("/workspace");
    } catch {
      setLocalError(error ?? "Workspace switching could not be verified.");
    }
  }

  return (
    <MobileDashboardLayout
      activeTab="settings"
      audience="admin"
      onNavigate={(tab) => router.replace(tabRoutes[tab] as Href)}
      subtitle="Workspace changes are security-sensitive and must be verified by the server."
      title="Switch workspace"
    >
      {state.workspace.assignments.map((assignment) => {
        const isSelected =
          assignment.assignment_id === state.selectedAssignmentId;
        const assignmentIsSelected =
          assignment.assignment_id === targetAssignmentId;
        return (
          <MobileSurface key={assignment.assignment_id}>
            <View className="flex-row items-center justify-between">
              <Text
                className="flex-1 text-base text-basaltBlack dark:text-ivory"
                style={{ fontFamily: typography.fonts.heading }}
              >
                {assignment.scope_name}
              </Text>
              {isSelected ? (
                <Text
                  className="text-xs text-emeraldGreen dark:text-sneezeweeds"
                  style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
                >
                  Current
                </Text>
              ) : null}
            </View>
            <Text
              className="text-sm capitalize text-seaGrey dark:text-radiantDawn"
              style={{ fontFamily: typography.fonts.body }}
            >
              {assignment.scope_type.replaceAll("_", " ")} ·{" "}
              {assignment.role.replaceAll("_", " ")}
            </Text>
            {!isSelected ? (
              <View className="mt-3">
                <MobileButton
                  accessibilityLabel={`Switch to ${assignment.scope_name} (${assignment.scope_type.replaceAll("_", " ")}, ${assignment.role.replaceAll("_", " ")})`}
                  label={assignmentIsSelected ? "Verification selected" : "Switch to workspace"}
                  onPress={() => {
                    setTargetAssignmentId(assignment.assignment_id);
                    setLocalError(null);
                  }}
                  testID={`workspace-switch-${assignment.scope_type}-${assignment.role}`}
                  variant="secondary"
                />
              </View>
            ) : null}
          </MobileSurface>
        );
      })}
      {state.workspace.assignments.length < 2 ? (
        <MobileFeatureState
          description="Your account currently has only one authorized Admin workspace."
          kind="empty"
          title="No other workspaces"
        />
      ) : (
        <MobileFeatureState
          description="Switching updates this signed-in session on the server. You must verify your password and authenticator code for the exact workspace you choose."
          kind="empty"
          title="Choose an authorized workspace"
        />
      )}
      {selected ? null : (
        <MobileFeatureState
          description="The current server assignment could not be matched to this device's workspace list. Refresh your session before continuing."
          kind="error"
          title="Current workspace is unavailable"
        />
      )}
      <Modal
        accessibilityViewIsModal
        animationType="slide"
        onRequestClose={closeChallenge}
        transparent
        visible={target !== undefined}
      >
        <View className="flex-1 justify-end bg-black/60">
          <ScrollView
            contentContainerClassName="justify-end px-4 pb-6 pt-12"
            keyboardShouldPersistTaps="handled"
          >
            <MobileSurface>
              <View className="gap-4">
                <View className="gap-1">
                  <Text
                    accessibilityRole="header"
                    className="text-xl text-basaltBlack dark:text-ivory"
                    style={{ fontFamily: typography.fonts.heading }}
                  >
                    Verify workspace switch
                  </Text>
                  <Text
                    className="text-sm leading-5 text-seaGrey dark:text-radiantDawn"
                    style={{ fontFamily: typography.fonts.body }}
                  >
                    Confirm your identity to switch this session to{" "}
                    {target?.scope_name ?? "the selected workspace"}.
                  </Text>
                </View>
                <MobileField
                  autoComplete="current-password"
                  label="Account password"
                  onChangeText={setPassword}
                  secureTextEntry
                  testID="workspace-switch-password"
                  textContentType="password"
                  value={password}
                />
                <MobileCodeField
                  label="Authenticator code"
                  onChangeText={(value) =>
                    setTotpCode(value.replace(/\D/g, "").slice(0, 6))
                  }
                  testID="workspace-switch-authenticator-code"
                  value={totpCode}
                />
                {localError || error ? (
                  <MobileNotice message={localError ?? error ?? ""} tone="error" />
                ) : null}
                <MobileButton
                  disabled={
                    password.length === 0 || totpCode.length < 6 || !target
                  }
                  label="Verify and switch"
                  loading={isBusy}
                  onPress={() => void confirmWorkspaceSwitch()}
                />
                <MobileButton
                  label="Cancel"
                  onPress={closeChallenge}
                  variant="secondary"
                />
              </View>
            </MobileSurface>
          </ScrollView>
        </View>
      </Modal>
    </MobileDashboardLayout>
  );
}
