import type { WelfareSettlementQueuePage, WelfareSettlementReceipt, WelfareUseView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { CheckboxField } from "@uvse/nativekit/components/inputs";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { formatGrowKes } from "./grow-money";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";
import { SessionTOTPInput as TOTPInput } from "./session-activity";

type SettlementRow = WelfareSettlementQueuePage["items"][number];

export function WelfareBranchSettlement() {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "admin" || selected?.audience !== "admin" || selected.role !== "branch_admin" ||
      !selected.organization_id || !selected.capabilities.includes("finance.contribution.manage")) return null;
  return <BranchSettlementQueue key={`${selected.session_id}:${selected.organization_id}`} />;
}

function BranchSettlementQueue() {
  const { services, proveBusinessTotp } = useMobileSession();
  const [opened, setOpened] = useState(false);
  const [verified, setVerified] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [cursor, setCursor] = useState<string>();
  const [reload, setReload] = useState(0);
  const [queue, setQueue] = useState<WelfareSettlementQueuePage>();
  const [selected, setSelected] = useState<SettlementRow>();
  const [receipt, setReceipt] = useState<WelfareSettlementReceipt>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!verified) return;
    const controller = new AbortController();
    setQueue(undefined);
    setBusy(true);
    void services.welfareDiscovery.listBranchSettlementQueue(cursor, controller.signal).then((result) => {
      if (!controller.signal.aborted) setQueue(result);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setError("The settlement queue could not be loaded in your selected Branch. Verify again to retry.");
        setBusy(false);
        setVerified(false);
      }
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, [cursor, reload, services.welfareDiscovery, verified]);

  async function verifyListing() {
    if (busy || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) throw new Error("Authenticator verification failed");
      setVerified(true);
    } catch {
      setError("Authenticator verification could not be completed.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Approved welfare settlements</NKText>
      {!opened ? <Button variant="secondary" onPress={() => setOpened(true)}>Open welfare settlement queue</Button> : null}
      {opened && !verified ? (
        <>
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button loading={busy} disabled={busy || code.length !== 6} onPress={() => void verifyListing()}>
            Verify and load settlements
          </Button>
        </>
      ) : null}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
      {receipt ? (
        <>
          <InlineAlert tone="success" message={`Welfare payment posted · ${formatGrowKes(receipt.amount_minor)}`} />
          <NKText variant="caption" selectable>Journal reference · {receipt.journal_batch_id}</NKText>
        </>
      ) : null}
      {verified && busy ? <StateCard state="loading" title="Loading approved welfare cases" /> : null}
      {verified && !busy && !selected && queue?.items.length === 0 ?
        <StateCard state="empty" title="No cases are ready for your settlement" /> : null}
      {selected ? (
        <WelfareSettlementConfirmation key={selected.case_sha256} caseRow={selected}
          onClose={() => setSelected(undefined)}
          onPosted={(result) => {
            setReceipt(result);
            setSelected(undefined);
            setCursor(undefined);
            setReload((value) => value + 1);
          }} />
      ) : verified ? queue?.items.map((item) => (
        <Surface key={item.case_id} style={{ gap: 5 }}>
          <NKText>{item.kind === "payout" ? "Welfare payout" : "Residual beneficiary payout"}</NKText>
          <NKText>{formatGrowKes(item.amount_minor)} · Case {item.case_id.slice(-8)}</NKText>
          <Button variant="secondary" onPress={() => setSelected(item)}>Review approved settlement</Button>
        </Surface>
      )) : null}
      {!selected && verified && queue?.has_more && queue.next_before_case_id ?
        <Button variant="secondary" onPress={() => setCursor(queue.next_before_case_id ?? undefined)}>Next settlement page</Button> : null}
    </Surface>
  );
}

function WelfareSettlementConfirmation({
  caseRow, onClose, onPosted,
}: {
  caseRow: SettlementRow;
  onClose: () => void;
  onPosted: (receipt: WelfareSettlementReceipt) => void;
}) {
  const { services } = useMobileSession();
  const [details, setDetails] = useState<WelfareUseView>();
  const [loading, setLoading] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string>();
  const [posting, setPosting] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const attempt = useRef<AbortController | null>(null);
  const [requestKey] = useState(createMobileIdempotencyKey);

  useEffect(() => {
    let current = true;
    void services.welfareDiscovery.readAdminUseCase(caseRow.group_id, caseRow.proposal_id, caseRow.case_id).then((detail) => {
      if (!current) return;
      if (detail.case_sha256 !== caseRow.case_sha256 || detail.amount_minor !== caseRow.amount_minor ||
          detail.kind !== caseRow.kind || detail.state !== "approved" ||
          detail.cbo_decision !== "approved" || detail.branch_decision !== "approved") {
        throw new Error("Welfare settlement case changed");
      }
      setDetails(detail);
    }).catch(() => {
      if (current) setError("The current approvals could not be confirmed. Return to the settlement queue.");
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => {
      current = false;
      attempt.current?.abort();
    };
  }, [caseRow, services.welfareDiscovery]);

  async function settle() {
    if (!confirmed || !details || attempt.current) return;
    const controller = new AbortController();
    attempt.current = controller;
    setPosting(true);
    setError(undefined);
    try {
      const result = await services.welfareDiscovery.settleBranchCase(caseRow.group_id, details, requestKey, controller.signal);
      if (!controller.signal.aborted) onPosted(result);
    } catch {
      if (!controller.signal.aborted) {
        setUncertain(true);
        setError("Payment could not be confirmed. Retry this settlement to recover the original outcome.");
      }
    } finally {
      if (!controller.signal.aborted) { attempt.current = null; setPosting(false); }
    }
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Confirm welfare settlement</NKText>
      {loading ? <StateCard state="loading" title="Checking the exact payout approvals" /> : null}
      {details ? (
        <>
          <NKText>{formatGrowKes(details.amount_minor)} to verified beneficiary · {details.beneficiary_id.slice(-8)}</NKText>
          <CheckboxField checked={confirmed} onChange={setConfirmed} disabled={posting || uncertain}
            label="Release this exact payment to the verified beneficiary" />
          <Button loading={posting} disabled={posting || !confirmed} onPress={() => void settle()}>
            {uncertain ? "Retry this settlement" : "Confirm payment"}
          </Button>
        </>
      ) : null}
      <Button variant="secondary" disabled={posting} onPress={onClose}>Back to settlement queue</Button>
      {error ? <InlineAlert tone="danger" message={error} /> : null}
    </Surface>
  );
}
