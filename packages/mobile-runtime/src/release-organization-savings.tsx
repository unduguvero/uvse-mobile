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
import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

type Formatter = (minor: string) => string;
type Parser = (amount: string) => number | null;
type ClientOrganization = ClientCommunityResponse["cbo"] | NonNullable<ClientCommunityResponse["group"]>;
type ForegroundTicket = { scopeKey: string; generation: number };

function useForegroundActionScope(scopeKey: string, onBackground: () => void) {
  const mounted = useRef(true);
  const foreground = useRef(AppState.currentState !== "background" && AppState.currentState !== "inactive");
  const generation = useRef(0);
  const dispatch = useRef<AbortController | undefined>(undefined);
  const backgroundAction = useRef(onBackground);
  backgroundAction.current = onBackground;
  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") {
        foreground.current = false;
        generation.current += 1;
        dispatch.current?.abort();
        dispatch.current = undefined;
        backgroundAction.current();
      } else if (!foreground.current) {
        foreground.current = true;
        generation.current += 1;
      }
    });
    return () => {
      mounted.current = false;
      generation.current += 1;
      dispatch.current?.abort();
      dispatch.current = undefined;
      subscription.remove();
    };
  }, []);
  return {
    capture(): ForegroundTicket {
      return { scopeKey, generation: generation.current };
    },
    current(ticket: ForegroundTicket) {
      return mounted.current && foreground.current && ticket.scopeKey === scopeKey
        && ticket.generation === generation.current;
    },
    startDispatch() {
      dispatch.current = new AbortController();
      return dispatch.current.signal;
    },
    finishDispatch() {
      dispatch.current = undefined;
    },
  };
}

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
  return <ClientOrganizationSavingsAccess key={selected.session_id} scopeKey={selected.session_id} format={format} parse={parse} onContributed={onContributed} />;
}

function ClientOrganizationSavingsAccess({
  scopeKey,
  format,
  parse,
  onContributed,
}: {
  scopeKey: string;
  format: Formatter;
  parse: Parser;
  onContributed?: () => void;
}) {
  const [section, setSection] = useState<"contribution" | "activity">();
  return (
    <Surface style={{ gap: 10 }}>
      <NKText variant="label">Group and CBO savings</NKText>
      {!section ? (
        <>
          <Button variant="secondary" onPress={() => setSection("contribution")}>Contribute to an organization</Button>
          <Button variant="secondary" onPress={() => setSection("activity")}>Savings requests and receipts</Button>
        </>
      ) : null}
      {section === "contribution" ? (
        <ClientOrganizationSavingsSheet scopeKey={scopeKey} format={format} parse={parse} close={() => setSection(undefined)} onContributed={onContributed} />
      ) : null}
      {section === "activity" ? (
        <ClientOrganizationSavingsLedgerActions scopeKey={scopeKey} format={format} parse={parse} close={() => setSection(undefined)} />
      ) : null}
    </Surface>
  );
}

function ClientOrganizationSavingsSheet({
  scopeKey,
  format,
  parse,
  close,
  onContributed,
}: {
  scopeKey: string;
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
  const operationStage = useRef<"idle" | "proof" | "api">("idle");
  const actionKey = useRef<string | undefined>(undefined);
  const actionScope = useForegroundActionScope(scopeKey, () => {
    if (operationStage.current === "api") setUncertain(true);
    operationStage.current = "idle";
    sending.current = false;
    setBusy(false);
    setPin("");
    setCode("");
  });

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
    const key = createMobileIdempotencyKey();
    actionKey.current = key;
    setReview({ organization, amountMinor, terms, key });
    setPin("");
    setCode("");
    setError(undefined);
    setUncertain(false);
  }

  function backToDetails() {
    if (busy || uncertain) return;
    actionKey.current = undefined;
    setReview(undefined);
    setPin("");
    setCode("");
    setError(undefined);
    setUncertain(false);
  }

  async function contribute() {
    if (!review || !canSubmit || sending.current) return;
    const ticket = actionScope.capture();
    const intentKey = review.key;
    if (actionKey.current !== intentKey || !actionScope.current(ticket)) return;
    sending.current = true;
    setBusy(true);
    setError(undefined);
    let verified = false;
    let outcomeUncertain = uncertain;
    try {
      operationStage.current = "proof";
      const proof = await proveBusinessTotp(code);
      if (!actionScope.current(ticket) || actionKey.current !== intentKey) return;
      if (proof?.verified !== true) throw new Error("Authenticator verification failed.");
      verified = true;
      operationStage.current = "api";
      const result = await services.organizationSavings.contributeClientSavings(
        review.organization.id,
        review.amountMinor,
        pin,
        review.terms.disclosure_sha256,
        review.key,
        actionScope.startDispatch(),
      );
      if (!actionScope.current(ticket) || actionKey.current !== intentKey) return;
      setReceipt(result);
      setReview(undefined);
      setPin("");
      setCode("");
      setBusy(false);
      actionKey.current = undefined;
      setUncertain(false);
      setAmountInput("");
      setAcceptedOwnership(false);
      outcomeUncertain = false;
      onContributed?.();
    } catch (failure) {
      if (!actionScope.current(ticket) || actionKey.current !== intentKey) return;
      if (!verified) {
        setError("Authenticator verification could not be completed.");
      } else if (failure instanceof ApiError && failure.status >= 400 && failure.status < 500 && failure.status !== 408) {
        setError(friendlyError(failure, clientErrors, "The contribution could not be completed. Check the details and try again."));
      } else {
        outcomeUncertain = true;
        setError("The contribution outcome is uncertain. Retry this same contribution to recover your private receipt.");
      }
    } finally {
      if (actionScope.current(ticket)) {
        actionScope.finishDispatch();
        operationStage.current = "idle";
        sending.current = false;
        if (actionKey.current === intentKey) {
          setPin("");
          setCode("");
          setBusy(false);
          setUncertain(outcomeUncertain);
        }
      }
    }
  }

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">Organization savings contribution</NKText>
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
          <Button disabled={!canSubmit} loading={busy} onPress={() => void contribute()}>
            {uncertain ? "Retry same contribution" : "Contribute to organization"}
          </Button>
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
                    keyboardType="decimal-pad" value={amountInput} onChangeText={setAmountInput} maxLength={15} editable={!uncertain} />
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: acceptedOwnership }}
                    disabled={termsLoading || uncertain} onPress={() => setAcceptedOwnership((value) => !value)}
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
      {!review && !receipt ? <Button variant="secondary" disabled={busy || uncertain} onPress={close}>Close organization contribution</Button> : null}
      {receipt ? <Button variant="secondary" onPress={() => setReceipt(undefined)}>Back to organizations</Button> : null}
    </Surface>
  );
}

