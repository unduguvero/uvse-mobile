import {
  MobileButton,
  MobileHeading,
  MobileNotice,
  MobileScreen,
  canInviteMemberFromWorkspace,
  useMobileTheme,
  useMobileSession,
} from "@undugu/mobile-runtime";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

function describeScope(scopeType: string, role: string) {
  const scope = scopeType
    .split("_")
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
  return `${scope} · ${role.replaceAll("_", " ")}`;
}

export default function AdminWorkspaceScreen() {
  const {
    error,
    isBusy,
    logout,
    refresh,
    selectWorkspace,
    state,
  } = useMobileSession();
  const theme = useMobileTheme();
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (state.kind === "signed_out") {
      router.replace("/login");
    }
  }, [state.kind]);

  if (state.kind !== "admin") {
    return null;
  }

  const selected = state.workspace.assignments.find(
    (assignment) => assignment.assignment_id === state.selectedAssignmentId,
  );

  return (
    <MobileScreen>
      <MobileHeading
        subtitle="Choose an assigned workspace. Access continues to be checked by the server for every operation."
        title="Admin workspaces"
      />
      {error || localError ? (
        <MobileNotice message={localError ?? error ?? ""} tone="error" />
      ) : null}
      {state.workspace.assignments.map((assignment) => {
        const isSelected =
          assignment.assignment_id === state.selectedAssignmentId;
        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            key={assignment.assignment_id}
            onPress={() => {
              setLocalError(null);
              void selectWorkspace(assignment.assignment_id).catch(
                (selectionError: unknown) => {
                  setLocalError(
                    selectionError instanceof Error
                      ? selectionError.message
                      : "That workspace could not be selected.",
                  );
                },
              );
            }}
            style={({ pressed }) => ({
              backgroundColor: isSelected
                ? theme.colors.surfaceRaised
                : theme.colors.surface,
              borderColor: isSelected ? theme.colors.primary : theme.colors.border,
              borderRadius: theme.radii.card,
              borderWidth: 1,
              gap: 8,
              opacity: pressed ? 0.7 : 1,
              padding: 16,
            })}
          >
            <Text style={{ color: theme.colors.text, fontSize: 17, fontWeight: "600" }}>
              {assignment.scope_name}
            </Text>
            <Text style={{ color: theme.colors.muted }}>
              {describeScope(assignment.scope_type, assignment.role)}
            </Text>
            {isSelected ? (
              <Text style={{ color: theme.colors.primary }}>Selected workspace</Text>
            ) : null}
          </Pressable>
        );
      })}
      {selected?.scope_type === "cbo" && selected.role === "cbo_admin" ? (
        <MobileButton
          label="Review eligible Member applications"
          onPress={() => router.push("/approvals")}
        />
      ) : (
        <View>
          <Text style={{ color: theme.colors.muted }}>
            Member approvals are available when you select a CBO Admin workspace.
          </Text>
        </View>
      )}
      {canInviteMemberFromWorkspace(selected) ? (
        <MobileButton
          label="Invite a Member"
          onPress={() => router.push("./invite-member")}
        />
      ) : selected ? (
        <MobileNotice
          message="Member invitations are available from an assigned CBO Admin or Group Leader workspace."
          tone="info"
        />
      ) : null}
      <MobileButton
        label="Manage transaction PIN"
        onPress={() => router.push("./wallet-pin")}
        variant="secondary"
      />
      <MobileButton
        label="Personal account settings"
        onPress={() => router.push("./account")}
        variant="secondary"
      />
      <MobileButton
        label="Refresh assignments"
        loading={isBusy}
        onPress={() => void refresh()}
        variant="secondary"
      />
      <MobileButton
        label="Sign out"
        onPress={() => void logout()}
        variant="secondary"
      />
    </MobileScreen>
  );
}
