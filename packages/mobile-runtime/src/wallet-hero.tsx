import { Ionicons } from "@expo/vector-icons";
import type { FinanceOverviewResponse } from "@undugu/contracts";
import { NKText } from "@uvse/nativekit/components/layouts";
import { PatternBackdrop } from "@uvse/nativekit-patterns";
import { useNativeKitMode, useNativeKitTheme } from "@uvse/nativekit/providers";
import { setStringAsync } from "expo-clipboard";
import { LinearGradient } from "expo-linear-gradient";
import { useState, type PropsWithChildren } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useOptionalMobileAppearance } from "./appearance";
import { formatGrowKes } from "./grow-money";

const walletColors = {
  light: ["#174D3F", "#004F2E", "#09332C"],
  dark: ["#234B3D", "#174D3F", "#09332C"],
  foreground: "#FFFFFF",
  muted: "#D1E7DD",
  border: "#FFFFFF2B",
  inset: "#051C2236",
  control: "#FFFFFF16",
  incoming: "#A7F3D0",
  outgoing: "#F8D478",
} as const;

function WalletCardSurface({ children }: PropsWithChildren) {
  const mode = useNativeKitMode();
  return (
    <LinearGradient colors={walletColors[mode]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      <PatternBackdrop pattern="topographic" intensity="ambient" opacity={0.035} colors={[walletColors.muted]} mode="inherit" />
      {children}
    </LinearGradient>
  );
}

export function WorkspaceOverviewCard({ organizationCount, role }: {
  organizationCount: number;
  role: string;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale >= 1.3;
  return (
    <WalletCardSurface>
      <View style={styles.captionRow}>
        <Ionicons name="business-outline" size={17} color={walletColors.muted} />
        <NKText accessibilityRole="header" variant="label" style={styles.caption}>Workspace overview</NKText>
      </View>
      <View style={[styles.overviewTiles, stacked && styles.overviewTilesStacked]}>
        <View style={styles.overviewTile}>
          <NKText variant="caption" style={styles.caption}>
            {organizationCount === 1 ? "organization" : "organizations"}
          </NKText>
          <NKText variant="numeric" style={styles.overviewCount}>{organizationCount}</NKText>
          <NKText variant="caption" style={styles.caption}>In your authorized scope</NKText>
        </View>
        <View style={styles.overviewTile}>
          <NKText variant="caption" style={styles.caption}>Your role</NKText>
          <NKText variant="label" style={styles.overviewRole}>{role.replaceAll("_", " ")}</NKText>
        </View>
      </View>
    </WalletCardSurface>
  );
}

export type WalletAction = {
  label: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
};

function WalletAmount({ value, hidden, size, qualifier, sign = "", testID, color = walletColors.foreground }: {
  value: string;
  hidden: boolean;
  size: number;
  qualifier?: string;
  sign?: string;
  testID?: string;
  color?: string;
}) {
  const formatted = formatGrowKes(value);
  const label = [sign, formatted, qualifier].filter(Boolean).join(" ");
  return (
    <View accessible accessibilityLabel={hidden ? "Amount hidden" : label} style={styles.amount} testID={testID}>
      {!hidden ? (
        <NKText variant="numeric" style={{ color, fontSize: size * 0.52, marginTop: 2 }}>
          {sign ? `${sign} KES` : "KES"}
        </NKText>
      ) : null}
      <NKText variant="numeric" style={{ color, fontSize: size, flexShrink: 1 }}>
        {hidden ? "••••••••" : formatted.slice(4)}
      </NKText>
    </View>
  );
}

export function WalletHero({
  overview,
  actions = [],
  heading = "Available balance",
  organizationName,
  hideForSheet = false,
}: {
  overview: FinanceOverviewResponse;
  actions?: readonly WalletAction[];
  heading?: string;
  organizationName?: string | null;
  hideForSheet?: boolean;
}) {
  const appearance = useOptionalMobileAppearance();
  const [localVisible, setLocalVisible] = useState(true);
  const [copyStatus, setCopyStatus] = useState<"copied" | "failed" | null>(null);
  const theme = useNativeKitTheme();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < 360;
  const stackActions = fontScale >= 1.5;
  const stackSummary = narrow || fontScale >= 1.3;
  const visible = appearance?.walletAmountsVisible ?? localVisible;
  const hidden = hideForSheet || !visible;
  const { wallet, metrics } = overview;

  async function copyAccountNumber() {
    try {
      setCopyStatus(await setStringAsync(wallet.account_number) ? "copied" : "failed");
    } catch {
      setCopyStatus("failed");
    }
  }

  return (
    <WalletCardSurface>
      <View style={styles.rowBetween}>
        <View style={styles.captionRow}>
          <Ionicons color={walletColors.muted} name="wallet-outline" size={17} />
          <NKText variant="label" style={styles.caption}>{heading}</NKText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visible ? "Hide wallet amounts" : "Show wallet amounts"}
          accessibilityState={{ selected: !visible }}
          onPress={() => appearance ? appearance.toggleWalletAmounts() : setLocalVisible((current) => !current)}
          style={styles.iconControl}
        >
          <Ionicons color={walletColors.foreground} name={visible ? "eye-outline" : "eye-off-outline"} size={18} />
        </Pressable>
      </View>
      {organizationName ? <NKText accessibilityRole="header" variant="label" style={styles.organization}>{organizationName}</NKText> : null}
      <WalletAmount value={wallet.available_minor} hidden={hidden} size={narrow ? 27 : 31} qualifier="available" testID="finance-overview-available-balance" />

      <View style={styles.metadata}>
        <View style={styles.metaRow}>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <NKText variant="caption" style={styles.caption}>Account number</NKText>
            <NKText selectable variant="mono" style={styles.account}>{wallet.account_number}</NKText>
            {copyStatus ? (
              <NKText accessibilityLiveRegion="polite" variant="caption" style={styles.caption}>
                {copyStatus === "copied" ? "Account number copied" : "Could not copy the account number"}
              </NKText>
            ) : null}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Copy account number" onPress={() => void copyAccountNumber()} style={styles.iconControl}>
            <Ionicons color={walletColors.foreground} name="copy-outline" size={16} />
          </Pressable>
        </View>
        <View style={[styles.metaRow, styles.reserved, stackSummary && styles.metaStack]}>
          <View style={styles.captionRow}>
            <Ionicons color={theme.colors.accent} name="shield-checkmark-outline" size={16} />
            <NKText variant="caption" style={styles.caption}>Reserved balance</NKText>
          </View>
          <WalletAmount value={wallet.held_minor} hidden={hidden} size={14} qualifier="reserved" testID="finance-overview-held-balance" />
        </View>
      </View>

      {actions.length ? (
        <View style={{ flexDirection: stackActions ? "column" : "row", gap: theme.spacing.sm }}>
          {actions.map((action) => {
            const primary = action.label === "Deposit";
            const color = primary ? theme.colors.onAccent : walletColors.foreground;
            return (
              <Pressable
                key={action.label}
                accessibilityRole="button"
                accessibilityLabel={`${action.label}. ${action.description}`}
                onPress={action.onPress}
                style={({ pressed }) => [
                  styles.action,
                  narrow && !stackActions && styles.compactAction,
                  { backgroundColor: primary ? theme.colors.accent : walletColors.control, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Ionicons color={color} name={action.icon} size={16} />
                <NKText variant="label" style={{ color, fontSize: 12, flexShrink: 1 }}>{action.label}</NKText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <View style={{ flexDirection: stackSummary ? "column" : "row", gap: theme.spacing.sm }}>
        <View style={styles.flow}>
          <View style={styles.captionRow}>
            <Ionicons color={walletColors.incoming} name="arrow-down-outline" size={13} />
            <NKText variant="label" style={styles.caption}>Money in</NKText>
          </View>
          <WalletAmount value={metrics.inflow_minor} hidden={hidden} size={14} sign="+" color={walletColors.incoming} />
        </View>
        <View style={styles.flow}>
          <View style={styles.captionRow}>
            <Ionicons color={walletColors.outgoing} name="arrow-up-outline" size={13} />
            <NKText variant="label" style={styles.caption}>Money out</NKText>
          </View>
          <WalletAmount value={metrics.outflow_minor} hidden={hidden} size={14} sign="−" color={walletColors.outgoing} />
        </View>
      </View>
    </WalletCardSurface>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 26, padding: 18, gap: 12, overflow: "hidden" },
  overviewTiles: { flexDirection: "row", gap: 8 },
  overviewTilesStacked: { flexDirection: "column" },
  overviewTile: { flex: 1, minWidth: 0, padding: 12, gap: 5, borderWidth: 1, borderColor: walletColors.border, borderRadius: 14, backgroundColor: walletColors.control },
  overviewCount: { color: walletColors.foreground, fontSize: 26 },
  overviewRole: { color: walletColors.foreground, textTransform: "capitalize" },
  amount: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 4, maxWidth: "100%", flexShrink: 1 },
  caption: { color: walletColors.muted, fontSize: 11, flexShrink: 1 },
  captionRow: { flexDirection: "row", alignItems: "center", flexShrink: 1, gap: 6 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  iconControl: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: walletColors.control },
  organization: { color: walletColors.foreground, flexShrink: 1 },
  account: { color: walletColors.foreground, fontSize: 12 },
  metadata: { borderColor: walletColors.border, borderWidth: 1, borderRadius: 15, backgroundColor: walletColors.inset },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 10, gap: 8 },
  metaStack: { flexDirection: "column", alignItems: "flex-start" },
  reserved: { borderTopColor: walletColors.border, borderTopWidth: StyleSheet.hairlineWidth },
  action: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, borderRadius: 13, borderWidth: 1, borderColor: walletColors.border, paddingHorizontal: 4 },
  compactAction: { flexDirection: "column", paddingVertical: 7 },
  flow: { flex: 1, minHeight: 64, alignItems: "center", justifyContent: "center", gap: 5, borderWidth: 1, borderColor: walletColors.border, borderRadius: 13, backgroundColor: walletColors.control, padding: 6 },
});
