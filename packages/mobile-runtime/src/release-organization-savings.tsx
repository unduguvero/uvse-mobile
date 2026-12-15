import { ApiError } from "@undugu/api";
import type {
  ClientCommunityOrganizationView,
  ClientCommunityResponse,
  CollectiveSavingsDisclosure,
  MemberSavingsContributionReceipt,
  OrganizationSavingsStatementView,
  SavingsMovement,
  uvse_api__api__journeys__finance_organization_savings_wallet_funding__FundingView as OrganizationSavingsFundingView,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

type Formatter = (minor: string) => string;
type Parser = (amount: string) => number | null;
type ClientOrganization = ClientCommunityResponse["cbo"] | NonNullable<ClientCommunityResponse["group"]>;

const clientErrors: Record<string, string> = {
  wallet_pin_invalid: "Check your Wallet PIN.",
  finance_insufficient_available_funds: "Your personal wallet has insufficient available funds.",
  finance_wallet_unavailable: "Your personal wallet is unavailable.",
  finance_member_restricted: "Complete your outstanding membership requirements before contributing.",
  finance_debit_transaction_limit_exceeded: "This amount exceeds your per-transaction wallet limit.",
  finance_debit_daily_limit_exceeded: "This amount exceeds your remaining daily wallet limit.",
  finance_debit_monthly_limit_exceeded: "This amount exceeds your remaining monthly wallet limit.",
  finance_organization_savings_disclosure_changed: "The ownership terms changed. Reload the contribution details and review them again.",
  finance_organization_savings_limit_exceeded: "This organization savings account has reached its contribution limit.",
  finance_organization_savings_reconciliation_required: "This organization savings record needs reconciliation before it can accept a contribution.",
  finance_organization_savings_not_found: "This organization is no longer available in your membership.",
  finance_organization_savings_funding_unavailable: "Organization savings contributions are unavailable for this environment.",
  mfa_recent_proof_required: "Your authenticator verification expired. Enter a current code and retry the same contribution.",
};

const adminErrors: Record<string, string> = {
  finance_org_savings_funding_review_denied: "This Admin session is not assigned to review this organization.",
  finance_request_self_approval_denied: "A request cannot be approved by its requester.",
  finance_request_duplicate_approver: "Another reviewer linked to the same person has already reviewed this request.",
  finance_org_savings_funding_terms_changed: "The request terms changed. Refresh the review queue.",
  finance_org_savings_funding_review_stale: "The request or an earlier review is no longer current.",
  finance_org_savings_funding_not_pending: "This request is no longer awaiting review.",
  finance_decision_reason_required: "Add a reason before declining the request.",
  mfa_recent_proof_required: "Your authenticator verification expired. Enter a current code and retry the same decision.",
};

function friendlyError(error: unknown, errors: Record<string, string>, fallback: string) {
  return error instanceof ApiError ? errors[error.code] ?? fallback : fallback;
}

export function ClientOrganizationSavings({
  format,
  parse,
  onContributed,
}: {
  format: Formatter;
  parse: Parser;
  onContributed?: () => void;
}) {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "client" || !selected?.membership_id) return null;
  return <ClientOrganizationSavingsAccess key={selected.session_id} format={format} parse={parse} onContributed={onContributed} />;
}

function ClientOrganizationSavingsAccess({
  format,
  parse,
  onContributed,
}: {
  format: Formatter;
  parse: Parser;
  onContributed?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Surface style={{ gap: 10 }}>
      <NKText variant="label">Group and CBO savings</NKText>
      <Button variant="secondary" onPress={() => setOpen(true)}>Contribute to an organization</Button>
      {open ? <ClientOrganizationSavingsSheet format={format} parse={parse} close={() => setOpen(false)} onContributed={onContributed} /> : null}
    </Surface>
  );
}

