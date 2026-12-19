import type {
  AdminCommunityResponse,
  BranchOutcome,
  CommunityOrganizationView,
  DisputeCompensationView,
  ExitReceipt,
  ExitStatus,
  FoundationOutcome,
  SuccessionClaimView,
  TransferDisputeReviewDecision,
  TransferDisputeReviewView,
  TransferView,
} from "@undugu/contracts";
import type { AdminTransferDisputeSummary, RequestCredential } from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { OnboardingCheckbox } from "./onboarding-chrome";
import { createMobileIdempotencyKey } from "./idempotency";
import { SessionTOTPInput as TOTPInput } from "./session-activity";
import { useMobileSession } from "./session";
import { FormerMemberLatePayoutReviewQueue } from "./former-member-late-payout-review";

type Decision = "approved" | "rejected";
type TransferReview = { item: TransferView; side: "source" | "destination"; decision: Decision };
type ExitReview = { item: ExitReceipt; status: ExitStatus; key: string };
type CompletedExit = { item: ExitReceipt; status: ExitStatus };
type SuccessionLane = "branch" | "foundation";
type SuccessionReview = {
  item: SuccessionClaimView;
  lane: SuccessionLane;
  outcome: BranchOutcome | FoundationOutcome;
  key: string;
};
type AdminDisputeAction =
  | { kind: "review"; item: TransferDisputeReviewView; decision: TransferDisputeReviewDecision["decision"] }
  | { kind: "settle"; item: TransferDisputeReviewView };

const TRANSFER_STATE: Record<TransferView["state"], string> = {
  pending: "Awaiting review",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const SUCCESSION_STATE: Record<SuccessionClaimView["state"], string> = {
  awaiting_branch_verification: "Awaiting Branch verification",
  awaiting_foundation_review: "Awaiting Foundation review",
  review_recorded: "Review recorded",
};

function shortId(value: string) {
  return `${value.slice(0, 8)}…${value.slice(-4)}`;
}

function shortFingerprint(value: string) {
  return `${value.slice(0, 12)}…${value.slice(-8)}`;
}

function caseDate(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toLocaleDateString() : "Date unavailable";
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
  return `KES ${negative ? "-" : ""}${(absolute / 100n).toLocaleString("en-KE")}.${String(absolute % 100n).padStart(2, "0")}`;
}

function currentTransferSide(item: TransferView, role: string, organizationId: string | null) {
  if (role === "branch_admin") {
    if (item.source_branch_id === organizationId) return "source" as const;
    if (item.destination_branch_id === organizationId) return "destination" as const;
  }
  if (role === "cbo_admin") {
    if (item.source_cbo_id === organizationId) return "source" as const;
    if (item.destination_cbo_id === organizationId) return "destination" as const;
  }
  return null;
}

function exitStatusLabel(status: ExitStatus["current_status"]) {
  switch (status) {
    case "resolution_required": return "Current checks found items needing resolution.";
    case "no_known_blockers": return "Current checks found no known blockers.";
    case "scope_changed": return "The membership or Branch scope changed.";
    case "withdrawn": return "The member withdrew this request.";
    case "completed": return "The member confirmed permanent exit and the membership is closed.";
  }
}

function requestChanged(failure: unknown) {
  if (!(failure instanceof Error) || !("status" in failure)) return false;
  const status = failure.status;
  return typeof status === "number" && (status === 403 || status === 404 || status === 409);
}

/** Actionable Admin queues backed by the current scoped FastAPI case contracts. */
export function ReleaseAdminCases() {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "admin" || !selected?.organization_id) return null;

  const available = {
    transfers: ["branch_admin", "cbo_admin"].includes(selected.role)
      && selected.capabilities.includes("memberships.manage"),
    exits: selected.role === "branch_admin"
      && selected.capabilities.includes("finance.contribution.manage"),
    succession: ["branch_admin", "foundation_admin"].includes(selected.role)
      && selected.capabilities.includes("finance.contribution.manage"),
    disputes: ["branch_admin", "foundation_admin"].includes(selected.role)
      && selected.capabilities.includes("finance.contribution.manage"),
    latePayouts: selected.role === "branch_admin"
      && selected.capabilities.includes("finance.contribution.manage")
      && process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT === "1",
  };
  if (!available.transfers && !available.exits && !available.succession && !available.disputes && !available.latePayouts) return null;

  return (
    <ReleaseAdminCaseWorkspace
      key={selected.session_id}
      organizationId={selected.organization_id}
      organizationName={selected.organization_name ?? "selected organization"}
      role={selected.role}
      available={available}
    />
  );
}

function ReleaseAdminCaseWorkspace({
  organizationId,
  organizationName,
  role,
  available,
}: {
  organizationId: string;
  organizationName: string;
  role: string;
  available: { transfers: boolean; exits: boolean; succession: boolean; disputes: boolean; latePayouts: boolean };
}) {
  const tabs = [
    ...(available.transfers ? [{ id: "transfers", label: "Membership transfers" }] : []),
    ...(available.exits ? [{ id: "exits", label: "Member exits" }] : []),
    ...(available.succession ? [{ id: "succession", label: "Succession evidence" }] : []),
    ...(available.disputes ? [{ id: "disputes", label: "Transfer disputes" }] : []),
    ...(available.latePayouts ? [{ id: "late-payouts", label: "Former-member payouts" }] : []),
  ];
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const activeTab = tabs.some((tab) => tab.id === active) ? active : tabs[0]?.id;

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">Release case reviews</NKText>
      <NKText variant="caption">Review access follows your selected {organizationName} Admin scope.</NKText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {tabs.map((tab) => (
          <Button key={tab.id} variant={activeTab === tab.id ? "primary" : "secondary"}
            onPress={() => setActive(tab.id)}>{tab.label}</Button>
        ))}
      </View>
      {activeTab === "transfers" ? <MembershipTransferQueue organizationId={organizationId} role={role} /> : null}
      {activeTab === "exits" ? <BranchExitQueue branchId={organizationId} /> : null}
      {activeTab === "succession" ? <SuccessionQueue organizationId={organizationId} role={role} /> : null}
      {activeTab === "disputes" ? <AdminTransferDisputeQueue /> : null}
      {activeTab === "late-payouts" ? <FormerMemberLatePayoutReviewQueue branchId={organizationId} /> : null}
    </Surface>
  );
}

