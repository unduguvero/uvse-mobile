import { ApiError } from "@undugu/api";
import type { LoanGuaranteeOfferPage, LoanGuaranteeOfferView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useMobileSession } from "./session";

const OFFER_STATUS: Record<LoanGuaranteeOfferView["status"], string> = {
  offered: "For review",
  expired: "Expired",
  unavailable: "Unavailable",
};

type FormatAmount = (minor: string) => string;

export function LoanGuaranteeOffers({ format }: { format: FormatAmount }) {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "client" || !selected?.membership_id) return null;
  return <ReceivedOffers key={selected.session_id} format={format} />;
}

function ReceivedOffers({ format }: { format: FormatAmount }) {
  const { services } = useMobileSession();
  const [page, setPage] = useState<LoanGuaranteeOfferPage | null>(null);
  const [cursor, setCursor] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [detail, setDetail] = useState<LoanGuaranteeOfferView | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    void services.finance.readLoanGuaranteeOffers(cursor).then((result) => {
      if (active) setPage((previous) => cursor && previous
        ? { ...result, items: [...previous.items, ...result.items] } : result);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.code === "finance_loan_guarantee_sandbox_unavailable") {
        setPage(null);
      } else {
        setFailed(true);
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [cursor, refresh, services]);

  if (!page?.items.length && !failed) return null;

  return (
    <Surface style={{ gap: 10 }}>
      <NKText variant="label">Loan guarantee invitations</NKText>
      {failed ? (
        <View style={{ gap: 6 }}>
          <InlineAlert tone="danger" message="Guarantee invitations could not be loaded." />
          <Button variant="secondary" disabled={loading} onPress={() => setRefresh((value) => value + 1)}>Retry invitations</Button>
        </View>
      ) : null}
      {page?.items.map((item) => (
        <View key={item.offer_id} style={{ gap: 6 }}>
          <NKText>{`${format(item.maximum_liability_minor)} · ${OFFER_STATUS[item.status]}`}</NKText>
          <NKText variant="caption">Expires {new Date(item.expires_at).toLocaleString()}</NKText>
          <Button variant="secondary" onPress={() => setDetail(item)}>Review guarantee offer</Button>
        </View>
      ))}
      {page?.next_before && !failed ? (
        <Button variant="secondary" disabled={loading} onPress={() => setCursor(page.next_before ?? undefined)}>Load earlier offers</Button>
      ) : null}
      {detail ? (
        <BottomSheet visible title="Guarantee offer" size="large" onClose={() => setDetail(null)}
          footer={<Button variant="secondary" onPress={() => setDetail(null)}>Close offer</Button>}
        >
          <View style={{ gap: 10 }}>
            <NKText variant="label">{`Maximum guarantee · ${format(detail.maximum_liability_minor)}`}</NKText>
            <NKText>{detail.risk_disclosure}</NKText>
            <NKText variant="caption">{OFFER_STATUS[detail.status]} · Expires {new Date(detail.expires_at).toLocaleString()}</NKText>
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
