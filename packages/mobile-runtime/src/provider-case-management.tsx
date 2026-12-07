import { ApiError } from "@undugu/api";
import type { CaseAction, CaseState, ProviderStatementCasePage, ProviderStatementCaseView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { SessionTOTPInput as TOTPInput } from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { FINDING_NAMES, formatStatementMinor, StatementFindings } from "./provider-statement-management";
import { useMobileSession } from "./session";

const CASE_STATUS: Record<CaseState, string> = { open: "Open", investigating: "Investigating", escalated: "Escalated" };
const FILTERS: { state: CaseState | undefined; label: string }[] = [
  { state: undefined, label: "All cases" },
  { state: "open", label: "Open cases" },
  { state: "investigating", label: "Investigating cases" },
  { state: "escalated", label: "Escalated cases" },
];
const ACTION_LABEL: Record<CaseAction, string> = {
  claim: "Claim case",
  release: "Return to queue",
  escalate: "Escalate case",
};
const GUIDANCE: Record<ProviderStatementCaseView["recommended_action"], string> = {
  trace_internal_intent: "Trace the internal payment intent for this receipt.",
  trace_provider_receipt: "Check the provider export for the linked receipt.",
  compare_source_amount: "Compare the source and internal amounts.",
  check_currency: "Check the source and internal currencies.",
  check_direction: "Check whether both sources identify a debit or a credit.",
  check_duplicate_reference: "Check the original entry using the duplicated receipt.",
  inspect_ledger_link: "Inspect the linked journal and its balanced entries.",
  inspect_provider_status: "Verify the provider result and trace the internal settlement.",
};

type ReviewedCaseAction = { item: ProviderStatementCaseView; action: CaseAction; key: string };

export function ProviderCaseManagement() {
  const session = useMobileSession();
  const selected = session.state.kind === "business" ? session.state.session : null;
  if (session.audience !== "admin" || !selected?.capabilities.includes("finance.provider_statement.manage")) return null;
  return <ProviderCaseQueue key={selected.session_id} />;
}

function ProviderCaseQueue() {
  const { services, proveBusinessTotp } = useMobileSession();
  const [filter, setFilter] = useState<CaseState>();
  const [page, setPage] = useState<ProviderStatementCasePage | null>(null);
  const [cursor, setCursor] = useState<string>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [sourceBatch, setSourceBatch] = useState<string | null>(null);
  const [review, setReview] = useState<ReviewedCaseAction | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadFailed(false);
    void services.finance.readProviderStatementCases(filter, cursor).then((next) => {
      if (current) setPage((previous) => cursor && previous
        ? { ...next, items: [...previous.items, ...next.items] } : next);
    }).catch(() => {
      if (current) setLoadFailed(true);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [cursor, filter, refresh, services]);

  function reload() {
    setCursor(undefined);
    setRefresh((count) => count + 1);
  }

  function closeReview() {
    if (busy) return;
    if (error) reload();
    setReview(null);
    setStale(false);
    setError(null);
    setCode("");
  }

  async function confirm() {
    if (!review || busy || stale || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let proved = false;
    try {
      await proveBusinessTotp(code);
      proved = true;
      await services.finance.updateProviderStatementCase(review.item.finding.finding_id, {
        action: review.action, expected_version: review.item.version,
      }, review.key);
      setReview(null);
      reload();
    } catch (failure) {
      if (!proved) {
        setError("Authenticator verification could not be completed.");
      } else if (failure instanceof ApiError && (failure.status === 409 || failure.status === 403)) {
        setStale(true);
        setError("The case or its scope changed. Refresh the queue to review its current state.");
      } else {
        setError("The result could not be confirmed. Retry this review to keep the same action key.");
      }
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  return (
    <Surface style={{ gap: 10 }}>
      <NKText variant="label">Provider exceptions</NKText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {FILTERS.map(({ state, label }) => (
          <Button key={label} variant={filter === state ? "primary" : "secondary"} onPress={() => {
            if (filter !== state) {
              setPage(null);
              setCursor(undefined);
              setFilter(state);
            }
          }}>{label}</Button>
        ))}
      </View>
      <Button variant="secondary" disabled={loading} onPress={reload}>Refresh cases</Button>
      {loading ? <NKText tone="muted">Loading cases…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="Provider exceptions could not be loaded." /> : null}
      {page?.items.length === 0 ? <StateCard state="empty" title="No matching cases" /> : null}
      {page?.items.map((item) => {
        const finding = item.finding;
        const owner = item.is_owned_by_you ? "Assigned to you" : item.owner_id ? "Assigned" : "Unassigned";
        const actions: CaseAction[] = item.state === "open" ? ["claim"]
          : item.state === "investigating" && item.is_owned_by_you ? ["release", "escalate"] : [];
        return (
          <Surface key={finding.finding_id} style={{ gap: 6 }}>
            <NKText variant="label">{FINDING_NAMES[finding.outcome]}</NKText>
            <NKText>{`${CASE_STATUS[item.state]} · ${owner}`}</NKText>
            <NKText variant="caption">{`${item.severity === "high" ? "High" : "Medium"} severity · Detected ${new Date(finding.evaluated_at).toLocaleString()}`}</NKText>
            {finding.receipt_suffix ? <NKText variant="caption">{`Receipt ending ${finding.receipt_suffix}`}</NKText> : null}
            {finding.source_line_number ? <NKText variant="caption">Statement line {finding.source_line_number}</NKText> : null}
            {finding.expected_minor && finding.expected_currency ? <NKText variant="caption">Expected · {formatStatementMinor(finding.expected_minor, finding.expected_currency)}</NKText> : null}
            {finding.observed_minor && finding.observed_currency ? <NKText variant="caption">Observed · {formatStatementMinor(finding.observed_minor, finding.observed_currency)}</NKText> : null}
            <NKText variant="caption">{GUIDANCE[item.recommended_action]}</NKText>
            <Button variant="secondary" onPress={() => setSourceBatch(item.batch_id)}>View source comparison</Button>
            {actions.map((action) => (
              <Button key={action} variant={action === "release" ? "secondary" : "primary"} disabled={loading || loadFailed} onPress={() => {
                setReview({ item, action, key: createMobileIdempotencyKey() });
                setError(null);
              }}>{ACTION_LABEL[action]}</Button>
            ))}
          </Surface>
        );
      })}
      {page?.next_before && !loadFailed ? <Button variant="secondary" disabled={loading} onPress={() => setCursor(page.next_before ?? undefined)}>Load earlier cases</Button> : null}
      {sourceBatch ? <StatementFindings key={sourceBatch} batchId={sourceBatch} close={() => setSourceBatch(null)} /> : null}
      {review ? (
        <BottomSheet visible title={ACTION_LABEL[review.action]} size="large" dismissible={!busy} onClose={closeReview}
          footer={<Button loading={busy} disabled={busy || stale || !/^\d{6}$/.test(code)} onPress={() => void confirm()}>Confirm case action</Button>}
        >
          <View style={{ gap: 12 }}>
            <NKText variant="label">{FINDING_NAMES[review.item.finding.outcome]}</NKText>
            {review.action === "escalate" ? <NKText>Flag this discrepancy for further review.</NKText> : null}
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeReview}>Refresh queue</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
