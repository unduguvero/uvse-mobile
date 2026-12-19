import { ApiError } from "@undugu/api";
import type { RequestCredential } from "@undugu/api";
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
import type { MembershipActionContext, MembershipDestination, ParticipantTransferDisputeSummary } from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { OnboardingCheckbox } from "./onboarding-chrome";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { useMobileSession } from "./session";

type TransferCancellation = { item: TransferView };
type ExitWithdrawal = { item: ExitReceipt; status: OwnerExitStatus; key: string };
type ExitCompletion = { status: OwnerExitStatus; key: string };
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
type RecipientDisputeAction = {
  kind: "authorize" | "decline" | "revoke";
  summary: ParticipantTransferDisputeSummary;
  review: TransferDisputeReviewView;
};
type ClientDisputeCase = {
  summary: ParticipantTransferDisputeSummary;
  dispute: TransferDisputeView;
  review: TransferDisputeReviewView | null;
  compensated: boolean;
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

function exactTimestamp(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : "Time unavailable";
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
      <ClientTransferDisputeQueue />
      <TransferDisputeIntake />
    </Surface>
  );
}

function sameMembershipRevision(left: MembershipActionContext, right: MembershipActionContext) {
  return left.membership_id === right.membership_id
    && left.membership_version === right.membership_version
    && left.source_cbo_id === right.source_cbo_id;
}

