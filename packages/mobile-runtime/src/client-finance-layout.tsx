import { Ionicons } from "@expo/vector-icons";
import type { FinanceOverviewResponse, FinanceStatementItem } from "@undugu/contracts";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { Button } from "@uvse/nativekit/components/buttons";
import { SessionTextInput as TextInput } from "./session-activity";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useEffect, useState } from "react";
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

export function ClientActivityControls({
  filter,
  search,
  onFilter,
  onSearch,
  onApply,
  includeRequests = true,
  showApplyButton = false,
}: {
  filter: ClientActivityFilter;
  search: string;
  onFilter: (filter: ClientActivityFilter) => void;
  onSearch: (value: string) => void;
  onApply: () => void;
  includeRequests?: boolean;
  showApplyButton?: boolean;
}) {
  const theme = useNativeKitTheme();
  const visibleFilters = includeRequests ? filters : filters.filter(({ value }) => value !== "requests");
  return (
    <View style={styles.activityControls}>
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
        {visibleFilters.map(({ label, value }) => (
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
      {showApplyButton ? (
        <Button variant="secondary" onPress={onApply}>Apply search</Button>
      ) : null}
    </View>
  );
}

export function ClientActivityRow({
  title,
  subtitle,
  amount,
  incoming,
  status,
  pending,
  hidden = false,
  expanded,
  testID,
  onPress,
}: {
  title: string;
  subtitle: string;
  amount: string;
  incoming: boolean;
  status: string;
  pending?: boolean;
  hidden?: boolean;
  expanded?: boolean;
  testID?: string;
  onPress: () => void;
}) {
  const theme = useNativeKitTheme();
  const currency = hidden ? "" : formatGrowKes(amount);
  const sign = incoming ? "+" : "−";
  const amountTone = incoming ? theme.colors.success : theme.colors.foreground;
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 370 || fontScale >= 1.3;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hidden ? title + ", Amount hidden, " + status : title + ", " + sign + " " + currency + ", " + status}
      accessibilityHint="Show transaction details"
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      testID={testID}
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
        <View style={[styles.activityDetail, compact ? styles.activityDetailCompact : styles.activityDetailWide]}>
          <NKText
            variant="numeric"
            style={[styles.activityAmount, { color: hidden ? theme.colors.muted : amountTone }]}
          >
            {hidden ? "••••••••" : sign + " " + currency}
          </NKText>
          <View style={[styles.activityStatus, { backgroundColor: theme.colors.inset }]}>
            <NKText variant="caption" tone={pending ? "warning" : "muted"}>{status}</NKText>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

type ActivitySelection = Pick<FinanceStatementItem, "entry_id" | "operation" | "amount_minor" | "direction" | "posted_at">;

function selectionMatchesItem(selection: ActivitySelection, item: FinanceStatementItem) {
  return selection.entry_id === item.entry_id
    && selection.operation === item.operation
    && selection.amount_minor === item.amount_minor
    && selection.direction === item.direction
    && selection.posted_at === item.posted_at;
}

export type FinanceLedgerGroupsProps = {
  items: readonly FinanceStatementItem[];
  hidden?: boolean;
  testID?: string;
};

export function FinanceLedgerGroups({ items, hidden = false, testID = "client-posted-activity" }: FinanceLedgerGroupsProps) {
  const theme = useNativeKitTheme();
  const [selection, setSelection] = useState<ActivitySelection | null>(null);
  const groups = new Map<string, FinanceStatementItem[]>();
  for (const item of items) {
    const date = activityDate.format(new Date(item.posted_at));
    const group = groups.get(date);
    if (group) group.push(item);
    else groups.set(date, [item]);
  }
  const detail = selection ? items.find((item) => selectionMatchesItem(selection, item)) ?? null : null;

  useEffect(() => {
    if (selection && !detail) setSelection(null);
  }, [selection, detail]);

  return (
    <View testID={testID} style={styles.activityGroups}>
      {Array.from(groups, ([date, group]) => (
        <View key={date} style={styles.activityDay}>
          <View style={styles.activityDayHeader}>
            <NKText accessibilityRole="header" variant="label">{date}</NKText>
            <View style={[styles.activityCount, { backgroundColor: theme.colors.inset }]}>
              <NKText variant="caption" tone="muted">
                {group.length + " " + (group.length === 1 ? "transaction" : "transactions")}
              </NKText>
            </View>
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
                  hidden={hidden}
                  expanded={detail?.entry_id === item.entry_id}
                  testID={"finance-activity-row-" + item.entry_id}
                  onPress={() => setSelection({
                    entry_id: item.entry_id,
                    operation: item.operation,
                    amount_minor: item.amount_minor,
                    direction: item.direction,
                    posted_at: item.posted_at,
                  })}
                />
              </View>
            ))}
          </View>
        </View>
      ))}
      {detail ? (
        <BottomSheet
          visible title="Transaction details" size="auto" onClose={() => setSelection(null)}
          footer={<Button fullWidth onPress={() => setSelection(null)}>Done</Button>}
        >
          <Surface style={styles.activitySheetContent}>
            <View style={[styles.activitySummary, { backgroundColor: theme.colors.inset }]}>
              <NKText variant="caption" tone="muted">
                {operationLabels.get(detail.operation) ?? "Wallet activity"}
              </NKText>
              <NKText
                variant="numeric"
                style={{ color: hidden ? theme.colors.muted : detail.direction === "credit" ? theme.colors.success : theme.colors.foreground }}
              >
                {hidden ? "Amount hidden" : (detail.direction === "credit" ? "+" : "−") + " " + formatGrowKes(detail.amount_minor)}
              </NKText>
              <NKText variant="caption" tone="muted">
                {"Direction · " + (detail.direction === "credit" ? "Money in (credit)" : "Money out (debit)")}
              </NKText>
              <NKText variant="caption" tone="muted">
                Status · Completed
              </NKText>
            </View>
            <View style={styles.activityMetadata}>
              <View style={styles.activityMetadataItem}>
                <NKText variant="label">Posted</NKText>
                <NKText variant="caption" tone="muted">
                  {activityDate.format(new Date(detail.posted_at)) + " · " + activityTime.format(new Date(detail.posted_at))}
                </NKText>
              </View>
              <View style={styles.activityMetadataItem}>
                <NKText variant="label">Recorded timestamp</NKText>
                <NKText selectable variant="caption" tone="muted">{detail.posted_at}</NKText>
              </View>
              <View style={styles.activityMetadataItem}>
                <NKText variant="label">Transaction reference</NKText>
                <NKText selectable variant="numeric">{detail.entry_id}</NKText>
              </View>
              <View style={styles.activityMetadataItem}>
                <NKText selectable variant="caption" tone="muted">{"Activity: " + detail.operation}</NKText>
              </View>
            </View>
          </Surface>
        </BottomSheet>
      ) : null}
    </View>
  );
}

