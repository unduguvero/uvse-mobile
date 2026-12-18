import type { FormerMemberLatePayoutView } from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { OnboardingCheckbox } from "./onboarding-chrome";
import { SessionTOTPInput } from "./session-activity";
import { formatGrowKes } from "./grow-money";
import { useMobileSession } from "./session";

type ReviewDecision = "approved" | "declined";

function shortId(value: string) {
  return `${value.slice(0, 8)}…${value.slice(-4)}`;
}

function date(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? new Date(timestamp).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })
    : "Date unavailable";
}

function matchesReview(current: FormerMemberLatePayoutView, original: FormerMemberLatePayoutView) {
  return current.case_id === original.case_id &&
    current.credit_entry_id === original.credit_entry_id &&
    current.gross_minor === original.gross_minor &&
    current.principal_minor === original.principal_minor &&
    current.fee_minor === original.fee_minor &&
    current.destination_last_four === original.destination_last_four &&
    current.terms_sha256 === original.terms_sha256 &&
    current.state === original.state;
}

/** Branch-scoped reviewer queue. API review records approval only, never payment. */
export function FormerMemberLatePayoutReviewQueue({ branchId }: { branchId: string }) {
  const { audience, services, proveBusinessTotp } = useMobileSession();
  const [items, setItems] = useState<FormerMemberLatePayoutView[] | null>(null);
  const [nextAfter, setNextAfter] = useState<string | null>(null);
  const [selected, setSelected] = useState<FormerMemberLatePayoutView | null>(null);
  const [decision, setDecision] = useState<ReviewDecision | null>(null);
  const [listCode, setListCode] = useState("");
  const [reviewCode, setReviewCode] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const api = services.formerMemberLatePayouts;
  const cursorByCase = useRef(new Map<string, string | undefined>());

  useEffect(() => {
    setItems(null);
    setNextAfter(null);
    setSelected(null);
    setDecision(null);
    setListCode("");
    setReviewCode("");
    setConfirmed(false);
    setStale(false);
    setError(null);
    setNotice(null);
    cursorByCase.current.clear();
  }, [branchId]);

  async function loadPage(after?: string) {
    if (loading || reviewing || !/^\d{6}$/.test(listCode)) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      await proveBusinessTotp(listCode);
      const page = await api.listBranch(branchId, after, 30);
      if (!after) cursorByCase.current.clear();
      for (const item of page.items) cursorByCase.current.set(item.case_id, after);
      setItems((current) => after && current ? [...current, ...page.items] : page.items);
      setNextAfter(page.next_after ?? null);
      setListCode("");
      setSelected(null);
      setDecision(null);
      setStale(false);
    } catch {
      setError("The scoped payout queue could not be loaded. Verify your authenticator and current Branch assignment, then retry.");
    } finally {
      setLoading(false);
    }
  }

  function beginReview(item: FormerMemberLatePayoutView, nextDecision: ReviewDecision) {
    if (item.state !== "pending_review") return;
    setSelected(item);
    setDecision(nextDecision);
    setReviewCode("");
    setConfirmed(false);
    setStale(false);
    setError(null);
    setNotice(null);
  }

  async function confirmReview() {
    if (!selected || !decision || reviewing || stale || !confirmed || !/^\d{6}$/.test(reviewCode)) return;
    setReviewing(true);
    setError(null);
    setNotice(null);
    try {
      await proveBusinessTotp(reviewCode);
      const page = await api.listBranch(branchId, cursorByCase.current.get(selected.case_id), 100);
      const current = page.items.find((item) => item.case_id === selected.case_id);
      if (!current || !matchesReview(current, selected) || current.state !== "pending_review") {
        setStale(true);
        setError("The payout terms or review state changed. Refresh the Branch queue before deciding.");
        return;
      }
      const saved = await api.reviewBranchCase(branchId, current.case_id, {
        decision,
        terms_sha256: current.terms_sha256,
      });
      const expectedState = decision === "approved" ? "approved_awaiting_settlement" : "declined";
      if (!matchesReview({ ...saved, state: current.state }, current) || saved.state !== expectedState) {
        setStale(true);
        setError("The decision response did not match the reviewed case. Refresh the Branch queue and verify its status.");
        return;
      }
      setItems((values) => values?.map((item) => item.case_id === saved.case_id ? saved : item) ?? null);
      setSelected(saved);
      setDecision(null);
      setConfirmed(false);
      setNotice(decision === "approved"
        ? "Independent approval recorded. The case is awaiting settlement. No payment was sent."
        : "The payout request was declined. No payment was sent.");
    } catch {
      setStale(true);
      setError("The decision response is uncertain. Refresh the scoped queue and check the exact case state before trying again.");
    } finally {
      setReviewCode("");
      setReviewing(false);
    }
  }

  function closeDecision() {
    if (reviewing) return;
    setDecision(null);
    setReviewCode("");
    setConfirmed(false);
    setError(null);
    if (stale) {
      setSelected(null);
      setStale(false);
    }
  }

  if (audience !== "admin" || process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT !== "1") return null;

  return (
    <View style={{ gap: 10 }}>
      <NKText variant="label">Former-member late-credit payout reviews</NKText>
      <NKText variant="caption">Only cases from the selected Branch are listed. An independent Branch Admin may approve or decline the exact terms. Approval records review only and does not send funds.</NKText>
      <SessionTOTPInput label="Authenticator code to load payout queue" value={listCode} onChange={setListCode} length={6} disabled={loading || reviewing} />
      <Button variant="secondary" loading={loading} disabled={loading || reviewing || !/^\d{6}$/.test(listCode)} onPress={() => void loadPage()}>
        Load scoped payout queue
      </Button>
      {error && !decision ? <InlineAlert tone="danger" message={error} /> : null}
      {notice ? <InlineAlert tone="info" message={notice} /> : null}
      {items?.length === 0 ? <StateCard state="empty" title="No payout cases in this Branch" message="Pending cases will appear here after a former member submits exact terms." /> : null}
      {items?.map((item) => (
        <Surface key={item.case_id} style={{ gap: 6 }}>
          <NKText variant="label">{`Credit ${formatGrowKes(item.gross_minor)} · ${item.state.replaceAll("_", " ")}`}</NKText>
          <NKText tone="muted">{`Requested ${date(item.requested_at)} · Destination ending ${item.destination_last_four}`}</NKText>
          <NKText tone="muted">{`Principal ${formatGrowKes(item.principal_minor)} · fee ${formatGrowKes(item.fee_minor)}`}</NKText>
          <NKText tone="muted">{`Credit receipt ${shortId(item.credit_entry_id)} · Case ${shortId(item.case_id)}`}</NKText>
          <Button variant="secondary" disabled={loading || reviewing || item.state !== "pending_review"} onPress={() => beginReview(item, "approved")}>Approve exact terms</Button>
          <Button variant="outline" disabled={loading || reviewing || item.state !== "pending_review"} onPress={() => beginReview(item, "declined")}>Decline exact terms</Button>
        </Surface>
      ))}
      {nextAfter ? (
        <View style={{ gap: 8 }}>
          <SessionTOTPInput label="Fresh authenticator code for next queue page" value={listCode} onChange={setListCode} length={6} disabled={loading || reviewing} />
          <Button variant="secondary" loading={loading} disabled={loading || reviewing || !/^\d{6}$/.test(listCode)} onPress={() => void loadPage(nextAfter)}>Load more payout cases</Button>
        </View>
      ) : null}
      {selected ? (
        <Surface style={{ gap: 8 }}>
          <NKText accessibilityRole="header" variant="heading">Confirm independent Branch decision</NKText>
          <NKText>{decision
            ? `Decision: ${decision === "approved" ? "Approve" : "Decline"}`
            : `Recorded: ${selected.state === "approved_awaiting_settlement" ? "Approved, awaiting settlement" : "Declined"}`}</NKText>
          <NKText>Gross credit: {formatGrowKes(selected.gross_minor)}</NKText>
          <NKText>Principal: {formatGrowKes(selected.principal_minor)}</NKText>
          <NKText>Disclosed fee: {formatGrowKes(selected.fee_minor)}</NKText>
          <NKText>Verified destination ending {selected.destination_last_four}</NKText>
          <NKText selectable tone="muted">Credit receipt: {selected.credit_entry_id}</NKText>
          <NKText selectable tone="muted">Terms fingerprint: {selected.terms_sha256}</NKText>
          {decision ? (
            <>
              <InlineAlert message="Approval does not debit a wallet, create a payout intent, or send funds. The case remains awaiting settlement after approval." title="Review only" tone="info" />
              {error ? <InlineAlert tone="danger" message={error} /> : null}
              <OnboardingCheckbox checked={confirmed} disabled={reviewing || stale} label={`I independently reviewed and ${decision} these exact case terms for this Branch.`} onChange={setConfirmed} />
              <SessionTOTPInput label="Fresh authenticator code" value={reviewCode} onChange={setReviewCode} length={6} disabled={reviewing || stale} />
              <Button accessibilityLabel={`Confirm payout ${decision === "approved" ? "approval" : "decline"}`} variant="primary" loading={reviewing} disabled={reviewing || stale || !confirmed || !/^\d{6}$/.test(reviewCode)} onPress={() => void confirmReview()}>
                Confirm {decision === "approved" ? "approval" : "decline"}
              </Button>
              <Button variant="outline" disabled={reviewing} onPress={closeDecision}>Cancel decision</Button>
            </>
          ) : (
            <Button variant="secondary" onPress={() => setSelected(null)}>Close case details</Button>
          )}
        </Surface>
      ) : null}
    </View>
  );
}