function MembershipMoveRequest({ onRequested }: { onRequested(): void }) {
  const { services, proveBusinessTotp, state } = useMobileSession();
  const session = state.kind === "business" ? state.session : null;
  const [context, setContext] = useState<MembershipActionContext | null>(null);
  const [contextLoading, setContextLoading] = useState(true);
  const [contextFailed, setContextFailed] = useState(false);
  const [searchName, setSearchName] = useState("");
  const [searchedName, setSearchedName] = useState("");
  const [results, setResults] = useState<MembershipDestination[]>([]);
  const [nextDestinationAfter, setNextDestinationAfter] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<MembershipDestination | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setContextLoading(true);
    setContextFailed(false);
    void services.releaseClientCases.readMembershipContext().then((current) => {
      if (!active) return;
      if (current.membership_id !== session?.membership_id || current.source_cbo_id !== session?.organization_id) {
        setContextFailed(true);
        return;
      }
      setContext(current);
    }).catch(() => {
      if (active) setContextFailed(true);
    }).finally(() => {
      if (active) setContextLoading(false);
    });
    return () => { active = false; };
  }, [services, session?.membership_id, session?.organization_id]);

  async function refreshContext() {
    setContextLoading(true);
    setContextFailed(false);
    setResults([]);
    setNextDestinationAfter(null);
    setSelected(null);
    setConfirmed(false);
    setError(null);
    try {
      const current = await services.releaseClientCases.readMembershipContext();
      if (current.membership_id !== session?.membership_id || current.source_cbo_id !== session?.organization_id) {
        setContextFailed(true);
        setError("Your active membership scope changed. Reopen the Client session before starting a move.");
        return;
      }
      setContext(current);
      setStale(false);
    } catch {
      setContextFailed(true);
    } finally {
      setContextLoading(false);
    }
  }

  async function searchDestinations(after?: string) {
    const exactName = searchName.trim();
    if (!exactName || searching || contextLoading) return;
    setSearching(true);
    setError(null);
    try {
      const found = await services.releaseClientCases.readMembershipContext(exactName, after, 20);
      if (!context || !sameMembershipRevision(found, context)
        || found.membership_id !== session?.membership_id || found.source_cbo_id !== session?.organization_id) {
        setContext(found);
        setResults([]);
        setSelected(null);
        setConfirmed(false);
        setStale(true);
        setError("Your membership revision changed. Refresh and search again before continuing.");
        return;
      }
      setResults((current) => after
        ? [...current, ...found.destinations.filter((destination) => !current.some((item) => item.cbo_id === destination.cbo_id))]
        : found.destinations);
      setSearchedName(exactName);
      setNextDestinationAfter(found.next_destination_after);
      setSelected(null);
      setConfirmed(false);
    } catch {
      setError("Eligible CBO destinations could not be discovered. Check the exact CBO name and retry.");
    } finally {
      setSearching(false);
    }
  }

  function startReview(destination: MembershipDestination) {
    setSelected(destination);
    setConfirmed(false);
    setKey(createMobileIdempotencyKey());
    setCode("");
    setError(null);
    setStale(false);
    setReviewOpen(true);
  }

  async function submitMove() {
    if (!context || !selected || !confirmed || !key || busy || stale || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let proved = false;
    try {
      const current = await services.releaseClientCases.readMembershipContext();
      const destinationCheck = await services.releaseClientCases.readMembershipContext(selected.cbo_name);
      const stillAvailable = destinationCheck.destinations.some((item) => item.cbo_id === selected.cbo_id
        && item.cbo_name === selected.cbo_name && item.branch_name === selected.branch_name);
      if (!sameMembershipRevision(current, context) || !sameMembershipRevision(destinationCheck, context) || !stillAvailable) {
        setStale(true);
        setContext(current);
        setError("The membership revision or destination changed. Refresh and review the move again.");
        return;
      }
      await proveBusinessTotp(code);
      proved = true;
      const result = await services.releaseClientCases.requestMembershipTransfer({
        destination_cbo_id: selected.cbo_id,
        expected_source_version: context.membership_version,
        confirm_existing_ownership: true,
      }, key);
      setNotice(`Move request sent to ${selected.cbo_name} in ${selected.branch_name}. Both source and destination authorities must independently approve it. Full terms fingerprint · ${result.terms_sha256}`);
      setReviewOpen(false);
      setSelected(null);
      setKey(null);
      setCode("");
      setConfirmed(false);
      onRequested();
    } catch (failure) {
      if (!proved) setError("Authenticator verification could not be completed.");
      else if (isCurrentRevisionConflict(failure)) {
        setStale(true);
        setError("The source membership or destination changed. Refresh and review the move again.");
      } else setError("The request could not be confirmed. Retry this exact destination and membership revision, or refresh transfer history to check its state.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  function closeReview() {
    if (busy) return;
    setReviewOpen(false);
    setCode("");
    setError(null);
    setConfirmed(false);
    if (stale) void refreshContext();
  }

  return (
    <View style={{ gap: 8 }}>
      <NKText variant="label">Request a membership move</NKText>
      <NKText variant="caption">Search by the destination CBO’s exact name. The API returns only active destinations in your current Foundation. Both source and destination authorities must review; approval may replace the current membership. Existing ownership is confirmed for the server-recorded terms.</NKText>
      {contextLoading ? <NKText tone="muted">Loading your current membership revision…</NKText> : null}
      {contextFailed ? <InlineAlert tone="danger" message="Your active membership revision could not be verified." /> : null}
      {context ? <NKText variant="caption">{`Current membership revision ${context.membership_version} · Source CBO ${session?.organization_name ?? shortId(context.source_cbo_id)}`}</NKText> : null}
      <TextField label="Destination CBO name" accessibilityLabel="Destination CBO name" value={searchName}
        onChangeText={(value) => {
          setSearchName(value);
          setSearchedName("");
          setResults([]);
          setNextDestinationAfter(null);
          setSelected(null);
          setConfirmed(false);
          setError(null);
        }} maxLength={160} autoCapitalize="words" editable={!contextLoading && !searching} />
      <Button variant="secondary" loading={searching} disabled={searching || contextLoading || !searchName.trim() || !context}
        onPress={() => void searchDestinations()}>Find active destination CBOs</Button>
      {results.map((destination) => (
        <Surface key={destination.cbo_id} style={{ gap: 4 }}>
          <NKText variant="label">{destination.cbo_name}</NKText>
          <NKText variant="caption">{destination.branch_name} · Active in your Foundation</NKText>
          <Button variant="secondary" disabled={busy || stale} onPress={() => startReview(destination)}>
            {`Review move to ${destination.cbo_name} · ${destination.branch_name}`}
          </Button>
        </Surface>
      ))}
      {searchedName && results.length === 0 && !searching
        ? <StateCard state="empty" title={`No active CBOs named “${searchedName}” in your Foundation`} /> : null}
      {nextDestinationAfter && !searching ? <Button variant="secondary" onPress={() => void searchDestinations(nextDestinationAfter)}>More matching CBOs</Button> : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {error && !reviewOpen ? <InlineAlert tone="danger" message={error} /> : null}
      <Button variant="secondary" disabled={contextLoading || busy} onPress={() => void refreshContext()}>Refresh membership revision</Button>
      {reviewOpen && selected && context ? (
        <BottomSheet visible title="Review membership move" size="large" dismissible={!busy} onClose={closeReview}
          footer={<Button loading={busy} disabled={busy || stale || !confirmed || !/^\d{6}$/.test(code)} onPress={() => void submitMove()}>
            Submit move request
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">{`${session?.organization_name ?? "Current CBO"} → ${selected.cbo_name}`}</NKText>
            <NKText>{`Destination Branch · ${selected.branch_name}`}</NKText>
            <NKText>{`Membership revision ${context.membership_version}`}</NKText>
            <NKText variant="caption">The request uses your current membership revision. Source and destination reviewers decide independently. If both approve, the source membership is revoked and a new destination membership is created; the API checks current membership and collective commitments before completing the move.</NKText>
            <NKText variant="caption">The server records the exact terms fingerprint in the move receipt and in each reviewer decision.</NKText>
            <OnboardingCheckbox checked={confirmed} disabled={busy || stale}
              onChange={setConfirmed} label={`I confirm existing membership ownership and request a move to ${selected.cbo_name} in ${selected.branch_name}.`} />
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeReview}>Refresh and review again</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
    </View>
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
      <MembershipMoveRequest onRequested={reload} />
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

function MemberExitRequestAction({ onRequested }: { onRequested(): void }) {
  const { audience, services, proveBusinessTotp, state } = useMobileSession();
  const session = state.kind === "business" ? state.session : null;
  const snapshot = audience === "client" && session?.purpose === "business" ? JSON.stringify([
    audience, session.session_id, session.user_id, session.assignment_id, session.membership_id,
    session.organization_id, session.role, [...session.capabilities].sort(),
  ]) : "inactive";
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const mounted = useRef(false);
  const operationLock = useRef<symbol | null>(null);
  const [context, setContext] = useState<MembershipActionContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    if (!saved || saved.purpose !== "business" || saved.audience !== "client"
      || saved.session_id !== session?.session_id || saved.user_id !== session?.user_id
      || saved.access_token !== credential.accessToken) return null;
    credential.assertCurrent();
    return credential;
  }

  async function guardCredential(expected: string, credential: RequestCredential) {
    if (!isCurrentIntent(expected)) return false;
    const saved = await services.sessionManager.get();
    if (!isCurrentIntent(expected)) return false;
    if (!saved || saved.purpose !== "business" || saved.audience !== "client"
      || saved.session_id !== session?.session_id || saved.user_id !== session?.user_id
      || saved.access_token !== credential.accessToken) return false;
    try { credential.assertCurrent(); } catch { return false; }
    return isCurrentIntent(expected);
  }

  function acquireOperation() {
    if (operationLock.current) return null;
    const token = Symbol("member-exit-request");
    operationLock.current = token;
    return token;
  }

  function releaseOperation(token: symbol) {
    if (operationLock.current !== token) return;
    operationLock.current = null;
    if (mounted.current) setBusy(false);
  }

  useEffect(() => {
    operationLock.current = null;
    setContext(null);
    setLoading(true);
    setLoadFailed(false);
    setOpen(false);
    setKey(null);
    setConfirmed(false);
    setCode("");
    setBusy(false);
    setStale(false);
    setError(null);
    setNotice(null);
  }, [snapshot]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    const intent = snapshot;
    void (async () => {
      try {
        const credential = await captureCredential(intent);
        if (!credential || !isCurrentIntent(intent)) return;
        const current = await services.releaseClientCases.readMembershipContext(undefined, undefined, 20, credential);
        if (!active || !(await guardCredential(intent, credential))) return;
        if (current.membership_id !== session?.membership_id || current.source_cbo_id !== session?.organization_id) {
          setLoadFailed(true);
          return;
        }
        setContext(current);
      } catch {
        if (active && isCurrentIntent(intent)) setLoadFailed(true);
      } finally {
        if (active && isCurrentIntent(intent)) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [services, session?.membership_id, session?.organization_id, snapshot]);

  function beginRequest() {
    if (!isCurrentIntent(snapshot) || operationLock.current) return;
    setKey(createMobileIdempotencyKey());
    setConfirmed(false);
    setCode("");
    setError(null);
    setStale(false);
    setOpen(true);
  }

  async function submitRequest() {
    const actionContext = context;
    const actionKey = key;
    const codeAtStart = code;
    const operation = acquireOperation();
    if (!actionContext || !actionKey || !confirmed || !operation || busy || stale || !/^\d{6}$/.test(codeAtStart)) {
      if (operation) releaseOperation(operation);
      return;
    }
    const intent = snapshot;
    setBusy(true);
    setError(null);
    let proved = false;
    let credential: RequestCredential | null = null;
    try {
      credential = await captureCredential(intent);
      if (!credential || !(await guardCredential(intent, credential))) return;
      const current = await services.releaseClientCases.readMembershipContext(undefined, undefined, 20, credential);
      if (!(await guardCredential(intent, credential))) return;
      if (!sameMembershipRevision(current, actionContext)
        || current.membership_id !== session?.membership_id || current.source_cbo_id !== session?.organization_id) {
        const sameOwnerScope = current.membership_id === session?.membership_id
          && current.source_cbo_id === session?.organization_id;
        if (sameOwnerScope)
          setContext(current);
        else {
          setContext(null);
          setOpen(false);
          setLoadFailed(true);
        }
        setStale(true);
        setError("Your membership revision changed. Refresh your exit preflight and review the request again.");
        return;
      }
      const proof = await proveBusinessTotp(codeAtStart);
      if (proof?.verified !== true || !(await guardCredential(intent, credential))) {
        if (proof?.verified !== true && await guardCredential(intent, credential))
          setError("Authenticator verification could not be completed.");
        return;
      }
      proved = true;
      const receipt = await services.releaseClientCases.requestMemberExit({
        expected_membership_version: actionContext.membership_version,
        confirm_voluntary_exit: true,
      }, actionKey, credential);
      if (!(await guardCredential(intent, credential))) return;
      if (receipt.membership_id !== actionContext.membership_id
        || !receipt.case_id || !Number.isFinite(Date.parse(receipt.requested_at))) {
        setStale(true);
        setError("The exit request receipt did not match your current membership. Refresh exit history before continuing.");
        return;
      }
      setNotice(`Exit request ${shortId(receipt.case_id)} sent for Branch preflight. This starts review; it does not settle or pay out funds.`);
      setOpen(false);
      setKey(null);
      setConfirmed(false);
      setCode("");
      onRequested();
    } catch (failure) {
      if (!isCurrentIntent(intent)) return;
      if (!proved) setError("Authenticator verification could not be completed.");
      else if (isCurrentRevisionConflict(failure)) {
        setStale(true);
        setError("The membership revision or exit scope changed. Refresh and review the request again.");
      } else setError("The request could not be confirmed. Retry this exact membership revision, or refresh exit history to check its status.");
    } finally {
      if (isCurrentIntent(intent)) setCode("");
      releaseOperation(operation);
    }
  }

  function close() {
    if (busy) return;
    setOpen(false);
    setCode("");
    setConfirmed(false);
    setError(null);
    if (stale) {
      setContext(null);
      setLoading(true);
      setLoadFailed(false);
      const intent = snapshot;
      void (async () => {
        try {
          const credential = await captureCredential(intent);
          if (!credential || !(await guardCredential(intent, credential))) return;
          const current = await services.releaseClientCases.readMembershipContext(undefined, undefined, 20, credential);
          if (!(await guardCredential(intent, credential))) return;
          if (current.membership_id === session?.membership_id && current.source_cbo_id === session?.organization_id) {
            setContext(current);
            setStale(false);
            setError(null);
          } else setLoadFailed(true);
        } catch {
          if (isCurrentIntent(intent)) setLoadFailed(true);
        } finally {
          if (isCurrentIntent(intent)) setLoading(false);
        }
      })();
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <NKText variant="label">Start voluntary exit preflight</NKText>
      {context ? <NKText variant="caption">{`Current membership revision ${context.membership_version} · ${session?.organization_name ?? shortId(context.source_cbo_id)}`}</NKText> : null}
      {loading ? <NKText tone="muted">Checking your active membership…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="A fresh active membership revision could not be verified." /> : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {error && !open ? <InlineAlert tone="danger" message={error} /> : null}
      <Button variant="secondary" disabled={!context || loading || busy || stale} onPress={beginRequest}>Request voluntary exit</Button>
      {open && context ? (
        <BottomSheet visible title="Request voluntary exit" size="large" dismissible={!busy} onClose={close}
          footer={<Button loading={busy} disabled={busy || stale || !confirmed || !/^\d{6}$/.test(code)} onPress={() => void submitRequest()}>
            Submit exit request
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">{session?.organization_name ?? "Your current membership"}</NKText>
            <NKText>{`Membership revision ${context.membership_version}`}</NKText>
            <NKText variant="caption">This request starts a Branch preflight and does not terminate membership, calculate a final payout, or settle funds. The current inventory may be incomplete; the Branch reviews current obligations separately.</NKText>
            <OnboardingCheckbox checked={confirmed} disabled={busy || stale}
              onChange={setConfirmed} label={`I confirm that I am requesting voluntary exit from ${session?.organization_name ?? "my current membership"} at revision ${context.membership_version}.`} />
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={close}>Refresh and review again</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
}

function ClientExitPreflight() {
  const { audience, state, services, proveBusinessTotp, clearLocal } = useMobileSession();
  const business = state.kind === "business" ? state.session : null;
  const active = audience === "client" && business?.purpose === "business" && !!business.membership_id;
  const snapshot = active && business ? JSON.stringify([
    audience, business.session_id, business.user_id, business.assignment_id,
    business.membership_id, business.organization_id, business.role,
    [...business.capabilities].sort(),
  ]) : "inactive";
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const mounted = useRef(false);
  const operationLock = useRef<symbol | null>(null);
  const [inventory, setInventory] = useState<FinanceExitInventoryView | null>(null);
  const [cases, setCases] = useState<ExitReceipt[] | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selected, setSelected] = useState<OwnerExitStatus | null>(null);
  const [withdraw, setWithdraw] = useState<ExitWithdrawal | null>(null);
  const [completion, setCompletion] = useState<ExitCompletion | null>(null);
  const [code, setCode] = useState("");
  const [confirmCompletion, setConfirmCompletion] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    if (!saved || saved.purpose !== "business" || saved.audience !== "client"
      || saved.session_id !== business?.session_id || saved.user_id !== business?.user_id
      || saved.access_token !== credential.accessToken) return null;
    credential.assertCurrent();
    return credential;
  }

  async function guardCredential(expected: string, credential: RequestCredential) {
    if (!isCurrentIntent(expected)) return false;
    const saved = await services.sessionManager.get();
    if (!isCurrentIntent(expected)) return false;
    if (!saved || saved.purpose !== "business" || saved.audience !== "client"
      || saved.session_id !== business?.session_id || saved.user_id !== business?.user_id
      || saved.access_token !== credential.accessToken) return false;
    try { credential.assertCurrent(); } catch { return false; }
    return isCurrentIntent(expected);
  }

  async function clearMatchingSession(expected: string, credential: RequestCredential) {
    if (!(await guardCredential(expected, credential))) return false;
    const saved = await services.sessionManager.get();
    if (!isCurrentIntent(expected) || !saved || saved.purpose !== "business"
      || saved.audience !== "client" || saved.session_id !== business?.session_id
      || saved.user_id !== business?.user_id || saved.access_token !== credential.accessToken) return false;
    await clearLocal();
    return true;
  }

  function exactCase(status: OwnerExitStatus, receipt: ExitReceipt) {
    return status.case_id === receipt.case_id && status.membership_id === receipt.membership_id
      && status.branch_id === receipt.branch_id && status.requested_at === receipt.requested_at
      && status.membership_id === business?.membership_id;
  }

  function sameExitScope(current: OwnerExitStatus, original: OwnerExitStatus) {
    return current.case_id === original.case_id && current.membership_id === original.membership_id
      && current.branch_id === original.branch_id && current.requested_at === original.requested_at
      && current.membership_id === business?.membership_id;
  }

  function acquireOperation() {
    if (operationLock.current) return null;
    const token = Symbol("member-exit-operation");
    operationLock.current = token;
    return token;
  }

  function releaseOperation(token: symbol, isOpening: boolean) {
    if (operationLock.current !== token) return;
    operationLock.current = null;
    if (!mounted.current) return;
    if (isOpening) setOpening(false);
    else setBusy(false);
  }

  useEffect(() => {
    operationLock.current = null;
    setCases(null);
    setInventory(null);
    setLoading(true);
    setLoadFailed(false);
    setSelected(null);
    setWithdraw(null);
    setCompletion(null);
    setCode("");
    setConfirmCompletion(false);
    setBusy(false);
    setOpening(false);
    setStale(false);
    setError(null);
    setNotice(null);
  }, [snapshot]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    const intent = snapshot;
    void (async () => {
      try {
        const credential = await captureCredential(intent);
        if (!credential || !isCurrentIntent(intent)) return;
        const [nextInventory, page] = await Promise.all([
          services.releaseClientCases.readExitInventory(credential),
          services.releaseClientCases.listOwnExitCases(undefined, 20, credential),
        ]);
        if (!active || !(await guardCredential(intent, credential))) return;
        if (page.items.some((item) => item.membership_id !== business?.membership_id)) {
          setLoadFailed(true);
          return;
        }
        setInventory(nextInventory);
        setCases(page.items);
      } catch {
        if (active && isCurrentIntent(intent)) setLoadFailed(true);
      } finally {
        if (active && isCurrentIntent(intent)) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [refresh, services, snapshot]);

  function reload() {
    setSelected(null);
    setCases(null);
    setInventory(null);
    setRefresh((value) => value + 1);
  }

  async function openCase(item: ExitReceipt) {
    const operation = acquireOperation();
    if (!operation) return;
    const intent = snapshot;
    setOpening(true);
    setError(null);
    try {
      const credential = await captureCredential(intent);
      if (!credential || !(await guardCredential(intent, credential))) return;
      if (item.membership_id !== business?.membership_id) throw new Error("Case is outside this membership.");
      const status = await services.releaseClientCases.readOwnExitCase(item.case_id, credential);
      if (!(await guardCredential(intent, credential))) return;
      if (!exactCase(status, item)) {
        setError("The exit case could not be matched to your request.");
        reload();
        return;
      }
      setSelected(status);
    } catch {
      if (isCurrentIntent(intent)) setError("Your current exit status could not be loaded. Refresh and retry.");
    } finally {
      releaseOperation(operation, true);
    }
  }

  async function beginWithdraw() {
    const original = selected;
    const operation = acquireOperation();
    if (!operation || !original || original.next_review_number === null || original.current_status === "withdrawn") {
      if (operation) releaseOperation(operation, true);
      return;
    }
    const intent = snapshot;
    setOpening(true);
    try {
      const credential = await captureCredential(intent);
      if (!credential || !(await guardCredential(intent, credential))) return;
      const current = await services.releaseClientCases.readOwnExitCase(original.case_id, credential);
      if (!(await guardCredential(intent, credential))) return;
      if (!sameExitScope(current, original)) {
        setStale(true);
        setError("The exit case or membership scope changed. Refresh before continuing.");
        return;
      }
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
      if (isCurrentIntent(intent)) setError("The current exit request could not be refreshed.");
    } finally {
      releaseOperation(operation, true);
    }
  }

  async function confirmWithdraw() {
    const action = withdraw;
    const codeAtStart = code;
    const operation = acquireOperation();
    if (!action || !operation || stale || !/^\d{6}$/.test(codeAtStart)) {
      if (operation) releaseOperation(operation, false);
      return;
    }
    const intent = snapshot;
    setBusy(true);
    setError(null);
    let proved = false;
    try {
      const credential = await captureCredential(intent);
      if (!credential || !(await guardCredential(intent, credential))) return;
      const proof = await proveBusinessTotp(codeAtStart);
      if (proof?.verified !== true || !(await guardCredential(intent, credential))) {
        if (proof?.verified !== true && await guardCredential(intent, credential))
          setError("Authenticator verification could not be completed.");
        return;
      }
      proved = true;
      const result = await services.releaseClientCases.withdrawMemberExit(action.item.case_id, {
        expected_review_number: action.status.next_review_number!,
      }, action.key, credential);
      if (!(await guardCredential(intent, credential))) return;
      if (result.case_id !== action.item.case_id || result.review_number !== action.status.next_review_number
        || result.outcome !== "withdrawn") {
        setStale(true);
        setError("The withdrawal receipt did not match this exit case. Refresh and check its current status.");
        return;
      }
      setNotice("Your exit request was withdrawn. This does not settle or pay out funds.");
      setWithdraw(null);
      setSelected(null);
      reload();
    } catch (failure) {
      if (!isCurrentIntent(intent)) return;
      if (!proved) setError("Authenticator verification could not be completed.");
      else if (isCurrentRevisionConflict(failure)) {
        setStale(true);
        setError("The request or its current review revision changed. Refresh before continuing.");
      } else setError("The withdrawal could not be confirmed. Refresh your exit history to check its current state.");
    } finally {
      if (isCurrentIntent(intent)) setCode("");
      releaseOperation(operation, false);
    }
  }

  async function beginCompletion() {
    const original = selected;
    const operation = acquireOperation();
    if (!operation || !original) {
      if (operation) releaseOperation(operation, true);
      return;
    }
    const intent = snapshot;
    setOpening(true);
    setError(null);
    try {
      const credential = await captureCredential(intent);
      if (!credential || !(await guardCredential(intent, credential))) return;
      const current = await services.releaseClientCases.readOwnExitCase(original.case_id, credential);
      if (!(await guardCredential(intent, credential))) return;
      if (!sameExitScope(current, original) || !isCompletableExit(current)) {
        if (sameExitScope(current, original)) setSelected(current);
        else {
          setSelected(null);
          reload();
        }
        setError("The current Branch approval or checklist changed. Review the latest status before continuing.");
        return;
      }
      setCompletion({ status: current, key: createMobileIdempotencyKey() });
      setCode("");
      setConfirmCompletion(false);
      setStale(false);
    } catch {
      if (isCurrentIntent(intent)) setError("The current Branch approval could not be refreshed.");
    } finally {
      releaseOperation(operation, true);
    }
  }

  async function confirmCompletionRequest() {
    const action = completion;
    const codeAtStart = code;
    const confirmed = confirmCompletion;
    const operation = acquireOperation();
    if (!action || !operation || stale || !confirmed || !/^[0-9]{6}$/.test(codeAtStart)) {
      if (operation) releaseOperation(operation, false);
      return;
    }
    const intent = snapshot;
    setBusy(true);
    setError(null);
    let proved = false;
    let credential: RequestCredential | null = null;
    try {
      credential = await captureCredential(intent);
      if (!credential || !(await guardCredential(intent, credential))) return;
      const current = await services.releaseClientCases.readOwnExitCase(action.status.case_id, credential);
      if (!(await guardCredential(intent, credential))) return;
      const reviewed = action.status.latest_review;
      if (!sameExitScope(current, action.status)) {
        setSelected(null);
        setStale(true);
        setError("The membership or Branch scope changed. Refresh the current exit status.");
        reload();
        return;
      }
      if (!isCompletableExit(current) || !reviewed || !current.latest_review
        || current.latest_review.review_number !== reviewed.review_number
        || current.latest_review.checklist_sha256 !== reviewed.checklist_sha256) {
        setSelected(current);
        setStale(true);
        setError("The Branch approval or current checklist changed. Review the updated exit status.");
        return;
      }
      const proof = await proveBusinessTotp(codeAtStart);
      if (proof?.verified !== true || !(await guardCredential(intent, credential))) {
        if (proof?.verified !== true && await guardCredential(intent, credential))
          setError("Authenticator verification could not be completed.");
        return;
      }
      proved = true;
      const receipt = await services.releaseClientCases.completeMemberExit(action.status.case_id, {
        expected_review_number: reviewed.review_number,
        expected_checklist_sha256: reviewed.checklist_sha256,
        confirm_permanent_exit: true,
      }, action.key, credential);
      if (!(await guardCredential(intent, credential))) return;
      if (receipt.case_id !== action.status.case_id || receipt.review_number !== reviewed.review_number) {
        setError("The closure receipt did not match this membership review. The matching session will be closed; check the case again after signing in.");
        await clearMatchingSession(intent, credential);
        return;
      }
      setCompletion(null);
      await clearMatchingSession(intent, credential);
    } catch (failure) {
      if (!isCurrentIntent(intent)) return;
      if (!proved) {
        setError("Authenticator verification could not be completed.");
      } else if (failure instanceof ApiError
        && failure.status < 500 && failure.status !== 401 && failure.status !== 403) {
        if (failure.status === 409) {
          setStale(true);
          if (credential && await guardCredential(intent, credential)) {
            void services.releaseClientCases.readOwnExitCase(action.status.case_id, credential)
              .then(async (latest) => {
                if (credential && await guardCredential(intent, credential)
                  && latest.case_id === action.status.case_id
                  && latest.membership_id === action.status.membership_id
                  && latest.branch_id === action.status.branch_id) setSelected(latest);
              })
              .catch(() => undefined);
          }
          setError("The case is no longer ready for permanent exit. Refresh the latest status.");
        } else {
          setError("Permanent exit could not be confirmed. Review the current case status before retrying.");
        }
      } else {
        if (credential) await clearMatchingSession(intent, credential);
      }
    } finally {
      if (isCurrentIntent(intent)) setCode("");
      releaseOperation(operation, false);
    }
  }

  function closeCompletion() {
    if (busy) return;
    setCompletion(null);
    setConfirmCompletion(false);
    setCode("");
    setError(null);
    if (stale) reload();
    setStale(false);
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
      <Button variant="secondary" disabled={loading || opening || busy} onPress={reload}>Refresh exit inventory</Button>
      {loading ? <NKText tone="muted">Loading your exit inventory…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="Your current exit inventory and request history could not be loaded." /> : null}
      {inventory ? <ExitInventorySummary inventory={inventory} /> : null}
      <MemberExitRequestAction onRequested={reload} />
      <NKText variant="label">Your exit requests</NKText>
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {error && !withdraw && !completion ? <InlineAlert tone="danger" message={error} /> : null}
      {cases?.length === 0 ? <StateCard state="empty" title="No voluntary exit requests" /> : null}
      {cases?.map((item) => (
        <Surface key={item.case_id} style={{ gap: 5 }}>
          <NKText variant="label">Exit request {shortId(item.case_id)}</NKText>
          <NKText variant="caption">{`Requested ${caseDate(item.requested_at)}`}</NKText>
          <Button variant="secondary" disabled={loading || opening || busy} onPress={() => void openCase(item)}>Read current exit preflight</Button>
        </Surface>
      ))}
      {selected ? <ExitCaseDetails status={selected} onWithdraw={() => void beginWithdraw()}
        onComplete={() => void beginCompletion()} disabled={busy || opening} /> : null}
      {withdraw ? (
        <BottomSheet visible title="Withdraw voluntary exit" size="large" dismissible={!busy && !opening} onClose={closeWithdraw}
          footer={<Button loading={busy} disabled={busy || opening || stale || !/^\d{6}$/.test(code)} onPress={() => void confirmWithdraw()}>
            Confirm withdrawal
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">{`Exit request ${shortId(withdraw.item.case_id)}`}</NKText>
            <NKText>Withdraw this exit request. It does not return, move, or settle money.</NKText>
            <NKText variant="caption">{`Review revision ${withdraw.status.next_review_number}`}</NKText>
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || opening || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeWithdraw}>Refresh exit history</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
      {completion ? (
        <BottomSheet visible title="Confirm permanent exit" size="large" dismissible={!busy && !opening} onClose={closeCompletion}
          footer={<Button loading={busy} disabled={busy || opening || stale || !confirmCompletion || !/^[0-9]{6}$/.test(code)}
            onPress={() => void confirmCompletionRequest()}>
            Confirm and close membership
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">Exit request {shortId(completion.status.case_id)}</NKText>
            <NKText>This Branch approval recorded no known blockers at the time of review. Current checks will run again before closure.</NKText>
            <NKText variant="caption">Approved review {completion.status.latest_review?.review_number ?? "unavailable"} · {
              caseDate(completion.status.latest_review?.reviewed_at ?? "")
            }</NKText>
            <OnboardingCheckbox checked={confirmCompletion} disabled={busy || opening || stale}
              onChange={setConfirmCompletion}
              label="I accept permanent closure of this membership. The API will recheck current obligations and sign me out if the closure completes." />
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || opening || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeCompletion}>Refresh exit status</Button> : null}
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

function isCompletableExit(status: OwnerExitStatus) {
  return status.current_status === "no_known_blockers"
    && status.latest_review?.case_id === status.case_id
    && status.current_blockers.length === 0
    && status.latest_review?.outcome === "reviewed_clear"
    && status.latest_review_blockers.length === 0
    && status.next_review_number !== null
    && status.completion === null;
}

function ExitCaseDetails({ status, onWithdraw, onComplete, disabled }: {
  status: OwnerExitStatus;
  onWithdraw(): void;
  onComplete(): void;
  disabled: boolean;
}) {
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
      {status.current_status === "completed" && status.completion ? <NKText variant="caption">
        Membership closed {caseDate(status.completion.completed_at)} after Branch review {status.completion.review_number}.
      </NKText> : null}
      {isCompletableExit(status) ? <Button variant="secondary" disabled={disabled} onPress={onComplete}>
        Review and confirm permanent exit
      </Button> : null}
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

function ClientTransferDisputeQueue() {
  const { services, proveBusinessTotp } = useMobileSession();
  const [items, setItems] = useState<ParticipantTransferDisputeSummary[] | null>(null);
  const [cursor, setCursor] = useState<string>();
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selected, setSelected] = useState<ClientDisputeCase | null>(null);
  const [caseLoading, setCaseLoading] = useState(false);
  const [action, setAction] = useState<RecipientDisputeAction | null>(null);
  const [walletPin, setWalletPin] = useState("");
  const [totp, setTotp] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    void services.releaseClientCases.listTransferDisputes(cursor).then((page) => {
      if (!active) return;
      setItems((current) => cursor && current ? [...current, ...page.items] : page.items);
      setNextCursor(page.next_cursor);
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
    setNextCursor(null);
    setRefresh((value) => value + 1);
    setSelected(null);
    setAction(null);
    setError(null);
    setStale(false);
  }

  async function openCase(summary: ParticipantTransferDisputeSummary) {
    setCaseLoading(true);
    setError(null);
    try {
      const dispute = await services.releaseClientCases.readTransferDispute(summary.dispute_id);
      if (dispute.dispute_id !== summary.dispute_id || dispute.transfer_id !== summary.transfer_id
        || dispute.amount_minor !== summary.amount_minor) {
        setError("The dispute does not match the participant receipt. Refresh your dispute list.");
        reload();
        return;
      }
      const [review, compensation] = await Promise.all([
        services.releaseClientCases.readTransferDisputeReview(summary.dispute_id).catch(() => null),
        services.releaseClientCases.readTransferDisputeCompensation(summary.dispute_id).catch(() => null),
      ]);
      if (review && (review.dispute_id !== summary.dispute_id || review.amount_minor !== summary.amount_minor)) {
        setError("The private review does not match the amount in your participant receipt. Refresh the list.");
        reload();
        return;
      }
      setSelected({ summary, dispute, review, compensated: compensation?.state === "compensated" });
    } catch {
      setError("This participant dispute could not be opened. Refresh the scoped list and retry.");
    } finally {
      setCaseLoading(false);
    }
  }

  function beginRecipientAction(kind: RecipientDisputeAction["kind"], summary: ParticipantTransferDisputeSummary, review: TransferDisputeReviewView) {
    setAction({ kind, summary, review });
    setWalletPin("");
    setTotp("");
    setConfirmed(false);
    setError(null);
    setStale(false);
  }

  async function confirmRecipientAction() {
    if (!action || busy || stale || !confirmed || !/^\d{6}$/.test(walletPin) || !/^\d{6}$/.test(totp)) return;
    const expected = action.review;
    if (!expected.terms_sha256 || !expected.expires_at || !expected.amount_minor) {
      setError("The current dispute offer is missing exact terms. Refresh the case before continuing.");
      setStale(true);
      return;
    }
    setBusy(true);
    setError(null);
    let proved = false;
    try {
      const current = await services.releaseClientCases.readTransferDisputeReview(action.summary.dispute_id);
      const expectedState = action.kind === "revoke" ? "authorized" : "awaiting_recipient";
      if (current.dispute_id !== expected.dispute_id || current.state !== expectedState
        || current.terms_sha256 !== expected.terms_sha256 || current.amount_minor !== expected.amount_minor
        || current.expires_at !== expected.expires_at || current.amount_minor !== action.summary.amount_minor) {
        setStale(true);
        setError("The recipient offer, amount, expiry, or dispute state changed. Refresh the case before deciding.");
        return;
      }
      await proveBusinessTotp(totp);
      proved = true;
      const terms = {
        terms_sha256: expected.terms_sha256,
        amount_minor: expected.amount_minor,
        expires_at: expected.expires_at,
        wallet_pin: walletPin,
      };
      const saved = action.kind === "revoke"
        ? await services.releaseClientCases.revokeTransferDisputeConsent(action.summary.dispute_id, terms)
        : await services.releaseClientCases.decideTransferDisputeConsent(action.summary.dispute_id, {
          ...terms,
          decision: action.kind === "authorize" ? "authorized" : "declined",
        });
      const dispute = await services.releaseClientCases.readTransferDispute(action.summary.dispute_id);
      setSelected({ ...selected!, dispute, review: saved, summary: action.summary, compensated: false });
      setNotice(action.kind === "revoke" ? "Recipient consent revoked." : action.kind === "authorize"
        ? "Exact compensation offer authorized. The scoped Admin must complete a separate review and settlement action."
        : "Exact compensation offer declined.");
      setAction(null);
      setConfirmed(false);
      reload();
    } catch (failure) {
      if (!proved) setError("Authenticator verification could not be completed.");
      else if (isCurrentRevisionConflict(failure)) {
        setStale(true);
        setError("The offer or recipient membership changed. Refresh the participant case before continuing.");
      } else setError("The exact decision could not be confirmed. Refresh the case before retrying with fresh authenticator proof.");
    } finally {
      setWalletPin("");
      setTotp("");
      setBusy(false);
    }
  }

  function closeAction() {
    if (busy) return;
    setAction(null);
    setWalletPin("");
    setTotp("");
    setConfirmed(false);
    setError(null);
    if (stale) reload();
  }

  return (
    <View style={{ gap: 10 }}>
      <NKText variant="label">Your transfer disputes</NKText>
      <NKText variant="caption">This list contains only cases where the API identifies you as the original sender or authorized recipient.</NKText>
      <Button variant="secondary" disabled={loading || caseLoading || busy} onPress={reload}>Refresh participant dispute list</Button>
      {loading ? <NKText tone="muted">Loading your dispute list…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="Your participant-scoped dispute list could not be loaded." /> : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {error && !action ? <InlineAlert tone="danger" message={error} /> : null}
      {items?.length === 0 ? <StateCard state="empty" title="No transfer disputes" /> : null}
      {items?.map((item) => (
        <Surface key={item.dispute_id} style={{ gap: 5 }}>
          <NKText variant="label">{`${item.participant_role === "recipient" ? "Recipient" : "Sender"} dispute · ${moneyMinor(item.amount_minor)}`}</NKText>
          <NKText variant="caption">{`Opened ${caseDate(item.opened_at)} · Transfer ${shortId(item.transfer_id)}`}</NKText>
          <Button variant="secondary" disabled={caseLoading || busy} onPress={() => void openCase(item)}>{`Open dispute ${shortId(item.dispute_id)}`}</Button>
        </Surface>
      ))}
      {nextCursor && !loadFailed ? <Button variant="secondary" disabled={loading} onPress={() => setCursor(nextCursor)}>Load more disputes</Button> : null}
      {caseLoading ? <NKText tone="muted">Opening the scoped dispute…</NKText> : null}
      {selected ? (
        <Surface style={{ gap: 7 }}>
          <NKText variant="label">{`Dispute status · ${friendlyState(selected.review?.state ?? selected.dispute.state ?? "submitted")}`}</NKText>
          <NKText>{`${moneyMinor(selected.dispute.amount_minor)} · ${friendlyState(selected.dispute.reason)}`}</NKText>
          <NKText variant="caption">{`Opened ${caseDate(selected.dispute.opened_at)} · Participant role ${selected.summary.participant_role}`}</NKText>
          {selected.review?.terms_sha256 && selected.review.amount_minor && selected.review.expires_at ? (
            <View style={{ gap: 4 }}>
              <NKText variant="caption">{`Exact offer · ${moneyMinor(selected.review.amount_minor)} · Expires ${exactTimestamp(selected.review.expires_at)}`}</NKText>
              <NKText variant="caption">{`Full terms fingerprint · ${selected.review.terms_sha256}`}</NKText>
            </View>
          ) : null}
          {selected.compensated || selected.review?.state === "settled"
            ? <InlineAlert tone="success" message="The API reports this compensation as settled." /> : null}
          {selected.summary.participant_role === "recipient" && selected.review?.state === "awaiting_recipient"
            && selected.review.terms_sha256 && selected.review.expires_at && selected.review.amount_minor ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Button disabled={busy} onPress={() => beginRecipientAction("authorize", selected.summary, selected.review!)}>Authorize exact offer</Button>
                <Button variant="secondary" disabled={busy} onPress={() => beginRecipientAction("decline", selected.summary, selected.review!)}>Decline exact offer</Button>
              </View>
            ) : null}
          {selected.summary.participant_role === "recipient" && selected.review?.state === "authorized"
            && selected.review.terms_sha256 && selected.review.expires_at && selected.review.amount_minor
            ? <Button variant="secondary" disabled={busy} onPress={() => beginRecipientAction("revoke", selected.summary, selected.review!)}>Revoke recipient consent</Button> : null}
          <Button variant="secondary" disabled={caseLoading || busy} onPress={() => void openCase(selected.summary)}>Refresh dispute status</Button>
        </Surface>
      ) : null}
      {action ? (
        <BottomSheet visible title={action.kind === "revoke" ? "Revoke recipient consent" : action.kind === "authorize" ? "Authorize exact offer" : "Decline exact offer"}
          size="large" dismissible={!busy} onClose={closeAction}
          footer={<Button loading={busy} disabled={busy || stale || !confirmed || !/^\d{6}$/.test(walletPin) || !/^\d{6}$/.test(totp)} onPress={() => void confirmRecipientAction()}>
            {action.kind === "revoke" ? "Confirm revocation" : action.kind === "authorize" ? "Confirm authorization" : "Confirm decline"}
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">{moneyMinor(action.review.amount_minor ?? action.summary.amount_minor)}</NKText>
            <NKText>{`Offer expires ${exactTimestamp(action.review.expires_at ?? "")}`}</NKText>
            <NKText variant="caption">{`Exact terms fingerprint · ${action.review.terms_sha256}`}</NKText>
            <NKText variant="caption">The decision is bound to this amount, fingerprint, expiry and current recipient membership. The API requires a fresh authenticator proof and Wallet PIN for authorization, decline, and revocation.</NKText>
            <OnboardingCheckbox checked={confirmed} disabled={busy || stale} onChange={setConfirmed}
              label={action.kind === "authorize"
                ? `I authorize this exact compensation of ${moneyMinor(action.review.amount_minor ?? "0")}.`
                : action.kind === "decline" ? "I decline this exact compensation offer." : "I revoke my authorization for this exact offer."} />
            <PasswordField label="Wallet PIN" accessibilityLabel="Wallet PIN" value={walletPin} onChangeText={(value) => setWalletPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
              keyboardType="number-pad" maxLength={6} autoComplete="off" editable={!busy && !stale} />
            <TOTPInput label="Authenticator code" value={totp} onChange={setTotp} length={6} disabled={busy || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeAction}>Refresh participant case</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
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