type ClientOwnRequestPage = { items: OrganizationSavingsFundingView[]; next_after: string | null };
type ClientOwnContributionPage = { items: MemberSavingsContributionReceipt[]; next_before: string | null };
type ClientSavingsExecutiveScope = { organization: ClientOrganization; office: NonNullable<ClientCommunityResponse["cbo_executive_office"]> };
type ClientWalletAction =
  | { mode: "create"; organization: ClientOrganization; movement: SavingsMovement; amountMinor: number; key: string }
  | { mode: "cancel"; organization: ClientOrganization; movement: SavingsMovement; item: OrganizationSavingsFundingView; key: string };

function ClientOrganizationSavingsLedgerActions({
  scopeKey,
  format,
  parse,
  close,
}: {
  scopeKey: string;
  format: Formatter;
  parse: Parser;
  close: () => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [community, setCommunity] = useState<ClientCommunityResponse>();
  const [communityLoading, setCommunityLoading] = useState(true);
  const [communityError, setCommunityError] = useState(false);
  const [communityReload, setCommunityReload] = useState(0);
  const [contributionPages, setContributionPages] = useState<Record<string, ClientOwnContributionPage>>({});
  const [contributionsLoading, setContributionsLoading] = useState(true);
  const [contributionLoadingOrg, setContributionLoadingOrg] = useState<string>();
  const [contributionError, setContributionError] = useState(false);
  const [executivePages, setExecutivePages] = useState<Record<string, ClientOwnRequestPage>>({});
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [requestsError, setRequestsError] = useState(false);
  const [requestReload, setRequestReload] = useState(0);
  const [requestLoadingKey, setRequestLoadingKey] = useState<string>();
  const [selectedOrganizationId, setSelectedOrganizationId] = useState<string>();
  const [movement, setMovement] = useState<SavingsMovement>("funding");
  const [amountInput, setAmountInput] = useState("");
  const [action, setAction] = useState<ClientWalletAction>();
  const [requestDetail, setRequestDetail] = useState<OrganizationSavingsFundingView>();
  const [actionReceipt, setActionReceipt] = useState<OrganizationSavingsFundingView>();
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const sending = useRef(false);
  const actionKey = useRef<string | undefined>(undefined);
  const operationStage = useRef<"idle" | "proof" | "api">("idle");
  const contributionGeneration = useRef(0);
  const requestGeneration = useRef(0);
  const requestRead = useRef<symbol | undefined>(undefined);
  const mounted = useRef(true);
  const actionScope = useForegroundActionScope(scopeKey, () => {
    if (operationStage.current === "api") setUncertain(true);
    operationStage.current = "idle";
    sending.current = false;
    requestRead.current = undefined;
    setRequestLoadingKey(undefined);
    setBusy(false);
    setPin("");
    setCode("");
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      contributionGeneration.current += 1;
      requestGeneration.current += 1;
    };
  }, []);

  useEffect(() => {
    let current = true;
    setCommunityLoading(true);
    setCommunityError(false);
    void services.community.readClientCommunity(undefined, 100).then((result) => {
      if (current) setCommunity(result);
    }).catch(() => {
      if (current) setCommunityError(true);
    }).finally(() => {
      if (current) setCommunityLoading(false);
    });
    return () => { current = false; };
  }, [communityReload, services]);

  const organizations = useMemo(() => community ? [community.cbo, ...(community.group ? [community.group] : [])] : [], [community]);
  const executives = useMemo<ClientSavingsExecutiveScope[]>(() => community ? [
    ...(community.cbo_executive_office ? [{ organization: community.cbo, office: community.cbo_executive_office }] : []),
    ...(community.group && community.group_executive_office ? [{ organization: community.group, office: community.group_executive_office }] : []),
  ] : [], [community]);
  const selectedOrganization = executives.find((item) => item.organization.id === selectedOrganizationId)?.organization;
  const amountMinor = parse(amountInput);
  const amountValid = amountMinor !== null && Number.isSafeInteger(amountMinor) && amountMinor > 0;

  useEffect(() => {
    if (!community) return;
    const generation = ++contributionGeneration.current;
    setContributionsLoading(true);
    setContributionError(false);
    setContributionPages({});
    void Promise.all(organizations.map(async (organization) => {
      const page = await services.organizationSavings.listOwnContributions(organization.id);
      return [organization.id, page] as const;
    })).then((pages) => {
      if (!mounted.current || generation !== contributionGeneration.current) return;
      setContributionPages(Object.fromEntries(pages));
    }).catch(() => {
      if (mounted.current && generation === contributionGeneration.current) setContributionError(true);
    }).finally(() => {
      if (mounted.current && generation === contributionGeneration.current) setContributionsLoading(false);
    });
  }, [community, organizations, services, communityReload]);

  useEffect(() => {
    if (!community) return;
    const generation = ++requestGeneration.current;
    requestRead.current = undefined;
    setRequestLoadingKey(undefined);
    setRequestsLoading(true);
    setRequestsError(false);
    setExecutivePages({});
    void Promise.all(organizations.flatMap((organization) => (["funding", "withdrawal"] as const).map(async (kind) => {
      const page = await services.organizationSavings.listOwnWalletFunding(organization.id, kind);
      return [`${organization.id}:${kind}`, page] as const;
    }))).then((pages) => {
      if (!mounted.current || generation !== requestGeneration.current) return;
      setExecutivePages(Object.fromEntries(pages));
    }).catch(() => {
      if (mounted.current && generation === requestGeneration.current) setRequestsError(true);
    }).finally(() => {
      if (mounted.current && generation === requestGeneration.current) setRequestsLoading(false);
    });
  }, [community, organizations, services, requestReload]);

  async function loadMoreContributions(organization: ClientOrganization) {
    const before = contributionPages[organization.id]?.next_before;
    if (!before || contributionLoadingOrg) return;
    const generation = contributionGeneration.current;
    setContributionLoadingOrg(organization.id);
    setContributionError(false);
    try {
      const page = await services.organizationSavings.listOwnContributions(organization.id, before);
      if (!mounted.current || generation !== contributionGeneration.current) return;
      setContributionPages((previous) => {
        const current = previous[organization.id];
        if (!current || current.next_before !== before) return previous;
        return { ...previous, [organization.id]: { items: [...current.items, ...page.items], next_before: page.next_before } };
      });
    } catch {
      if (mounted.current && generation === contributionGeneration.current) setContributionError(true);
    } finally {
      if (mounted.current && generation === contributionGeneration.current) setContributionLoadingOrg(undefined);
    }
  }

  async function loadMoreRequests(organization: ClientOrganization, kind: SavingsMovement) {
    const key = `${organization.id}:${kind}`;
    const after = executivePages[key]?.next_after;
    if (!after) return;
    const ticket = startRequestRead(key);
    if (!ticket) return;
    try {
      const page = await services.organizationSavings.listOwnWalletFunding(organization.id, kind, after);
      if (requestRead.current !== ticket || !mounted.current) return;
      setExecutivePages((previous) => {
        const current = previous[key];
        if (!current || current.next_after !== after) return previous;
        return { ...previous, [key]: { items: [...current.items, ...page.items], next_after: page.next_after } };
      });
    } catch {
      if (requestRead.current === ticket && mounted.current) setRequestsError(true);
    } finally {
      finishRequestRead(ticket);
    }
  }

  function startRequestRead(label: string) {
    if (requestRead.current || actionKey.current || !actionScope.current(actionScope.capture())) return;
    const ticket = Symbol();
    requestRead.current = ticket;
    setRequestLoadingKey(label);
    setRequestsError(false);
    return ticket;
  }

  function finishRequestRead(ticket: symbol) {
    if (requestRead.current !== ticket || !mounted.current) return;
    requestRead.current = undefined;
    setRequestLoadingKey(undefined);
  }

  function beginWalletRequest() {
    if (!selectedOrganization || amountMinor === null || !amountValid || actionKey.current || requestRead.current) return;
    const key = createMobileIdempotencyKey();
    actionKey.current = key;
    setAction({ mode: "create", organization: selectedOrganization, movement, amountMinor, key });
    setActionReceipt(undefined);
    setPin("");
    setCode("");
    setActionError(undefined);
  }

  async function inspectRequest(organization: ClientOrganization, item: OrganizationSavingsFundingView) {
    const ticket = startRequestRead(item.request_id);
    if (!ticket) return;
    try {
      const view = await services.organizationSavings.readOwnWalletFunding(organization.id, item.movement, item.request_id);
      if (requestRead.current !== ticket || !mounted.current) return;
      setRequestDetail(view);
    } catch {
      if (requestRead.current === ticket && mounted.current) setRequestsError(true);
    } finally {
      finishRequestRead(ticket);
    }
  }

  async function beginCancelRequest(organization: ClientOrganization, item: OrganizationSavingsFundingView) {
    if (item.state !== "pending") return;
    const ticket = startRequestRead(item.request_id);
    if (!ticket) return;
    try {
      const current = await services.organizationSavings.readOwnWalletFunding(organization.id, item.movement, item.request_id);
      if (requestRead.current !== ticket || !mounted.current) return;
      if (current.state !== "pending") {
        setRequestDetail(current);
        return;
      }
      const key = createMobileIdempotencyKey();
      actionKey.current = key;
      setAction({ mode: "cancel", organization, movement: item.movement, item: current, key });
      setActionReceipt(undefined);
      setRequestDetail(undefined);
      setCode("");
      setPin("");
      setActionError(undefined);
      setUncertain(false);
    } catch {
      if (requestRead.current === ticket && mounted.current) setRequestsError(true);
    } finally {
      finishRequestRead(ticket);
    }
  }

  function closeAction() {
    if (busy || uncertain) return;
    actionKey.current = undefined;
    setAction(undefined);
    setCode("");
    setPin("");
    setActionError(undefined);
  }

  async function submitWalletAction() {
    if (!action || busy || sending.current || !/^\d{6}$/.test(code)) return;
    if (action.mode === "create" && !/^\d{6}$/.test(pin)) return;
    const ticket = actionScope.capture();
    const intentKey = action.key;
    if (actionKey.current !== intentKey || !actionScope.current(ticket)) return;
    sending.current = true;
    setBusy(true);
    setActionError(undefined);
    let verified = false;
    let outcomeUncertain = uncertain;
    try {
      operationStage.current = "proof";
      const proof = await proveBusinessTotp(code);
      if (!actionScope.current(ticket) || actionKey.current !== intentKey) return;
      if (proof?.verified !== true) throw new Error("Authenticator verification failed.");
      verified = true;
      operationStage.current = "api";
      const signal = actionScope.startDispatch();
      const result = action.mode === "create"
        ? await services.organizationSavings.requestOwnWalletFunding(
          action.organization.id,
          action.movement,
          action.amountMinor,
          pin,
          action.key,
          signal,
        )
        : await services.organizationSavings.cancelOwnWalletFunding(
          action.organization.id,
          action.movement,
          action.item.request_id,
          signal,
        );
      if (!actionScope.current(ticket) || actionKey.current !== intentKey) return;
      setActionReceipt(result);
      setRequestDetail(result);
      setPin("");
      setCode("");
      setBusy(false);
      setAction(undefined);
      actionKey.current = undefined;
      setUncertain(false);
      outcomeUncertain = false;
      setRequestReload((value) => value + 1);
    } catch (failure) {
      if (!actionScope.current(ticket) || actionKey.current !== intentKey) return;
      if (!verified) {
        setActionError("Authenticator verification could not be completed.");
      } else if (failure instanceof ApiError && failure.status >= 400 && failure.status < 500 && failure.status !== 408) {
        setActionError(friendlyError(failure, clientErrors, "The wallet request could not be completed. Check its status and try again."));
      } else {
        outcomeUncertain = true;
        setActionError("The wallet request outcome is uncertain. Retry this same request to confirm its status.");
      }
    } finally {
      if (actionScope.current(ticket)) {
        actionScope.finishDispatch();
        operationStage.current = "idle";
        sending.current = false;
        if (actionKey.current === intentKey) {
          setPin("");
          setCode("");
          setBusy(false);
          setUncertain(outcomeUncertain);
        }
      }
    }
  }

  function orgLabel(organization: ClientOrganization) {
    return `${organization.kind === "group" ? "Group" : "CBO"} · ${organization.name}`;
  }

  return (
    <Surface style={{ gap: 12 }}>
      {!action ? <Button variant="secondary" onPress={close}>Close savings activity</Button> : null}
      <NKText variant="label">Your contribution receipts</NKText>
      {communityLoading || contributionsLoading ? <NKText tone="muted">Loading your private receipts…</NKText> : null}
      {communityError || contributionError ? <InlineAlert tone="danger" message="Your private organization savings receipts could not be loaded." /> : null}
      {!communityLoading && !communityError && organizations.map((organization) => {
        const page = contributionPages[organization.id];
        return (
          <Surface key={organization.id} style={{ gap: 8 }}>
            <NKText variant="label">{orgLabel(organization)}</NKText>
            {page?.items.length ? page.items.map((receipt) => (
              <Surface key={receipt.contribution_id} style={{ gap: 4 }}>
                <NKText>{format(receipt.amount_minor)} · posted to {organization.name} savings</NKText>
                <NKText variant="caption">Private receipt · {receipt.contribution_id} · {new Date(receipt.posted_at).toLocaleDateString()}</NKText>
              </Surface>
            )) : !contributionsLoading ? <NKText tone="muted">No contribution receipts are available.</NKText> : null}
            {page?.next_before ? <Button variant="secondary" disabled={!!contributionLoadingOrg} onPress={() => void loadMoreContributions(organization)}>Load more receipts</Button> : null}
          </Surface>
        );
      })}

      {organizations.length ? (
        <Surface style={{ gap: 12 }}>
          {executives.length || action || actionReceipt ? (
          <View style={{ gap: 12 }}>
          {executives.length ? <NKText variant="label">Executive savings transfers</NKText> : null}
          {executives.length ? <NKText tone="muted">You can create a transfer request for an organization where you hold an executive office. Transfers require independent review.</NKText> : null}
          {!action ? (
            <>
              {executives.map(({ organization }) => (
                <Button key={organization.id} variant={selectedOrganizationId === organization.id ? "primary" : "secondary"}
                  disabled={busy || uncertain} onPress={() => { setSelectedOrganizationId(organization.id); setRequestDetail(undefined); }}>
                  {organization.kind === "group" ? `Group executive wallet · ${organization.name}` : `CBO executive wallet · ${organization.name}`}
                </Button>
              ))}
              {selectedOrganization ? (
                <Surface style={{ gap: 10 }}>
                  <NKText variant="label">{selectedOrganization.name} · executive request</NKText>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Button variant={movement === "funding" ? "primary" : "secondary"} disabled={busy || uncertain}
                      onPress={() => setMovement("funding")}>Fund savings</Button>
                    <Button variant={movement === "withdrawal" ? "primary" : "secondary"} disabled={busy || uncertain}
                      onPress={() => setMovement("withdrawal")}>Withdraw to general wallet</Button>
                  </View>
                  <NKText tone="muted">{movement === "funding"
                    ? `From ${selectedOrganization.name} general wallet to ${selectedOrganization.name} organization savings.`
                    : `From ${selectedOrganization.name} organization savings to ${selectedOrganization.name} general wallet. The server permits only provably unencumbered funds and protects MGR allocations.`}</NKText>
                  <TextField label="Amount" aria-label="Amount" placeholder="Amount in KES" keyboardType="decimal-pad"
                    value={amountInput} onChangeText={setAmountInput} maxLength={15} editable={!busy && !uncertain} />
                  <Button disabled={!amountValid || busy || uncertain || !!requestLoadingKey} onPress={beginWalletRequest}>Review transfer terms</Button>
                </Surface>
              ) : null}
            </>
          ) : (
            <Surface style={{ gap: 10 }}>
              <NKText variant="label">{action.mode === "create" ? "Review wallet transfer" : "Cancel pending wallet request"}</NKText>
              <NKText>{action.movement === "funding"
                ? `From ${action.organization.name} general wallet · ${format(action.mode === "create" ? String(action.amountMinor) : action.item.amount_minor)} to ${action.organization.name} organization savings`
                : `From ${action.organization.name} organization savings · ${format(action.mode === "create" ? String(action.amountMinor) : action.item.amount_minor)} to ${action.organization.name} general wallet`}</NKText>
              {action.mode === "create" ? (
                <>
                  <NKText tone="muted">This request will follow the published independent approval policy. A posted balance does not show what is available for withdrawal; protected MGR allocations stay unavailable.</NKText>
                  {uncertain ? <InlineAlert tone="warning" message="Retry keeps the same organization, direction, amount and request key." /> : null}
                  <PasswordField label="Wallet PIN" aria-label="Wallet PIN" value={pin}
                    onChangeText={(value) => setPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
                    keyboardType="number-pad" maxLength={6} autoComplete="off" editable={!busy} />
                </>
              ) : (
                <>
                  <NKText>{action.item.state} · {action.item.completed_approvals} of {action.item.required_approvals} independent approvals</NKText>
                  <NKText tone="muted">Cancellation uses a current authenticator proof and does not ask for a Wallet PIN.</NKText>
                  {uncertain ? <InlineAlert tone="warning" message="Retry keeps the same pending request. Check its state after the response." /> : null}
                </>
              )}
              <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
              {actionError ? <InlineAlert tone="danger" message={actionError} /> : null}
              {!uncertain ? <Button variant="secondary" disabled={busy} onPress={closeAction}>Back to transfer details</Button> : null}
              <Button loading={busy} disabled={busy || !/^\d{6}$/.test(code) || (action.mode === "create" && !/^\d{6}$/.test(pin))}
                onPress={() => void submitWalletAction()}>
                {uncertain ? "Retry same wallet request" : action.mode === "create"
                  ? action.movement === "funding" ? "Request wallet funding" : "Request wallet withdrawal"
                  : "Confirm cancellation"}
              </Button>
            </Surface>
          )}
          {actionReceipt ? (
            <StateCard state={actionReceipt.state === "posted" ? "success" : actionReceipt.state === "pending" ? "partial_success" : actionReceipt.state === "declined" ? "error" : "offline"}
              title={`${actionReceipt.movement === "funding" ? "Funding" : "Withdrawal"} request · ${actionReceipt.state}`}
              message={`${format(actionReceipt.amount_minor)} · ${actionReceipt.completed_approvals} of ${actionReceipt.required_approvals} independent approvals`} />
          ) : null}
          </View>
          ) : null}
          <NKText variant="label">Your wallet requests</NKText>
          {requestsLoading ? <NKText tone="muted">Loading your savings requests…</NKText> : null}
          {requestsError ? <InlineAlert tone="danger" message="Your scoped wallet requests could not be loaded." /> : null}
          {!requestsLoading ? <Button variant="secondary" disabled={busy || !!action || uncertain || !!requestLoadingKey} onPress={() => { if (!requestRead.current) setRequestReload((value) => value + 1); }}>Refresh my requests</Button> : null}
          {organizations.map((organization) => (["funding", "withdrawal"] as const).map((kind) => {
            const key = `${organization.id}:${kind}`;
            const page = executivePages[key];
            return (
              <Surface key={key} style={{ gap: 8 }}>
                <NKText variant="label">{orgLabel(organization)} · {kind === "funding" ? "Funding requests" : "Withdrawal requests"}</NKText>
                {page?.items.length ? page.items.map((item) => (
                  <Surface key={item.request_id} style={{ gap: 6 }}>
                    <NKText>{kind === "funding" ? "Funding" : "Withdrawal"} request · {item.state}</NKText>
                    <NKText>{format(item.amount_minor)} · {item.completed_approvals} of {item.required_approvals} independent approvals</NKText>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <Button variant="secondary" disabled={!!action || uncertain || !!requestLoadingKey}
                        onPress={() => void inspectRequest(organization, item)}>{requestLoadingKey === item.request_id ? "Loading request" : "Review request"}</Button>
                      {item.state === "pending" ? <Button variant="secondary" disabled={!!action || uncertain || !!requestLoadingKey}
                        onPress={() => void beginCancelRequest(organization, item)}>Cancel pending request</Button> : null}
                    </View>
                  </Surface>
                )) : !requestsLoading ? <NKText tone="muted">No {kind} requests are available.</NKText> : null}
                {page?.next_after ? <Button variant="secondary" disabled={!!requestLoadingKey || !!action || uncertain}
                  onPress={() => void loadMoreRequests(organization, kind)}>Load more requests</Button> : null}
              </Surface>
            );
          }))}
          {requestDetail ? (
            <Surface style={{ gap: 6 }}>
              <NKText variant="label">Request status · {requestDetail.state}</NKText>
              <NKText>{format(requestDetail.amount_minor)} · {requestDetail.completed_approvals} of {requestDetail.required_approvals} independent approvals</NKText>
              <NKText variant="caption">Request expires {new Date(requestDetail.expires_at).toLocaleString()}</NKText>
              {requestDetail.posted_at ? <NKText variant="caption">Posted {new Date(requestDetail.posted_at).toLocaleString()}</NKText> : null}
            </Surface>
          ) : null}
        </Surface>
      ) : null}
      {communityLoading ? <NKText tone="muted">Loading your executive offices…</NKText> : null}
      {communityError ? (
        <View style={{ gap: 8 }}>
          <InlineAlert tone="danger" message="Your organization roles could not be confirmed." />
          <Button variant="secondary" onPress={() => setCommunityReload((value) => value + 1)}>Retry organization roles</Button>
        </View>
      ) : null}
    </Surface>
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
  return <AdminOrganizationSavingsAccess key={`${selected.session_id}:${selected.organization_id}`} scopeKey={selected.session_id} organizationId={selected.organization_id} organizationName={selected.organization_name ?? "Organization"} kind={roleKind} format={format} />;
}

type AdminOrganizationSavingsProps = {
  scopeKey: string;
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

function AdminOrganizationSavingsPanel({ scopeKey, organizationId, organizationName, kind, format }: AdminOrganizationSavingsProps) {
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
  const [queueNeedsProof, setQueueNeedsProof] = useState(false);
  const [queueCode, setQueueCode] = useState("");
  const [queueProofBusy, setQueueProofBusy] = useState(false);
  const [queueProofError, setQueueProofError] = useState(false);
  const verifyingQueue = useRef(false);
  const [review, setReview] = useState<{ item: OrganizationSavingsFundingView; approve: boolean; key: string }>();
  const [reviewReceipt, setReviewReceipt] = useState<OrganizationSavingsFundingView>();
  const [reason, setReason] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [reviewError, setReviewError] = useState<string>();
  const submitting = useRef(false);
  const operationStage = useRef<"idle" | "proof" | "api">("idle");
  const actionKey = useRef<string | undefined>(undefined);
  const actionScope = useForegroundActionScope(scopeKey, () => {
    if (operationStage.current === "api") setUncertain(true);
    operationStage.current = "idle";
    submitting.current = false;
    verifyingQueue.current = false;
    setBusy(false);
    setCode("");
    setQueueProofBusy(false);
    setQueueCode("");
  });
  const canReview = kind === "group" || kind === "cbo";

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
      setQueueNeedsProof(false);
      setQueue((previous) => after && previous ? { ...page, items: [...previous.items, ...page.items] } : page);
    }).catch((failure: unknown) => {
      if (!current) return;
      const expiredProof = failure instanceof ApiError && failure.code === "mfa_recent_proof_required";
      setQueueNeedsProof(expiredProof);
      setQueueError(!expiredProof);
      if (expiredProof) setQueue(undefined);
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

  async function unlockReviewQueue() {
    if (verifyingQueue.current || !/^\d{6}$/.test(queueCode)) return;
    const ticket = actionScope.capture();
    if (!actionScope.current(ticket)) return;
    verifyingQueue.current = true;
    setQueueProofBusy(true);
    setQueueProofError(false);
    try {
      const proof = await proveBusinessTotp(queueCode);
      if (!actionScope.current(ticket)) return;
      if (proof?.verified !== true) {
        setQueueProofError(true);
        return;
      }
      setQueueNeedsProof(false);
      refresh();
    } catch {
      if (actionScope.current(ticket)) setQueueProofError(true);
    } finally {
      if (actionScope.current(ticket)) {
        verifyingQueue.current = false;
        setQueueCode("");
        setQueueProofBusy(false);
      }
    }
  }

  function selectMovement(next: SavingsMovement) {
    if (movement === next || verifyingQueue.current) return;
    setMovement(next);
    setAfter(undefined);
    setQueue(undefined);
    setQueueNeedsProof(false);
    setQueueCode("");
    setQueueProofError(false);
  }

  function beginReview(item: OrganizationSavingsFundingView, approve: boolean) {
    const key = createMobileIdempotencyKey();
    actionKey.current = key;
    setReview({ item, approve, key });
    setReason("");
    setCode("");
    setReviewError(undefined);
    setUncertain(false);
  }

  function closeReview() {
    if (busy || uncertain) return;
    actionKey.current = undefined;
    setReview(undefined);
    setReason("");
    setCode("");
    setReviewError(undefined);
    setUncertain(false);
  }

  async function decide() {
    if (!review || busy || submitting.current || !/^\d{6}$/.test(code) || (!review.approve && !reason.trim())) return;
    const ticket = actionScope.capture();
    const intentKey = review.key;
    if (actionKey.current !== intentKey || !actionScope.current(ticket)) return;
    submitting.current = true;
    setBusy(true);
    setReviewError(undefined);
    let verified = false;
    let outcomeUncertain = uncertain;
    try {
      operationStage.current = "proof";
      const proof = await proveBusinessTotp(code);
      if (!actionScope.current(ticket) || actionKey.current !== intentKey) return;
      if (proof?.verified !== true) throw new Error("Authenticator verification failed.");
      verified = true;
      operationStage.current = "api";
      const result = await services.organizationSavings.reviewAdminWalletFunding(
        organizationId,
        review.item.movement,
        review.item.request_id,
        { approve: review.approve, reason: reason.trim() || undefined, terms_sha256: review.item.terms_sha256 },
        review.key,
        actionScope.startDispatch(),
      );
      if (!actionScope.current(ticket) || actionKey.current !== intentKey) return;
      setReviewReceipt(result);
      setReview(undefined);
      setCode("");
      setBusy(false);
      setUncertain(false);
      actionKey.current = undefined;
      outcomeUncertain = false;
      refresh();
    } catch (failure) {
      if (!actionScope.current(ticket) || actionKey.current !== intentKey) return;
      if (!verified) {
        setReviewError("Authenticator verification could not be completed.");
      } else if (failure instanceof ApiError && failure.status >= 400 && failure.status < 500 && failure.status !== 408) {
        setReviewError(friendlyError(failure, adminErrors, "The request could not be reviewed. Refresh the queue and check its status."));
      } else {
        outcomeUncertain = true;
        setReviewError("The review outcome is uncertain. Retry this same decision to confirm its status.");
      }
    } finally {
      if (actionScope.current(ticket)) {
        actionScope.finishDispatch();
        operationStage.current = "idle";
        submitting.current = false;
        if (actionKey.current === intentKey) {
          setCode("");
          setBusy(false);
          setUncertain(outcomeUncertain);
        }
      }
    }
  }

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">Organization savings · {organizationName}</NKText>
      <NKText tone="muted">The posted balance is a ledger figure. It does not show the amount that is unencumbered or available for withdrawal.</NKText>
      <Button variant="secondary" disabled={statementLoading || queueLoading || queueProofBusy || !!review || uncertain} onPress={refresh}>Refresh savings and review queue</Button>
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
            <Button variant={movement === "funding" ? "primary" : "secondary"} disabled={!!review || uncertain || queueProofBusy} onPress={() => selectMovement("funding")}>Wallet funding</Button>
            <Button variant={movement === "withdrawal" ? "primary" : "secondary"} disabled={!!review || uncertain || queueProofBusy} onPress={() => selectMovement("withdrawal")}>Wallet withdrawals</Button>
          </View>
          {queueLoading && !queue ? <NKText tone="muted">Loading requests…</NKText> : null}
          {queueError ? <InlineAlert tone="danger" message="The scoped review queue could not be loaded." /> : null}
          {queueNeedsProof && !review ? (
            <Surface style={{ gap: 8 }}>
              <NKText variant="label">Verify to open the review queue</NKText>
              <TOTPInput label="Authenticator code for review queue" value={queueCode} onChange={setQueueCode} length={6} disabled={queueProofBusy} />
              {queueProofError ? <InlineAlert tone="danger" message="Authenticator verification could not be completed." /> : null}
              <Button disabled={queueProofBusy || !/^\d{6}$/.test(queueCode)} loading={queueProofBusy} onPress={() => void unlockReviewQueue()}>Verify and reload requests</Button>
            </Surface>
          ) : null}
          {queue?.items.length === 0 ? <StateCard state="empty" title="No requests" message={`There are no ${movement} requests in this queue.`} /> : null}
          {queue?.items.map((item) => (
            <Surface key={item.request_id} style={{ gap: 6 }}>
              <NKText variant="label">{item.movement === "funding"
                ? `From ${organizationName} general wallet · ${format(item.amount_minor)} to ${organizationName} organization savings`
                : `From ${organizationName} organization savings · ${format(item.amount_minor)} to ${organizationName} general wallet`}</NKText>
              <NKText>{item.state.replaceAll("_", " ")} · {item.completed_approvals} of {item.required_approvals} approvals</NKText>
              <NKText variant="caption">Request expires {new Date(item.expires_at).toLocaleString()}</NKText>
              {item.state === "pending" ? (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Button disabled={!!review || uncertain} onPress={() => beginReview(item, true)}>Review and approve</Button>
                  <Button variant="secondary" disabled={!!review || uncertain} onPress={() => beginReview(item, false)}>Review and decline</Button>
                </View>
              ) : null}
            </Surface>
          ))}
          {queue?.next_after ? <Button variant="secondary" disabled={queueLoading} onPress={() => setAfter(queue.next_after ?? undefined)}>Load more requests</Button> : null}
        </View>
      ) : null}

      {review ? (
        <Surface style={{ gap: 10 }}>
            <NKText variant="label">{review.item.movement === "funding"
              ? `From ${organizationName} general wallet · ${format(review.item.amount_minor)} to ${organizationName} organization savings`
              : `From ${organizationName} organization savings · ${format(review.item.amount_minor)} to ${organizationName} general wallet`}</NKText>
            <NKText>{review.item.completed_approvals} of {review.item.required_approvals} required independent approvals are complete.</NKText>
            <NKText tone="muted">Approval may post this transfer once all required independent reviews are complete. Check the request against your assigned organizational duties.</NKText>
            {!review.approve ? <TextField label="Reason for declining" aria-label="Reason for declining" value={reason} onChangeText={setReason} maxLength={240} editable={!busy && !uncertain} /> : null}
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
            {uncertain ? <InlineAlert tone="warning" message="Retry preserves the same request, decision and idempotency key." /> : null}
            {reviewError ? <InlineAlert tone="danger" message={reviewError} /> : null}
            {!uncertain ? <Button variant="secondary" disabled={busy} onPress={closeReview}>Back to review queue</Button> : null}
            <Button loading={busy} disabled={busy || !/^\d{6}$/.test(code) || (!review.approve && !reason.trim())}
              onPress={() => void decide()}>{uncertain ? "Retry same decision" : review.approve ? "Confirm independent approval" : "Confirm decline"}</Button>
        </Surface>
      ) : null}

      {reviewReceipt ? (
        <Surface style={{ gap: 8 }}>
            <NKText variant="label">Savings review receipt</NKText>
            <StateCard state={reviewReceipt.state === "posted" ? "success" : reviewReceipt.state === "pending" ? "partial_success" : reviewReceipt.state === "declined" ? "error" : "offline"}
              title={`Request ${reviewReceipt.state.replaceAll("_", " ")}`}
              message={`${format(reviewReceipt.amount_minor)} · ${reviewReceipt.completed_approvals} of ${reviewReceipt.required_approvals} approvals`} />
            {reviewReceipt.posted_at ? <NKText variant="caption">Posted {new Date(reviewReceipt.posted_at).toLocaleString()}</NKText> : null}
            <Button variant="secondary" onPress={() => setReviewReceipt(undefined)}>Close review receipt</Button>
        </Surface>
      ) : null}
    </Surface>
  );
}
