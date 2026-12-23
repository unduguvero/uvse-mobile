import { ApiError, type MatchingSponsorFundingPage } from "@undugu/api";
import type { MatchingBudgetView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { CheckboxField } from "@uvse/nativekit/components/inputs";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";
import { SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

type Intent = MatchingSponsorFundingPage["items"][number];
type Review = { kind: "ceiling"; amount: string } | { kind: "funding"; amount: string; key: string } |
  { kind: "decision"; intent: Intent; decision: "approved" | "declined" };

export function GrowMatchingSponsorBudget({
  programId, versionId, onChanged,
}: {
  programId: string;
  versionId: string;
  onChanged: () => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const api = services.matchingSponsor;
  const [budget, setBudget] = useState<MatchingBudgetView | null>();
  const [fundingPage, setFundingPage] = useState<MatchingSponsorFundingPage>();
  const [cursor, setCursor] = useState<string>();
  const [refresh, setRefresh] = useState(0);
  const [draft, setDraft] = useState<"ceiling" | "funding">();
  const [amount, setAmount] = useState("");
  const [review, setReview] = useState<Review>();
  const [code, setCode] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [submitted, setSubmitted] = useState(false);
  const action = useRef<AbortController | null>(null);
  const amountMinor = parseGrowKesMinor(amount);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFundingPage(undefined);
    void api.readBudget(programId, versionId, controller.signal).then(async (value) => {
      if (controller.signal.aborted) return;
      setBudget(value);
      const page = await api.listFunding(programId, versionId, cursor, controller.signal);
      if (!controller.signal.aborted) setFundingPage(page);
    }).catch((failure: unknown) => {
      if (controller.signal.aborted) return;
      if (failure instanceof ApiError && failure.status === 404 && failure.code === "grow_matching_budget_not_found") {
        setBudget(null);
      } else {
        setError("The exact sponsor budget or funding history could not be loaded in this assignment.");
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [api, cursor, programId, refresh, versionId]);
  useEffect(() => () => action.current?.abort(), []);

  function begin(next: Review) {
    setReview(next);
    setCode("");
    setConfirmed(false);
    setError(undefined);
    setMessage(undefined);
    setSubmitted(false);
  }

  async function apply() {
    if (!review || !confirmed || !/^\d{6}$/.test(code) || action.current) return;
    const controller = new AbortController();
    action.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) {
        if (!controller.signal.aborted) setError("Authenticator verification could not be completed.");
        return;
      }
      if (controller.signal.aborted) return;
      setSubmitted(true);
      if (review.kind === "ceiling") {
        const opened = await api.openBudget(programId, versionId, Number(review.amount), controller.signal);
        if (controller.signal.aborted) return;
        setBudget(opened);
        setMessage("Matching budget configured.");
      } else if (review.kind === "funding") {
        if (!budget) throw new Error("Matching budget unavailable");
        const result = await api.requestFunding(programId, versionId, {
          terms_sha256: budget.terms_sha256, amount_minor: Number(review.amount),
        }, review.key, controller.signal);
        if (controller.signal.aborted) return;
        setMessage(`Funding request · ${result.state}`);
      } else {
        const result = await api.decideFunding(programId, versionId, review.intent.intent_id, {
          request_sha256: review.intent.request_sha256, decision: review.decision,
        }, controller.signal);
        if (controller.signal.aborted) return;
        setMessage(`Funding request · ${result.state}`);
      }
      setReview(undefined);
      setDraft(undefined);
      setAmount("");
      setCursor(undefined);
      setRefresh((value) => value + 1);
      onChanged();
    } catch {
      if (!controller.signal.aborted) {
        setError("The sponsor action could not be confirmed. Retry the same action to recover its outcome.");
      }
    } finally {
      if (!controller.signal.aborted) {
        action.current = null;
        setBusy(false);
        setCode("");
      }
    }
  }

  const labels = review?.kind === "decision"
    ? { summary: `${review.decision === "approved" ? "Approve" : "Decline"} ${formatGrowKes(review.intent.amount_minor)} from the sponsoring organization’s general wallet.`,
      action: "Confirm funding decision" }
    : review?.kind === "funding"
      ? { summary: `Request ${formatGrowKes(review.amount)} from the sponsoring organization’s general wallet for independent approval.`,
        action: "Confirm funding request" }
      : review ? { summary: `Set a matching budget ceiling of ${formatGrowKes(review.amount)} for this published version.`,
        action: "Confirm budget ceiling" } : undefined;
  const capacity = budget
    ? BigInt(budget.ceiling_minor) - BigInt(budget.funded_minor) - BigInt(budget.reserved_funding_minor) : 0n;
  const validAmount = amountMinor !== null && (draft !== "funding" || BigInt(amountMinor) <= capacity);

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Sponsor matching budget</NKText>
      {loading ? <StateCard state="loading" title="Loading sponsor budget" /> : null}
      {budget ? (
        <>
          <NKText>Budget ceiling · {formatGrowKes(budget.ceiling_minor)}</NKText>
          <NKText>Funded · {formatGrowKes(budget.funded_minor)}</NKText>
          <NKText>Funding awaiting independent review · {formatGrowKes(budget.reserved_funding_minor)}</NKText>
        </>
      ) : null}
      {!loading && !draft && !review && (budget === null || capacity > 0n) ? (
        <Button variant="secondary" onPress={() => { setDraft(budget ? "funding" : "ceiling"); setMessage(undefined); }}>
          {budget ? "Request funding from the sponsor wallet" : "Configure matching budget"}
        </Button>
      ) : null}
      {draft && !review ? (
        <>
          <TextField label={draft === "ceiling" ? "Budget ceiling in KES" : "Funding amount in KES"}
            accessibilityLabel={draft === "ceiling" ? "Budget ceiling in KES" : "Funding amount in KES"}
            value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <Button variant="secondary" disabled={!validAmount} onPress={() => {
            if (!validAmount || !amountMinor) return;
            begin(draft === "ceiling" ? { kind: "ceiling", amount: amountMinor }
              : { kind: "funding", amount: amountMinor, key: createMobileIdempotencyKey() });
          }}>Review budget action</Button>
          <Button variant="secondary" onPress={() => { setDraft(undefined); setAmount(""); }}>Cancel</Button>
        </>
      ) : null}
      {!review && !draft ? fundingPage?.items.map((item) => (
        <Surface key={item.intent_id} style={{ gap: 5 }}>
          <NKText>{formatGrowKes(item.amount_minor)} · {item.state}</NKText>
          <NKText>{item.approvals_recorded} of {item.approvals_required} funding approvals</NKText>
          {item.state === "pending" && item.can_decide ? (
            <>
              <Button variant="secondary" onPress={() => begin({ kind: "decision", intent: item, decision: "approved" })}>Review funding approval</Button>
              <Button variant="secondary" onPress={() => begin({ kind: "decision", intent: item, decision: "declined" })}>Review funding decline</Button>
            </>
          ) : null}
        </Surface>
      )) : null}
      {!review && !draft && fundingPage?.next_after ? (
        <Button variant="secondary" onPress={() => setCursor(fundingPage.next_after ?? undefined)}>Next funding page</Button>
      ) : null}
      {labels ? (
        <>
          <NKText>{labels.summary}</NKText>
          <CheckboxField checked={confirmed} disabled={busy} onChange={setConfirmed} label="Confirm these exact terms" />
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button loading={busy} disabled={busy || !confirmed || code.length !== 6} onPress={() => void apply()}>
            {submitted ? "Retry this action" : labels.action}
          </Button>
          <Button variant="secondary" disabled={busy || submitted} onPress={() => setReview(undefined)}>Back</Button>
        </>
      ) : null}
      {message ? <InlineAlert tone="success" message={message} /> : null}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
    </Surface>
  );
}
