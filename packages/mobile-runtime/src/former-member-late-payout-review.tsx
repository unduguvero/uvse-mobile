import { ApiError, type FormerMemberLatePayoutView, type RequestCredential } from "@undugu/api";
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

function payoutStateLabel(state: FormerMemberLatePayoutView["state"]) {
  switch (state) {
    case "pending_review": return "Pending independent review";
    case "approved_awaiting_settlement": return "Approved, awaiting settlement";
    case "declined": return "Declined";
    case "superseded": return "Superseded by updated terms";
    case "settled": return "Settled";
    case "needs_reconciliation": return "Held for reconciliation";
    case "failed_hold_released": return "Payout failed; original credit remains in wallet";
  }
}

function payoutOutcome(payout: FormerMemberLatePayoutView) {
  switch (payout.state) {
    case "pending_review": return "This case is awaiting independent review.";
    case "approved_awaiting_settlement": return "Independent approval is recorded. Final settlement is pending.";
    case "declined": return "The payout request was declined. No payment was sent.";
    case "superseded": return "These terms were superseded by an updated request.";
    case "settled": return `The exact approved payout principal of ${formatGrowKes(payout.principal_minor)} was paid from this ${formatGrowKes(payout.gross_minor)} credit after the disclosed ${formatGrowKes(payout.fee_minor)} fee.`;
    case "needs_reconciliation": return "The approved payout is held while settlement is reconciled and remains under review.";
    case "failed_hold_released": return "The payout failed. The approved credit remains in the original wallet.";
  }
}

