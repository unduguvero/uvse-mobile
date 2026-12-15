import type {
  AdminCommunityResponse,
  BranchOutcome,
  CommunityOrganizationView,
  ExitReceipt,
  ExitStatus,
  FoundationOutcome,
  SuccessionClaimView,
  TransferView,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { SessionTOTPInput as TOTPInput } from "./session-activity";
import { useMobileSession } from "./session";

type Decision = "approved" | "rejected";
type TransferReview = { item: TransferView; side: "source" | "destination"; decision: Decision };
type ExitReview = { item: ExitReceipt; status: ExitStatus; key: string };
type SuccessionLane = "branch" | "foundation";
type SuccessionReview = {
  item: SuccessionClaimView;
  lane: SuccessionLane;
  outcome: BranchOutcome | FoundationOutcome;
  key: string;
};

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
  };
  if (!available.transfers && !available.exits && !available.succession) return null;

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
  available: { transfers: boolean; exits: boolean; succession: boolean };
}) {
  const tabs = [
    ...(available.transfers ? [{ id: "transfers", label: "Membership transfers" }] : []),
    ...(available.exits ? [{ id: "exits", label: "Member exits" }] : []),
    ...(available.succession ? [{ id: "succession", label: "Succession evidence" }] : []),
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
    </Surface>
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
  const { services, proveBusinessTotp } = useMobileSession();
  const [items, setItems] = useState<ExitReceipt[] | null>(null);
  const [cursor, setCursor] = useState<string>();
  const [nextAfter, setNextAfter] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [review, setReview] = useState<ExitReview | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    void services.releaseAdminCases.listBranchExitCases(branchId, cursor).then((page) => {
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

  async function beginReview(item: ExitReceipt) {
    setError(null);
    setNotice(null);
    try {
      const status = await services.releaseAdminCases.readBranchExitCase(branchId, item.case_id);
      if (status.branch_id !== branchId || status.case_id !== item.case_id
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
      setError("The current exit preflight could not be loaded. Refresh the queue before reviewing.");
    }
  }

  async function confirmReview() {
    if (!review || busy || stale || !/^[0-9]{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let proved = false;
    try {
      await proveBusinessTotp(code);
      proved = true;
      const result = await services.releaseAdminCases.reviewMemberExit(review.status.branch_id, review.item.case_id, {
        expected_review_number: review.status.next_review_number!,
        expected_checklist_sha256: review.status.checklist_sha256!,
      }, review.key);
      setNotice(result.outcome === "reviewed_clear"
        ? "The Branch preflight recorded no known blockers at review time."
        : "The Branch preflight recorded that the member has items needing resolution.");
      setReview(null);
      reload();
    } catch (failure) {
      if (!proved) setError("Authenticator verification could not be completed.");
      else if (requestChanged(failure)) {
        setStale(true);
        setError("The case, checklist, or Branch scope changed. Refresh and review the current preflight.");
      } else setError("The preflight result could not be confirmed. Refresh the queue to check its current state.");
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
      <NKText variant="label">Branch exit preflight</NKText>
      <NKText variant="caption">The review records a current checklist result. It does not settle or pay out funds.</NKText>
      <Button variant="secondary" disabled={loading} onPress={reload}>Refresh exit requests</Button>
      {loading ? <NKText tone="muted">Loading exit requests…</NKText> : null}
      {loadFailed ? <InlineAlert tone="danger" message="Exit requests could not be loaded for this Branch." /> : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {error && !review ? <InlineAlert tone="danger" message={error} /> : null}
      {items?.length === 0 ? <StateCard state="empty" title="No member exit requests" /> : null}
      {items?.map((item) => (
        <Surface key={item.case_id} style={{ gap: 6 }}>
          <NKText variant="label">Exit case {shortId(item.case_id)}</NKText>
          <NKText variant="caption">{`Membership ${shortId(item.membership_id)} · Requested ${caseDate(item.requested_at)}`}</NKText>
          <Button variant="secondary" disabled={loading || busy} onPress={() => void beginReview(item)}>Load current preflight</Button>
        </Surface>
      ))}
      {nextAfter && !loadFailed ? <Button variant="secondary" disabled={loading} onPress={() => setCursor(nextAfter)}>Load more exit requests</Button> : null}
      {review ? (
        <BottomSheet visible title="Branch exit preflight" size="large" dismissible={!busy} onClose={closeReview}
          footer={<Button loading={busy} disabled={busy || stale || !/^[0-9]{6}$/.test(code)} onPress={() => void confirmReview()}>
            Record preflight review
          </Button>}>
          <View style={{ gap: 12 }}>
            <NKText variant="label">{`Exit case ${shortId(review.item.case_id)}`}</NKText>
            <NKText>{exitStatusLabel(review.status.current_status)}</NKText>
            {review.status.latest_review ? <NKText variant="caption">
              {`Last reviewed ${caseDate(review.status.latest_review.reviewed_at)} · ${review.status.latest_review.outcome === "reviewed_clear" ? "no known blockers then" : "resolution required then"}`}
            </NKText> : null}
            <NKText variant="caption">The API checks current financial obligations when this review is recorded.</NKText>
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeReview}>Refresh queue</Button> : null}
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
