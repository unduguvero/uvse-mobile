import {
  Activity,
  Bell,
  ChevronDown,
  FileText,
  Home,
  Plus,
  Settings,
  TrendingUp,
  Users,
  WalletCards,
} from "lucide-react-native";
import { Icon } from "@uvse/nativekit-icons";
import type { OrganizationKind } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { AdaptiveShell, NKText } from "@uvse/nativekit/components/layouts";
import { NavigationBar } from "@uvse/nativekit/components/navigation";
import { Avatar, BrandLogo } from "@uvse/nativekit/components/people";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Keyboard, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useEffect, useState, type ReactNode } from "react";

export type MobileTab = "home" | "finance" | "community" | "grow" | "settings";
export type MobileBusinessShellDestination =
  | MobileTab
  | "notifications"
  | "account"
  | "wallet-pin"
  | "security"
  | "kyc-review"
  | "audit"
  | "invite-member"
  | "workspace-switcher"
  | "support";

const clientTabs = [
  { key: "home", label: "Home", icon: Home },
  { key: "finance", label: "Finance", icon: WalletCards },
  { key: "grow", label: "Grow", icon: TrendingUp },
  { key: "community", label: "Community", icon: Users },
  { key: "settings", label: "Settings", icon: Settings },
] as const;

const adminTabs = [
  { key: "home", label: "Home", icon: Home },
  { key: "community", label: "People", icon: Users },
  { key: "action", label: "Action", icon: Plus },
  { key: "finance", label: "Finance", icon: WalletCards },
  { key: "settings", label: "Settings", icon: Settings },
] as const;

const adminActions = [
  { destination: "invite-member", label: "Invite staff", icon: Users },
  { destination: "community", label: "People and groups", icon: Activity },
  { destination: "grow", label: "Grow programs", icon: TrendingUp },
  { destination: "finance", label: "Finance", icon: WalletCards },
  { destination: "audit", label: "Reports and audit", icon: FileText },
] as const satisfies readonly {
  destination: MobileBusinessShellDestination;
  label: string;
  icon: typeof Users;
}[];

const organizationTypeLabels: Record<OrganizationKind, string> = {
  foundation: "Foundation",
  branch: "Branch",
  cbo: "CBO",
  group: "Group",
};

