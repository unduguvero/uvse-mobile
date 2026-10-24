import { MobileDashboardLayout, MobileLoading, type MobileTab } from "@undugu/ui-kit";
import type { ClientMemberSelfSchema } from "@undugu/contracts";
import { useMobileSession } from "@undugu/mobile-runtime";
import { router, type Href } from "expo-router";
import { useEffect, type ReactNode } from "react";

const tabRoutes = {
  community: "/community",
  finance: "/finance",
  grow: "/grow",
  home: "/member",
  settings: "/settings",
} as const satisfies Record<MobileTab, string>;

export function ClientTabScreen({
  activeTab,
  children,
  subtitle,
  title,
}: {
  activeTab: MobileTab;
  children: (member: ClientMemberSelfSchema) => ReactNode;
  subtitle: string;
  title: string;
}) {
  const { state } = useMobileSession();

  useEffect(() => {
    if (
      state.kind !== "client" &&
      state.kind !== "restoring" &&
      state.kind !== "biometric_reentry"
    ) {
      router.replace("/");
    }
  }, [state.kind]);

  if (state.kind !== "client") {
    return <MobileLoading label="Loading your Member workspace" />;
  }

  return (
    <MobileDashboardLayout
      activeTab={activeTab}
      audience="client"
      onNavigate={(tab) => router.replace(tabRoutes[tab] as Href)}
      subtitle={subtitle}
      title={title}
    >
      {children(state.member)}
    </MobileDashboardLayout>
  );
}
