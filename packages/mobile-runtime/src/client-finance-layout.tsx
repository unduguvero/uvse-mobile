import { Ionicons } from "@expo/vector-icons";
import type { FinanceOverviewResponse, FinanceStatementItem } from "@undugu/contracts";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { Button } from "@uvse/nativekit/components/buttons";
import { SessionTextInput as TextInput } from "./session-activity";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { formatGrowKes } from "./grow-money";

const activityDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi",
});
const activityTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi",
});

const operationLabels = new Map<string, string>([
  ["internal_transfer.settled", "Internal transfer"],
  ["withdrawal.settled", "Withdrawal"],
  ["deposit.settled", "Wallet deposit"],
  ["wallet_funding.settled", "Wallet funding"],
]);

export type ClientActivityFilter = "all" | "credit" | "debit" | "requests";
const filters = [
  { value: "all", label: "All" }, { value: "credit", label: "Money in" },
  { value: "debit", label: "Money out" }, { value: "requests", label: "Requests" },
] as const;

export function ClientActivityControls({ filter, search, onFilter, onSearch, onApply }: {
  filter: ClientActivityFilter;
  search: string;
  onFilter: (filter: ClientActivityFilter) => void;
  onSearch: (value: string) => void;
  onApply: () => void;
}) {
  const theme = useNativeKitTheme();
  return (
    <View style={{ gap: 10 }}>
      <View style={[
        styles.search,
        { backgroundColor: theme.colors.surface, borderColor: theme.colors.borderStrong },
      ]}>
        <Ionicons name="search-outline" size={17} color={theme.colors.muted} />
        <TextInput
          accessibilityLabel="Search transactions"
          placeholder="Search by name or reference"
          placeholderTextColor={theme.colors.muted}
          returnKeyType="search"
          maxLength={64}
          autoComplete="off"
          onSubmitEditing={onApply}
          value={search}
          onChangeText={onSearch}
          style={{ color: theme.colors.foreground, fontFamily: theme.typography.body, fontSize: 12, flex: 1, minHeight: 44 }}
        />
        {search ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => onSearch("")}
            style={styles.searchClear}
          >
            <Ionicons name="close-outline" size={19} color={theme.colors.muted} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.filterRow}>
        {filters.map(({ label, value }) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === value }}
            onPress={() => onFilter(value)}
            style={[
              styles.filter,
              { backgroundColor: value === filter ? theme.colors.primary : theme.colors.inset },
            ]}
          >
            <NKText variant="label" style={{ color: value === filter ? theme.colors.onPrimary : theme.colors.muted, fontSize: 11 }}>
              {label}
            </NKText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function ClientActivityRow({ title, subtitle, amount, incoming, status, pending, onPress }: {
  title: string;
  subtitle: string;
  amount: string;
  incoming: boolean;
  status: string;
  pending?: boolean;
  onPress: () => void;
}) {
  const theme = useNativeKitTheme();
  const currency = formatGrowKes(amount);
  const sign = incoming ? "+" : "−";
  const amountTone = incoming ? theme.colors.success : theme.colors.foreground;
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 370 || fontScale >= 1.3;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${sign} ${currency}, ${status}`}
      accessibilityHint="Show transaction details"
      onPress={onPress}
      style={({ pressed }) => [styles.activityRow, pressed && { backgroundColor: theme.colors.inset }]}
    >
      <View style={[styles.activityIcon, { backgroundColor: theme.colors.inset }]}>
        <Ionicons
          name={pending ? "time-outline" : incoming ? "arrow-down-outline" : "arrow-forward-outline"}
          size={20}
          color={pending ? theme.colors.warning : amountTone}
        />
      </View>
      <View
        testID="client-activity-row-content"
        style={[styles.activityContent, compact ? styles.activityContentCompact : styles.activityContentWide]}
      >
        <View style={styles.activityDescription}>
          <NKText variant="label">{title}</NKText>
          <NKText variant="caption" tone="muted">{subtitle}</NKText>
        </View>
        <View style={[styles.activityDetail, !compact && styles.activityDetailWide]}>
          <NKText variant="numeric" style={{ color: amountTone }}>{`${sign} ${currency}`}</NKText>
          <NKText variant="caption" tone={pending ? "warning" : "muted"}>{status}</NKText>
        </View>
      </View>
    </Pressable>
  );
}

export function ClientLedgerGroups({ items }: { items: readonly FinanceStatementItem[] }) {
  const theme = useNativeKitTheme();
  const [detail, setDetail] = useState<FinanceStatementItem | null>(null);
  const groups = new Map<string, FinanceStatementItem[]>();
  for (const item of items) {
    const date = activityDate.format(new Date(item.posted_at));
    const group = groups.get(date);
    if (group) group.push(item);
    else groups.set(date, [item]);
  }
  return (
    <View testID="client-posted-activity" style={{ gap: 12 }}>
      {Array.from(groups, ([date, group]) => (
        <View key={date} style={{ gap: 5 }}>
          <View style={styles.between}>
            <NKText accessibilityRole="header" variant="caption" tone="muted" style={{ fontWeight: "700" }}>{date}</NKText>
            <NKText variant="caption" tone="muted">{`${group.length} ${group.length === 1 ? "transaction" : "transactions"}`}</NKText>
          </View>
          <View style={[styles.activityCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            {group.map((item, index) => (
              <View key={item.entry_id} style={index > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.border } : undefined}>
                <ClientActivityRow
                  title={operationLabels.get(item.operation) ?? item.operation.replaceAll(/[._]/g, " ")}
                  subtitle={activityTime.format(new Date(item.posted_at))}
                  amount={item.amount_minor}
                  incoming={item.direction === "credit"}
                  status="Completed"
                  onPress={() => setDetail(item)}
                />
              </View>
            ))}
          </View>
        </View>
      ))}
      {detail ? (
        <BottomSheet
          visible title="Transaction details" size="auto" onClose={() => setDetail(null)}
          footer={<Button fullWidth onPress={() => setDetail(null)}>Done</Button>}
        >
          <Surface style={{ gap: 8 }}>
            <NKText variant="heading">{operationLabels.get(detail.operation) ?? "Wallet activity"}</NKText>
            <NKText variant="numeric">{`${detail.direction === "credit" ? "+" : "−"} ${formatGrowKes(detail.amount_minor)}`}</NKText>
            <NKText variant="caption" tone="muted">{`Completed · ${activityDate.format(new Date(detail.posted_at))} · ${activityTime.format(new Date(detail.posted_at))}`}</NKText>
            <View style={{ gap: 3 }}>
              <NKText variant="label">Transaction reference</NKText>
              <NKText selectable variant="numeric">{detail.entry_id}</NKText>
            </View>
            <NKText variant="caption" tone="muted">{`Activity: ${detail.operation}`}</NKText>
          </Surface>
        </BottomSheet>
      ) : null}
    </View>
  );
}

export function ClientWalletSummary({ overview, tab, hidden, onGrow }: {
  overview: FinanceOverviewResponse;
  tab: "savings" | "insights";
  hidden: boolean;
  onGrow: () => void;
}) {
  const theme = useNativeKitTheme();
  const { wallet, metrics } = overview;
  const money = (value: string) => hidden ? "••••••••" : formatGrowKes(value);
  const inflow = BigInt(metrics.inflow_minor);
  const outflow = BigInt(metrics.outflow_minor);
  const held = BigInt(wallet.held_minor);
  const net = inflow - outflow;
  const largest = [inflow, outflow, held].reduce((maximum, amount) => amount > maximum ? amount : maximum, 0n);
  const breakdown = [
    { label: "Posted inflows", value: inflow, color: theme.colors.primary },
    { label: "Reserved / held", value: held, color: theme.colors.accent },
    { label: "Posted outflows", value: outflow, color: theme.colors.success },
  ];
  return (
    <Surface style={{ gap: 14 }}>
      <View style={styles.between}>
        <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 3 }}>
          <NKText accessibilityRole="header" variant="label">{tab === "savings" ? "Wallet reservations" : "Cashflow summary"}</NKText>
          <NKText variant="caption" tone="muted">{tab === "savings" ? `Linked to wallet ${wallet.account_number}` : `Past ${metrics.period_days ?? 30} days`}</NKText>
        </View>
        <NKText variant="numeric" style={{ flexShrink: 1 }}>
          {tab === "savings" ? money(wallet.held_minor) : hidden ? "••••••••" : `${net < 0n ? "−" : "+"}${formatGrowKes(String(net < 0n ? -net : net))} net`}
        </NKText>
      </View>
      {tab === "savings" ? (
        <>
          <View style={[styles.between, { backgroundColor: theme.colors.inset, padding: 10, borderRadius: 12 }]}>
            <NKText variant="caption" tone="muted">Wallet holds</NKText>
            <NKText variant="numeric">{money(wallet.held_minor)}</NKText>
          </View>
          <Button fullWidth onPress={onGrow}>Manage savings goals</Button>
        </>
      ) : breakdown.map(({ label, value, color }) => (
        <View key={label} style={{ gap: 5 }}>
          <View style={styles.between}>
            <NKText variant="caption" tone="muted">{label}</NKText>
            <NKText variant="numeric" style={{ fontSize: 11 }}>{money(String(value))}</NKText>
          </View>
          {!hidden ? (
            <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.colors.inset }}>
              <View style={{ width: `${largest === 0n ? 0 : Number(value * 100n / largest)}%`, height: 8, borderRadius: 4, backgroundColor: color }} />
            </View>
          ) : null}
        </View>
      ))}
    </Surface>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 14, paddingLeft: 11 },
  searchClear: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  filter: { minHeight: 44, borderRadius: 999, justifyContent: "center", paddingHorizontal: 11 },
  between: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 },
  activityCard: { borderRadius: 19, borderWidth: 1 },
  activityRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 11, paddingVertical: 10, minHeight: 69 },
  activityIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  activityContent: { flex: 1, minWidth: 0, gap: 6 },
  activityContentCompact: { flexDirection: "column" },
  activityContentWide: { flexDirection: "row", alignItems: "flex-start" },
  activityDescription: { flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 3 },
  activityDetail: { flexShrink: 1, minWidth: 0, gap: 3 },
  activityDetailWide: { alignItems: "flex-end" },
});
