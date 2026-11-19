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
import { UVSESymbol } from "@uvse/nativekit-brand-uvse";
import { Button, IconButton } from "@uvse/nativekit/components/buttons";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { AdaptiveShell, NKText } from "@uvse/nativekit/components/layouts";
import { NavigationBar } from "@uvse/nativekit/components/navigation";
import { Avatar } from "@uvse/nativekit/components/people";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useState, type ReactNode } from "react";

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
  | "workspace-switcher";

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

export function MobileBusinessShell({
  activeTab,
  audience,
  children,
  eyebrow,
  floatingAction,
  onNavigate,
  profileName,
  subtitle,
  title,
  workspaceName,
}: {
  activeTab: MobileTab | "action";
  audience: "admin" | "client";
  children: ReactNode;
  eyebrow?: string;
  floatingAction?: ReactNode;
  onNavigate?: (destination: MobileBusinessShellDestination) => void;
  profileName?: string;
  subtitle: string;
  title: string;
  workspaceName?: string | null;
}) {
  const theme = useNativeKitTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const expanded = width >= 840;
  const [adminActionOpen, setAdminActionOpen] = useState(false);
  const roleName = audience === "admin" ? "ADMIN" : "CLIENT";
  const selectedWorkspace = workspaceName?.trim() || "Choose workspace";
  const navigationItems = (audience === "admin" ? adminTabs : clientTabs).map(
    (tab) => ({
      key: tab.key,
      label: tab.label,
      icon: (selected: boolean) => (
        <Icon
          component={tab.icon}
          color={
            tab.key === (audience === "admin" ? "action" : "grow")
              ? audience === "admin" ? theme.colors.onPrimary : theme.colors.onAccent
              : selected
                ? theme.colors.onSecondary
                : theme.colors.muted
          }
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
      featuredKey={audience === "admin" ? "action" : "grow"}
      featuredTone={audience === "admin" ? "primary" : "accent"}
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
      <UVSESymbol size={36} tone="primary" />
      <NavigationBar
        items={navigationItems}
        onChange={navigate}
        value={activeTab}
        vertical
        featuredKey={audience === "admin" ? "action" : "grow"}
        featuredTone={audience === "admin" ? "primary" : "accent"}
      />
    </View>
  );
  const header = (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 20,
        paddingTop: insets.top + 6,
        paddingBottom: 8,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open workspace switcher"
        accessibilityHint="Choose your active organization workspace"
        onPress={() => onNavigate?.("workspace-switcher")}
        style={({ pressed }) => ({
          minHeight: 48,
          minWidth: 0,
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          opacity: pressed ? 0.76 : 1,
        })}
      >
        <View
          style={{
            position: "relative",
            width: 38,
            height: 38,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 13,
            backgroundColor: theme.colors.secondary,
          }}
        >
          <NKText
            variant="label"
            style={{ color: theme.colors.onSecondary, fontWeight: "800" }}
          >
            UV
          </NKText>
          <View
            accessibilityElementsHidden
            style={{
              position: "absolute",
              top: 4,
              right: 4,
              width: 7,
              height: 7,
              borderRadius: 4,
              borderWidth: 1,
              borderColor: theme.colors.surface,
              backgroundColor: theme.colors.accent,
            }}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <NKText
            variant="caption"
            numberOfLines={1}
            style={{
              color: theme.colors.muted,
              fontSize: 9,
              fontWeight: "700",
              letterSpacing: 1,
              textTransform: "uppercase",
            }}
          >
            {`UNDUGU VERO ${roleName}`}
          </NKText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
            <NKText variant="label" numberOfLines={1}>
              {selectedWorkspace}
            </NKText>
            <Icon component={ChevronDown} size={15} color={theme.colors.muted} />
          </View>
        </View>
      </Pressable>
      <IconButton
        accessibilityLabel="Open notifications"
        icon={<Icon component={Bell} size={20} color={theme.colors.foreground} />}
        onPress={() => onNavigate?.("notifications")}
        variant="outline"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open profile"
        accessibilityHint="Open your account and profile settings"
        onPress={() => onNavigate?.("account")}
        style={({ pressed }) => ({
          minWidth: 44,
          minHeight: 44,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed ? 0.76 : 1,
        })}
      >
        <Avatar
          name={profileName?.trim() || (audience === "admin" ? "Admin Staff" : "Community Member")}
          accessibilityLabel="Profile initials"
          size={40}
          shape="rounded"
          tone="warning"
        />
      </Pressable>
    </View>
  );

  return (
    <View style={{ flex: 1, position: "relative" }}>
      <AdaptiveShell
        navigation={navigation}
        navigationRail={navigationRail}
        header={header}
      >
        <ScrollView
          contentContainerStyle={{
            gap: 20,
            paddingHorizontal: 20,
            paddingTop: 8,
            paddingBottom: 24 + (expanded ? insets.bottom : 0),
            maxWidth: 1120,
            width: "100%",
            alignSelf: "center",
          }}
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1, backgroundColor: theme.colors.canvas }}
        >
          <View style={{ gap: 5 }}>
            {eyebrow ? (
              <NKText
                variant="caption"
                tone="muted"
                style={{
                  fontSize: 10,
                  fontWeight: "700",
                  letterSpacing: 0.8,
                  textTransform: "uppercase",
                }}
              >
                {eyebrow}
              </NKText>
            ) : null}
            <NKText
              accessibilityRole="header"
              variant="heading"
              style={{ fontSize: 26, lineHeight: 31 }}
            >
              {title}
            </NKText>
            <NKText tone="muted" style={{ lineHeight: 20 }}>
              {subtitle}
            </NKText>
          </View>
          {children}
        </ScrollView>
      </AdaptiveShell>
      {floatingAction ? (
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
        size="half"
      >
        <NKText tone="muted">
          Choose a scoped task. Each destination checks your current role.
        </NKText>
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