export function MobileBusinessShell({
  activeTab,
  audience,
  children,
  eyebrow,
  floatingAction,
  onNavigate,
  pageAction,
  profileName,
  subtitle,
  title,
  organizationId,
  organizationKind,
  organizationName,
  platformWorkspace,
}: {
  activeTab: MobileTab | "action";
  audience: "admin" | "client";
  children: ReactNode;
  eyebrow?: string;
  floatingAction?: ReactNode;
  onNavigate?: (destination: MobileBusinessShellDestination) => void;
  pageAction?: ReactNode;
  profileName?: string;
  subtitle: string;
  title: string;
  organizationId?: string | null;
  organizationKind?: OrganizationKind;
  organizationName?: string | null;
  platformWorkspace?: boolean;
}) {
  const theme = useNativeKitTheme();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const expanded = width >= 840;
  const availableWidth = width - insets.left - insets.right;
  const stackPageAction = availableWidth < 370 || fontScale >= 1.3;
  const gutter = availableWidth < 360 ? theme.spacing.sm : theme.spacing.md;
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());
  const [adminActionOpen, setAdminActionOpen] = useState(false);
  const workspaceType = organizationKind ? organizationTypeLabels[organizationKind] : undefined;
  const selectedWorkspace = organizationId
    ? organizationName?.trim() || "Organization workspace"
    : platformWorkspace ? "Platform workspace" : "Choose workspace";
  const accessibleWorkspace = workspaceType ? `${workspaceType} · ${selectedWorkspace}` : selectedWorkspace;
  const headerControl = {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  } as const;

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const navigationItems = (audience === "admin" ? adminTabs : clientTabs).map(
    (tab) => ({
      key: tab.key,
      label: tab.label,
      icon: (selected: boolean) => (
        <Icon
          component={tab.icon}
          color={selected ? theme.colors.onSecondary : theme.colors.muted}
          size={20}
          strokeWidth={selected ? 2.4 : 2}
        />
      ),
    }),
  );
  const navigate = (value: string) => {
    if (audience === "admin" && value === "action") {
      setAdminActionOpen(true);
      return;
    }
    if (value === "home" || value === "finance" || value === "community" || value === "grow" || value === "settings")
      onNavigate?.(value);
  };
  const navigation = (
    <NavigationBar
      items={navigationItems}
      onChange={navigate}
      value={activeTab}
      variant="dock"
      bottomInset={insets.bottom}
    />
  );
  const navigationRail = (
    <View
      style={{
        flex: 1,
        gap: 16,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
      }}
    >
      <BrandLogo size={36} variant="rounded" />
      <NavigationBar
        items={navigationItems}
        onChange={navigate}
        value={activeTab}
        vertical
      />
    </View>
  );
  const header = (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.sm,
        paddingLeft: insets.left + gutter,
        paddingRight: insets.right + gutter,
        paddingTop: insets.top + theme.spacing.xs,
        paddingBottom: theme.spacing.xs,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open workspace switcher"
        accessibilityValue={{ text: accessibleWorkspace }}
        accessibilityHint="Choose your active organization workspace"
        onPress={() => onNavigate?.("workspace-switcher")}
        style={({ pressed }) => ({
          minHeight: 44,
          minWidth: 0,
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
          opacity: pressed ? 0.76 : 1,
        })}
      >
        <BrandLogo size={36} variant="rounded" />
        <View style={{ flex: 1, minWidth: 0, maxWidth: availableWidth / 2, flexDirection: "row", alignItems: "center", gap: theme.spacing.xs }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <NKText testID="business-workspace-name" variant="label" numberOfLines={1} ellipsizeMode="tail">
              {selectedWorkspace}
            </NKText>
            {workspaceType ? (
              <NKText variant="caption" tone="muted" numberOfLines={1}>{workspaceType}</NKText>
            ) : null}
          </View>
          <Icon component={ChevronDown} size={13} color={theme.colors.muted} />
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open notifications"
        onPress={() => onNavigate?.("notifications")}
        style={({ pressed }) => [headerControl, { opacity: pressed ? 0.76 : 1 }]}
      >
        <View style={{
          width: 40,
          height: 40,
          alignItems: "center",
          justifyContent: "center",
          borderColor: theme.colors.border,
          borderWidth: 1,
          borderRadius: audience === "client" ? theme.radius.full : theme.radius.md,
        }}>
          <Icon component={Bell} size={17} color={theme.colors.foreground} />
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open profile"
        accessibilityHint="Open your account and profile settings"
        onPress={() => onNavigate?.("account")}
        style={({ pressed }) => [headerControl, { opacity: pressed ? 0.76 : 1 }]}
      >
        <Avatar
          name={profileName?.trim() || (audience === "admin" ? "Admin Staff" : "Community Member")}
          accessibilityLabel="Profile initials"
          size={40}
          shape={audience === "client" ? "circle" : "rounded"}
          tone={audience === "client" ? "neutral" : "warning"}
        />
      </Pressable>
    </View>
  );

  return (
    <View style={{ flex: 1, position: "relative" }}>
      <AdaptiveShell
        navigation={keyboardVisible ? null : navigation}
        navigationRail={navigationRail}
        header={header}
      >
        <ScrollView
          testID="business-scroll"
          contentContainerStyle={{
            gap: theme.spacing.lg,
            paddingLeft: insets.left + gutter,
            paddingRight: insets.right + gutter,
            paddingTop: theme.spacing.sm,
            paddingBottom: theme.spacing.xl + (expanded || keyboardVisible ? insets.bottom : 0),
            maxWidth: 1120,
            width: "100%",
            alignSelf: "center",
          }}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1, backgroundColor: theme.colors.canvas }}
        >
          <View testID="business-page-header" style={{
            flexDirection: stackPageAction ? "column" : "row",
            gap: theme.spacing.sm,
            alignItems: "flex-start",
            width: "100%",
          }}>
            <View style={{ gap: theme.spacing.xs, flex: stackPageAction ? undefined : 1, minWidth: 0 }}>
              {eyebrow ? (
                <NKText variant="caption" tone="muted" style={{ fontWeight: "700" }}>
                  {eyebrow}
                </NKText>
              ) : null}
              <NKText accessibilityRole="header" variant="heading">
                {title}
              </NKText>
              {subtitle ? <NKText tone="muted">{subtitle}</NKText> : null}
            </View>
            {pageAction ? (
              <View style={{ maxWidth: "100%", flexShrink: 1 }}>
                {pageAction}
              </View>
            ) : null}
          </View>
          {children}
        </ScrollView>
      </AdaptiveShell>
      {floatingAction && !keyboardVisible ? (
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            right: 16,
            bottom: expanded
              ? insets.bottom + 16
              : Math.max(insets.bottom, 8) + 104,
            zIndex: 20,
          }}
        >
          {floatingAction}
        </View>
      ) : null}
      <BottomSheet
        visible={adminActionOpen}
        title="Quick actions"
        onClose={() => setAdminActionOpen(false)}
        size="auto"
      >
        {adminActions.map((action) => (
          <Button
            key={action.label}
            fullWidth
            variant="secondary"
            leading={
              <Icon component={action.icon} color={theme.colors.primary} size={19} />
            }
            onPress={() => {
              setAdminActionOpen(false);
              onNavigate?.(action.destination);
            }}
          >
            {action.label}
          </Button>
        ))}
      </BottomSheet>
    </View>
  );
}
