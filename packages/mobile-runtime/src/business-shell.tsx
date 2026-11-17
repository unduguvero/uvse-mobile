import { Ionicons } from "@expo/vector-icons";
import { IconButton } from "@uvse/nativekit/components/buttons";
import { AdaptiveShell, NKText } from "@uvse/nativekit/components/layouts";
import { NavigationBar } from "@uvse/nativekit/components/navigation";
import { BrandHeader } from "@uvse/nativekit/components/people";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import type { ReactNode } from "react";

export type MobileTab = "home" | "finance" | "community" | "grow" | "settings";

const tabs = [
  { key: "home", label: "Home", icon: "home-outline" },
  { key: "finance", label: "Finance", icon: "wallet-outline" },
  { key: "grow", label: "Grow", icon: "trending-up-outline" },
  { key: "community", label: "Community", icon: "people-outline" },
  { key: "settings", label: "Settings", icon: "settings-outline" },
] as const satisfies readonly {
  key: MobileTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[];

export function MobileBusinessShell({
  activeTab,
  audience,
  children,
  headerAccessory,
  onNavigate,
  subtitle,
  title,
}: {
  activeTab: MobileTab;
  audience: "admin" | "client";
  children: ReactNode;
  headerAccessory?: ReactNode;
  onNavigate?: (tab: MobileTab) => void;
  subtitle: string;
  title: string;
}) {
  const theme = useNativeKitTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const expanded = width >= 840;
  const navigationItems = tabs.map((tab) => ({
    key: tab.key,
    label: tab.label,
    icon: (selected: boolean) => (
      <Ionicons
        color={selected ? theme.colors.primary : theme.colors.muted}
        name={tab.icon}
        size={20}
      />
    ),
  }));
  const navigate = (value: string) => {
    if (tabs.some((tab) => tab.key === value)) onNavigate?.(value as MobileTab);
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
      <BrandHeader compact showTagline={false} />
      <NavigationBar
        items={navigationItems}
        onChange={navigate}
        value={activeTab}
        vertical
      />
    </View>
  );

  return (
    <AdaptiveShell
      navigation={navigation}
      navigationRail={navigationRail}
      header={
        <View
          style={{
            gap: 16,
            paddingHorizontal: 20,
            paddingTop: insets.top + 16,
            paddingBottom: 12,
          }}
        >
          {!expanded ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <BrandHeader compact showTagline={false} />
              {headerAccessory ?? (
                <IconButton
                  accessibilityLabel="Notifications are not available in this app yet"
                  disabled
                  icon={
                    <Ionicons
                      color={theme.colors.muted}
                      name="notifications-outline"
                      size={20}
                    />
                  }
                />
              )}
            </View>
          ) : null}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <NKText variant="caption" tone="muted">
                {audience === "admin" ? "Scoped management" : "Personal finances"}
              </NKText>
              <NKText accessibilityRole="header" variant="title">
                {title}
              </NKText>
              <NKText tone="muted">{subtitle}</NKText>
            </View>
            {expanded ? headerAccessory : null}
          </View>
        </View>
      }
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
        {children}
      </ScrollView>
    </AdaptiveShell>
  );
}
