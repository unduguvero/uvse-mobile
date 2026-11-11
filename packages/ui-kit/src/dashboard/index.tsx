import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { typography } from "@undugu/design-tokens";
import {
  MobileBrand,
  MobileIconButton,
  TaieriPattern,
  useMobileTheme,
} from "../foundation";

export type MobileTab = "home" | "finance" | "community" | "grow" | "settings";
export type MobileFeatureStateKind =
  | "loading"
  | "empty"
  | "unavailable"
  | "not-subscribed"
  | "no-access"
  | "coming-soon"
  | "error";

const tabs = [
  { key: "home", label: "Home", icon: "home-outline" },
  { key: "finance", label: "Finance", icon: "wallet-outline" },
  { key: "grow", label: "Grow", icon: "trending-up-outline" },
  { key: "community", label: "Community", icon: "people-outline" },
  { key: "settings", label: "Settings", icon: "settings-outline" },
] as const satisfies ReadonlyArray<{
  key: MobileTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}>;

export function MobileDashboardLayout({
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
  children: React.ReactNode;
  headerAccessory?: React.ReactNode;
  onNavigate: (tab: MobileTab) => void;
  subtitle: string;
  title: string;
}) {
  const theme = useMobileTheme();
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-whiteChalk dark:bg-blindForest">
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-6 px-5"
        contentContainerStyle={{
          paddingBottom: 132 + insets.bottom,
          paddingTop: 16 + insets.top,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-3">
            <MobileBrand audience={audience} />
          </View>
          {headerAccessory ?? (
            <MobileIconButton
              accessibilityLabel="Notifications are not available in this app yet"
              disabled
              icon="notifications-outline"
            />
          )}
        </View>

        <View className="gap-1">
          <Text
            className="text-sm text-seaGrey dark:text-radiantDawn"
            style={{ fontFamily: typography.fonts.body }}
          >
            {audience === "admin" ? "Scoped management" : "Personal finances"}
          </Text>
          <Text
            accessibilityRole="header"
            className="text-3xl leading-10 text-blindForest dark:text-ivory"
            style={{ fontFamily: typography.fonts.heading }}
          >
            {title}
          </Text>
          <Text
            className="text-base leading-6 text-basaltBlack dark:text-radiantDawn"
            style={{ fontFamily: typography.fonts.body }}
          >
            {subtitle}
          </Text>
        </View>
        {children}
      </ScrollView>

      <View
        className="absolute bottom-0 left-0 right-0 border-t border-radiantDawn bg-white dark:border-norfolkGreen dark:bg-pineNight"
        style={{
          backgroundColor: theme.colors.tabBar,
          paddingBottom: Math.max(insets.bottom, 8),
          shadowColor: theme.colors.tabShadow,
          shadowOffset: { height: -4, width: 0 },
          shadowOpacity: 0.12,
          shadowRadius: 12,
        }}
      >
        <View className="min-h-16 flex-row items-center justify-around px-1 pt-2">
          {tabs.map((tab) => {
            const selected = activeTab === tab.key;
            const color = selected
              ? theme.colors.primary
              : theme.colors.tabInactiveIcon;
            return (
              <Pressable
                accessibilityLabel={`${tab.label} screen`}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                className="min-h-12 min-w-14 flex-1 items-center justify-center gap-1"
                key={tab.key}
                onPress={() => onNavigate(tab.key)}
              >
                <View
                  className="h-8 min-w-10 items-center justify-center rounded-full px-3"
                  style={{
                    backgroundColor: selected
                      ? theme.colors.cardHighlight
                      : "transparent",
                  }}
                >
                  <Ionicons color={color} name={tab.icon} size={21} />
                </View>
                <Text
                  className="text-[10px]"
                  style={{
                    color,
                    fontFamily: typography.fonts.body,
                    fontWeight: selected ? "700" : "500",
                  }}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export function MobileGradientCard({
  children,
  className = "",
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useMobileTheme();
  return (
    <LinearGradient
      colors={[theme.colors.cardGradientStart, theme.colors.cardGradientEnd]}
      end={{ x: 1, y: 1 }}
      start={{ x: 0, y: 0 }}
      style={[
        {
          borderColor: theme.colors.border,
          borderRadius: theme.radii.card,
          borderWidth: 1,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <TaieriPattern
        accentColor={theme.colors.primaryMuted}
        opacity={0.1}
        primaryColor={theme.colors.primary}
        size={180}
        style={{ right: -42, top: -38 }}
      />
      <View className={`gap-4 p-5 ${className}`}>{children}</View>
    </LinearGradient>
  );
}

export function MobileSectionTitle({
  action,
  title,
}: {
  action?: string;
  title: string;
}) {
  const theme = useMobileTheme();
  return (
    <View className="flex-row items-center justify-between">
      <Text
        accessibilityRole="header"
        className="text-lg text-basaltBlack dark:text-ivory"
        style={{ fontFamily: typography.fonts.heading }}
      >
        {title}
      </Text>
      {action ? (
        <Text
          className="text-xs"
          style={{
            color: theme.colors.primary,
            fontFamily: typography.fonts.body,
            fontWeight: "700",
          }}
        >
          {action}
        </Text>
      ) : null}
    </View>
  );
}

export function MobileFeatureState({
  description,
  kind,
  onRetry,
  title,
}: {
  description: string;
  kind: MobileFeatureStateKind;
  onRetry?: () => void;
  title: string;
}) {
  const theme = useMobileTheme();
  const iconByKind: Record<
    Exclude<MobileFeatureStateKind, "loading">,
    keyof typeof Ionicons.glyphMap
  > = {
    "coming-soon": "time-outline",
    empty: "file-tray-outline",
    error: "alert-circle-outline",
    "no-access": "lock-closed-outline",
    "not-subscribed": "sparkles-outline",
    unavailable: "cloud-offline-outline",
  };

  return (
    <View
      accessibilityRole={kind === "error" ? "alert" : "text"}
      className="items-center gap-3 rounded-card border border-radiantDawn bg-white px-5 py-6 dark:border-norfolkGreen dark:bg-norfolkGreen"
    >
      <View
        className="h-12 w-12 items-center justify-center rounded-2xl"
        style={{ backgroundColor: theme.colors.cardHighlight }}
      >
        {kind === "loading" ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : (
          <Ionicons
            color={
              kind === "error" ? theme.colors.danger : theme.colors.primary
            }
            name={iconByKind[kind]}
            size={23}
          />
        )}
      </View>
      <Text
        className="text-center text-base text-basaltBlack dark:text-ivory"
        style={{ fontFamily: typography.fonts.heading }}
      >
        {title}
      </Text>
      <Text
        className="text-center text-sm leading-5 text-seaGrey dark:text-radiantDawn"
        style={{ fontFamily: typography.fonts.body }}
      >
        {description}
      </Text>
      {kind === "error" && onRetry ? (
        <Pressable
          accessibilityRole="button"
          className="min-h-11 justify-center px-3"
          onPress={onRetry}
        >
          <Text
            style={{
              color: theme.colors.primary,
              fontFamily: typography.fonts.body,
              fontWeight: "700",
            }}
          >
            Try again
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function MobileSurface({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <View
      className={`gap-3 rounded-card border border-radiantDawn bg-white p-4 dark:border-norfolkGreen dark:bg-norfolkGreen ${className}`}
    >
      {children}
    </View>
  );
}

export function MobileDashboardValue({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const theme = useMobileTheme();
  return (
    <View className="gap-1">
      <Text
        className="text-xs uppercase tracking-wider"
        style={{
          color: theme.colors.heroMuted,
          fontFamily: typography.fonts.body,
        }}
      >
        {label}
      </Text>
      <Text
        className="text-base"
        style={{
          color: theme.colors.heroText,
          fontFamily: typography.fonts.heading,
        }}
      >
        {value}
      </Text>
    </View>
  );
}

export function MobileSettingsRow({
  description,
  disabled = false,
  icon,
  label,
  onPress,
}: {
  description: string;
  disabled?: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress?: () => void;
}) {
  const theme = useMobileTheme();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole={disabled ? "text" : "button"}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-16 flex-row items-center gap-3 rounded-control border border-radiantDawn bg-white px-3 py-2 dark:border-norfolkGreen dark:bg-norfolkGreen"
      style={{ opacity: disabled ? 0.68 : 1 }}
    >
      <View
        className="h-10 w-10 items-center justify-center rounded-xl"
        style={{ backgroundColor: theme.colors.cardHighlight }}
      >
        <Ionicons color={theme.colors.primary} name={icon} size={20} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text
          className="text-sm text-basaltBlack dark:text-ivory"
          style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
        >
          {label}
        </Text>
        <Text
          className="text-xs leading-4 text-seaGrey dark:text-radiantDawn"
          style={{ fontFamily: typography.fonts.body }}
        >
          {description}
        </Text>
      </View>
      {!disabled ? (
        <Ionicons color={theme.colors.muted} name="chevron-forward" size={18} />
      ) : null}
    </Pressable>
  );
}

export function MobileActionTile({
  description,
  disabled = false,
  icon,
  label,
  onPress,
}: {
  description: string;
  disabled?: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress?: () => void;
}) {
  const theme = useMobileTheme();
  return (
    <Pressable
      accessibilityLabel={`${label}. ${description}`}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || !onPress }}
      className="min-h-28 flex-1 gap-2 rounded-control border border-radiantDawn bg-white p-3 dark:border-norfolkGreen dark:bg-norfolkGreen"
      disabled={disabled || !onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        opacity: disabled || !onPress ? 0.68 : pressed ? 0.78 : 1,
      })}
    >
      <View
        className="h-9 w-9 items-center justify-center rounded-xl"
        style={{ backgroundColor: theme.colors.cardHighlight }}
      >
        <Ionicons color={theme.colors.primary} name={icon} size={19} />
      </View>
      <Text
        className="text-sm text-basaltBlack dark:text-ivory"
        style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
      >
        {label}
      </Text>
      <Text
        className="text-xs leading-4 text-seaGrey dark:text-radiantDawn"
        style={{ fontFamily: typography.fonts.body }}
      >
        {description}
      </Text>
    </Pressable>
  );
}
