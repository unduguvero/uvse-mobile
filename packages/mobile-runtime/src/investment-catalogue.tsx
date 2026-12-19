import type { InvestmentCatalogueView, InvestmentOpportunityView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useMobileSession } from "./session";

export function InvestmentCatalogue() {
  const session = useMobileSession();
  const selected = session.state.kind === "business" ? session.state.session : null;
  if (session.audience !== "client" || !selected?.membership_id) return null;
  return <MemberCatalogue key={`${selected.session_id}:${selected.membership_id}`} />;
}

function MemberCatalogue() {
  const { services } = useMobileSession();
  const [page, setPage] = useState<InvestmentCatalogueView>();
  const [selection, setSelection] = useState<InvestmentOpportunityView>();
  const [cursor, setCursor] = useState<string>();
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    void services.investment.readCatalogue(cursor, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setPage((previous) => {
        if (!cursor || !previous) return result;
        const shown = new Set(previous.items.map((item) => item.version_id));
        return { ...result, items: [...previous.items, ...result.items.filter((item) => !shown.has(item.version_id))] };
      });
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [cursor, reload, services.investment]);

  return (
    <View style={{ gap: 12 }}>
      <Surface style={{ gap: 6 }}>
        <NKText variant="subtitle">Investment catalogue</NKText>
        <NKText tone="muted">Review the published terms and risks. Investment transactions are unavailable.</NKText>
      </Surface>
      {loading && !page ? <StateCard state="loading" title="Loading investment opportunities" /> : null}
      {failed ? (
        <View style={{ gap: 8 }}>
          <InlineAlert tone="danger" message="Investment opportunities could not be loaded." />
          <Button variant="secondary" onPress={() => setReload((value) => value + 1)}>Retry catalogue</Button>
        </View>
      ) : null}
      {page && !page.items.length && !failed ? (
        <StateCard state="offline" title="No published opportunities" message="Approved opportunities for your membership will appear here." />
      ) : null}
      {page?.items.map((item) => (
        <Surface key={item.version_id} style={{ gap: 8 }}>
          <NKText variant="subtitle">{item.title}</NKText>
          <NKText tone="muted">{item.sponsor_name} · {item.provider_name}</NKText>
          <Button variant="secondary" onPress={() => setSelection(item)}>Read terms and risks</Button>
        </Surface>
      ))}
      {page?.next_after && !failed ? (
        <Button variant="secondary" loading={loading} disabled={loading} onPress={() => setCursor(page.next_after ?? undefined)}>Load more opportunities</Button>
      ) : null}
      {selection ? (
        <BottomSheet visible size="large" title={selection.title} onClose={() => setSelection(undefined)}
          footer={<Button variant="secondary" onPress={() => setSelection(undefined)}>Close</Button>}>
          <View style={{ gap: 10 }}>
            <NKText>{selection.sponsor_name} · {selection.provider_name}</NKText>
            <NKText variant="caption">Version {selection.version} · Available through {selection.expires_at.slice(0, 10)}</NKText>
            <NKText variant="label">Terms</NKText>
            <NKText>{selection.terms}</NKText>
            <NKText variant="label">Risks</NKText>
            <NKText>{selection.risk_disclosure}</NKText>
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
}
