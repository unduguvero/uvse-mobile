import { ApiError, type CapitalRedemptionFunding } from "@undugu/api";
import type {
  AdminCommunityResponse,
  BusinessSessionView,
  OpenApiOperations,
  RedemptionQuoteView,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { OnboardingCheckbox } from "./onboarding-chrome";
import { useMobileSession } from "./session";
import { AdminDividendQueue } from "./admin-dividend-queue";
import { CapitalRedemptionFundingRequest, CapitalRedemptionFundingReview } from "./capital-redemption-funding-actions";
import type { CapitalPdfRenderer } from "./private-capital-evidence";
import { SessionTOTPInput as TOTPInput } from "./session-activity";
import { presentCapitalIssuer, type CapitalIssuerLookup, type CapitalIssuerScope } from "./admin-capital-issuer";

type Format = (minor: string) => string;
type Side = "branch" | "foundation";
type AdminBusinessSessionView = BusinessSessionView & {
  organization_id: string;
  role: "branch_admin" | "foundation_admin";
};
type CommunityBranch = AdminCommunityResponse["organizations"][number];
type QuoteReview = OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions/{quote_id}/review/{side}"]["post"]["requestBody"];
type Action = {
  kind: "quote";
  quoteId: string;
  side: Side;
  body: QuoteReview;
  key: string;
} | {
  kind: "settlement";
  quoteId: string;
  amountMinor: string;
  body: { request_sha256: string };
  key: string;
};

const quoteStatus: Record<RedemptionQuoteView["state"], string> = {
  quoted: "Awaiting member confirmation",
  branch_review: "Awaiting Branch review",
  foundation_review: "Awaiting Foundation review",
  funding_pending: "Issuer funding status available",
  rejected: "Declined",
  expired: "Expired",
  settled: "Settled",
};

const fundingStatus: Record<CapitalRedemptionFunding["state"], string> = {
  awaiting_branch: "Awaiting Branch funding review",
  awaiting_foundation: "Awaiting Foundation funding review",
  approved: "Approved for Foundation settlement",
  settled: "Settled",
  rejected: "Funding request rejected",
  expired: "Funding request expired",
};

function isFundingMissing(error: unknown) {
  return error instanceof ApiError && error.code === "capital_redemption_funding_unavailable";
}

function isAdminBusinessSessionView(value: BusinessSessionView | null): value is AdminBusinessSessionView {
  return value !== null && typeof value.organization_id === "string" && value.organization_id.length > 0
    && (value.role === "branch_admin" || value.role === "foundation_admin");
}

export function ReleaseAdminCapital({ format, renderPdfPage }: { format: Format; renderPdfPage?: CapitalPdfRenderer }) {
  const { audience, state } = useMobileSession();
  if (audience !== "admin" || state.kind !== "business" || !isAdminBusinessSessionView(state.session)) return null;
  const session = state.session;
  return <AdminCapitalReview
    key={`${session.session_id}:${session.organization_id}`}
    selected={session}
    format={format}
    renderPdfPage={renderPdfPage}
  />;
}

function AdminCapitalReview({
  selected,
  format,
  renderPdfPage,
}: {
  selected: AdminBusinessSessionView;
  format: Format;
  renderPdfPage?: CapitalPdfRenderer;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [open, setOpen] = useState(false);
  const [community, setCommunity] = useState<AdminCommunityResponse>();
  const [branches, setBranches] = useState<CommunityBranch[]>([]);
  const [branchAfter, setBranchAfter] = useState<string>();
  const [branchNext, setBranchNext] = useState<string>();
  const [branchId, setBranchId] = useState<string>();
  const [dividendBranch, setDividendBranch] = useState<string>();
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState<string>();
  const [queue, setQueue] = useState<OpenApiOperations["/api/v1/admin/finance/share-capital/issuers/{branch_id}/redemptions"]["get"]["responses"]["200"]>();
  const [queueCursor, setQueueCursor] = useState<string>();
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueError, setQueueError] = useState<string>();
  const [communityReload, setCommunityReload] = useState(0);
  const [queueReload, setQueueReload] = useState(0);
  const [selectedQuote, setSelectedQuote] = useState<RedemptionQuoteView>();
  const [issuerLookup, setIssuerLookup] = useState<CapitalIssuerLookup>();
  const [issuerReload, setIssuerReload] = useState(0);
  const [funding, setFunding] = useState<CapitalRedemptionFunding>();
  const [fundingMissing, setFundingMissing] = useState(false);
  const [fundingLoading, setFundingLoading] = useState(false);
  const [fundingError, setFundingError] = useState<string>();
  const [action, setAction] = useState<Action>();
  const [confirmed, setConfirmed] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [retryOnly, setRetryOnly] = useState(false);
  const [actionError, setActionError] = useState<string>();

  const role = selected.role;
  const side: Side = role === "branch_admin" ? "branch" : "foundation";
  const currentIssuerScope: CapitalIssuerScope | undefined = selectedQuote && branchId ? {
    organizationId: selected.organization_id,
    role,
    branchId,
    quoteId: selectedQuote.quote_id,
    issuerId: selectedQuote.issuer_id,
  } : undefined;
  const issuerPresentation = presentCapitalIssuer(issuerLookup, currentIssuerScope);

  const branchChoices = useMemo(() => {
    if (role === "branch_admin") {
      return community?.scope?.kind === "branch" && community.scope.id === selected.organization_id
        ? [community.scope]
        : [];
    }
    return branches.filter((branch) => branch.kind === "branch");
  }, [branches, community?.scope, role, selected.organization_id]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setCommunityLoading(true);
    setCommunityError(undefined);
    void services.community.readAdminCommunity(branchAfter, 100, undefined, "branch")
      .then((response) => {
        if (controller.signal.aborted) return;
        if (response.role !== role || !response.scope ||
            response.scope?.id !== selected.organization_id ||
            response.scope.kind !== (role === "branch_admin" ? "branch" : "foundation")) {
          throw new Error("The API returned a different Admin scope.");
        }
        setCommunity(response);
        setBranches((current) => {
          const next = branchAfter ? [...current] : [];
          const known = new Set(next.map((item) => item.id));
          for (const item of response.organizations) {
            if (item.kind === "branch" && !known.has(item.id)) next.push(item);
          }
          return next;
        });
        if (role === "branch_admin") setBranchId(response.scope.id);
        setBranchNext(response.next_cursor ?? undefined);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCommunityError("Authorized Branch choices could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setCommunityLoading(false);
      });
    return () => controller.abort();
  }, [branchAfter, communityReload, open, role, selected.organization_id, services.community]);

  useEffect(() => {
    if (!open || !branchId) return;
    const controller = new AbortController();
    setQueueLoading(true);
    setQueueError(undefined);
    void services.releaseAdminCapital.listRedemptions(branchId, queueCursor, 25, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setQueue((previous) => queueCursor && previous
          ? { ...result, items: [...previous.items, ...result.items] }
          : result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setQueueError("The scoped share-redemption queue could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setQueueLoading(false);
      });
    return () => controller.abort();
  }, [branchId, open, queueCursor, queueReload, services.releaseAdminCapital]);

  useEffect(() => {
    if (!open || !branchId || !selectedQuote) {
      setIssuerLookup(undefined);
      return;
    }
    const controller = new AbortController();
    const expected: CapitalIssuerScope = {
      organizationId: selected.organization_id,
      role,
      branchId,
      quoteId: selectedQuote.quote_id,
      issuerId: selectedQuote.issuer_id,
    };
    setIssuerLookup({ ...expected, status: "loading" });
    void services.releaseAdminCapital.readRedemptionIssuer(
      branchId, selectedQuote.quote_id, selectedQuote.issuer_id, controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setIssuerLookup({ ...expected, status: "ready", issuerName: result.issuer_name });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setIssuerLookup({ ...expected, status: "unavailable" });
      });
    return () => controller.abort();
  }, [branchId, issuerReload, open, role, selected.organization_id, selectedQuote?.issuer_id,
    selectedQuote?.quote_id, services.releaseAdminCapital]);

  useEffect(() => {
    if (!open || !branchId || !selectedQuote ||
        !["funding_pending", "settled"].includes(selectedQuote.state)) {
      setFunding(undefined);
      setFundingMissing(false);
      setFundingError(undefined);
      return;
    }
    const controller = new AbortController();
    setFundingLoading(true);
    setFundingError(undefined);
    setFunding(undefined);
    setFundingMissing(false);
    void services.releaseAdminCapital.readFunding(branchId, selectedQuote.quote_id, selectedQuote.net_minor, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setFunding(result);
        setFundingMissing(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (isFundingMissing(error)) {
          setFunding(undefined);
          setFundingMissing(true);
        } else setFundingError("Issuer funding status could not be confirmed.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setFundingLoading(false);
      });
    return () => controller.abort();
  }, [branchId, open, selectedQuote, services.releaseAdminCapital]);

  function resetDetails() {
    if (busy || retryOnly) return;
    setSelectedQuote(undefined);
    setIssuerLookup(undefined);
    setFunding(undefined);
    setFundingMissing(false);
    setFundingError(undefined);
    setAction(undefined);
    setActionError(undefined);
    setConfirmed(false);
    setCode("");
  }

  function close() {
    if (busy || retryOnly) return;
    if (selectedQuote) resetDetails();
    else setOpen(false);
  }

  function prepareQuoteReview(quote: RedemptionQuoteView, decision: "approved" | "rejected") {
    if (busy || !branchId || retryOnly || !issuerPresentation.ready) return;
    setAction({
      kind: "quote",
      quoteId: quote.quote_id,
      side,
      body: {
        quote_sha256: quote.quote_sha256,
        decision,
        confirm_unencumbered: decision === "approved",
      },
      key: createMobileIdempotencyKey(),
    });
    setConfirmed(false);
    setCode("");
    setActionError(undefined);
  }

  function prepareSettlement(view: CapitalRedemptionFunding) {
    if (busy || retryOnly || !issuerPresentation.ready || view.state !== "approved") return;
    setAction({
      kind: "settlement",
      quoteId: view.quote_id,
      amountMinor: view.amount_minor,
      body: { request_sha256: view.request_sha256 },
      key: createMobileIdempotencyKey(),
    });
    setConfirmed(false);
    setCode("");
    setActionError(undefined);
  }

  async function submitAction() {
    if (!action || !branchId || busy || !confirmed || !/^\d{6}$/.test(code)
        || (!retryOnly && !issuerPresentation.ready)) return;
    const request = action;
    setBusy(true);
    setActionError(undefined);
    let sent = false;
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) {
        setActionError("Enter a current authenticator code, then retry the same review.");
        return;
      }
      if (request.kind === "quote") {
        sent = true;
        const result = await services.releaseAdminCapital.reviewRedemption(
          branchId, request.quoteId, request.side, request.body, request.key,
        );
        setSelectedQuote(result);
      } else {
        sent = true;
        const result = await services.releaseAdminCapital.settleFunding(
          branchId, request.quoteId, request.amountMinor, request.body, request.key,
        );
        setFunding(result);
      }
      setRetryOnly(false);
      setAction(undefined);
      setConfirmed(false);
      setQueue(undefined);
      setQueueCursor(undefined);
      setQueueReload((value) => value + 1);
    } catch (error) {
      if (!sent) setActionError("Enter a current authenticator code, then retry the same review.");
      else if (!(error instanceof ApiError) || error.code === "response_invalid" || error.status >= 500 || error.status === 408) {
        setRetryOnly(true);
        setActionError("The action result is uncertain. Retry the exact same request or check its status before leaving.");
      } else {
        setAction(undefined);
        setRetryOnly(false);
        setActionError("The server did not accept this action. Refresh the queue and review the current status.");
        setQueueReload((value) => value + 1);
      }
    } finally {
      setBusy(false);
      setCode("");
    }
  }

  const canReviewQuote = issuerPresentation.ready
    && selectedQuote?.state === (side === "branch" ? "branch_review" : "foundation_review");
  const canSettle = issuerPresentation.ready && role === "foundation_admin" && funding?.state === "approved";
  const canRequestFunding = issuerPresentation.ready && selectedQuote?.state === "funding_pending"
    && selectedQuote.issuer_id === selected.organization_id;
  const canReviewFunding = issuerPresentation.ready
    && funding?.state === (side === "branch" ? "awaiting_branch" : "awaiting_foundation");
  const pageItems = queue?.items ?? [];

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="subtitle">Share capital reviews</NKText>
      {!dividendBranch ? <Button variant="secondary" onPress={() => {
        setOpen(true);
        setCommunity(undefined);
        setBranches([]);
        setBranchAfter(undefined);
        setBranchNext(undefined);
        setBranchId(undefined);
        setQueue(undefined);
        setQueueCursor(undefined);
        setSelectedQuote(undefined);
        setFunding(undefined);
      }}>Open scoped review queue</Button> : null}
      {dividendBranch ? <AdminDividendQueue key={dividendBranch} branchId={dividendBranch} format={format}
        renderPdfPage={renderPdfPage} close={() => { setDividendBranch(undefined); setOpen(true); }} /> : null}
      {open ? (
        <BottomSheet visible size="large" title="Share redemption review"
          onClose={close} dismissible={!busy && !retryOnly}
          footer={<Button variant="secondary" disabled={busy || retryOnly} onPress={close}>
            {selectedQuote ? "Back to review queue" : "Close"}
          </Button>}>
          <View style={{ gap: 10 }}>
            {communityError ? <InlineAlert tone="danger" message={communityError} /> : null}
            {communityLoading && !community ? <StateCard state="loading" title="Loading authorized Branches" /> : null}
            {communityError ? <Button variant="secondary" disabled={communityLoading} onPress={() => setCommunityReload((value) => value + 1)}>Retry Branch list</Button> : null}

            {!communityError && !selectedQuote && role === "foundation_admin" && !branchId ? (
              <>
                <NKText variant="label">Choose a Branch from your Foundation scope</NKText>
                {branchChoices.length === 0 && !communityLoading ? <StateCard state="empty" title="No authorized Branches on this page" /> : null}
                {branchChoices.map((branch) => (
                  <Button key={branch.id} variant="secondary" onPress={() => {
                    setBranchId(branch.id);
                    setQueue(undefined);
                    setQueueCursor(undefined);
                  }}>{branch.name}</Button>
                ))}
                {branchNext ? <Button variant="secondary" disabled={communityLoading} loading={communityLoading}
                  onPress={() => setBranchAfter(branchNext)}>Load more Branches</Button> : null}
              </>
            ) : null}

            {!selectedQuote && branchId ? (
              <>
                <NKText variant="label">{branchChoices.find((item) => item.id === branchId)?.name ?? "Authorized Branch"}</NKText>
                <Button variant="secondary" onPress={() => {
                  setDividendBranch(branchId);
                  setOpen(false);
                }}>Open dividend declarations</Button>
                {queueError ? <InlineAlert tone="danger" message={queueError} /> : null}
                {queueLoading && !queue ? <StateCard state="loading" title="Loading redemption queue" /> : null}
                {queueError ? <Button variant="secondary" disabled={queueLoading} onPress={() => setQueueReload((value) => value + 1)}>Retry queue</Button> : null}
                {queue && pageItems.length === 0 ? <StateCard state="empty" title="No redemption requests" message="There are no share-redemption quotes in this Branch queue." /> : null}
                {pageItems.map((quote) => (
                  <Surface key={quote.quote_id} style={{ gap: 5 }}>
                    <NKText variant="label">{quoteStatus[quote.state]}</NKText>
                    <NKText>{quote.units} {quote.class_code} shares · {format(quote.net_minor)}</NKText>
                    <NKText variant="caption">Opened {new Date(quote.opened_at).toLocaleDateString()} · Expires {new Date(quote.expires_at).toLocaleDateString()}</NKText>
                    <Button variant="secondary" onPress={() => {
                      setSelectedQuote(quote);
                      setIssuerLookup(undefined);
                      setFunding(undefined);
                      setFundingMissing(false);
                      setFundingError(undefined);
                    }} accessibilityLabel={`Review ${quote.class_code} redemption quote`}>Review exact quote</Button>
                  </Surface>
                ))}
                {queue?.next_after ? <Button variant="secondary" disabled={queueLoading} loading={queueLoading}
                  onPress={() => setQueueCursor(queue.next_after ?? undefined)}>Load more quotes</Button> : null}
                {role === "foundation_admin" ? <Button variant="secondary" onPress={() => {
                  setBranchId(undefined);
                  setQueue(undefined);
                  setQueueCursor(undefined);
                }}>Choose another Branch</Button> : null}
              </>
            ) : null}

            {selectedQuote ? (
              <>
                <NKText variant="label">{quoteStatus[selectedQuote.state]}</NKText>
                <NKText>{selectedQuote.units} shares · {selectedQuote.class_code}</NKText>
                <NKText>{issuerPresentation.label}</NKText>
                {issuerPresentation.showRetry ? (
                  <Button variant="secondary" accessibilityLabel="Retry legal issuer name" disabled={!open}
                    onPress={() => setIssuerReload((value) => value + 1)}>Retry issuer name</Button>
                ) : null}
                <NKText>Quote reference · {selectedQuote.quote_id}</NKText>
                <NKText>Price per share · {format(selectedQuote.price_minor)}</NKText>
                <NKText>Gross amount · {format(selectedQuote.gross_minor)}</NKText>
                <NKText>Net payable · {format(selectedQuote.net_minor)}</NKText>
                <NKText>Quote SHA-256 · {selectedQuote.quote_sha256}</NKText>
                <NKText>Expires · {new Date(selectedQuote.expires_at).toLocaleString()}</NKText>
                <NKText variant="caption">{selectedQuote.lots.length} fully paid purchase lot(s) are bound to this quote.</NKText>

                {canReviewQuote && !action ? (
                  <>
                    <Button disabled={busy || retryOnly}
                      onPress={() => prepareQuoteReview(selectedQuote, "approved")}>
                      Review and approve exact quote
                    </Button>
                    <Button variant="secondary" disabled={busy || retryOnly}
                      onPress={() => prepareQuoteReview(selectedQuote, "rejected")}>
                      Reject exact quote
                    </Button>
                  </>
                ) : null}

                {selectedQuote.state === "funding_pending" || selectedQuote.state === "settled" ? (
                  <>
                    {fundingLoading ? <StateCard state="loading" title="Checking issuer funding status" /> : null}
                    {fundingError ? <InlineAlert tone="danger" message={fundingError} /> : null}
                    {fundingMissing && canRequestFunding && branchId ? (
                      <CapitalRedemptionFundingRequest key={selectedQuote.quote_id} branchId={branchId} quote={selectedQuote}
                        format={format} onChanged={(value) => { setFunding(value); setFundingMissing(false); }} />
                    ) : fundingMissing ? <InlineAlert tone="warning" message="The issuer has not prepared a reserve request for this quote." /> : null}
                    {funding ? (
                      <Surface style={{ gap: 5 }}>
                        <NKText variant="label">{fundingStatus[funding.state]}</NKText>
                        <NKText>Approved amount · {format(funding.amount_minor)}</NKText>
                        <NKText>Separate reserve floor · {format(funding.reserve_floor_minor)}</NKText>
                        <NKText>Funding request SHA-256 · {funding.request_sha256}</NKText>
                        <NKText>Expires · {new Date(funding.expires_at).toLocaleString()}</NKText>
                        {funding.funding_batch_id ? <NKText>Funding batch · {funding.funding_batch_id}</NKText> : null}
                        {funding.settlement_batch_id ? <NKText>Settlement batch · {funding.settlement_batch_id}</NKText> : null}
                        {canReviewFunding && !action && branchId ? (
                          <CapitalRedemptionFundingReview key={funding.request_sha256} branchId={branchId} quote={selectedQuote}
                            funding={funding} format={format} side={side} renderPdfPage={renderPdfPage} onChanged={setFunding} />
                        ) : null}
                        {canSettle && !action ? (
                          <>
                            <Button disabled={busy || retryOnly}
                              onPress={() => prepareSettlement(funding)}>Settle approved funding</Button>
                          </>
                        ) : null}
                      </Surface>
                    ) : null}
                  </>
                ) : null}

                {action ? (
                  <Surface style={{ gap: 7 }}>
                    <NKText variant="label">Confirm {action.kind === "quote" ? `${action.body.decision} quote review` : "approved funding settlement"}</NKText>
                    {action.kind === "quote" ? <NKText>Exact quote SHA-256 · {action.body.quote_sha256}</NKText> : <NKText>Exact funding SHA-256 · {action.body.request_sha256}</NKText>}
                    <OnboardingCheckbox checked={confirmed} onChange={setConfirmed} disabled={busy || retryOnly}
                      label={action.kind === "quote"
                        ? action.body.decision === "approved"
                          ? "Confirm this exact quote is based on unencumbered share lots"
                          : "Confirm rejection of this exact quote"
                        : "Confirm settlement of the already approved exact funding request"} />
                    <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
                    {actionError ? <InlineAlert tone="danger" message={actionError} /> : null}
                    {retryOnly ? <InlineAlert tone="warning" message="Retry uses the same action body and idempotency key." /> : null}
                    <Button loading={busy} disabled={busy || !confirmed || code.length !== 6
                      || (!retryOnly && !issuerPresentation.ready)}
                      onPress={() => void submitAction()}>{retryOnly ? "Retry exact action" : "Confirm exact action"}</Button>
                    {!retryOnly ? <Button variant="secondary" disabled={busy} onPress={() => {
                      setAction(undefined);
                      setConfirmed(false);
                      setCode("");
                      setActionError(undefined);
                    }}>Back to review</Button> : null}
                  </Surface>
                ) : null}
                {actionError && !action ? <InlineAlert tone="danger" message={actionError} /> : null}
              </>
            ) : null}
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
