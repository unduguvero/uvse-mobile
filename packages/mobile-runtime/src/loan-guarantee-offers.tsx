import { ApiError } from "@undugu/api";
import type { LoanGuaranteeDecisionView, LoanGuaranteeDisclosureTerms, LoanGuaranteeOfferPage, LoanGuaranteeOfferView, LoanGuaranteeWithdrawalResponse } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { TOTPInput } from "@uvse/nativekit/components/inputs";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

const OFFER_STATUS: Record<LoanGuaranteeOfferView["status"], string> = {
  offered: "Guarantee offer",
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
        <GuaranteeOfferDetail key={detail.offer_id} offer={detail} format={format} close={() => setDetail(null)} />
      ) : null}
    </Surface>
  );
}

type GuaranteeAction = LoanGuaranteeDecisionView["decision"] | "withdrawn";
const ACTION_COPY: Record<GuaranteeAction, string> = {
  accepted: "Record consent for later collateral review.",
  declined: "Record your decision to decline this offer.",
  withdrawn: "Withdraw your recorded consent before a binding guarantee is approved.",
};

function GuaranteeOfferDetail({ offer, format, close }: {
  offer: LoanGuaranteeOfferView;
  format: FormatAmount;
  close: () => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [terms, setTerms] = useState<LoanGuaranteeDisclosureTerms | null>(null);
  const [recorded, setRecorded] = useState<LoanGuaranteeDecisionView | null>(null);
  const [withdrawal, setWithdrawal] = useState<LoanGuaranteeWithdrawalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [review, setReview] = useState<{ decision: GuaranteeAction; key: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    void services.finance.readLoanGuaranteeDecision(
      offer.offer_id, offer.disclosure_digest, offer.terms_digest,
    ).then(async (result) => {
      if (!active) return;
      setTerms(result.terms);
      setRecorded(result.decision);
      const status = result.decision?.decision === "accepted"
        ? await services.finance.readLoanGuaranteeWithdrawal(offer.offer_id) : null;
      if (active) setWithdrawal(status);
    }).catch(() => {
      if (active) setFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [offer, refresh, services]);

  const canRespond = offer.status === "offered" && !!terms && Date.now() < Date.parse(offer.expires_at)
    && !recorded && !loading && !failed;

  async function submit() {
    if (!review || busy || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let proved = false;
    try {
      await proveBusinessTotp(code);
      proved = true;
      if (review.decision === "withdrawn") {
        const receipt = await services.finance.withdrawLoanGuaranteeConsent(offer.offer_id, review.key);
        setWithdrawal({ can_withdraw: false, withdrawal: receipt });
      } else {
        const receipt = await services.finance.submitLoanGuaranteeDecision(offer.offer_id, {
          decision: review.decision, disclosure_digest: offer.disclosure_digest,
        }, review.key);
        setRecorded(receipt);
        setRefresh((value) => value + 1);
      }
      setReview(null);
    } catch (failure) {
      if (proved && failure instanceof ApiError && failure.status === 409) {
        setError("The offer changed. Check the current response before another review.");
        setReview(null);
        setRefresh((value) => value + 1);
      } else {
        setError(proved ? "The response could not be confirmed. Retry this review to use the same request key."
          : "Authenticator verification could not be completed.");
      }
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  function prepare(decision: GuaranteeAction) {
    setError(null);
    setReview({ decision, key: createMobileIdempotencyKey() });
  }

  return (
    <BottomSheet visible title="Guarantee offer" size="large" dismissible={!busy}
      onClose={() => { if (!busy) close(); }}
      footer={review
        ? <Button loading={busy} disabled={busy || !/^\d{6}$/.test(code)} onPress={() => void submit()}>Confirm guarantee response</Button>
        : <Button variant="secondary" onPress={close}>Close offer</Button>}
    >
      <View style={{ gap: 10 }}>
        <NKText variant="label">{`Maximum guarantee · ${format(offer.maximum_liability_minor)}`}</NKText>
        <NKText>{offer.risk_disclosure}</NKText>
        {terms ? (
          <View style={{ gap: 4 }}>
            <NKText variant="caption">Loan principal · {format(terms.loan_principal_minor)}</NKText>
            <NKText variant="caption">Term · {terms.tenor_days} days</NKText>
            <NKText variant="caption">{terms.interest_enabled && terms.interest_rate_basis_points !== null ? `Interest · ${terms.interest_rate_basis_points / 100}%` : "Interest off"}</NKText>
            <NKText variant="caption">Repayment · {terms.repayment_frequency.replace(/[-_]/g, " ")}</NKText>
          </View>
        ) : null}
        <NKText variant="caption">Expires {new Date(offer.expires_at).toLocaleString()}</NKText>
        {loading ? <NKText tone="muted">Loading your response…</NKText> : null}
        {failed ? (
          <View style={{ gap: 6 }}>
            <InlineAlert tone="danger" message="Your guarantee response could not be loaded." />
            <Button variant="secondary" onPress={() => setRefresh((value) => value + 1)}>Retry response</Button>
          </View>
        ) : null}
        {withdrawal?.withdrawal ? <InlineAlert tone="success" message="Consent withdrawn" /> : recorded ? (
          <InlineAlert tone="success" message={recorded.decision === "accepted" ? "Consent recorded" : "Offer declined"} />
        ) : null}
        {withdrawal?.can_withdraw && !loading && !failed && !review ? (
          <Button variant="secondary" onPress={() => prepare("withdrawn")}>Review withdrawal</Button>
        ) : null}
        {canRespond && !review ? (
          <View style={{ gap: 8 }}>
            <Button onPress={() => prepare("accepted")}>Review consent</Button>
            <Button variant="secondary" onPress={() => prepare("declined")}>Review decline</Button>
          </View>
        ) : null}
        {review ? (
          <View style={{ gap: 8 }}>
            <NKText>{ACTION_COPY[review.decision]}</NKText>
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
            <Button variant="secondary" disabled={busy} onPress={() => {
              setReview(null);
              setCode("");
              setError(null);
              setRefresh((value) => value + 1);
            }}>Back to offer</Button>
          </View>
        ) : null}
        {error ? <InlineAlert tone="danger" message={error} /> : null}
      </View>
    </BottomSheet>
  );
}