export const ClientLedgerGroups = FinanceLedgerGroups;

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
  activityControls: { gap: 10 },
  search: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 14, paddingLeft: 11 },
  searchClear: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  filter: { minHeight: 44, borderRadius: 999, justifyContent: "center", paddingHorizontal: 11 },
  between: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 },
  activityGroups: { gap: 16 },
  activityDay: { gap: 8 },
  activityDayHeader: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, paddingHorizontal: 2 },
  activityCount: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  activityCard: { borderRadius: 20, borderWidth: 1, overflow: "hidden" },
  activityRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 13, paddingVertical: 12, minHeight: 76 },
  activityIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  activityContent: { flex: 1, minWidth: 0, gap: 7 },
  activityContentCompact: { flexDirection: "column" },
  activityContentWide: { flexDirection: "row", alignItems: "center" },
  activityDescription: { flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 4 },
  activityDetail: { flexShrink: 1, minWidth: 0, gap: 5 },
  activityDetailCompact: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", width: "100%" },
  activityDetailWide: { alignItems: "flex-end", maxWidth: "42%" },
  activityAmount: { flexShrink: 1, fontVariant: ["tabular-nums"], textAlign: "right" },
  activityStatus: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  activitySheetContent: { gap: 14 },
  activitySummary: { gap: 6, padding: 14, borderRadius: 16 },
  activityMetadata: { gap: 12 },
  activityMetadataItem: { gap: 4 },
});