function ClientOrganizationSavingsSheet({
  format,
  parse,
  close,
  onContributed,
}: {
  format: Formatter;
  parse: Parser;
  close: () => void;
  onContributed?: () => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [community, setCommunity] = useState<ClientCommunityResponse>();
  const [communityLoading, setCommunityLoading] = useState(true);
  const [communityError, setCommunityError] = useState(false);
  const [communityRetry, setCommunityRetry] = useState(0);
  const [selectedId, setSelectedId] = useState<string>();
  const [terms, setTerms] = useState<CollectiveSavingsDisclosure>();
  const [termsLoading, setTermsLoading] = useState(false);
  const [termsError, setTermsError] = useState(false);
  const [amountInput, setAmountInput] = useState("");
  const [acceptedOwnership, setAcceptedOwnership] = useState(false);
  const [review, setReview] = useState<{ organization: ClientOrganization; amountMinor: number; terms: CollectiveSavingsDisclosure; key: string }>();
  const [receipt, setReceipt] = useState<MemberSavingsContributionReceipt>();
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string>();
  const sending = useRef(false);
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    setCommunityLoading(true);
    setCommunityError(false);
    void services.community.readClientCommunity().then((result) => {
      if (current) setCommunity(result);
    }).catch(() => {
      if (current) setCommunityError(true);
    }).finally(() => {
      if (current) setCommunityLoading(false);
    });
    return () => { current = false; };
  }, [communityRetry, services]);

  const organizations = useMemo(() => community ? [community.cbo, ...(community.group ? [community.group] : [])] : [], [community]);
  const organization = organizations.find((item) => item.id === selectedId);
  const amountMinor = parse(amountInput);
  const amountValid = amountMinor !== null && Number.isSafeInteger(amountMinor) && amountMinor > 0;
  const canReview = !!organization && !!terms && terms.organization_id === organization.id
    && terms.organization_kind === organization.kind && amountValid && acceptedOwnership && !termsLoading;
  const canSubmit = !!review && /^\d{6}$/.test(pin) && /^\d{6}$/.test(code) && !busy;

  async function chooseOrganization(value: ClientOrganization) {
    setSelectedId(value.id);
    setTerms(undefined);
    setTermsError(false);
    setTermsLoading(true);
    setAcceptedOwnership(false);
    setError(undefined);
    try {
      const disclosure = await services.organizationSavings.readClientFundingTerms(value.id);
      if (!active.current) return;
      if (disclosure.organization_id !== value.id || disclosure.organization_kind !== value.kind || disclosure.owner !== "organization") {
        setTermsError(true);
        return;
      }
      setTerms(disclosure);
    } catch {
      if (active.current) setTermsError(true);
    } finally {
      if (active.current) setTermsLoading(false);
    }
  }

  function beginReview() {
    if (!canReview || !organization || !terms || amountMinor === null) return;
    setReview({ organization, amountMinor, terms, key: createMobileIdempotencyKey() });
    setPin("");
    setCode("");
    setError(undefined);
    setUncertain(false);
  }

  function backToDetails() {
    if (busy) return;
    setReview(undefined);
    setPin("");
    setCode("");
    setError(undefined);
    setUncertain(false);
  }

  async function contribute() {
    if (!review || !canSubmit || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(undefined);
    let verified = false;
    let outcomeUncertain = uncertain;
    try {
      await proveBusinessTotp(code);
      verified = true;
      const result = await services.organizationSavings.contributeClientSavings(
        review.organization.id,
        review.amountMinor,
        pin,
        review.terms.disclosure_sha256,
        review.key,
      );
      if (!active.current) return;
      setReceipt(result);
      setReview(undefined);
      setUncertain(false);
      setAmountInput("");
      setAcceptedOwnership(false);
      outcomeUncertain = false;
      onContributed?.();
    } catch (failure) {
      if (!active.current) return;
      if (!verified) {
        setError("Authenticator verification could not be completed.");
      } else if (failure instanceof ApiError && failure.status >= 400 && failure.status < 500 && failure.status !== 408) {
        outcomeUncertain = false;
        setError(friendlyError(failure, clientErrors, "The contribution could not be completed. Check the details and try again."));
      } else {
        outcomeUncertain = true;
        setError("The contribution outcome is uncertain. Retry this same contribution to recover your private receipt.");
      }
    } finally {
      sending.current = false;
      if (active.current) {
        setPin("");
        setCode("");
        setBusy(false);
        setUncertain(outcomeUncertain);
      }
    }
  }

  if (!active.current && !community && !review && !receipt) return null;
  const title = receipt ? "Organization savings receipt" : review ? "Review organization contribution" : "Organization savings";

  return (
    <BottomSheet visible size="large" title={title} dismissible={!busy && !uncertain}
      onClose={() => {
        if (busy || uncertain) return;
        if (receipt) setReceipt(undefined);
        else if (review) backToDetails();
        else close();
      }}
      footer={receipt ? (
        <Button variant="secondary" onPress={() => setReceipt(undefined)}>Back to organizations</Button>
      ) : review ? (
        <Button disabled={!canSubmit} loading={busy} onPress={() => void contribute()}>
          {uncertain ? "Retry same contribution" : "Contribute to organization"}
        </Button>
      ) : (
        <Button variant="secondary" onPress={close}>Close organization savings</Button>
      )}
    >
      {receipt ? (
        <View style={{ gap: 10 }}>
          <StateCard state="success" title="Contribution posted" message={`${format(receipt.amount_minor)} became property of the organization.`} />
          <NKText variant="caption">Contribution date · {new Date(receipt.posted_at).toLocaleDateString()}</NKText>
          <NKText variant="caption">Private receipt reference · {receipt.contribution_id}</NKText>
        </View>
      ) : review ? (
        <View style={{ gap: 10 }}>
          <NKText variant="label">{review.organization.name}</NKText>
          <NKText>From your personal wallet · {format(String(review.amountMinor))}</NKText>
          <NKText tone="muted">This contribution becomes the property of {review.organization.name} and cannot be returned to your personal wallet through this contribution flow.</NKText>
          {uncertain ? <InlineAlert tone="warning" message="Retrying keeps the same amount, ownership terms and request key." /> : null}
          <PasswordField label="Wallet PIN" aria-label="Wallet PIN" value={pin}
            onChangeText={(value) => setPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
            keyboardType="number-pad" maxLength={6} autoComplete="off" editable={!busy} />
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          {error ? <InlineAlert tone="danger" message={error} /> : null}
          {!uncertain ? <Button variant="secondary" disabled={busy} onPress={backToDetails}>Back to contribution details</Button> : null}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <NKText tone="muted">Choose a Group or CBO in your active membership. Contributions are owned by that organization.</NKText>
          {communityLoading ? <NKText tone="muted">Loading your organizations…</NKText> : null}
          {communityError ? (
            <View style={{ gap: 8 }}>
              <InlineAlert tone="danger" message="Your member organizations could not be loaded." />
              <Button variant="secondary" disabled={communityLoading} onPress={() => setCommunityRetry((value) => value + 1)}>Retry organizations</Button>
            </View>
          ) : null}
          {organizations.map((item) => (
            <Button key={item.id} variant={selectedId === item.id ? "primary" : "secondary"} disabled={termsLoading}
              onPress={() => void chooseOrganization(item)}>
              {item.kind === "group" ? `Group · ${item.name}` : `CBO · ${item.name}`}
            </Button>
          ))}
          {organization ? (
            <Surface style={{ gap: 10 }}>
              <NKText variant="label">{organization.name}</NKText>
              {termsLoading ? <NKText tone="muted">Loading current ownership terms…</NKText> : null}
              {termsError ? (
                <View style={{ gap: 8 }}>
                  <InlineAlert tone="danger" message="Current contribution terms could not be confirmed." />
                  <Button variant="secondary" disabled={termsLoading} onPress={() => void chooseOrganization(organization)}>Retry terms</Button>
                </View>
              ) : null}
              {terms ? (
                <>
                  <NKText>Contributions become property of this {organization.kind === "group" ? "Group" : "CBO"} and are held in its organization savings account.</NKText>
                  <TextField label="Contribution amount" aria-label="Contribution amount" placeholder="Amount in KES"
                    keyboardType="decimal-pad" value={amountInput} onChangeText={setAmountInput} maxLength={15} />
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: acceptedOwnership }}
                    disabled={termsLoading} onPress={() => setAcceptedOwnership((value) => !value)}
                    style={{ paddingVertical: 10 }}>
                    <NKText>{acceptedOwnership ? "☑" : "□"} I understand and accept that this contribution belongs to {organization.name}.</NKText>
                  </Pressable>
                  <Button disabled={!canReview} onPress={beginReview}>Review contribution</Button>
                </>
              ) : null}
            </Surface>
          ) : null}
          {error && !review ? <InlineAlert tone="danger" message={error} /> : null}
        </View>
      )}
    </BottomSheet>
  );
}