function AdminTransferDisputeQueue() {
  const { services, proveBusinessTotp } = useMobileSession();
  const [items, setItems] = useState<AdminTransferDisputeSummary[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [listCode, setListCode] = useState("");
  const [listLoading, setListLoading] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selected, setSelected] = useState<TransferDisputeReviewView | null>(null);
  const [action, setAction] = useState<AdminDisputeAction | null>(null);
  const [code, setCode] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<DisputeCompensationView | null>(null);

  async function loadCases(cursor?: string) {
    if (listLoading || !/^\d{6}$/.test(listCode)) return;
    setListLoading(true);
    setLoadFailed(false);
    setError(null);
    let proved = false;
    try {
      await proveBusinessTotp(listCode);
      proved = true;
      const page = await services.releaseAdminCases.listTransferDisputes(cursor, 20);
      setItems((current) => cursor && current ? [...current, ...page.items] : page.items);
      setNextCursor(page.next_cursor);
      setListCode("");
    } catch {
      setLoadFailed(true);
      setError(proved
        ? "Scoped transfer disputes could not be loaded. Confirm your current Admin assignment and refresh."
        : "Authenticator verification could not be completed.");
    } finally {
      setListLoading(false);
    }
  }

  async function openCase(summary: AdminTransferDisputeSummary) {
    setLoadingDetail(true);
    setError(null);
    setReceipt(null);
    try {
      const current = await services.releaseAdminCases.readTransferDisputeReview(summary.dispute_id);
      if (current.dispute_id !== summary.dispute_id || current.transfer_id !== summary.transfer_id
        || current.amount_minor !== summary.amount_minor) {
        setError("The case no longer matches the scoped review receipt. Refresh the queue.");
        return;
      }
      setSelected(current);
      setStale(false);
    } catch {
      setError("This case could not be opened in your current reviewer scope. Load the scoped queue with fresh authenticator proof.");
    } finally {
      setLoadingDetail(false);
    }
  }

  function beginReview(item: TransferDisputeReviewView, decision: TransferDisputeReviewDecision["decision"]) {
    if (item.state !== "pending_review" || !item.provenance_sha256 || !item.amount_minor) return;
    setAction({ kind: "review", item, decision });
    setCode("");
    setConfirmed(false);
    setStale(false);
    setError(null);
  }

  function beginSettlement(item: TransferDisputeReviewView) {
    if (item.state !== "authorized" || !item.terms_sha256 || !item.expires_at || !item.amount_minor) return;
    setAction({ kind: "settle", item });
    setCode("");
    setConfirmed(false);
    setStale(false);
    setError(null);
  }

  async function confirmAction() {
    if (!action || busy || stale || !confirmed || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let proved = false;
    try {
      await proveBusinessTotp(code);
      proved = true;
      const current = await services.releaseAdminCases.readTransferDisputeReview(action.item.dispute_id);
      if (current.dispute_id !== action.item.dispute_id || current.transfer_id !== action.item.transfer_id
        || current.amount_minor !== action.item.amount_minor
        || current.provenance_sha256 !== action.item.provenance_sha256
        || current.review_scope_id !== action.item.review_scope_id
        || current.review_scope_kind !== action.item.review_scope_kind) {
        setStale(true);
        setError("The case provenance, amount, or review scope changed. Refresh the scoped queue.");
        return;
      }

      if (action.kind === "review") {
        if (current.state !== "pending_review" || !current.provenance_sha256 || !current.amount_minor) {
          setStale(true);
          setError("This case is no longer awaiting the same review. Refresh its status.");
          return;
        }
        const saved = await services.releaseAdminCases.reviewTransferDispute(action.item.dispute_id, {
          decision: action.decision,
          amount_minor: current.amount_minor,
          provenance_sha256: current.provenance_sha256,
        });
        setSelected(saved);
        setNotice(action.decision === "approved"
          ? "Independent scoped review recorded. The recipient must decide on the exact offer before settlement."
          : "Scoped review declined. No compensation was posted.");
      } else {
        if ((current.state !== "authorized" && current.state !== "settled")
          || !current.terms_sha256 || !current.expires_at || !current.amount_minor
          || current.terms_sha256 !== action.item.terms_sha256
          || current.expires_at !== action.item.expires_at) {
          setStale(true);
          setError("Recipient authorization, offer expiry, or exact terms changed. Refresh the case before settlement.");
          return;
        }
        const saved = await services.releaseAdminCases.compensateTransferDispute(action.item.dispute_id, {
          terms_sha256: current.terms_sha256,
        });
        if (saved.dispute_id !== action.item.dispute_id || saved.terms_sha256 !== current.terms_sha256
          || saved.amount_minor !== current.amount_minor || saved.state !== "compensated") {
          setStale(true);
          setError("The settlement receipt did not match the reviewed offer. Refresh the case and verify its status.");
          return;
        }
        setReceipt(saved);
        setSelected({ ...current, state: "settled" });
        setNotice("Exact recipient compensation is recorded as posted by the API.");
      }
      setAction(null);
      setConfirmed(false);
    } catch (failure) {
      if (!proved) setError("Authenticator verification could not be completed.");
      else if (requestChanged(failure)) {
        setStale(true);
        setError(action.kind === "settle"
          ? "FastAPI did not authorize settlement under the current reviewer, recipient consent, expiry, membership, or available-funds checks. Refresh the case before retrying."
          : "The case, reviewer assignment, or provenance changed. Refresh before continuing.");
      } else setError(action.kind === "settle"
        ? "Settlement could not be confirmed. Refresh the case; an exact retry uses the same case and offer fingerprint and cannot post twice."
        : "The review could not be confirmed. Refresh the case and check its current state.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  function closeAction() {
    if (busy) return;
    setAction(null);
    setCode("");
    setConfirmed(false);
    setError(null);
    if (stale) {
      setSelected(null);
      setItems(null);
      setNextCursor(null);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <NKText variant="label">Scoped transfer dispute reviews</NKText>
      <NKText variant="caption">The API lists only disputes assigned to your current Branch or Foundation reviewer scope. Independent review is enforced by FastAPI.</NKText>
      <TOTPInput label="Authenticator code to load scoped queue" value={listCode} onChange={setListCode} length={6} disabled={listLoading} />
      <Button variant="secondary" loading={listLoading} disabled={listLoading || !/^\d{6}$/.test(listCode)} onPress={() => void loadCases()}>
        Load scoped dispute queue
      </Button>
      {loadFailed ? <InlineAlert tone="danger" message={error ?? "The scoped dispute queue could not be loaded."} /> : null}
      {items?.length === 0 ? <StateCard state="empty" title="No disputes in this reviewer scope" /> : null}
      {items?.map((item) => (
        <Surface key={item.dispute_id} style={{ gap: 5 }}>
          <NKText variant="label">{`Transfer dispute · ${moneyMinor(item.amount_minor)}`}</NKText>
          <NKText variant="caption">{`Opened ${caseDate(item.opened_at)} · Transfer ${shortId(item.transfer_id)}`}</NKText>
          <Button variant="secondary" disabled={loadingDetail || busy} onPress={() => void openCase(item)}>{`Open dispute ${shortId(item.dispute_id)}`}</Button>
        </Surface>
      ))}
      {nextCursor ? (
        <View style={{ gap: 8 }}>
          <TOTPInput label="Fresh authenticator code for next page" value={listCode} onChange={setListCode} length={6} disabled={listLoading} />
          <Button variant="secondary" loading={listLoading} disabled={listLoading || !/^\d{6}$/.test(listCode)} onPress={() => void loadCases(nextCursor)}>
            Load more scoped disputes
          </Button>
        </View>
      ) : null}
      {loadingDetail ? <NKText tone="muted">Opening scoped case details…</NKText> : null}
      {error && !action && !loadFailed ? <InlineAlert tone="danger" message={error} /> : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {selected ? (
        <Surface style={{ gap: 7 }}>
          <NKText variant="label">{`Review status · ${selected.state.replaceAll("_", " ")}`}</NKText>
          <NKText>{`${moneyMinor(selected.amount_minor)} · ${selected.reason.replaceAll("_", " ")}`}</NKText>
          <NKText variant="caption">{`Original transfer ${shortId(selected.transfer_id)} · Review scope ${selected.review_scope_kind ?? "not routed"}`}</NKText>
          {selected.provenance_sha256 ? <NKText variant="caption">{`Provenance fingerprint · ${selected.provenance_sha256}`}</NKText> : null}
          {selected.terms_sha256 ? <NKText variant="caption">{`Exact offer fingerprint · ${selected.terms_sha256}`}</NKText> : null}
          {selected.expires_at ? <NKText variant="caption">{`Offer expires ${exactTimestamp(selected.expires_at)}`}</NKText> : null}
          {selected.state === "pending_unrouted" ? <InlineAlert tone="warning" message="No current authorized review scope is available for this case." /> : null}
          {selected.state === "pending_review" && selected.provenance_sha256 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Button disabled={busy} onPress={() => beginReview(selected, "approved")}>Approve exact offer for recipient review</Button>
              <Button variant="secondary" disabled={busy} onPress={() => beginReview(selected, "declined")}>Decline scoped review</Button>
            </View>
          ) : null}
          {selected.state === "awaiting_recipient" ? <InlineAlert tone="info" message="The exact offer awaits recipient authorization or decline. No settlement action is available yet." /> : null}
          {selected.state === "authorized" ? <Button disabled={busy} onPress={() => beginSettlement(selected)}>Review exact compensation settlement</Button> : null}
          {selected.state === "settled" ? <InlineAlert tone="success" message="The API reports this compensation as settled." /> : null}
          {selected.state === "revoked" || selected.state === "expired" || selected.state === "recipient_declined"
            ? <InlineAlert tone="warning" message="The recipient authorization is unavailable, declined, revoked, or expired. No settlement action is offered." /> : null}
          <Button variant="secondary" disabled={loadingDetail} onPress={() => {
            const summary = items?.find((item) => item.dispute_id === selected.dispute_id);
            if (summary) void openCase(summary);
          }}>Refresh scoped case</Button>
        </Surface>
      ) : null}
      {receipt ? (
        <Surface style={{ gap: 5 }}>
          <NKText variant="label">Compensation receipt</NKText>
          <NKText>{`${moneyMinor(receipt.amount_minor)} · posted ${caseDate(receipt.posted_at)}`}</NKText>
          <NKText variant="caption">{`Exact terms fingerprint · ${receipt.terms_sha256}`}</NKText>
          <NKText variant="caption">The API records a single compensation for this dispute. Do not submit a new case to retry it.</NKText>
        </Surface>
      ) : null}
      {action ? (
        <BottomSheet visible title={action.kind === "settle" ? "Confirm exact compensation" : action.decision === "approved" ? "Approve exact offer" : "Decline scoped review"}
          size="large" dismissible={!busy} onClose={closeAction}
          footer={<Button loading={busy} disabled={busy || stale || !confirmed || !/^\d{6}$/.test(code)} onPress={() => void confirmAction()}>
            {action.kind === "settle" ? "Post compensation" : action.decision === "approved" ? "Confirm review approval" : "Confirm review decline"}
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">{moneyMinor(action.item.amount_minor)}</NKText>
            <NKText>{`Dispute ${shortId(action.item.dispute_id)} · ${action.item.review_scope_kind ?? "unrouted"} review`}</NKText>
            {action.kind === "settle" ? (
              <>
                <NKText variant="caption">This posts the exact authorized compensation from the recipient’s wallet to the original sender. FastAPI rechecks recipient consent, offer expiry, current membership, your original reviewer assignment, debit limits and available funds.</NKText>
                <NKText variant="caption">Settlement is a ledger action. The API allows one compensation per dispute and returns the same receipt for an exact retry.</NKText>
                <NKText variant="caption">{`Full offer fingerprint · ${action.item.terms_sha256}`}</NKText>
                <NKText variant="caption">{`Offer expires ${exactTimestamp(action.item.expires_at ?? "")}`}</NKText>
              </>
            ) : (
              <>
                <NKText variant="caption">Review the original transfer provenance and this exact amount. Approval only presents the authorized offer to the recipient; it does not settle compensation.</NKText>
                <NKText variant="caption">{`Full provenance fingerprint · ${action.item.provenance_sha256}`}</NKText>
              </>
            )}
            <OnboardingCheckbox checked={confirmed} disabled={busy || stale} onChange={setConfirmed}
              label={action.kind === "settle"
                ? `I confirm posting exactly ${moneyMinor(action.item.amount_minor)} under this offer fingerprint.`
                : action.decision === "approved" ? `I independently reviewed and approve this exact ${moneyMinor(action.item.amount_minor)} offer for recipient consent.`
                  : "I confirm declining this scoped dispute review."} />
            <TOTPInput label="Fresh authenticator code" value={code} onChange={setCode} length={6} disabled={busy || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeAction}>Refresh case and start again</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
}

function MembershipTransferQueue({ organizationId, role }: { organizationId: string; role: string }) {
  const session = useMobileSession();
  const { services, proveBusinessTotp } = session;
  const [items, setItems] = useState<TransferView[] | null>(null);
  const [cursor, setCursor] = useState<string>();
  const [nextAfter, setNextAfter] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [review, setReview] = useState<TransferReview | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    void services.releaseAdminCases.listMembershipTransfers(cursor).then((page) => {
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

  async function beginReview(item: TransferView, decision: Decision) {
    setError(null);
    setNotice(null);
    const side = currentTransferSide(item, role, organizationId);
    if (!side || item.state !== "pending" || item.approved_sides.includes(side)) return;
    try {
      const current = await services.releaseAdminCases.readMembershipTransfer(item.transfer_id);
      if (current.state !== "pending" || current.approved_sides.includes(side)) {
        setError("This review changed. Refresh the queue and check the current scope.");
        reload();
        return;
      }
      setReview({ item: current, side, decision });
      setStale(false);
      setCode("");
    } catch {
      setError("This transfer could not be loaded. Refresh the queue before reviewing.");
    }
  }

  async function confirmReview() {
    if (!review || busy || stale || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let proved = false;
    try {
      await proveBusinessTotp(code);
      proved = true;
      const saved = await services.releaseAdminCases.reviewMembershipTransfer(review.item.transfer_id, {
        terms_sha256: review.item.terms_sha256,
        decision: review.decision,
      });
      setNotice(saved.state === "approved" ? "Membership transfer approved." : saved.state === "rejected"
        ? "Membership transfer rejected." : "Your organization’s review was recorded.");
      setReview(null);
      reload();
    } catch (failure) {
      if (!proved) setError("Authenticator verification could not be completed.");
      else if (requestChanged(failure)) {
        setStale(true);
        setError("The case, terms, or review scope changed. Refresh the queue before continuing.");
      } else setError("The decision could not be confirmed. Refresh the queue to check its current state.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  function closeReview() {
    if (busy) return;
    setReview(null);
    setError(null);
    setCode("");
    if (stale) reload();
    setStale(false);
  }

  return (
    <View style={{ gap: 10 }}>
      <NKText variant="label">Membership transfer decisions</NKText>
      <NKText variant="caption">Each transfer needs an independent decision from its source and destination authority. Approval may complete a transfer after the other side has approved.</NKText>
      <Button variant="secondary" disabled={loading} onPress={reload}>Refresh transfer queue</Button>
      {loading ? <NKText tone="muted">Loading transfers…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="Membership transfers could not be loaded for this scope." /> : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {error && !review ? <InlineAlert tone="danger" message={error} /> : null}
      {items?.length === 0 ? <StateCard state="empty" title="No membership transfers" /> : null}
      {items?.map((item) => {
        const side = currentTransferSide(item, role, organizationId);
        const alreadyReviewed = side !== null && item.approved_sides.includes(side);
        const canReview = side !== null && item.state === "pending" && !alreadyReviewed;
        const destinationSide = side === "source" ? "destination" : "source";
        const couldComplete = item.approved_sides.includes(destinationSide);
        return (
          <Surface key={item.transfer_id} style={{ gap: 6 }}>
            <NKText variant="label">Transfer {shortId(item.transfer_id)}</NKText>
            <NKText>{TRANSFER_STATE[item.state]} · {side ? `${side === "source" ? "Source" : "Destination"} review` : "Outside selected review side"}</NKText>
            <NKText variant="caption">{`Source Branch ${shortId(item.source_branch_id)} · Destination Branch ${shortId(item.destination_branch_id)}`}</NKText>
            <NKText variant="caption">{`Source CBO ${shortId(item.source_cbo_id)} · Destination CBO ${shortId(item.destination_cbo_id)}`}</NKText>
            <NKText variant="caption">{`Other side: ${item.approved_sides.includes(destinationSide) ? "approved" : "not yet approved"} · Requested ${caseDate(item.requested_at)}`}</NKText>
            {alreadyReviewed ? <NKText variant="caption">Your side has already approved this transfer.</NKText> : null}
            {canReview ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Button disabled={loading || busy} onPress={() => void beginReview(item, "approved")}>Approve transfer</Button>
                <Button variant="secondary" disabled={loading || busy} onPress={() => void beginReview(item, "rejected")}>Reject transfer</Button>
                {couldComplete ? <NKText variant="caption">Your approval can complete the transfer.</NKText> : null}
              </View>
            ) : null}
          </Surface>
        );
      })}
      {nextAfter && !loadFailed ? <Button variant="secondary" disabled={loading} onPress={() => setCursor(nextAfter)}>Load more transfers</Button> : null}
      {review ? (
        <BottomSheet visible title={review.decision === "approved" ? "Approve transfer" : "Reject transfer"}
          size="large" dismissible={!busy} onClose={closeReview}
          footer={<Button loading={busy} disabled={busy || stale || !/^\d{6}$/.test(code)} onPress={() => void confirmReview()}>
            Confirm {review.decision === "approved" ? "approval" : "rejection"}
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">{`Transfer ${shortId(review.item.transfer_id)}`}</NKText>
            <NKText>{`Your decision applies to the ${review.side} side.`}</NKText>
            <NKText variant="caption">{`Terms fingerprint · ${shortFingerprint(review.item.terms_sha256)}`}</NKText>
            {review.decision === "approved" && review.item.approved_sides.includes(review.side === "source" ? "destination" : "source")
              ? <InlineAlert tone="warning" message="The other side has approved. This approval can complete the transfer." /> : null}
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeReview}>Refresh queue</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
}

function BranchExitQueue({ branchId }: { branchId: string }) {
  const { audience, state, services, proveBusinessTotp } = useMobileSession();
  const business = state.kind === "business" ? state.session : null;
  const active = audience === "admin" && business?.purpose === "business"
    && business.role === "branch_admin" && business.organization_id === branchId
    && business.capabilities.includes("finance.contribution.manage");
  const snapshot = active && business ? JSON.stringify([
    audience, business.session_id, business.user_id, business.assignment_id,
    business.membership_id, business.organization_id, business.role,
    [...business.capabilities].sort(),
  ]) : "inactive";
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const mounted = useRef(false);
  const operationLock = useRef<symbol | null>(null);
  const [items, setItems] = useState<ExitReceipt[] | null>(null);
  const [cursor, setCursor] = useState<string>();
  const [nextAfter, setNextAfter] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [review, setReview] = useState<ExitReview | null>(null);
  const [completedExit, setCompletedExit] = useState<CompletedExit | null>(null);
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
    if (!saved || saved.purpose !== "business" || saved.audience !== "admin"
      || saved.session_id !== business?.session_id || saved.user_id !== business?.user_id
      || saved.access_token !== credential.accessToken) return null;
    credential.assertCurrent();
    return credential;
  }

  async function guardCredential(expected: string, credential: RequestCredential) {
    if (!isCurrentIntent(expected)) return false;
    const saved = await services.sessionManager.get();
    if (!isCurrentIntent(expected)) return false;
    if (!saved || saved.purpose !== "business" || saved.audience !== "admin"
      || saved.session_id !== business?.session_id || saved.user_id !== business?.user_id
      || saved.access_token !== credential.accessToken) return false;
    try { credential.assertCurrent(); } catch { return false; }
    return isCurrentIntent(expected);
  }

  function acquireOperation() {
    if (operationLock.current) return null;
    const token = Symbol("branch-exit-operation");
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
    setItems(null);
    setCursor(undefined);
    setNextAfter(null);
    setLoading(true);
    setLoadFailed(false);
    setReview(null);
    setCompletedExit(null);
    setCode("");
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
        if (!credential || !(await guardCredential(intent, credential))) return;
        const page = await services.releaseAdminCases.listBranchExitCases(branchId, cursor, 20, credential);
        if (!active || !(await guardCredential(intent, credential))) return;
        if (page.items.some((item) => item.branch_id !== branchId)) {
          setLoadFailed(true);
          return;
        }
        setItems((current) => cursor && current ? [...current, ...page.items] : page.items);
        setNextAfter(page.next_after);
      } catch {
        if (active && isCurrentIntent(intent)) setLoadFailed(true);
      } finally {
        if (active && isCurrentIntent(intent)) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [branchId, cursor, refresh, services, snapshot]);

  function reload() {
    setItems(null);
    setCursor(undefined);
    setNextAfter(null);
    setRefresh((value) => value + 1);
  }

  async function beginReview(item: ExitReceipt) {
    const operation = acquireOperation();
    if (!operation) return;
    const intent = snapshot;
    setOpening(true);
    setError(null);
    setNotice(null);
    try {
      const credential = await captureCredential(intent);
      if (!credential || !(await guardCredential(intent, credential))) return;
      if (!active || branchId !== business?.organization_id || item.branch_id !== branchId) {
        setError("This exit case is outside your current Branch assignment.");
        return;
      }
      const status = await services.releaseAdminCases.readBranchExitCase(branchId, item.case_id, credential);
      if (!(await guardCredential(intent, credential))) return;
      if (status.branch_id === branchId && status.case_id === item.case_id
        && status.membership_id === item.membership_id && status.requested_at === item.requested_at
        && status.current_status === "completed" && status.completion) {
        setCompletedExit({ item, status });
        return;
      }
      if (status.branch_id !== branchId || status.case_id !== item.case_id
        || status.membership_id !== item.membership_id || status.requested_at !== item.requested_at
        || status.current_status === "withdrawn" || status.current_status === "scope_changed"
        || status.next_review_number === null || !status.checklist_sha256) {
        setError("This case is not reviewable in its current Branch scope. Refresh the queue.");
        reload();
        return;
      }
      setReview({ item, status, key: createMobileIdempotencyKey() });
      setStale(false);
      setCode("");
    } catch {
      if (isCurrentIntent(intent)) setError("The current exit preflight could not be loaded. Refresh the queue before reviewing.");
    } finally {
      releaseOperation(operation, true);
    }
  }

  async function confirmReview() {
    const action = review;
    const codeAtStart = code;
    const operation = acquireOperation();
    if (!action || !operation || busy || stale || !/^[0-9]{6}$/.test(codeAtStart)) {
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
      const current = await services.releaseAdminCases.readBranchExitCase(branchId, action.item.case_id, credential);
      if (!(await guardCredential(intent, credential))) return;
      if (current.branch_id !== branchId || current.case_id !== action.item.case_id
        || current.membership_id !== action.item.membership_id
        || current.requested_at !== action.item.requested_at
        || current.branch_id !== business?.organization_id
        || current.next_review_number !== action.status.next_review_number
        || current.checklist_sha256 !== action.status.checklist_sha256
        || current.current_status === "completed" || current.current_status === "withdrawn"
        || current.current_status === "scope_changed") {
        setStale(true);
        setError("The case, membership scope, review revision, or checklist changed. Refresh before reviewing.");
        return;
      }
      const proof = await proveBusinessTotp(codeAtStart);
      if (proof?.verified !== true || !(await guardCredential(intent, credential))) {
        if (proof?.verified !== true && await guardCredential(intent, credential))
          setError("Authenticator verification could not be completed.");
        return;
      }
      proved = true;
      const result = await services.releaseAdminCases.reviewMemberExit(action.status.branch_id, action.item.case_id, {
        expected_review_number: action.status.next_review_number!,
        expected_checklist_sha256: action.status.checklist_sha256!,
      }, action.key, credential);
      if (!(await guardCredential(intent, credential))) return;
      if (result.case_id !== action.item.case_id
        || result.review_number !== action.status.next_review_number
        || result.checklist_sha256 !== action.status.checklist_sha256
        || (result.outcome !== "reviewed_clear" && result.outcome !== "resolution_required")) {
        setStale(true);
        setError("The review receipt did not match this case, Branch assignment, revision, or checklist. Refresh the queue.");
        return;
      }
      const saved = await services.releaseAdminCases.readBranchExitCase(branchId, action.item.case_id, credential);
      if (!(await guardCredential(intent, credential))) return;
      const expectedStatus = result.outcome === "reviewed_clear" ? "no_known_blockers" : "resolution_required";
      if (saved.case_id !== action.item.case_id || saved.branch_id !== branchId
        || saved.membership_id !== action.item.membership_id || saved.requested_at !== action.item.requested_at
        || saved.latest_review?.case_id !== result.case_id
        || saved.latest_review.review_number !== result.review_number
        || saved.latest_review.checklist_sha256 !== result.checklist_sha256
        || saved.latest_review.outcome !== result.outcome || saved.current_status !== expectedStatus) {
        setStale(true);
        setError("The saved review did not match this Branch case. Refresh the queue and check its current status.");
        return;
      }
      setNotice(result.outcome === "reviewed_clear"
        ? "The Branch preflight recorded no known blockers at review time."
        : "The Branch preflight recorded that the member has items needing resolution.");
      setReview(null);
      reload();
    } catch (failure) {
      if (!isCurrentIntent(intent)) return;
      if (!proved) setError("Authenticator verification could not be completed.");
      else if (requestChanged(failure)) {
        setStale(true);
        setError("The case, checklist, or Branch scope changed. Refresh and review the current preflight.");
      } else setError("The preflight result could not be confirmed. Refresh the queue to check its current state.");
    } finally {
      if (isCurrentIntent(intent)) setCode("");
      releaseOperation(operation, false);
    }
  }

  function closeReview() {
    if (busy) return;
    setReview(null);
    setError(null);
    setCode("");
    if (stale) reload();
    setStale(false);
  }

  return (
    <View style={{ gap: 10 }}>
      <NKText variant="label">Branch exit preflight</NKText>
      <NKText variant="caption">The review records a current checklist result. It does not settle or pay out funds.</NKText>
      <Button variant="secondary" disabled={loading || opening || busy} onPress={reload}>Refresh exit requests</Button>
      {loading ? <NKText tone="muted">Loading exit requests…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="Exit requests could not be loaded for this Branch." /> : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {error && !review ? <InlineAlert tone="danger" message={error} /> : null}
      {items?.length === 0 ? <StateCard state="empty" title="No member exit requests" /> : null}
      {items?.map((item) => (
        <Surface key={item.case_id} style={{ gap: 6 }}>
          <NKText variant="label">Exit case {shortId(item.case_id)}</NKText>
          <NKText variant="caption">{`Membership ${shortId(item.membership_id)} · Requested ${caseDate(item.requested_at)}`}</NKText>
          <Button variant="secondary" disabled={loading || opening || busy} onPress={() => void beginReview(item)}>Read current exit status</Button>
        </Surface>
      ))}
      {nextAfter && !loadFailed ? <Button variant="secondary" disabled={loading || opening || busy} onPress={() => setCursor(nextAfter)}>Load more exit requests</Button> : null}
      {review ? (
        <BottomSheet visible title="Branch exit preflight" size="large" dismissible={!busy && !opening} onClose={closeReview}
          footer={<Button loading={busy} disabled={busy || opening || stale || !/^[0-9]{6}$/.test(code)} onPress={() => void confirmReview()}>
            Record preflight review
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">{`Exit case ${shortId(review.item.case_id)}`}</NKText>
            <NKText>{exitStatusLabel(review.status.current_status)}</NKText>
            {review.status.latest_review ? <NKText variant="caption">
              {`Last reviewed ${caseDate(review.status.latest_review.reviewed_at)} · ${review.status.latest_review.outcome === "reviewed_clear" ? "no known blockers then" : "resolution required then"}`}
            </NKText> : null}
            <NKText variant="caption">The API checks current financial obligations when this review is recorded.</NKText>
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || opening || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeReview}>Refresh queue</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
      {completedExit ? (
        <BottomSheet visible title="Voluntary exit completed" size="large" dismissible onClose={() => setCompletedExit(null)}>
          <View style={{ gap: 10 }}>
            <NKText variant="label">The member confirmed permanent closure.</NKText>
            <NKText>{exitStatusLabel(completedExit.status.current_status)}</NKText>
            <NKText variant="caption">
              Review {completedExit.status.completion?.review_number ?? "unavailable"} · completed {
                completedExit.status.completion
                  ? caseDate(completedExit.status.completion.completed_at)
                  : "time unavailable"
              }
            </NKText>
            {completedExit.status.latest_review ? <NKText variant="caption">
              Branch review {completedExit.status.latest_review.review_number} · {completedExit.status.latest_review.outcome}
            </NKText> : null}
            <Button variant="secondary" onPress={() => setCompletedExit(null)}>Close status</Button>
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
}

function SuccessionQueue({ organizationId, role }: { organizationId: string; role: string }) {
  const session = useMobileSession();
  const { services, proveBusinessTotp } = session;
  const readCommunity = useRef(session.readCommunity);
  readCommunity.current = session.readCommunity;
  const foundationAdmin = role === "foundation_admin";
  const [branches, setBranches] = useState<CommunityOrganizationView[] | null>(null);
  const [branchCursor, setBranchCursor] = useState<string>();
  const [branchesFailed, setBranchesFailed] = useState(false);
  const [branchLoading, setBranchLoading] = useState(false);
  const [branchId, setBranchId] = useState(foundationAdmin ? "" : organizationId);
  const [items, setItems] = useState<SuccessionClaimView[] | null>(null);
  const [cursor, setCursor] = useState<string>();
  const [nextAfter, setNextAfter] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [review, setReview] = useState<SuccessionReview | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!foundationAdmin) return;
    let active = true;
    setBranchLoading(true);
    setBranchesFailed(false);
    void readCommunity.current(branchCursor, 100, undefined, "branch").then((result) => {
      if (!active) return;
      const page = result && "organizations" in result ? result as AdminCommunityResponse : null;
      if (!page || page.role !== "foundation_admin") {
        setBranchesFailed(true);
        return;
      }
      setBranches((current) => branchCursor && current
        ? [...current, ...page.organizations.filter((org) => !current.some((previous) => previous.id === org.id))]
        : page.organizations);
      setBranchCursor(page.next_cursor ?? undefined);
    }).catch(() => {
      if (active) setBranchesFailed(true);
    }).finally(() => {
      if (active) setBranchLoading(false);
    });
    return () => { active = false; };
  }, [branchCursor, foundationAdmin]);

  useEffect(() => {
    if (!branchId) return;
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    void services.releaseAdminCases.listSuccessionClaims(branchId, cursor).then((page) => {
      if (!active) return;
      setItems((current) => cursor && current ? [...current, ...page.items] : page.items);
      setNextAfter(page.next_after);
    }).catch(() => {
      if (active) setLoadFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [branchId, cursor, refresh, services]);

  function reload() {
    setItems(null);
    setCursor(undefined);
    setNextAfter(null);
    setRefresh((value) => value + 1);
  }

  function chooseBranch(id: string) {
    if (branchId === id) return;
    setBranchId(id);
    setItems(null);
    setCursor(undefined);
    setNextAfter(null);
    setReview(null);
    setError(null);
  }

  async function beginReview(item: SuccessionClaimView, lane: SuccessionLane, outcome: BranchOutcome | FoundationOutcome) {
    setError(null);
    setNotice(null);
    try {
      const current = await services.releaseAdminCases.readSuccessionClaim(item.branch_id, item.claim_id);
      const expectedState = lane === "branch" ? "awaiting_branch_verification" : "awaiting_foundation_review";
      if (current.claim_id !== item.claim_id || current.branch_id !== branchId || current.state !== expectedState) {
        setError("This evidence review changed. Refresh the selected Branch queue.");
        reload();
        return;
      }
      setReview({ item: current, lane, outcome, key: createMobileIdempotencyKey() });
      setStale(false);
      setCode("");
    } catch {
      setError("The current succession claim could not be loaded. Refresh before reviewing.");
    }
  }

  async function confirmReview() {
    if (!review || busy || stale || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let proved = false;
    try {
      await proveBusinessTotp(code);
      proved = true;
      if (review.lane === "branch") {
        await services.releaseAdminCases.verifySuccessionEvidence(review.item.branch_id, review.item.claim_id, {
          terms_sha256: review.item.terms_sha256,
          outcome: review.outcome as BranchOutcome,
        }, review.key);
      } else {
        await services.releaseAdminCases.reviewSuccessionEvidence(review.item.branch_id, review.item.claim_id, {
          terms_sha256: review.item.terms_sha256,
          outcome: review.outcome as FoundationOutcome,
        }, review.key);
      }
      setNotice(review.lane === "branch" ? "Branch evidence outcome recorded." : "Independent Foundation outcome recorded.");
      setReview(null);
      reload();
    } catch (failure) {
      if (!proved) setError("Authenticator verification could not be completed.");
      else if (requestChanged(failure)) {
        setStale(true);
        setError("The claim, exact terms, or review scope changed. Refresh and review the current case.");
      } else setError("The evidence outcome could not be confirmed. Refresh the queue to check its current state.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  function closeReview() {
    if (busy) return;
    setReview(null);
    setError(null);
    setCode("");
    if (stale) reload();
    setStale(false);
  }

  const branchOptions = (branches ?? []).filter((org) => org.kind === "branch");

  return (
    <View style={{ gap: 10 }}>
      <NKText variant="label">Succession evidence reviews</NKText>
      <InlineAlert tone="warning" message="Private evidence files are not displayed here. Verify evidence through an authorized private channel before recording an outcome." />
      {foundationAdmin ? (
        <View style={{ gap: 8 }}>
          <NKText variant="caption">Choose a Branch in your Foundation scope.</NKText>
          {branchLoading && !branches ? <NKText tone="muted">Loading Branches…</NKText> : null}
          {branchesFailed ? <InlineAlert tone="danger" message="Branches could not be discovered in this Foundation scope." /> : null}
          {branchOptions.map((branch) => (
            <Button key={branch.id} variant={branchId === branch.id ? "primary" : "secondary"}
              onPress={() => chooseBranch(branch.id)}>{branch.name}</Button>
          ))}
        </View>
      ) : null}
      {branchId ? <Button variant="secondary" disabled={loading} onPress={reload}>Refresh succession cases</Button> : null}
      {loading ? <NKText tone="muted">Loading succession cases…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="Succession cases could not be loaded for this Branch." /> : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {error && !review ? <InlineAlert tone="danger" message={error} /> : null}
      {items?.length === 0 ? <StateCard state="empty" title="No succession claims" /> : null}
      {items?.map((item) => {
        const canBranchVerify = role === "branch_admin" && item.state === "awaiting_branch_verification";
        const canFoundationReview = role === "foundation_admin" && item.state === "awaiting_foundation_review";
        const foundationOutcomes: FoundationOutcome[] = item.branch_outcome === "verified"
          ? ["evidence_reviewed", "insufficient_evidence", "needs_legal_review"]
          : ["insufficient_evidence", "needs_legal_review"];
        return (
          <Surface key={item.claim_id} style={{ gap: 6 }}>
            <NKText variant="label">Succession claim {shortId(item.claim_id)}</NKText>
            <NKText>{SUCCESSION_STATE[item.state]}</NKText>
            <NKText variant="caption">{`Opened ${caseDate(item.opened_at)} · Evidence fingerprint ${shortFingerprint(item.private_evidence_sha256)}`}</NKText>
            {item.branch_outcome ? <NKText variant="caption">{`Branch outcome · ${item.branch_outcome.replaceAll("_", " ")}`}</NKText> : null}
            {item.foundation_outcome ? <NKText variant="caption">{`Foundation outcome · ${item.foundation_outcome.replaceAll("_", " ")}`}</NKText> : null}
            {canBranchVerify ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Button disabled={loading || busy} onPress={() => void beginReview(item, "branch", "verified")}>Verified</Button>
                <Button variant="secondary" disabled={loading || busy} onPress={() => void beginReview(item, "branch", "unable_to_verify")}>Unable to verify</Button>
              </View>
            ) : null}
            {canFoundationReview ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {foundationOutcomes.map((outcome) => (
                  <Button key={outcome} variant={outcome === "evidence_reviewed" ? "primary" : "secondary"}
                    disabled={loading || busy}
                    onPress={() => void beginReview(item, "foundation", outcome)}>
                    {outcome === "evidence_reviewed" ? "Evidence reviewed" : outcome === "insufficient_evidence" ? "Insufficient evidence" : "Needs legal review"}
                  </Button>
                ))}
              </View>
            ) : null}
          </Surface>
        );
      })}
      {nextAfter && !loadFailed ? <Button variant="secondary" disabled={loading} onPress={() => setCursor(nextAfter)}>Load more succession cases</Button> : null}
      {review ? (
        <BottomSheet visible title={review.lane === "branch" ? "Verify succession evidence" : "Independent Foundation review"}
          size="large" dismissible={!busy} onClose={closeReview}
          footer={<Button loading={busy} disabled={busy || stale || !/^\d{6}$/.test(code)} onPress={() => void confirmReview()}>
            Record outcome
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">{`Claim ${shortId(review.item.claim_id)}`}</NKText>
            <NKText>{`Selected outcome · ${review.outcome.replaceAll("_", " ")}`}</NKText>
            <NKText variant="caption">{`Exact review fingerprint · ${shortFingerprint(review.item.terms_sha256)}`}</NKText>
            {review.lane === "foundation" ? <NKText variant="caption">Foundation reviewers must be independent from the member, request opener, and Branch reviewer.</NKText> : null}
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeReview}>Refresh Branch queue</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
}
