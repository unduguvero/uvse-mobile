import { ApiError } from "@undugu/api";
import type { GrowMatchingCboReviewQueuePage } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";
import { PrivateFinanceEvidence } from "./private-finance-evidence";
import { useMobileSession } from "./session";
import { SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

type QueueItem = GrowMatchingCboReviewQueuePage["items"][number];

function formatMilestoneTime(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function GrowMatchingCboReview() {
  const { audience, state } = useMobileSession();
  const session = state.kind === "business" ? state.session : null;
  if (audience !== "admin" || session?.audience !== "admin" || session.role !== "cbo_admin" ||
      !session.organization_id || !session.capabilities.includes("finance.contribution.manage")) return null;
  return <ScopedMatchingQueue key={`${session.session_id}:${session.organization_id}`} />;
}

function ScopedMatchingQueue() {
  const { services, proveBusinessTotp } = useMobileSession();
  const [open, setOpen] = useState(false);
  const [verified, setVerified] = useState(false);
  const [code, setCode] = useState("");
  const [cursor, setCursor] = useState<string>();
  const [page, setPage] = useState<GrowMatchingCboReviewQueuePage>();
  const [selected, setSelected] = useState<QueueItem>();
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const verifyAction = useRef(false);

  useEffect(() => {
    if (!verified) return;
    const controller = new AbortController();
    setPage(undefined);
    setBusy(true);
    setError(undefined);
    void services.growMatching.readCboReviewQueue(cursor, controller.signal).then((result) => {
      if (!controller.signal.aborted) setPage(result);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) {
        setError(failure instanceof ApiError && failure.status === 404
          ? "This API could not provide the programme and milestone terms required for review."
          : "The independent CBO review queue could not be loaded. Verify again to retry.");
        setBusy(false);
        setVerified(false);
      }
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, [cursor, reload, services.growMatching, verified]);

  async function authorizeListing() {
    if (busy || verifyAction.current || !/^\d{6}$/.test(code)) return;
    verifyAction.current = true;
    setBusy(true);
    setError(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) throw new Error("Step-up failed");
      setVerified(true);
    } catch {
      setError("Authenticator verification could not be completed.");
    } finally {
      setBusy(false);
      setCode("");
      verifyAction.current = false;
    }
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="subtitle">Grow matching claim review</NKText>
      {!open ? <Button variant="secondary" onPress={() => setOpen(true)}>Open CBO claim queue</Button> : null}
      {open && !verified ? (
        <>
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button loading={busy} disabled={busy || code.length !== 6} onPress={() => void authorizeListing()}>
            Verify and load matching claims
          </Button>
        </>
      ) : null}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
      {message ? <InlineAlert tone="success" message={message} /> : null}
      {verified && busy ? <StateCard state="loading" title="Loading CBO matching claims" /> : null}
      {verified && !selected && page?.items.length === 0 ?
        <StateCard state="empty" title="No eligible matching claims on this page" /> : null}
      {verified && selected ? (
        <ClaimReview key={selected.claim.claim_sha256} item={selected}
          onRecorded={() => {
            setSelected(undefined);
            setMessage("The CBO review was recorded.");
            setCursor(undefined);
            setReload((value) => value + 1);
          }} />
      ) : null}
      {verified && !selected ? page?.items.map((item) => (
        <Surface key={item.claim.claim_id} style={{ gap: 6 }}>
          <NKText variant="label">{item.verification_context.program_title}</NKText>
          <NKText>Milestone · {item.verification_context.milestone_code}</NKText>
          <NKText>Claim reference · {item.claim.claim_id.slice(-8)}</NKText>
          <NKText>Submitted expenses · {formatGrowKes(item.claim.expense_minor)}</NKText>
          <Button variant="secondary" onPress={() => { setSelected(item); setMessage(undefined); }}>Review matching claim</Button>
        </Surface>
      )) : null}
      {verified && !selected && page?.next_after && page.next_after !== cursor ? (
        <Button variant="secondary" onPress={() => setCursor(page.next_after ?? undefined)}>Next review page</Button>
      ) : null}
      {verified && selected ? (
        <Button variant="secondary" onPress={() => setSelected(undefined)}>Back to the claim queue</Button>
      ) : null}
    </Surface>
  );
}

function ClaimReview({ item, onRecorded }: { item: QueueItem; onRecorded: () => void }) {
  const { services } = useMobileSession();
  const { claim: selected, verification_context: terms } = item;
  const [viewed, setViewed] = useState(false);
  const [amount, setAmount] = useState("");
  const [decision, setDecision] = useState<"verified" | "declined">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const operation = useRef<AbortController | null>(null);
  const eligible = parseGrowKesMinor(amount);
  const canVerify = !!eligible && BigInt(eligible) <= BigInt(selected.expense_minor);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") { setViewed(false); setDecision(undefined); }
    });
    return () => { operation.current?.abort(); subscription.remove(); };
  }, []);

  async function submit() {
    if (!viewed || !decision || operation.current || (decision === "verified" && !canVerify)) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      await services.growMatching.verifyCboClaim(item.program_id, selected.claim_id, {
        decision, claim_sha256: selected.claim_sha256,
        eligible_minor: decision === "verified" ? Number(eligible) : 0,
        evidence_id: selected.evidence_id, evidence_sha256: selected.evidence_sha256,
      }, controller.signal);
      if (!controller.signal.aborted) onRecorded();
    } catch {
      if (!controller.signal.aborted) {
        setError("The review could not be confirmed. Reopen the evidence or return to the queue to check its status.");
      }
    } finally {
      if (!controller.signal.aborted) {
        operation.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">{terms.program_title} · Version {terms.program_version}</NKText>
      <NKText>Eligibility · {terms.eligibility}</NKText>
      <NKText>Milestone · {terms.milestone_code}</NKText>
      <NKText>Matching window · {formatMilestoneTime(terms.milestone_opens_at)} to {formatMilestoneTime(terms.milestone_closes_at)}</NKText>
      <NKText>Match cap · {terms.match_cap_bps / 100}% of verified eligible expenses</NKText>
      <NKText>Maximum award · {formatGrowKes(terms.maximum_award_minor)}</NKText>
      <NKText>Claim reference · {selected.claim_id.slice(-8)}</NKText>
      <NKText>Submitted expenses · {formatGrowKes(selected.expense_minor)}</NKText>
      <PrivateFinanceEvidence label="matching expense evidence" onViewed={() => setViewed(true)}
        load={(signal) => services.growMatching.readCboClaimEvidence(item.program_id, selected.claim_id, signal)} />
      {viewed && !decision ? (
        <>
          <TextField label="Verified expense in KES" accessibilityLabel="Verified expense in KES"
            value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <Button variant="secondary" disabled={!canVerify} onPress={() => setDecision("verified")}>Review verified expense</Button>
          <Button variant="secondary" onPress={() => setDecision("declined")}>Review decline</Button>
        </>
      ) : null}
      {viewed && decision ? (
        <>
          <NKText>{decision === "verified" && eligible ? `Verify ${formatGrowKes(eligible)} of eligible expenses.` : "Decline this claim."}</NKText>
          <Button loading={busy} disabled={busy} onPress={() => void submit()}>Confirm CBO review</Button>
          <Button variant="secondary" disabled={busy} onPress={() => setDecision(undefined)}>Back to review</Button>
        </>
      ) : null}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
    </Surface>
  );
}