export function AdminOrganizationSavings({ format }: { format: Formatter }) {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "admin" || !selected?.organization_id) return null;
  const roleKind = selected.role === "group_leader" ? "group"
    : selected.role === "cbo_admin" ? "cbo"
      : selected.role === "branch_admin" ? "branch"
        : selected.role === "foundation_admin" ? "foundation" : null;
  if (!roleKind) return null;
  return <AdminOrganizationSavingsAccess key={`${selected.session_id}:${selected.organization_id}`} organizationId={selected.organization_id} organizationName={selected.organization_name ?? "Organization"} kind={roleKind} format={format} />;
}

type AdminOrganizationSavingsProps = {
  organizationId: string;
  organizationName: string;
  kind: "group" | "cbo" | "branch" | "foundation";
  format: Formatter;
};

function AdminOrganizationSavingsAccess(props: AdminOrganizationSavingsProps) {
  const [open, setOpen] = useState(false);
  if (open) return <AdminOrganizationSavingsPanel {...props} />;
  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Organization savings</NKText>
      <Button variant="secondary" onPress={() => setOpen(true)}>View organization savings</Button>
    </Surface>
  );
}

function AdminOrganizationSavingsPanel({ organizationId, organizationName, kind, format }: AdminOrganizationSavingsProps) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [statement, setStatement] = useState<OrganizationSavingsStatementView>();
  const [before, setBefore] = useState<string>();
  const [statementLoading, setStatementLoading] = useState(true);
  const [statementError, setStatementError] = useState(false);
  const [reload, setReload] = useState(0);
  const [movement, setMovement] = useState<SavingsMovement>("funding");
  const [after, setAfter] = useState<string>();
  const [queue, setQueue] = useState<{ items: OrganizationSavingsFundingView[]; next_after: string | null }>();
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueError, setQueueError] = useState(false);
  const [review, setReview] = useState<{ item: OrganizationSavingsFundingView; approve: boolean; key: string }>();
  const [reviewReceipt, setReviewReceipt] = useState<OrganizationSavingsFundingView>();
  const [reason, setReason] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [reviewError, setReviewError] = useState<string>();
  const active = useRef(true);
  const submitting = useRef(false);
  const canReview = kind === "group" || kind === "cbo";

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    setStatementLoading(true);
    setStatementError(false);
    void services.organizationSavings.readAdminStatement(organizationId, before).then((page) => {
      if (!current) return;
      setStatement((previous) => before && previous ? { ...page, items: [...previous.items, ...page.items] } : page);
    }).catch(() => {
      if (current) setStatementError(true);
    }).finally(() => {
      if (current) setStatementLoading(false);
    });
    return () => { current = false; };
  }, [before, organizationId, reload, services]);

  useEffect(() => {
    if (!canReview) {
      setQueue(undefined);
      return;
    }
    let current = true;
    setQueueLoading(true);
    setQueueError(false);
    void services.organizationSavings.listAdminWalletFunding(organizationId, movement, after).then((page) => {
      if (!current) return;
      setQueue((previous) => after && previous ? { ...page, items: [...previous.items, ...page.items] } : page);
    }).catch(() => {
      if (current) setQueueError(true);
    }).finally(() => {
      if (current) setQueueLoading(false);
    });
    return () => { current = false; };
  }, [after, canReview, movement, organizationId, reload, services]);

  function refresh() {
    setBefore(undefined);
    setAfter(undefined);
    setStatement(undefined);
    setQueue(undefined);
    setReload((value) => value + 1);
  }

  function beginReview(item: OrganizationSavingsFundingView, approve: boolean) {
    setReview({ item, approve, key: createMobileIdempotencyKey() });
    setReason("");
    setCode("");
    setReviewError(undefined);
    setUncertain(false);
  }

  function closeReview() {
    if (busy || uncertain) return;
    setReview(undefined);
    setReason("");
    setCode("");
    setReviewError(undefined);
    setUncertain(false);
  }

  async function decide() {
    if (!review || busy || submitting.current || !/^\d{6}$/.test(code) || (!review.approve && !reason.trim())) return;
    submitting.current = true;
    setBusy(true);
    setReviewError(undefined);
    let verified = false;
    let outcomeUncertain = uncertain;
    try {
      if (!await proveBusinessTotp(code)) {
        setReviewError("Authenticator verification could not be completed.");
        return;
      }
      verified = true;
      const result = await services.organizationSavings.reviewAdminWalletFunding(
        organizationId,
        review.item.movement,
        review.item.request_id,
        { approve: review.approve, reason: reason.trim() || undefined, terms_sha256: review.item.terms_sha256 },
        review.key,
      );
      if (!active.current) return;
      setReviewReceipt(result);
      setReview(undefined);
      outcomeUncertain = false;
      refresh();
    } catch (failure) {
      if (!active.current) return;
      if (!verified) {
        setReviewError("Authenticator verification could not be completed.");
      } else if (failure instanceof ApiError && failure.status >= 400 && failure.status < 500 && failure.status !== 408) {
        outcomeUncertain = false;
        setReviewError(friendlyError(failure, adminErrors, "The request could not be reviewed. Refresh the queue and check its status."));
      } else {
        outcomeUncertain = true;
        setReviewError("The review outcome is uncertain. Retry this same decision to confirm its status.");
      }
    } finally {
      submitting.current = false;
      if (active.current) {
        setCode("");
        setBusy(false);
        setUncertain(outcomeUncertain);
      }
    }
  }

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">Organization savings · {organizationName}</NKText>
      <NKText tone="muted">The posted balance is a ledger figure. It does not show the amount that is unencumbered or available for withdrawal.</NKText>
      <Button variant="secondary" disabled={statementLoading || queueLoading} onPress={refresh}>Refresh savings and review queue</Button>
      {statementLoading && !statement ? <NKText tone="muted">Loading the organization savings statement…</NKText> : null}
      {statementError ? <InlineAlert tone="danger" message="The scoped organization savings statement could not be loaded." /> : null}
      {statement ? (
        <View style={{ gap: 8 }}>
          <StateCard state={statement.state === "active" ? "success" : statement.state === "frozen" ? "maintenance" : "offline"}
            title={`Posted ledger balance · ${format(statement.posted_minor)}`}
            message={`${statement.purpose.replaceAll("_", " ")} · ${statement.state}`} />
          {statement.items.length ? statement.items.map((entry) => (
            <Surface key={entry.entry_id} style={{ gap: 4 }}>
              <NKText>{format(entry.amount_minor)} · {entry.direction}</NKText>
              <NKText variant="caption">Posted {new Date(entry.posted_at).toLocaleDateString()}</NKText>
            </Surface>
          )) : <NKText tone="muted">No savings entries are available in this statement page.</NKText>}
          {statement.next_before ? <Button variant="secondary" disabled={statementLoading} onPress={() => setBefore(statement.next_before ?? undefined)}>Load earlier entries</Button> : null}
        </View>
      ) : null}

      {canReview ? (
        <View style={{ gap: 10 }}>
          <NKText variant="label">Independent wallet transfer reviews</NKText>
          <NKText tone="muted">Each review requires a separate assigned reviewer. The server checks the requester, prior reviewers, current assignment and request terms.</NKText>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button variant={movement === "funding" ? "primary" : "secondary"} onPress={() => { setMovement("funding"); setAfter(undefined); setQueue(undefined); }}>Wallet funding</Button>
            <Button variant={movement === "withdrawal" ? "primary" : "secondary"} onPress={() => { setMovement("withdrawal"); setAfter(undefined); setQueue(undefined); }}>Wallet withdrawals</Button>
          </View>
          {queueLoading && !queue ? <NKText tone="muted">Loading requests…</NKText> : null}
          {queueError ? <InlineAlert tone="danger" message="The scoped review queue could not be loaded." /> : null}
          {queue?.items.length === 0 ? <StateCard state="empty" title="No requests" message={`There are no ${movement} requests in this queue.`} /> : null}
          {queue?.items.map((item) => (
            <Surface key={item.request_id} style={{ gap: 6 }}>
              <NKText variant="label">{format(item.amount_minor)} · {item.movement === "funding" ? "To organization savings" : "From organization savings"}</NKText>
              <NKText>{item.state.replaceAll("_", " ")} · {item.completed_approvals} of {item.required_approvals} approvals</NKText>
              <NKText variant="caption">Request expires {new Date(item.expires_at).toLocaleString()}</NKText>
              {item.state === "pending" ? (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Button onPress={() => beginReview(item, true)}>Review and approve</Button>
                  <Button variant="secondary" onPress={() => beginReview(item, false)}>Review and decline</Button>
                </View>
              ) : null}
            </Surface>
          ))}
          {queue?.next_after ? <Button variant="secondary" disabled={queueLoading} onPress={() => setAfter(queue.next_after ?? undefined)}>Load more requests</Button> : null}
        </View>
      ) : null}

      {review ? (
        <BottomSheet visible size="large" title={review.approve ? "Review savings request" : "Decline savings request"}
          dismissible={!busy && !uncertain} onClose={closeReview}
          footer={<Button loading={busy} disabled={busy || !/^\d{6}$/.test(code) || (!review.approve && !reason.trim())}
            onPress={() => void decide()}>{uncertain ? "Retry same decision" : review.approve ? "Confirm independent approval" : "Confirm decline"}</Button>}>
          <View style={{ gap: 10 }}>
            <NKText variant="label">{review.item.movement === "funding" ? "Wallet funding" : "Wallet withdrawal"} · {format(review.item.amount_minor)}</NKText>
            <NKText>{review.item.completed_approvals} of {review.item.required_approvals} required independent approvals are complete.</NKText>
            <NKText tone="muted">Approval may post this transfer once all required independent reviews are complete. Check the request against your assigned organizational duties.</NKText>
            {!review.approve ? <TextField label="Reason for declining" aria-label="Reason for declining" value={reason} onChangeText={setReason} maxLength={500} editable={!busy} /> : null}
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
            {uncertain ? <InlineAlert tone="warning" message="Retry preserves the same request, decision and idempotency key." /> : null}
            {reviewError ? <InlineAlert tone="danger" message={reviewError} /> : null}
            {!uncertain ? <Button variant="secondary" disabled={busy} onPress={closeReview}>Back to review queue</Button> : null}
          </View>
        </BottomSheet>
      ) : null}

      {reviewReceipt ? (
        <BottomSheet visible size="half" title="Savings review receipt" dismissible onClose={() => setReviewReceipt(undefined)}
          footer={<Button variant="secondary" onPress={() => setReviewReceipt(undefined)}>Close review receipt</Button>}>
          <View style={{ gap: 8 }}>
            <StateCard state={reviewReceipt.state === "posted" ? "success" : reviewReceipt.state === "pending" ? "partial_success" : reviewReceipt.state === "declined" ? "error" : "offline"}
              title={`Request ${reviewReceipt.state.replaceAll("_", " ")}`}
              message={`${format(reviewReceipt.amount_minor)} · ${reviewReceipt.completed_approvals} of ${reviewReceipt.required_approvals} approvals`} />
            {reviewReceipt.posted_at ? <NKText variant="caption">Posted {new Date(reviewReceipt.posted_at).toLocaleString()}</NKText> : null}
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