function approvedReviewResult(state: FormerMemberLatePayoutView["state"]) {
  return state === "approved_awaiting_settlement" || state === "settled" || state === "needs_reconciliation" || state === "failed_hold_released";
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
  const { audience, state, services, proveBusinessTotp } = useMobileSession();
  const business = state.kind === "business" ? state.session : null;
  const active = audience === "admin" && business?.role === "branch_admin" &&
    business.organization_id === branchId && business.capabilities.includes("finance.contribution.manage");
  const snapshot = active && business ? JSON.stringify([
    audience,
    business.session_id,
    business.user_id,
    business.assignment_id,
    business.organization_id,
    business.role,
    [...business.capabilities].sort(),
  ]) : "inactive";
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const mounted = useRef(false);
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
  const operationRef = useRef<symbol | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function isCurrentIntent(expected: string) {
    return mounted.current && expected !== "inactive" && snapshotRef.current === expected;
  }

  async function captureCredential(expected: string): Promise<RequestCredential | null> {
    if (!isCurrentIntent(expected)) return null;
    const credential = await services.credentialLifecycle.getRequestCredential();
    if (!credential || !isCurrentIntent(expected)) return null;
    const saved = await services.sessionManager.get();
    if (!isCurrentIntent(expected)) return null;
    if (
      !saved || saved.purpose !== "business" ||
      saved.session_id !== business?.session_id || saved.user_id !== business?.user_id ||
      saved.access_token !== credential.accessToken || !isCurrentIntent(expected)
    ) return null;
    credential.assertCurrent();
    return credential;
  }

  async function guardCredential(expected: string, credential: RequestCredential) {
    if (!isCurrentIntent(expected)) return false;
    const saved = await services.sessionManager.get();
    if (!isCurrentIntent(expected)) return false;
    if (
      !saved || saved.purpose !== "business" ||
      saved.session_id !== business?.session_id || saved.user_id !== business?.user_id ||
      saved.access_token !== credential.accessToken
    ) return false;
    credential.assertCurrent();
    return isCurrentIntent(expected);
  }

  function clearPrivateQueue(message: string) {
    setItems(null);
    setNextAfter(null);
    setSelected(null);
    setDecision(null);
    setListCode("");
    setReviewCode("");
    setConfirmed(false);
    setStale(false);
    setNotice(null);
    setError(message);
    cursorByCase.current.clear();
  }

  function isDefinitiveAccessDenial(failure: unknown) {
    return failure instanceof ApiError && [401, 403, 404].includes(failure.status);
  }

  useEffect(() => {
    operationRef.current = null;
    setItems(null);
    setNextAfter(null);
    setSelected(null);
    setDecision(null);
    setListCode("");
    setReviewCode("");
    setConfirmed(false);
    setStale(false);
    setLoading(false);
    setReviewing(false);
    setError(null);
    setNotice(null);
    cursorByCase.current.clear();
  }, [branchId, snapshot]);

  async function loadPage(after?: string) {
    if (operationRef.current !== null || loading || reviewing || !/^\d{6}$/.test(listCode)) return;
    const intent = snapshot;
    const operation = Symbol("payout-queue-load");
    operationRef.current = operation;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const credential = await captureCredential(intent);
      if (!credential || !isCurrentIntent(intent)) return;
      const proof = await proveBusinessTotp(listCode);
      if (proof?.verified !== true || !(await guardCredential(intent, credential))) {
        if (isCurrentIntent(intent)) setError("The current Branch session must verify a fresh authenticator code before the queue can load.");
        return;
      }
      const page = await api.listBranch(branchId, after, 30, credential);
      if (!(await guardCredential(intent, credential))) return;
      if (!after) cursorByCase.current.clear();
      for (const item of page.items) cursorByCase.current.set(item.case_id, after);
      setItems((current) => after && current ? [...current, ...page.items] : page.items);
      setNextAfter(page.next_after ?? null);
      setListCode("");
      setSelected(null);
      setDecision(null);
      setStale(false);
    } catch (failure) {
      if (isCurrentIntent(intent)) {
        if (isDefinitiveAccessDenial(failure)) {
          clearPrivateQueue("The Branch payout queue is unavailable to this session. Verify your current Branch assignment, then load the queue again.");
        } else {
          setError("The scoped payout queue could not be loaded. Verify your authenticator and current Branch assignment, then retry.");
        }
      }
    } finally {
      if (operationRef.current === operation) {
        operationRef.current = null;
        if (isCurrentIntent(intent)) {
          setListCode("");
          setLoading(false);
        }
      }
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
    if (
      operationRef.current !== null || !selected || !decision || loading || reviewing ||
      stale || !confirmed || !/^\d{6}$/.test(reviewCode)
    ) return;
    const intent = snapshot;
    const operation = Symbol("payout-queue-review");
    operationRef.current = operation;
    const selectedAtStart = selected;
    const decisionAtStart = decision;
    setReviewing(true);
    setError(null);
    setNotice(null);
    try {
      const credential = await captureCredential(intent);
      if (!credential || !isCurrentIntent(intent)) return;
      const proof = await proveBusinessTotp(reviewCode);
      if (proof?.verified !== true || !(await guardCredential(intent, credential))) {
        if (isCurrentIntent(intent)) {
          setReviewCode("");
          setStale(true);
          setError("The current Branch session must verify a fresh authenticator code before this decision.");
        }
        return;
      }
      const page = await api.listBranch(branchId, cursorByCase.current.get(selectedAtStart.case_id), 100, credential);
      if (!(await guardCredential(intent, credential))) return;
      const current = page.items.find((item) => item.case_id === selectedAtStart.case_id);
      if (!current || !matchesReview(current, selectedAtStart) || current.state !== "pending_review") {
        setStale(true);
        setError("The payout terms or review state changed. Refresh the Branch queue before deciding.");
        return;
      }
      if (!(await guardCredential(intent, credential))) return;
      const saved = await api.reviewBranchCase(branchId, current.case_id, {
        decision: decisionAtStart,
        terms_sha256: current.terms_sha256,
      }, credential);
      if (!(await guardCredential(intent, credential))) return;
      const expectedState = decisionAtStart === "approved"
        ? approvedReviewResult(saved.state)
        : saved.state === "declined";
      if (!matchesReview({ ...saved, state: current.state }, current) || !expectedState) {
        setStale(true);
        setError("The decision response did not match the reviewed case. Refresh the Branch queue and verify its status.");
        return;
      }
      setItems((values) => values?.map((item) => item.case_id === saved.case_id ? saved : item) ?? null);
      setSelected(saved);
      setDecision(null);
      setConfirmed(false);
      setNotice(payoutOutcome(saved));
    } catch (failure) {
      if (isCurrentIntent(intent)) {
        if (isDefinitiveAccessDenial(failure)) {
          clearPrivateQueue("Branch access to this payout case has changed. Verify your current assignment, then load the queue again.");
        } else {
          setStale(true);
          setError("The decision response is uncertain. Refresh the scoped queue and check the exact case state before trying again.");
        }
      }
    } finally {
      if (operationRef.current === operation) {
        operationRef.current = null;
        if (isCurrentIntent(intent)) {
          setReviewCode("");
          setReviewing(false);
        }
      }
    }
  }

  function closeDecision() {
    if (reviewing) return;
    setDecision(null);
    setReviewCode("");
    setConfirmed(false);
    setError(null);
    setSelected(null);
    setStale(false);
  }

  if (!active || process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT !== "1") return null;

  return (
    <View style={{ gap: 10 }}>
      <NKText variant="label">Former-member late-credit payout reviews</NKText>
      <NKText variant="caption">Only cases from the selected Branch are listed. An independent Branch Admin may approve or decline the exact terms. Approval reserves the gross credit and prepares the payout. Final settlement must be confirmed separately.</NKText>
      <SessionTOTPInput label="Authenticator code to load payout queue" value={listCode} onChange={setListCode} length={6} disabled={loading || reviewing} />
      <Button variant="secondary" loading={loading} disabled={loading || reviewing || !/^\d{6}$/.test(listCode)} onPress={() => void loadPage()}>
        Load scoped payout queue
      </Button>
      {error && !decision ? <InlineAlert tone="danger" message={error} /> : null}
      {notice ? <InlineAlert tone="info" message={notice} /> : null}
      {items?.length === 0 ? <StateCard state="empty" title="No payout cases in this Branch" message="Pending cases will appear here after a former member submits exact terms." /> : null}
      {items?.map((item) => (
        <Surface key={item.case_id} style={{ gap: 6 }}>
          <NKText variant="label">{`Credit ${formatGrowKes(item.gross_minor)} · ${payoutStateLabel(item.state)}`}</NKText>
          <NKText tone="muted">{`Requested ${date(item.requested_at)} · Destination ending ${item.destination_last_four}`}</NKText>
          <NKText tone="muted">{`Principal ${formatGrowKes(item.principal_minor)} · fee ${formatGrowKes(item.fee_minor)}`}</NKText>
          <NKText tone="muted">{`Credit receipt ${shortId(item.credit_entry_id)} · Case ${shortId(item.case_id)}`}</NKText>
          {item.state === "approved_awaiting_settlement" || item.state === "settled" || item.state === "needs_reconciliation" || item.state === "failed_hold_released" ? (
            <InlineAlert
              message={payoutOutcome(item)}
              title={item.state === "settled" ? "Payout settled" : item.state === "needs_reconciliation" ? "Under reconciliation review" : item.state === "failed_hold_released" ? "Payout failed" : "Awaiting settlement"}
              tone={item.state === "settled" ? "success" : item.state === "approved_awaiting_settlement" ? "info" : "warning"}
            />
          ) : null}
          {item.state === "pending_review" ? (
            <>
              <Button variant="secondary" disabled={loading || reviewing} onPress={() => beginReview(item, "approved")}>Approve exact terms</Button>
              <Button variant="outline" disabled={loading || reviewing} onPress={() => beginReview(item, "declined")}>Decline exact terms</Button>
            </>
          ) : null}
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
            : `Recorded: ${payoutStateLabel(selected.state)}`}</NKText>
          <NKText>Gross credit: {formatGrowKes(selected.gross_minor)}</NKText>
          <NKText>Principal: {formatGrowKes(selected.principal_minor)}</NKText>
          <NKText>Disclosed fee: {formatGrowKes(selected.fee_minor)}</NKText>
          <NKText>Verified destination ending {selected.destination_last_four}</NKText>
          <NKText selectable tone="muted">Credit receipt: {selected.credit_entry_id}</NKText>
          <NKText selectable tone="muted">Terms fingerprint: {selected.terms_sha256}</NKText>
          {decision ? (
            <>
              {decision === "approved" ? (
                <InlineAlert message="Approval reserves the gross credit in the original wallet and prepares a payout for settlement. It does not confirm payment." title="Approval and settlement" tone="info" />
              ) : (
                <InlineAlert message="A decline records the independent review decision without sending funds." title="Review only" tone="info" />
              )}
              {error ? <InlineAlert tone="danger" message={error} /> : null}
              <OnboardingCheckbox checked={confirmed} disabled={loading || reviewing || stale} label={`I independently reviewed and ${decision} these exact case terms for this Branch.`} onChange={setConfirmed} />
              <SessionTOTPInput label="Fresh authenticator code" value={reviewCode} onChange={setReviewCode} length={6} disabled={loading || reviewing || stale} />
              <Button accessibilityLabel={`Confirm payout ${decision === "approved" ? "approval" : "decline"}`} variant="primary" loading={reviewing} disabled={loading || reviewing || stale || !confirmed || !/^\d{6}$/.test(reviewCode)} onPress={() => void confirmReview()}>
                Confirm {decision === "approved" ? "approval" : "decline"}
              </Button>
              <Button variant="outline" disabled={loading || reviewing} onPress={closeDecision}>Cancel decision</Button>
            </>
          ) : (
            <Button variant="secondary" disabled={loading || reviewing} onPress={() => setSelected(null)}>Close case details</Button>
          )}
        </Surface>
      ) : null}
    </View>
  );
}
