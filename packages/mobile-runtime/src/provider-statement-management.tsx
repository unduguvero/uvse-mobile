import { ApiError } from "@undugu/api";
import type {
  ProviderStatementBatchPage,
  ProviderStatementBatchView,
  ProviderStatementFindingsPage,
  ProviderStatementImport,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { SessionTOTPInput as TOTPInput } from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { pickProviderStatementFile } from "./provider-statement-file";
import { ProviderPayoutCosts } from "./provider-payout-costs";
import { ProviderCorrections } from "./provider-corrections";
import { useMobileSession } from "./session";

const JOB_STATE: Record<ProviderStatementBatchView["job_status"], string> = {
  pending: "Queued",
  leased: "Comparing records",
  completed: "Comparison complete",
  dead_letter: "Comparison needs operator attention",
  unavailable: "Worker status unavailable",
};
export const FINDING_NAMES = {
  ledger_mismatch: "Journal mismatch",
  unexpected_provider_success: "Provider success without internal settlement",
  missing_internal_intent: "Missing internal payment",
  duplicate_statement_reference: "Duplicate provider receipt",
  amount_mismatch: "Amount mismatch",
  currency_mismatch: "Currency mismatch",
  direction_mismatch: "Debit or credit mismatch",
  missing_external_statement_record: "Missing statement entry",
} as const;

function providerName(key: ProviderStatementBatchView["provider_key"]) {
  return key === "mpesa_daraja_stk" ? "M-Pesa deposits" : "M-Pesa payouts and reversals";
}

function lineCountLabel(count: number) {
  return count === 1 ? "1 line" : `${count} lines`;
}

function windowLabel(start: string, end: string) {
  return `${new Date(start).toLocaleString()} → ${new Date(end).toLocaleString()}`;
}

export function formatStatementMinor(amount: string, currency: string) {
  if (currency !== "KES") return `${currency} ${amount} minor units`;
  const minor = BigInt(amount);
  return `${currency} ${minor / 100n}.${String(minor % 100n).padStart(2, "0")}`;
}

export function ProviderStatementManagement() {
  const session = useMobileSession();
  const selected = session.state.kind === "business" ? session.state.session : null;
  if (session.audience !== "admin" || !selected?.capabilities.includes("finance.provider_statement.manage")) return null;
  return <StatementPanel key={selected.session_id}
    correctionReviewerId={selected.role === "platform_admin" ? selected.user_id : undefined} />;
}

function StatementPanel({ correctionReviewerId }: { correctionReviewerId?: string }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [history, setHistory] = useState<ProviderStatementBatchPage | null>(null);
  const [cursor, setCursor] = useState<string | undefined>();
  const [reload, setReload] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [choosing, setChoosing] = useState(false);
  const [draft, setDraft] = useState<{ statement: ProviderStatementImport; key: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [costBatch, setCostBatch] = useState<string>();

  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadFailed(false);
    void services.finance.readProviderStatementBatches(cursor).then((page) => {
      if (current) setHistory((previous) => cursor && previous
        ? { ...page, items: [...previous.items, ...page.items] } : page);
    }).catch(() => {
      if (current) setLoadFailed(true);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [cursor, reload, services]);

  async function choose() {
    setChoosing(true);
    setError(null);
    setNotice(null);
    try {
      const statement = await pickProviderStatementFile();
      if (statement) setDraft({ statement, key: createMobileIdempotencyKey() });
    } catch {
      setError("Choose a normalized JSON statement up to 64 KiB with a closed window and up to 128 lines.");
    } finally {
      setChoosing(false);
    }
  }

  async function submit() {
    if (!draft || busy || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let sent = false;
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) {
        setError("Authenticator verification could not be completed.");
        return;
      }
      sent = true;
      const receipt = await services.finance.importProviderStatement(draft.statement, draft.key);
      setNotice("Statement accepted. Open its comparison to check progress.");
      setDraft(null);
      setCursor(undefined);
      setReload((value) => value + 1);
      setSelected(receipt.batch_id);
    } catch (failure) {
      if (!sent) setError("Authenticator verification could not be completed.");
      else if (failure instanceof ApiError && failure.status === 409)
        setError("This statement reference is already used for different data. Review the earlier import before trying again.");
      else if (failure instanceof ApiError && failure.status === 422)
        setError("Check the provider, window and lines in the normalized statement.");
      else
        setError("The import could not be confirmed. Retry this statement to keep the same import key.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">Provider statement reconciliation</NKText>
      {correctionReviewerId ? <ProviderCorrections userId={correctionReviewerId} /> : null}
      <Button onPress={() => void choose()} loading={choosing} disabled={choosing || busy}>
        Import normalized JSON
      </Button>
      <NKText variant="caption" tone="muted">Use a sandbox export covering a closed statement window.</NKText>
      <Button variant="secondary" disabled={loading} onPress={() => {
        if (!loadFailed) setCursor(undefined);
        setReload((value) => value + 1);
      }}>{loadFailed ? "Retry statement history" : "Refresh statements"}</Button>
      {loading ? <NKText tone="muted">Loading statement history…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="Statement history could not be loaded." /> : null}
      {history && history.items.length === 0 ? (
        <StateCard state="empty" title="No imported statements" message="Import a normalized sandbox statement to start reconciliation." />
      ) : null}
      {costBatch ? <ProviderPayoutCosts key={costBatch} batchId={costBatch} close={() => setCostBatch(undefined)} /> : null}
      {!costBatch ? history?.items.map((batch) => (
        <View key={batch.batch_id} style={{ gap: 4 }}>
          <NKText variant="label">{batch.statement_reference}</NKText>
          <NKText variant="caption">{providerName(batch.provider_key)} · {lineCountLabel(batch.line_count)}</NKText>
          <NKText variant="caption" tone="muted">{JOB_STATE[batch.job_status]}</NKText>
          <Button variant="secondary" onPress={() => setSelected(batch.batch_id)}>
            View comparison
          </Button>
          {batch.provider_key === "mpesa_daraja_b2c" ? (
            <Button variant="secondary" onPress={() => setCostBatch(batch.batch_id)}>Review payout costs</Button>
          ) : null}
        </View>
      )) : null}
      {!costBatch && history?.next_before && !loadFailed ? (
        <Button variant="secondary" disabled={loading} onPress={() => setCursor(history.next_before ?? undefined)}>
          Load earlier statements
        </Button>
      ) : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {error && !draft ? <InlineAlert tone="danger" message={error} /> : null}
      {draft ? (
        <BottomSheet
          visible
          title="Review statement import"
          size="large"
          dismissible={!busy}
          onClose={() => {
            if (busy) return;
            setDraft(null);
            setCode("");
            setError(null);
          }}
          footer={(
            <Button loading={busy} disabled={busy || !/^\d{6}$/.test(code)} onPress={() => void submit()}>
              Import statement
            </Button>
          )}
        >
          <View style={{ gap: 10 }}>
            <NKText variant="label">{draft.statement.statement_reference}</NKText>
            <NKText>{providerName(draft.statement.provider_key)} · {lineCountLabel(draft.statement.records.length)}</NKText>
            {draft.statement.records.some((record) => record.provider_charge) ? (
              <NKText>Provider charges require a separate independent expense review.</NKText>
            ) : null}
            <NKText>{windowLabel(draft.statement.window_start, draft.statement.window_end)}</NKText>
            <NKText tone="muted">This comparison only records findings for review.</NKText>
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
          </View>
        </BottomSheet>
      ) : null}
      {selected ? <StatementFindings key={selected} batchId={selected} close={() => setSelected(null)} /> : null}
    </Surface>
  );
}

export function StatementFindings({ batchId, close }: { batchId: string; close: () => void }) {
  const { services } = useMobileSession();
  const [findings, setFindings] = useState<ProviderStatementFindingsPage | null>(null);
  const [cursor, setCursor] = useState<string | undefined>();
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setFailed(false);
    void services.finance.readProviderStatementFindings(batchId, cursor).then((page) => {
      if (current) setFindings((previous) => cursor && previous
        ? { ...page, items: [...previous.items, ...page.items] } : page);
    }).catch(() => {
      if (current) setFailed(true);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [batchId, cursor, reload, services]);

  return (
    <BottomSheet
      visible
      title="Statement comparison"
      size="large"
      onClose={close}
      footer={<Button variant="secondary" onPress={close}>Close comparison</Button>}
    >
      <View style={{ gap: 12 }}>
        {findings ? (
          <>
            <NKText variant="label">{findings.batch.statement_reference}</NKText>
            <NKText>{JOB_STATE[findings.batch.job_status]}</NKText>
            {findings.run_id !== null && findings.items.length === 0 ? (
              <NKText>No discrepancies found in this comparison.</NKText>
            ) : null}
            {findings.items.map((item) => (
              <Surface key={item.finding_id} style={{ gap: 5 }}>
                <NKText variant="label">{FINDING_NAMES[item.outcome]}</NKText>
                {item.source_line_number ? (
                  <NKText variant="caption">Line {item.source_line_number}{item.receipt_suffix ? ` · Receipt ending in ${item.receipt_suffix}` : ""}</NKText>
                ) : null}
                {item.expected_minor && item.expected_currency ? (
                  <NKText variant="caption">Expected · {formatStatementMinor(item.expected_minor, item.expected_currency)} · {item.expected_direction}</NKText>
                ) : null}
                {item.observed_minor && item.observed_currency ? (
                  <NKText variant="caption">Observed · {formatStatementMinor(item.observed_minor, item.observed_currency)} · {item.observed_direction}</NKText>
                ) : null}
              </Surface>
            ))}
          </>
        ) : null}
        {loading ? <NKText tone="muted">Loading comparison…</NKText> : null}
        {failed ? <InlineAlert tone="danger" message="The comparison could not be loaded." /> : null}
        {findings?.next_before && !failed ? (
          <Button variant="secondary" disabled={loading} onPress={() => setCursor(findings.next_before ?? undefined)}>
            Load more findings
          </Button>
        ) : null}
        <Button variant="secondary" disabled={loading} onPress={() => {
          if (!failed) setCursor(undefined);
          setReload((value) => value + 1);
        }}>{failed ? "Retry comparison" : "Refresh comparison"}</Button>
      </View>
    </BottomSheet>
  );
}
