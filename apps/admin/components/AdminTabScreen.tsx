import {
  MobileDashboardLayout,
  MobileIconButton,
  MobileLoading,
  type MobileTab,
} from "@undugu/ui-kit";
import type { AdminWorkspaceContextSchema } from "@undugu/contracts";
import { useMobileSession } from "@undugu/mobile-runtime";
import { router, type Href } from "expo-router";
import { useEffect, type ReactNode } from "react";

type AdminState = Extract<
  ReturnType<typeof useMobileSession>["state"],
  { kind: "admin" }
>;
type WorkspaceAssignment = AdminWorkspaceContextSchema["assignments"][number];

const tabRoutes = {
  community: "/community",
  finance: "/finance",
  grow: "/grow",
  home: "/workspace",
  settings: "/settings",
} as const satisfies Record<MobileTab, string>;

export function AdminTabScreen({
  activeTab,
  children,
  subtitle,
  title,
}: {
  activeTab: MobileTab;
  children: (context: {
    assignment: WorkspaceAssignment | undefined;
    state: AdminState;
  }) => ReactNode;
  subtitle: string;
  title: string;
}) {
  const { state } = useMobileSession();

  useEffect(() => {
    if (
      state.kind !== "admin" &&
      state.kind !== "restoring" &&
      state.kind !== "biometric_reentry"
    ) {
      router.replace("/");
    }
  }, [state.kind]);

  if (state.kind !== "admin") {
    return <MobileLoading label="Loading your Admin workspace" />;
  }
  const assignment = state.workspace.assignments.find(
    (item) => item.assignment_id === state.selectedAssignmentId,
  );

  return (
    <MobileDashboardLayout
      activeTab={activeTab}
      audience="admin"
      headerAccessory={
        activeTab === "home" ? (
          <MobileIconButton
            accessibilityLabel={`Switch workspace. Current workspace: ${assignment?.scope_name ?? "unselected"}`}
            icon="swap-horizontal-outline"
            label={assignment?.scope_name ?? "Workspace"}
            onPress={() => router.push("/workspace-switcher")}
          />
        ) : undefined
      }
      onNavigate={(tab) => router.replace(tabRoutes[tab] as Href)}
      subtitle={subtitle}
      title={title}
    >
      {children({ assignment, state })}
    </MobileDashboardLayout>
  );
}
