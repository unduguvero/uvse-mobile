import type {
  ExitBlocker,
  ExitReceipt,
  DisputeReason,
  FinanceExitInventoryView,
  FinanceRequestAllocationView,
  FinanceRequestView,
  OwnerExitStatus,
  TransferDisputeReviewView,
  TransferDisputeView,
  TransferView,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { SessionTOTPInput as TOTPInput } from "./session-activity";
import { useMobileSession } from "./session";

type TransferCancellation = { item: TransferView };
type ExitWithdrawal = { item: ExitReceipt; status: OwnerExitStatus; key: string };
type TransferLeg = {
  destination_wallet_id: string;
  account_number: string;
  amount_minor: string;
};
type DisputeIntake = {
  request: FinanceRequestView;
  leg: TransferLeg;
  reason: DisputeReason;
};

const TRANSFER_STATE: Record<TransferView["state"], string> = {
  pending: "Awaiting Branch and CBO review",
  approved: "Transfer completed",
  rejected: "Transfer declined",
  cancelled: "Cancelled",
};

const DISPUTE_REASONS: { value: DisputeReason; label: string }[] = [
  { value: "incorrect_recipient", label: "Wrong recipient" },
  { value: "incorrect_amount", label: "Incorrect amount" },
  { value: "duplicate_transfer", label: "Duplicate transfer" },
  { value: "other", label: "Other problem" },
];

const EXIT_BLOCKERS: Record<ExitBlocker, string> = {
  personal_wallet_balance: "Personal wallet balance",
  wallet_holds: "Active wallet holds",
  personal_savings_balance: "Personal savings balance",
  retained_share_capital: "Retained share capital",
  unmatured_fixed_deposits: "Unmatured fixed deposits",
  personal_goal_settlement: "Personal goal settlement",
  pending_wallet_requests: "Pending wallet requests",
  pending_provider_operations: "Pending provider operations",
  pending_financial_disputes: "Pending financial disputes",
  collective_commitments: "Collective commitments",
  pending_member_benefits: "Pending member benefits",
  unresolved_penalties: "Unresolved penalties",
  outstanding_repayment_or_guarantee: "Outstanding repayment or guarantee",
  open_capital_request: "Open share capital request",
  other_memberships_or_roles: "Other memberships or roles",
  reconciliation_required: "Financial reconciliation required",
};

function shortId(value: string) {
  return `${value.slice(0, 8)}…${value.slice(-4)}`;
}

function caseDate(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString() : "Date unavailable";
}

function moneyMinor(value: string) {
  if (!/^-?\d+$/.test(value)) return "Amount unavailable";
  const minor = BigInt(value);
  const negative = minor < 0n;
  const absolute = negative ? -minor : minor;
  const major = absolute / 100n;
  const fraction = String(absolute % 100n).padStart(2, "0");
  return `KES ${negative ? "-" : ""}${major.toLocaleString("en-KE")}.${fraction}`;
}

function friendlyState(value: string) {
  return value.replaceAll("_", " ").replace(/^./, (letter) => letter.toLocaleUpperCase());
}

function isCurrentRevisionConflict(failure: unknown) {
  if (!(failure instanceof Error) || !("status" in failure)) return false;
  return typeof failure.status === "number" && [403, 404, 409].includes(failure.status);
}

/** Client-owned case receipts, owner preflight inventory, and posted-transfer dispute intake. */
export function ReleaseClientCases() {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "client" || selected?.role !== "member" || !selected.membership_id) return null;
  return <ClientCaseAccess key={`${selected.session_id}:${selected.membership_id}`} />;
}

function ClientCaseAccess() {
  const [open, setOpen] = useState(false);
  if (open) return <ClientCaseWorkspace />;
  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Your cases</NKText>
      <Button variant="secondary" onPress={() => setOpen(true)}>View your cases</Button>
    </Surface>
  );
}

function ClientCaseWorkspace() {
  return (
    <Surface style={{ gap: 14 }}>
      <NKText variant="label">Your cases</NKText>
      <MembershipTransferHistory />
      <ClientExitPreflight />
      <TransferDisputeIntake />
    </Surface>
  );
}

