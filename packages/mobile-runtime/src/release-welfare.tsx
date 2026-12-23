import type {
  WelfareClientFundDiscoveryItem,
  WelfareFundDiscoveryItem,
  WelfareReviewQueueItem,
} from "@undugu/api";
import type { BusinessSessionView, WelfareFundProposalView, WelfareFundView, WelfareUseRequest, WelfareUseView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { WelfareContribution } from "./release-welfare-contribution";
import { PrivateEvidenceAmountForm } from "./private-evidence-amount-form";
import { useMobileSession } from "./session";
import { SessionTOTPInput as TOTPInput } from "./session-activity";
import { WelfareCaseEvidenceReview } from "./welfare-case-evidence-review";
import { WelfareBranchSettlement } from "./welfare-branch-settlement";
import { OpenWelfareProposal, WelfareFundSetup } from "./welfare-fund-setup";

type Formatter = (minor: string) => string;
type ClientFundSummary = Pick<
  WelfareClientFundDiscoveryItem,
  | "fund_id"
  | "purpose"
  | "target_minor"
  | "recognized_funding_minor"
  | "target_met"
  | "restricted_balance_minor"
  | "closes_at"
  | "state"
  | "allow_partial_before_target"
  | "residual_disposition"
  | "beneficiary_verified"
>;
type AdminQueueSummary = Omit<WelfareReviewQueueItem, "case_sha256">;
type AdminFundSummary = Pick<
  WelfareFundDiscoveryItem,
  | "proposal_id"
  | "group_id"
  | "purpose"
  | "target_minor"
  | "closes_at"
  | "state"
  | "recognized_funding_minor"
  | "target_met"
  | "restricted_balance_minor"
  | "beneficiary_verified"
  | "allow_partial_before_target"
  | "residual_handling"
  | "residual_disposition"
>;

function date(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? "Date unavailable" : parsed.toLocaleDateString();
}

function FundStatus({
  format,
  target,
  recognized,
  restricted,
  targetMet,
  closesAt,
  state,
  beneficiaryVerified,
  partial,
  residual,
}: {
  format: Formatter;
  target: string;
  recognized: string;
  restricted: string;
  targetMet: boolean;
  closesAt: string;
  state: string;
  beneficiaryVerified: boolean;
  partial: boolean;
  residual: "pay_verified_beneficiary" | null;
}) {
  return (
    <View style={{ gap: 5 }}>
      <NKText>Status: {state === "open" ? "Open" : state === "closed" ? "Closed" : "Proposed"}</NKText>
      <NKText>Target: {format(target)}</NKText>
      <NKText>Recognized funding: {format(recognized)}</NKText>
      <NKText>Ring-fenced balance: {format(restricted)}</NKText>
      <NKText>Target met: {targetMet ? "Yes" : "No"}</NKText>
      <NKText>Closes: {date(closesAt)}</NKText>
      <NKText>Beneficiary verification: {beneficiaryVerified ? "Verified" : "Not verified"}</NKText>
      <NKText>Partial payouts before target: {partial ? "Allowed by fund terms" : "Not allowed by fund terms"}</NKText>
      <NKText>Residual funds: {residual === "pay_verified_beneficiary" ? "Case-specific verified-beneficiary terms" : "Held for case-specific review"}</NKText>
    </View>
  );
}

export function ReleaseWelfare({ format, onContributed }: { format: Formatter; onContributed: () => void }) {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;

  if (audience === "client" && selected?.membership_id) {
    return <ClientWelfareDiscovery key={`${selected.session_id}:${selected.membership_id}`} format={format} onContributed={onContributed} />;
  }
  if (
    audience === "admin" && selected?.organization_id &&
    ["group_leader", "cbo_admin", "branch_admin"].includes(selected.role) &&
    selected.capabilities.includes("finance.contribution.manage")
  ) {
    return (
      <AdminWelfareAccess key={`${selected.session_id}:${selected.organization_id}`} selected={selected}
        groupId={selected.organization_id} format={format} />
    );
  }
  return null;
}

function AdminWelfareAccess({ selected, groupId, format }: {
  selected: BusinessSessionView; groupId: string; format: Formatter;
}) {
  const [fundRevision, setFundRevision] = useState(0);
  return (
    <>
      {selected.role === "group_leader" ? <WelfareFundSetup groupId={groupId}
        onChanged={() => setFundRevision((value) => value + 1)} /> : null}
      <AdminWelfareDiscovery selected={selected} format={format} fundRevision={fundRevision} />
      <WelfareBranchSettlement />
    </>
  );
}

function ClientWelfareDiscovery({ format, onContributed }: { format: Formatter; onContributed: () => void }) {
  const { services } = useMobileSession();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<{ items: ClientFundSummary[]; has_more: boolean; next_before_fund_id: string | null }>();
  const [cursor, setCursor] = useState<string>();
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [selectedFund, setSelectedFund] = useState<ClientFundSummary>();
  const detailsGeneration = useRef(0);
  const [disclosure, setDisclosure] = useState<{
    purpose: WelfareClientFundDiscoveryItem["purpose"];
    disclosure_sha256: string;
    target_minor: string;
    recognized_funding_minor: string;
    target_met: boolean;
    restricted_balance_minor: string;
    closes_at: string;
    state: "open" | "closed";
    allow_partial_before_target: boolean;
    residual_disposition: "pay_verified_beneficiary" | null;
  }>();
  const [detailLoading, setDetailLoading] = useState(false);
  const [pendingContribution, setPendingContribution] = useState(false);

  useEffect(() => {
    if (!open) return;
    let current = true;
    setLoading(true);
    setError(undefined);
    void services.welfareDiscovery.listClientFunds(25, cursor).then((result) => {
      if (!current) return;
      const items = result.items.map(({ fund_id, purpose, target_minor, recognized_funding_minor, target_met,
        restricted_balance_minor, closes_at, state, allow_partial_before_target,
        residual_disposition, beneficiary_verified }) => ({ fund_id, purpose, target_minor, recognized_funding_minor,
        target_met, restricted_balance_minor, closes_at, state, allow_partial_before_target,
        residual_disposition, beneficiary_verified }));
      setPage((previous) => cursor && previous
        ? { ...result, items: [...previous.items, ...items] }
        : { ...result, items });
    }).catch(() => {
      if (current) setError("Open welfare funds for your selected membership could not be loaded.");
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [cursor, open, reload, services.welfareDiscovery]);

  async function inspect(item: ClientFundSummary, refresh = false) {
    const generation = ++detailsGeneration.current;
    setSelectedFund(item);
    if (!refresh) setDisclosure(undefined);
    setDetailLoading(true);
    setError(undefined);
    try {
      const result = await services.welfareDiscovery.readClientDisclosure(item.fund_id);
      if (generation !== detailsGeneration.current) return;
      if (result.fund_id !== item.fund_id || result.purpose !== item.purpose || result.disclosure_sha256.length !== 64) {
        throw new Error("The fund disclosure does not match this selected fund.");
      }
      setDisclosure({
        purpose: result.purpose,
        disclosure_sha256: result.disclosure_sha256,
        target_minor: result.target_minor,
        recognized_funding_minor: result.recognized_funding_minor,
        target_met: result.target_met,
        restricted_balance_minor: result.restricted_balance_minor,
        closes_at: result.closes_at,
        state: result.state,
        allow_partial_before_target: result.allow_partial_before_target,
        residual_disposition: result.residual_disposition,
      });
    } catch {
      if (generation === detailsGeneration.current) setError("The selected welfare fund disclosure is unavailable. Refresh the fund list and try again.");
    } finally {
      if (generation === detailsGeneration.current) setDetailLoading(false);
    }
  }

  function closePanel() {
    if (pendingContribution) return;
    if (selectedFund) {
      detailsGeneration.current += 1;
      setDetailLoading(false);
      setSelectedFund(undefined);
      setDisclosure(undefined);
    } else setOpen(false);
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Welfare funds</NKText>
      <NKText tone="muted">View open, ring-fenced funds in your selected Group or CBO membership.</NKText>
      {!open ? <Button variant="secondary" onPress={() => { setCursor(undefined); setPage(undefined); setOpen(true); }}>
        View welfare funds
      </Button> : null}
      {open ? (
        <Surface style={{ gap: 10 }}>
          {selectedFund ? <NKText variant="subtitle">Welfare fund details</NKText> : null}
          <View style={{ gap: 10 }}>
            <NKText>Each fund keeps contributions for its stated purpose.</NKText>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {selectedFund ? (
              <>
                {detailLoading ? <NKText tone="muted">Loading fund disclosure…</NKText> : null}
                {disclosure ? (
                  <>
                    <NKText variant="label">{disclosure.purpose[0]?.toUpperCase()}{disclosure.purpose.slice(1)} welfare fund</NKText>
                    <NKText variant="caption">Fund reference · {selectedFund.fund_id.slice(0, 8).toUpperCase()}</NKText>
                    <FundStatus format={format} target={disclosure.target_minor}
                      recognized={disclosure.recognized_funding_minor} restricted={disclosure.restricted_balance_minor}
                      targetMet={disclosure.target_met} closesAt={disclosure.closes_at} state={disclosure.state}
                      beneficiaryVerified={selectedFund.beneficiary_verified}
                      partial={disclosure.allow_partial_before_target} residual={disclosure.residual_disposition} />
                    {disclosure.state === "open" ? (
                      <WelfareContribution key={selectedFund.fund_id} fundId={selectedFund.fund_id} purpose={disclosure.purpose}
                        disclosureDigest={disclosure.disclosure_sha256} format={format} onPendingChange={setPendingContribution}
                        onPosted={() => {
                          onContributed();
                          setCursor(undefined);
                          setReload((value) => value + 1);
                          void inspect(selectedFund, true);
                        }} />
                    ) : null}
                  </>
                ) : null}
              </>
            ) : (
              <>
                {loading && !page ? <NKText tone="muted">Loading welfare funds…</NKText> : null}
                {!loading && page?.items.length === 0 ? <NKText>No open welfare funds are available in this membership.</NKText> : null}
                {page?.items.map((item) => (
                  <Surface key={item.fund_id} style={{ gap: 6 }}>
                    <NKText variant="label">{item.purpose[0]?.toUpperCase()}{item.purpose.slice(1)} welfare fund</NKText>
                    <NKText variant="caption">Fund reference · {item.fund_id.slice(0, 8).toUpperCase()}</NKText>
                    <NKText>Ring-fenced balance: {format(item.restricted_balance_minor)}</NKText>
                    <NKText>Target met: {item.target_met ? "Yes" : "No"}</NKText>
                    <NKText>Closes: {date(item.closes_at)}</NKText>
                    <Button variant="secondary" disabled={detailLoading} onPress={() => void inspect(item)}>View fund details</Button>
                  </Surface>
                ))}
                {page?.next_before_fund_id ? <Button variant="secondary" disabled={loading}
                  onPress={() => setCursor(page.next_before_fund_id ?? undefined)}>Load more</Button> : null}
                {error ? <Button variant="secondary" disabled={loading} onPress={() => { setCursor(undefined); setReload((value) => value + 1); }}>Retry</Button> : null}
              </>
            )}
          </View>
          <Button variant="secondary" disabled={pendingContribution} onPress={closePanel}>
            {selectedFund ? "Back to funds" : "Close"}
          </Button>
        </Surface>
      ) : null}
    </Surface>
  );
}

function AdminWelfareDiscovery({
  selected,
  format,
  fundRevision,
}: {
  selected: BusinessSessionView;
  format: Formatter;
  fundRevision: number;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const isGroupLeader = selected.role === "group_leader";
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<{ items: AdminQueueSummary[]; has_more: boolean; next_before_case_id: string | null; review_side: "cbo" | "branch" }>();
  const [fundPage, setFundPage] = useState<{
    items: AdminFundSummary[];
    has_more: boolean;
    next_before_proposal_id: string | null;
  }>();
  const [cursor, setCursor] = useState<string>();
  const [reload, setReload] = useState(0);
  const [code, setCode] = useState("");
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [selectedFund, setSelectedFund] = useState<AdminFundSummary>();
  const [proposal, setProposal] = useState<WelfareFundProposalView>();
  const [draftUse, setDraftUse] = useState(false);
  const [requestedUse, setRequestedUse] = useState<WelfareUseView>();
  const [fundDetail, setFundDetail] = useState<WelfareFundView>();
  const [selectedCase, setSelectedCase] = useState<AdminQueueSummary>();
  const [caseDetail, setCaseDetail] = useState<WelfareUseView>();
  const [recordedReview, setRecordedReview] = useState(false);

  useEffect(() => {
    if (!open || !verified) return;
    let current = true;
    setLoading(true);
    setError(undefined);
    const request = isGroupLeader
      ? services.welfareDiscovery.listAdminGroupFunds(selected.organization_id ?? "", 25, cursor)
      : services.welfareDiscovery.listAdminReviewQueue(25, cursor);
    void request.then((result) => {
      if (!current) return;
      if (isGroupLeader) {
        const pageResult = result as { items: WelfareFundDiscoveryItem[]; has_more: boolean; next_before_proposal_id: string | null };
        const items = pageResult.items.map((item) => ({ ...item }));
        setFundPage((previous) => cursor && previous
          ? { ...pageResult, items: [...previous.items, ...items] }
          : { ...pageResult, items });
      } else {
        const pageResult = result as { items: WelfareReviewQueueItem[]; has_more: boolean; next_before_case_id: string | null; review_side: "cbo" | "branch" };
        const items = pageResult.items.map(({ case_sha256: _caseDigest, ...item }) => item);
        setPage((previous) => cursor && previous
          ? { ...pageResult, items: [...previous.items, ...items] }
          : { ...pageResult, items });
      }
    }).catch(() => {
      if (current) setError(isGroupLeader
        ? "Welfare proposals in the selected Group scope could not be loaded."
        : "The pending welfare review queue for your selected scope could not be loaded.");
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [cursor, fundRevision, isGroupLeader, open, reload, selected.organization_id, services.welfareDiscovery, verified]);

  async function verifyAndLoad() {
    if (!/^\d{6}$/.test(code) || loading) return;
    setLoading(true);
    setError(undefined);
    try {
      const proof = await proveBusinessTotp(code);
      setCode("");
      if (!proof?.verified) throw new Error("Authenticator verification failed.");
      setVerified(true);
      setCursor(undefined);
      setFundPage(undefined);
      setPage(undefined);
      setReload((value) => value + 1);
    } catch {
      setCode("");
      setError("Authenticator verification could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  async function inspectFund(item: AdminFundSummary) {
    setSelectedFund(item);
    setSelectedCase(undefined);
    setProposal(undefined);
    setFundDetail(undefined);
    setDraftUse(false);
    setRequestedUse(undefined);
    setDetailLoading(true);
    setError(undefined);
    try {
      if (item.state === "proposed") {
        setProposal(await services.welfareDiscovery.readAdminProposal(item.group_id, item.proposal_id));
      } else {
        setFundDetail(await services.welfareDiscovery.readAdminFund(item.group_id, item.proposal_id));
      }
    } catch {
      setError("The fund status could not be confirmed for this Group scope.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function inspectCase(item: AdminQueueSummary) {
    setSelectedCase(item);
    setSelectedFund(undefined);
    setCaseDetail(undefined);
    setRecordedReview(false);
    setDetailLoading(true);
    setError(undefined);
    try {
      const result = await services.welfareDiscovery.readAdminUseCase(item.group_id, item.proposal_id, item.case_id);
      if (result.case_id !== item.case_id || result.proposal_id !== item.proposal_id ||
          result.amount_minor !== item.amount_minor || result.kind !== item.kind) throw new Error("Case scope changed.");
      setCaseDetail(result);
    } catch {
      setError("This pending welfare case could not be confirmed in the selected Admin scope.");
    } finally {
      setDetailLoading(false);
    }
  }

  function closePanel() {
    if (selectedFund || selectedCase) {
      setSelectedFund(undefined);
      setProposal(undefined);
      setFundDetail(undefined);
      setDraftUse(false);
      setRequestedUse(undefined);
      setSelectedCase(undefined);
      setCaseDetail(undefined);
      if (recordedReview) {
        setCursor(undefined);
        setPage(undefined);
        setReload((value) => value + 1);
      }
    } else setOpen(false);
  }

  function openPanel() {
    setOpen(true);
    setVerified(false);
    setCode("");
    setPage(undefined);
    setFundPage(undefined);
    setCursor(undefined);
    setError(undefined);
  }

  const queuePage = page;
  const eligibleUse: WelfareUseRequest["kind"] | undefined =
    !selectedFund?.beneficiary_verified || !fundDetail || fundDetail.restricted_balance_minor === "0" ? undefined
      : fundDetail.state === "open" && Date.now() < Date.parse(fundDetail.closes_at) &&
        (fundDetail.target_met || selectedFund.allow_partial_before_target) ? "payout"
      : fundDetail.state === "closed" && selectedFund.residual_disposition === "pay_verified_beneficiary" ? "residual_beneficiary"
      : undefined;

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Welfare fund oversight</NKText>
      <NKText tone="muted">View ring-fenced fund status or cases awaiting independent CBO and Branch review.</NKText>
      {!open ? <Button variant="secondary" onPress={openPanel}>
        {isGroupLeader ? "View Group welfare funds" : "View welfare review queue"}
      </Button> : null}
      {open ? (
        <Surface style={{ gap: 10 }}>
          {selectedFund || selectedCase ? <NKText variant="subtitle">
            {selectedFund ? "Welfare fund status" : "Pending welfare case"}
          </NKText> : null}
          <View style={{ gap: 10 }}>
            {!verified ? (
              <>
                <NKText>Verify with your authenticator to read this scoped Admin information.</NKText>
                <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={loading} />
                <Button loading={loading} disabled={loading || code.length !== 6} onPress={() => void verifyAndLoad()}>Verify and load</Button>
              </>
            ) : selectedFund ? (
              <>
                <NKText>Purpose: {selectedFund.purpose}</NKText>
                <NKText>Beneficiary verification: {selectedFund.beneficiary_verified ? "Verified" : "Not verified"}</NKText>
                {detailLoading ? <NKText tone="muted">Confirming fund status…</NKText> : null}
                {fundDetail ? <FundStatus format={format} target={fundDetail.target_minor}
                  recognized={fundDetail.recognized_funding_minor} restricted={fundDetail.restricted_balance_minor}
                  targetMet={fundDetail.target_met} closesAt={fundDetail.closes_at} state={fundDetail.state}
                  beneficiaryVerified={selectedFund.beneficiary_verified}
                  partial={selectedFund.allow_partial_before_target} residual={selectedFund.residual_disposition} /> : null}
                {proposal ? <OpenWelfareProposal groupId={selectedFund.group_id} proposal={proposal} onOpened={(result) => {
                  setProposal(undefined);
                  setFundDetail(result);
                  setCursor(undefined);
                  setReload((value) => value + 1);
                }} /> : null}
                {eligibleUse && fundDetail && !requestedUse ? (
                  draftUse ? (
                    <PrivateEvidenceAmountForm
                      key={`${selectedFund.proposal_id}:${eligibleUse}`}
                      title={eligibleUse === "payout" ? "Welfare payout request" : "Welfare residual request"}
                      amountLabel="Amount in KES"
                      reviewLabel="Review welfare request"
                      submitLabel="Submit welfare request"
                      retryLabel="Retry this request"
                      reviewText={(minor) => `Request ${format(minor)} for the verified beneficiary. The CBO and Branch must each review this request.`}
                      retryMessage="The welfare request could not be confirmed. Retry this exact request to recover its case status."
                      maximumMinor={fundDetail.restricted_balance_minor}
                      upload={(image, minor, signal) => services.welfareDiscovery.uploadAdminUseEvidence(
                        selectedFund.group_id, selectedFund.proposal_id, eligibleUse, minor, image, signal,
                      )}
                      submitRequest={async (minor, evidence, key, signal) => {
                        const result = await services.welfareDiscovery.requestAdminUse(selectedFund.group_id,
                          selectedFund.proposal_id, { kind: eligibleUse, amount_minor: minor, ...evidence }, key, signal);
                        if (!signal.aborted) { setRequestedUse(result); setDraftUse(false); }
                      }}
                    />
                  ) : (
                    <Button variant="secondary" onPress={() => setDraftUse(true)}>
                      {eligibleUse === "payout" ? "Request welfare payout" : "Request use of residual funds"}
                    </Button>
                  )
                ) : null}
                {requestedUse ? (
                  <InlineAlert tone="success" message={`Welfare request recorded · ${requestedUse.state}`} />
                ) : null}
                {error ? <InlineAlert tone="danger" message={error} /> : null}
              </>
            ) : selectedCase ? (
              <>
                <NKText>Purpose: {selectedCase.purpose}</NKText>
                <NKText>Case type: {selectedCase.kind === "payout" ? "Verified-beneficiary payout" : "Residual beneficiary use"}</NKText>
                <NKText>Requested amount: {format(selectedCase.amount_minor)}</NKText>
                <NKText>Fund state: {selectedCase.fund_state}</NKText>
                <NKText>Restricted balance: {format(selectedCase.restricted_balance_minor)}</NKText>
                <NKText>Fund target met: {selectedCase.target_met ? "Yes" : "No"}</NKText>
                <NKText>Beneficiary verification: {selectedCase.beneficiary_verified ? "Verified" : "Not verified"}</NKText>
                <NKText>CBO review: {(caseDetail ? caseDetail.cbo_decision : selectedCase.cbo_decision) ?? "Pending"}</NKText>
                <NKText>Branch review: {(caseDetail ? caseDetail.branch_decision : selectedCase.branch_decision) ?? "Pending"}</NKText>
                {detailLoading ? <NKText tone="muted">Confirming case details…</NKText> : null}
                {caseDetail ? <>
                  <NKText>Case status: {caseDetail.state}</NKText>
                  <NKText>Requested: {date(caseDetail.requested_at)}</NKText>
                </> : null}
                <NKText>Every payout requires independent CBO and Branch reviews.</NKText>
                {caseDetail?.state === "pending" && queuePage &&
                  (queuePage.review_side === "cbo" ? caseDetail.cbo_decision : caseDetail.branch_decision) === null ? (
                  <WelfareCaseEvidenceReview
                    key={`${caseDetail.case_id}:${caseDetail.case_sha256}:${queuePage.review_side}`}
                    groupId={selectedCase.group_id} details={caseDetail} side={queuePage.review_side}
                    onRecorded={(result) => { setCaseDetail(result); setRecordedReview(true); }}
                  />
                ) : null}
                {recordedReview ? <InlineAlert tone="success" message="Your welfare review was recorded." /> : null}
                {error ? <InlineAlert tone="danger" message={error} /> : null}
              </>
            ) : isGroupLeader ? (
              <>
                {loading && !fundPage ? <NKText tone="muted">Loading selected Group proposals…</NKText> : null}
                {!loading && fundPage?.items.length === 0 ? <NKText>No welfare proposals were found for the selected Group.</NKText> : null}
                {fundPage?.items.map((item) => (
                  <Surface key={item.proposal_id} style={{ gap: 5 }}>
                    <NKText>Purpose: {item.purpose}</NKText>
                    <NKText>Status: {item.state}</NKText>
                    <NKText>Ring-fenced balance: {format(item.restricted_balance_minor)}</NKText>
                    <Button variant="secondary" disabled={detailLoading} onPress={() => void inspectFund(item)}>View fund status</Button>
                  </Surface>
                ))}
                {error ? <InlineAlert tone="danger" message={error} /> : null}
                {fundPage?.has_more && fundPage.next_before_proposal_id ? <Button variant="secondary" disabled={loading}
                  onPress={() => setCursor(fundPage.next_before_proposal_id ?? undefined)}>Load more</Button> : null}
              </>
            ) : (
              <>
                {loading && !queuePage ? <NKText tone="muted">Loading selected-side review queue…</NKText> : null}
                {!loading && queuePage?.items.length === 0 ? <NKText>No pending welfare cases await review in this scope.</NKText> : null}
                {queuePage?.items.map((item) => (
                  <Surface key={item.case_id} style={{ gap: 5 }}>
                    <NKText>Purpose: {item.purpose}</NKText>
                    <NKText>Requested amount: {format(item.amount_minor)}</NKText>
                    <NKText>Fund balance: {format(item.restricted_balance_minor)}</NKText>
                    <Button variant="secondary" disabled={detailLoading} onPress={() => void inspectCase(item)}>Review case status</Button>
                  </Surface>
                ))}
                {queuePage?.next_before_case_id ? <Button variant="secondary" disabled={loading}
                  onPress={() => setCursor(queuePage.next_before_case_id ?? undefined)}>Load more</Button> : null}
                {error ? <InlineAlert tone="danger" message={error} /> : null}
              </>
            )}
          </View>
          <Button variant="secondary" disabled={loading || detailLoading} onPress={closePanel}>
            {selectedFund || selectedCase ? "Back to list" : "Close"}
          </Button>
        </Surface>
      ) : null}
    </Surface>
  );
}
