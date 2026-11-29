import type { CboSubscriptionObligationsResponse } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useMobileSession } from "./session";

function displayDate(date: string) {
  return new Date(date).toLocaleString(undefined, {
    year: "numeric", month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit", timeZoneName: "short",
  });
}

export function CboSubscriptionSchedule({ format }: { format: (minor: string) => string }) {
  const session = useMobileSession();
  const selected = session.state.kind === "business" ? session.state.session : null;
  const organizationId = selected?.organization_id;
  if (session.audience !== "admin" || !organizationId || selected.role !== "cbo_admin" ||
    !selected.capabilities.includes("finance.contribution.read")) return null;
  return <SubscriptionSchedule key={organizationId} organizationId={organizationId} format={format} />;
}

function SubscriptionSchedule({ organizationId, format }: {
  organizationId: string; format: (minor: string) => string;
}) {
  const { services } = useMobileSession();
  const [schedule, setSchedule] = useState<CboSubscriptionObligationsResponse | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [cursor, setCursor] = useState<number | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    void services.finance.readCboSubscriptionObligations(organizationId, cursor)
      .then((page) => {
        if (!current) return;
        setSchedule((existing) => cursor === undefined || !existing
          ? page
          : {
              ...page,
              items: [...existing.items, ...page.items],
            });
      })
      .catch(() => {
        if (current) setError("The subscription schedule could not be loaded.");
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => { current = false; };
  }, [cursor, organizationId, refresh, services]);

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">CBO subscription schedule</NKText>
      {schedule?.next_due_at ? (
        <NKText>Next scheduled due date · {displayDate(schedule.next_due_at)}</NKText>
      ) : null}
      {schedule && schedule.items.length === 0 ? (
        <StateCard state="empty" title="No CBO subscription obligations" message="Scheduled obligations appear here when a period is generated." />
      ) : null}
      {schedule?.items.map((item) => (
        <View key={item.obligation_id} style={{ gap: 4 }}>
          <NKText>Period {item.period_number} · {format(item.amount_minor)}</NKText>
          <NKText variant="caption">Due {displayDate(item.due_at)}</NKText>
          <NKText variant="caption" tone="muted">
            Window starts {displayDate(item.period_start_at)} · Policy version {item.policy_version}
          </NKText>
        </View>
      ))}
      {loading ? <NKText tone="muted">Loading subscription schedule…</NKText> : null}
      {error ? (
        <>
          <InlineAlert tone="danger" message={error} />
          <Button variant="secondary" onPress={() => setRefresh((value) => value + 1)}>Retry schedule</Button>
        </>
      ) : schedule?.next_before_period_number != null ? (
        <Button
          variant="secondary"
          disabled={loading}
          onPress={() => setCursor(schedule.next_before_period_number ?? undefined)}
        >Load earlier periods</Button>
      ) : null}
    </Surface>
  );
}