function MembershipTransferHistory() {
  const { services, proveBusinessTotp } = useMobileSession();
  const [items, setItems] = useState<TransferView[] | null>(null);
  const [cursor, setCursor] = useState<string>();
  const [nextAfter, setNextAfter] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [cancel, setCancel] = useState<TransferCancellation | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    void services.releaseClientCases.listMembershipTransfers(cursor).then((page) => {
      if (!active) return;
      setItems((current) => cursor && current ? [...current, ...page.items] : page.items);
      setNextAfter(page.next_after);
    }).catch(() => {
      if (active) setLoadFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [cursor, refresh, services]);

  function reload() {
    setItems(null);
    setCursor(undefined);
    setNextAfter(null);
    setRefresh((value) => value + 1);
  }

  async function confirmCancel() {
    if (!cancel || busy || stale || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let proved = false;
    try {
      await proveBusinessTotp(code);
      proved = true;
      const result = await services.releaseClientCases.cancelMembershipTransfer(cancel.item.transfer_id, {
        terms_sha256: cancel.item.terms_sha256,
      });
      setNotice(result.state === "cancelled" ? "Membership transfer request cancelled." : "Your cancellation was recorded.");
      setCancel(null);
      reload();
    } catch (failure) {
      if (!proved) setError("Authenticator verification could not be completed.");
      else if (isCurrentRevisionConflict(failure)) {
        setStale(true);
        setError("This transfer or its terms changed. Refresh the queue before continuing.");
      } else setError("The cancellation could not be confirmed. Refresh the queue to check its current state.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  function closeCancel() {
    if (busy) return;
    setCancel(null);
    setError(null);
    setCode("");
    if (stale) reload();
    setStale(false);
  }

  return (
    <View style={{ gap: 10 }}>
      <NKText variant="label">Membership transfers</NKText>
      <NKText variant="caption">New transfer destinations and your current membership revision are not available to this Client contract, so you cannot submit a new move here yet.</NKText>
      <Button variant="secondary" disabled={loading} onPress={reload}>Refresh transfer requests</Button>
      {loading ? <NKText tone="muted">Loading transfer requests…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="Your membership transfer history could not be loaded." /> : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {error && !cancel ? <InlineAlert tone="danger" message={error} /> : null}
      {items?.length === 0 ? <StateCard state="empty" title="No membership transfers" /> : null}
      {items?.map((item) => (
        <Surface key={item.transfer_id} style={{ gap: 5 }}>
          <NKText variant="label">Move {shortId(item.transfer_id)}</NKText>
          <NKText>{TRANSFER_STATE[item.state]}</NKText>
          <NKText variant="caption">{`Source CBO ${shortId(item.source_cbo_id)} → Destination CBO ${shortId(item.destination_cbo_id)}`}</NKText>
          <NKText variant="caption">{`Branch review ${item.approved_sides.includes("source") ? "complete" : "pending"} · Destination review ${item.approved_sides.includes("destination") ? "complete" : "pending"}`}</NKText>
          <NKText variant="caption">{`Requested ${caseDate(item.requested_at)}`}</NKText>
          {item.state === "pending" ? <Button variant="secondary" disabled={loading || busy}
            onPress={() => { setCancel({ item }); setCode(""); setError(null); }}>
            Cancel pending request
          </Button> : null}
        </Surface>
      ))}
      {nextAfter && !loadFailed ? <Button variant="secondary" disabled={loading} onPress={() => setCursor(nextAfter)}>Load more transfer requests</Button> : null}
      {cancel ? (
        <BottomSheet visible title="Cancel transfer request" size="large" dismissible={!busy} onClose={closeCancel}
          footer={<Button loading={busy} disabled={busy || stale || !/^\d{6}$/.test(code)} onPress={() => void confirmCancel()}>
            Confirm cancellation
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">{`Move ${shortId(cancel.item.transfer_id)}`}</NKText>
            <NKText>Cancel this pending request before the source and destination Admin reviews complete.</NKText>
            <NKText variant="caption">{`Exact terms fingerprint · ${cancel.item.terms_sha256.slice(0, 12)}…${cancel.item.terms_sha256.slice(-8)}`}</NKText>
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeCancel}>Refresh transfer history</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
}

function ClientExitPreflight() {
  const { services, proveBusinessTotp } = useMobileSession();
  const [inventory, setInventory] = useState<FinanceExitInventoryView | null>(null);
  const [cases, setCases] = useState<ExitReceipt[] | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selected, setSelected] = useState<OwnerExitStatus | null>(null);
  const [withdraw, setWithdraw] = useState<ExitWithdrawal | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    void Promise.all([
      services.releaseClientCases.readExitInventory(),
      services.releaseClientCases.listOwnExitCases(),
    ]).then(([nextInventory, page]) => {
      if (!active) return;
      setInventory(nextInventory);
      setCases(page.items);
    }).catch(() => {
      if (active) setLoadFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [refresh, services]);

  function reload() {
    setSelected(null);
    setCases(null);
    setInventory(null);
    setRefresh((value) => value + 1);
  }

  async function openCase(item: ExitReceipt) {
    setError(null);
    try {
      const status = await services.releaseClientCases.readOwnExitCase(item.case_id);
      if (status.case_id !== item.case_id || status.membership_id !== item.membership_id) {
        setError("The exit case could not be matched to your request.");
        reload();
        return;
      }
      setSelected(status);
    } catch {
      setError("Your current exit status could not be loaded. Refresh and retry.");
    }
  }

  async function beginWithdraw() {
    if (!selected || selected.next_review_number === null || selected.current_status === "withdrawn") return;
    try {
      const current = await services.releaseClientCases.readOwnExitCase(selected.case_id);
      if (current.next_review_number === null || current.current_status === "withdrawn") {
        setError("This exit request can no longer be withdrawn. Refresh its current status.");
        setSelected(current);
        return;
      }
      setWithdraw({
        item: { case_id: current.case_id, membership_id: current.membership_id, branch_id: current.branch_id, requested_at: current.requested_at },
        status: current,
        key: createMobileIdempotencyKey(),
      });
      setCode("");
      setError(null);
    } catch {
      setError("The current exit request could not be refreshed.");
    }
  }

  async function confirmWithdraw() {
    if (!withdraw || busy || stale || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let proved = false;
    try {
      await proveBusinessTotp(code);
      proved = true;
      await services.releaseClientCases.withdrawMemberExit(withdraw.item.case_id, {
        expected_review_number: withdraw.status.next_review_number!,
      }, withdraw.key);
      setNotice("Your exit request was withdrawn. This does not settle or pay out funds.");
      setWithdraw(null);
      setSelected(null);
      reload();
    } catch (failure) {
      if (!proved) setError("Authenticator verification could not be completed.");
      else if (isCurrentRevisionConflict(failure)) {
        setStale(true);
        setError("The request or its current review revision changed. Refresh before continuing.");
      } else setError("The withdrawal could not be confirmed. Refresh your exit history to check its current state.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  function closeWithdraw() {
    if (busy) return;
    setWithdraw(null);
    setError(null);
    setCode("");
    if (stale) reload();
    setStale(false);
  }

  return (
    <View style={{ gap: 10 }}>
      <NKText variant="label">Voluntary exit preflight</NKText>
      <NKText variant="caption">This inventory supports review; it is not a complete settlement decision. Review every source and any uncovered or truncated evidence before continuing.</NKText>
      <Button variant="secondary" disabled={loading} onPress={reload}>Refresh exit inventory</Button>
      {loading ? <NKText tone="muted">Loading your exit inventory…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="Your current exit inventory and request history could not be loaded." /> : null}
      {inventory ? <ExitInventorySummary inventory={inventory} /> : null}
      <NKText variant="label">Your exit requests</NKText>
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {error && !withdraw ? <InlineAlert tone="danger" message={error} /> : null}
      {cases?.length === 0 ? <StateCard state="empty" title="No voluntary exit requests" /> : null}
      {cases?.map((item) => (
        <Surface key={item.case_id} style={{ gap: 5 }}>
          <NKText variant="label">Exit request {shortId(item.case_id)}</NKText>
          <NKText variant="caption">{`Requested ${caseDate(item.requested_at)}`}</NKText>
          <Button variant="secondary" disabled={loading || busy} onPress={() => void openCase(item)}>Read current exit preflight</Button>
        </Surface>
      ))}
      <InlineAlert tone="info" message="A new exit request needs a fresh membership revision from FastAPI. This Client contract does not expose it, so only current inventory and existing request status are available here." />
      {selected ? <ExitCaseDetails status={selected} onWithdraw={() => void beginWithdraw()} disabled={busy} /> : null}
      {withdraw ? (
        <BottomSheet visible title="Withdraw voluntary exit" size="large" dismissible={!busy} onClose={closeWithdraw}
          footer={<Button loading={busy} disabled={busy || stale || !/^\d{6}$/.test(code)} onPress={() => void confirmWithdraw()}>
            Confirm withdrawal
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">{`Exit request ${shortId(withdraw.item.case_id)}`}</NKText>
            <NKText>Withdraw this exit request. It does not return, move, or settle money.</NKText>
            <NKText variant="caption">{`Review revision ${withdraw.status.next_review_number}`}</NKText>
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeWithdraw}>Refresh exit history</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
}

function ExitInventorySummary({ inventory }: { inventory: FinanceExitInventoryView }) {
  const wallet = inventory.personal_wallet;
  return (
    <Surface style={{ gap: 6 }}>
      <NKText variant="label">Inventory snapshot</NKText>
      {wallet ? <NKText variant="caption">
        {`Personal wallet · ${moneyMinor(wallet.available_minor)} available · ${moneyMinor(wallet.held_minor)} held`}
      </NKText> : <NKText variant="caption">Personal wallet · not opened</NKText>}
      <NKText variant="caption">{`Personal savings · ${inventory.personal_savings.state} · ${moneyMinor(inventory.personal_savings.principal_minor)}`}</NKText>
      <NKText variant="caption">{`Active wallet holds · ${inventory.active_wallet_holds.length} · Fixed deposits · ${inventory.fixed_deposits.length}`}</NKText>
      <NKText variant="caption">{`Share capital history · ${inventory.share_capital_history.length} · Group penalties · ${inventory.group_penalties.length}`}</NKText>
      <NKText variant="caption">{`Member contribution assignments · ${inventory.member_contribution_assignments.length} · MGR cycles · ${inventory.merry_go_round_cycles.length}`}</NKText>
      <NKText variant="caption">{inventory.coverage.notice ?? "Review each source separately; this inventory does not establish settlement."}</NKText>
      {inventory.coverage.not_assessed_sources.length ? <InlineAlert tone="warning"
        message={`Not assessed: ${inventory.coverage.not_assessed_sources.join(", ")}`} /> : null}
      {inventory.coverage.truncated_sources.length ? <InlineAlert tone="warning"
        message={`Some inventory rows were truncated: ${inventory.coverage.truncated_sources.join(", ")}`} /> : null}
    </Surface>
  );
}

function ExitCaseDetails({ status, onWithdraw, disabled }: { status: OwnerExitStatus; onWithdraw(): void; disabled: boolean }) {
  const blockers = status.current_blockers;
  return (
    <Surface style={{ gap: 6 }}>
      <NKText variant="label">{`Current status · ${friendlyState(status.current_status)}`}</NKText>
      <NKText variant="caption">{status.current_status === "no_known_blockers"
        ? "No known blockers were found by the current check. This is not a payout or settlement." : "The current API check found these items for review."}</NKText>
      {blockers.length ? blockers.map((blocker) => <NKText key={blocker} variant="caption">{EXIT_BLOCKERS[blocker]}</NKText>)
        : <NKText variant="caption">No current blockers reported.</NKText>}
      {status.latest_review ? <NKText variant="caption">
        {`Last Branch review · ${friendlyState(status.latest_review.outcome)} · ${caseDate(status.latest_review.reviewed_at)}`}
      </NKText> : <NKText variant="caption">Waiting for the first Branch review.</NKText>}
      {status.next_review_number !== null && status.current_status !== "withdrawn" && status.current_status !== "scope_changed"
        ? <Button variant="secondary" disabled={disabled} onPress={onWithdraw}>Withdraw this exit request</Button> : null}
    </Surface>
  );
}

function financeTransferLegs(request: FinanceRequestView): TransferLeg[] {
  if (request.allocations?.length) return request.allocations.map((allocation: FinanceRequestAllocationView) => allocation);
  if (!request.destination_wallet_id || !request.destination_account_number) return [];
  return [{
    destination_wallet_id: request.destination_wallet_id,
    account_number: request.destination_account_number,
    amount_minor: request.amount_minor,
  }];
}

function accountLabel(value: string) {
  return value.length <= 4 ? value : `•••• ${value.slice(-4)}`;
}

function TransferDisputeIntake() {
  const { services, proveBusinessTotp } = useMobileSession();
  const [requests, setRequests] = useState<FinanceRequestView[] | null>(null);
  const [cursor, setCursor] = useState<string>();
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [intake, setIntake] = useState<DisputeIntake | null>(null);
  const [activeDispute, setActiveDispute] = useState<TransferDisputeView | null>(null);
  const [review, setReview] = useState<TransferDisputeReviewView | null>(null);
  const [compensated, setCompensated] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    void services.finance.readClientFinanceRequests(cursor, 20).then((page) => {
      if (!active) return;
      setRequests((current) => cursor && current ? [...current, ...page.items] : page.items);
      setNextCursor(page.next_cursor);
    }).catch(() => {
      if (active) setLoadFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [cursor, refresh, services]);

  async function refreshDispute(item: TransferDisputeView) {
    setStatusLoading(true);
    setStatusError(false);
    try {
      const current = await services.releaseClientCases.readTransferDispute(item.dispute_id);
      const currentReview = await services.releaseClientCases.readTransferDisputeReview(item.dispute_id).catch(() => null);
      const compensation = await services.releaseClientCases.readTransferDisputeCompensation(item.dispute_id).catch(() => null);
      setActiveDispute(current);
      setReview(currentReview);
      setCompensated(compensation?.state === "compensated");
    } catch {
      setStatusError(true);
    } finally {
      setStatusLoading(false);
    }
  }

  async function submitDispute() {
    if (!intake || busy || stale || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let proved = false;
    try {
      await proveBusinessTotp(code);
      proved = true;
      const result = await services.releaseClientCases.openTransferDispute(intake.request.request_id, {
        destination_wallet_id: intake.leg.destination_wallet_id,
        reason: intake.reason,
      });
      setNotice("Transfer issue submitted for scoped review.");
      setIntake(null);
      await refreshDispute(result);
    } catch (failure) {
      if (!proved) setError("Authenticator verification could not be completed.");
      else if (isCurrentRevisionConflict(failure)) {
        setStale(true);
        setError("The posted transfer or destination changed. Refresh your Finance requests and select it again.");
      } else setError("The issue could not be confirmed. Refresh posted transfers to check its current status.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  function reload() {
    setRequests(null);
    setCursor(undefined);
    setNextCursor(null);
    setRefresh((value) => value + 1);
  }

  function closeIntake() {
    if (busy) return;
    setIntake(null);
    setError(null);
    setCode("");
    if (stale) reload();
    setStale(false);
  }

  const transfers = requests?.filter((request) => request.operation === "internal_transfer" && request.state === "posted") ?? [];

  return (
    <View style={{ gap: 10 }}>
      <NKText variant="label">Posted transfer issues</NKText>
      <NKText variant="caption">Choose a posted transfer and its server-listed recipient. Submitting a dispute opens review; it does not reverse or settle the transfer.</NKText>
      <InlineAlert tone="info" message="Dispute status is shown after you submit it. The Client API does not provide a dispute history list, so older disputes cannot be rediscovered here after this screen closes." />
      <Button variant="secondary" disabled={loading} onPress={reload}>Refresh posted transfers</Button>
      {loading ? <NKText tone="muted">Loading your Finance requests…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="Posted transfers could not be loaded." /> : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {error && !intake ? <InlineAlert tone="danger" message={error} /> : null}
      {transfers.length === 0 && requests ? <StateCard state="empty" title="No posted internal transfers" /> : null}
      {transfers.map((request) => financeTransferLegs(request).map((leg, index) => (
        <Surface key={`${request.request_id}:${leg.destination_wallet_id}`} style={{ gap: 5 }}>
          <NKText variant="label">{`Transfer ${shortId(request.request_id)} · Recipient ${accountLabel(leg.account_number)}`}</NKText>
          <NKText>{`${moneyMinor(leg.amount_minor)} · Posted ${caseDate(request.settled_at ?? request.created_at)}`}</NKText>
          {DISPUTE_REASONS.map(({ value, label }) => (
            <Button key={value} variant="secondary" disabled={loading || busy}
              onPress={() => { setIntake({ request, leg, reason: value }); setCode(""); setError(null); }}>
              {`${index === 0 ? "Report" : "Report this recipient leg"}: ${label}`}
            </Button>
          ))}
        </Surface>
      )))}
      {nextCursor && !loadFailed ? <Button variant="secondary" disabled={loading} onPress={() => setCursor(nextCursor)}>Load earlier Finance requests</Button> : null}
      {activeDispute ? <TransferDisputeStatus
        dispute={activeDispute}
        review={review}
        compensated={compensated}
        loading={statusLoading}
        failed={statusError}
        refresh={() => void refreshDispute(activeDispute)}
      /> : null}
      {intake ? (
        <BottomSheet visible title="Submit transfer issue" size="large" dismissible={!busy} onClose={closeIntake}
          footer={<Button loading={busy} disabled={busy || stale || !/^\d{6}$/.test(code)} onPress={() => void submitDispute()}>
            Submit for review
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">{`Transfer ${shortId(intake.request.request_id)}`}</NKText>
            <NKText>{`Recipient ${accountLabel(intake.leg.account_number)} · ${moneyMinor(intake.leg.amount_minor)}`}</NKText>
            <NKText>{`Reason · ${DISPUTE_REASONS.find((item) => item.value === intake.reason)?.label}`}</NKText>
            <NKText variant="caption">A submitted dispute is reviewed in the original transfer scope. Compensation requires separate authorized review and recipient consent.</NKText>
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeIntake}>Refresh transfers</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
}

function TransferDisputeStatus({
  dispute,
  review,
  compensated,
  loading,
  failed,
  refresh,
}: {
  dispute: TransferDisputeView;
  review: TransferDisputeReviewView | null;
  compensated: boolean;
  loading: boolean;
  failed: boolean;
  refresh(): void;
}) {
  return (
    <Surface style={{ gap: 6 }}>
      <NKText variant="label">Transfer issue status</NKText>
      <NKText>{`Submitted · ${friendlyState(dispute.reason)}`}</NKText>
      <NKText variant="caption">{`Amount · ${moneyMinor(dispute.amount_minor)} · Opened ${caseDate(dispute.opened_at)}`}</NKText>
      {review ? <NKText variant="caption">{`Scoped review · ${friendlyState(review.state)}`}</NKText> : null}
      {review?.terms_sha256 && review.amount_minor ? <NKText variant="caption">
        {`Proposed exact compensation · ${moneyMinor(review.amount_minor)} · Fingerprint ${review.terms_sha256.slice(0, 12)}…${review.terms_sha256.slice(-8)}`}
      </NKText> : null}
      {review?.expires_at ? <NKText variant="caption">{`Offer expires ${caseDate(review.expires_at)}`}</NKText> : null}
      {compensated ? <InlineAlert tone="success" message="The API reports compensation completed." /> : null}
      {loading ? <NKText tone="muted">Refreshing dispute status…</NKText> : null}
      {failed ? <InlineAlert tone="danger" message="The dispute status could not be refreshed." /> : null}
      <Button variant="secondary" disabled={loading} onPress={refresh}>Refresh dispute status</Button>
    </Surface>
  );
}
