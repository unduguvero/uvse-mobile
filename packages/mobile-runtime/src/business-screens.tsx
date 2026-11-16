import { ApiError } from "@undugu/api";
import type {
  AuditListResponse,
  ContextChoice,
  DepositView,
  KycPendingResponse,
  KycView,
  NotificationInboxResponse,
  AdminCommunityResponse,
  FinanceOverviewResponse,
  BranchTransferDestinations,
  FinanceQuoteResponse,
  FinanceRequestPage,
  FinanceRequestView,
  FinanceStatusQueryView,
  ReversalEligibilityView,
  FinanceReconciliationItem,
  FinanceTransferDestinations,
  FinanceRecipientPage,
  FinancePolicyHistoryResponse,
  IdentityLinkPendingResponse,
  IdentityLinkedAccountsResponse,
  OwnSessionResponse,
  WorkspaceChoicesResponse,
  WorkspaceView,
} from "@undugu/contracts";
import { typography } from "@undugu/design-tokens";
import { useEffect, useRef, useState } from "react";
import { AppState, Image, Text, View } from "react-native";
import {
  MobileActionTile,
  MobileAppearanceControl,
  MobileButton,
  MobileDashboardLayout,
  MobileFeatureState,
  MobileField,
  MobileIconButton,
  MobileLoading,
  MobileNotice,
  MobileSectionTitle,
  MobileSettingsRow,
  MobileSurface,
  useMobileTheme,
} from "@undugu/ui-kit";
import { useMobileAppearance } from "./appearance";
import {
  MobileBusinessHome,
  MobileWalletPinSecurity,
  type MobileBusinessDestination,
  type MobileBusinessScreenName,
} from "./business-home";
import { MobileKycSetup } from "./kyc-setup";
import { MobileInvitationManagement } from "./invitation-management";
import { MobileCommunityScreen } from "./community-screen";
import { MobileGrowScreen } from "./grow-screen";
import { useMobileSession } from "./session";
import { createMobileIdempotencyKey } from "./idempotency";

export function MobileBusinessScreen({
  audience,
  screen,
  onNavigate,
}: {
  audience: "client" | "admin";
  screen: MobileBusinessScreenName;
  onNavigate: (screen: MobileBusinessDestination) => void;
}) {
  const session = useMobileSession();
  if (
    session.audience !== audience ||
    session.state.kind !== "business" ||
    session.state.audience !== audience ||
    session.state.session?.audience !== audience
  )
    return <MobileLoading label="Checking authorized session" />;
  if (screen === "home") return <MobileBusinessHome onNavigate={onNavigate} />;
  return (
    <BusinessPage
      key={`${audience}:${session.state.session.session_id}:${screen}`}
      screen={screen}
      onNavigate={onNavigate}
    />
  );
}

function AppearancePreferences() {
  const appearance = useMobileAppearance();
  return (
    <MobileAppearanceControl
      error={appearance.error}
      mode={appearance.mode}
      onModeChange={appearance.setMode}
    />
  );
}

function SettingsContent({
  onNavigate,
}: {
  onNavigate: (screen: MobileBusinessDestination) => void;
}) {
  const session = useMobileSession();
  const { audience, state } = session;
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const canReviewKyc =
    audience === "admin" &&
    state.kind === "business" &&
    state.session?.capabilities.includes("kyc.review") === true;
  const canReadAudit =
    audience === "admin" &&
    state.kind === "business" &&
    state.session?.capabilities.includes("audit.read") === true;
  const canCreateInvitations =
    audience === "admin" &&
    state.kind === "business" &&
    state.session?.capabilities.includes("invitations.create") === true;
  return (
    <>
      <>
        <MobileSectionTitle title="Workspace" />
        <MobileSettingsRow
          label="Switch workspace"
          description="Choose another active workspace with your authenticator"
          icon="swap-horizontal-outline"
          onPress={() => onNavigate("workspace-switcher")}
        />
        {audience === "admin" ? (
          <>
          {canReviewKyc ? (
            <>
              <MobileSectionTitle title="Compliance" />
              <MobileSettingsRow
                label="KYC review"
                description="Open a member’s submitted identity documents"
                icon="document-text-outline"
                onPress={() => onNavigate("kyc-review")}
              />
            </>
          ) : null}
          {canCreateInvitations ? (
            <MobileSettingsRow
              label="Invitation management"
              description="Invite members and staff into an organization scope"
              icon="person-add-outline"
              onPress={() => onNavigate("invite-member")}
            />
          ) : null}
          {canReadAudit ? (
            <MobileSettingsRow
              label="Audit trail"
              description="Review access and security events"
              icon="list-outline"
              onPress={() => onNavigate("audit")}
            />
          ) : null}
          </>
        ) : null}
      </>
      <MobileSectionTitle
        title={audience === "admin" ? "Profile and security" : "Profile"}
      />
      {audience === "client" ? (
        <MobileSettingsRow
          label="Profile details"
          description="Personal details and identity documents"
          icon="person-outline"
          onPress={() => onNavigate("account")}
        />
      ) : null}
      <MobileSettingsRow
        label={
          audience === "admin" ? "Personal account" : "Account and privacy"
        }
        description="Your personal account and identity documents"
        icon="person-outline"
        onPress={() => onNavigate("account")}
      />
      {audience === "client" ? <MobileSectionTitle title="Security" /> : null}
      <MobileSettingsRow
        label="Wallet PIN"
        description="Change your individual transaction PIN"
        icon="key-outline"
        onPress={() => onNavigate("wallet-pin")}
      />
      <MobileSettingsRow
        label="Security and devices"
        description="Review active sessions and protect your sign-in"
        icon="shield-checkmark-outline"
        onPress={() => onNavigate("security")}
      />
      <IdentityLinksSettings />
      <MobileSectionTitle title="Preferences" />
      <MobileSurface>
        <AppearancePreferences />
      </MobileSurface>
      <MobileSettingsRow
        label="Notifications"
        description="Notices and community announcements"
        icon="notifications-outline"
        onPress={() => onNavigate("notifications")}
      />
      <MobileSectionTitle title="Support" />
      <MobileFeatureState
        kind="unavailable"
        title="In-app support is not available yet"
        description="Help and support tools will appear here when available."
      />
      <MobileSectionTitle title="Current session" />
      <MobileSurface>
        <View className="gap-3">
          <Text className="text-sm text-muted">
            Sign out of this {audience === "client" ? "Client" : "Admin"} app on this device. Other active sessions stay signed in.
          </Text>
          {signOutError ? <MobileNotice message={signOutError} tone="error" /> : null}
          <MobileButton
            label="Sign out"
            variant="secondary"
            loading={signingOut}
            onPress={() => {
              setSigningOut(true);
              setSignOutError(null);
              void session
                .logout()
                .catch((failure: unknown) => {
                  setSignOutError(
                    failure instanceof ApiError
                      ? failure.message
                      : "Unable to sign out. Check your connection and try again.",
                  );
                  setSigningOut(false);
                });
            }}
          />
        </View>
      </MobileSurface>
    </>
  );
}

function IdentityLinksSettings() {
  const session = useMobileSession();
  const audience = session.audience;
  const targetAudience = audience === "client" ? "admin" : "client";
  const [targetEmail, setTargetEmail] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [pending, setPending] = useState<IdentityLinkPendingResponse["items"]>([]);
  const [linked, setLinked] = useState<IdentityLinkedAccountsResponse["items"]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [pendingResult, linkedResult] = await Promise.all([
        session.services.identityLinks.listPending(audience),
        session.services.identityLinks.listLinked(audience),
      ]);
      setPending(pendingResult.items);
      setLinked(linkedResult.items);
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Identity link requests could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [audience, session.services]);

  async function withTotp(action: () => Promise<unknown>, success: string) {
    if (!/^[0-9]{6}$/.test(totpCode)) {
      setError("Enter the current six-digit authenticator code.");
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      await session.proveBusinessTotp(totpCode);
      await action();
      setTotpCode("");
      setNotice(success);
      await refresh();
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "The identity request could not be completed.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <MobileSectionTitle title="Linked UVSE accounts" />
      <Text className="text-sm text-basaltBlack dark:text-ivory">
        Link a separate Client or Admin account only after verified photo ID review. The accounts keep separate roles and sign-in access.
      </Text>
      {linked.length ? (
        linked.map((account) => (
          <MobileSurface key={account.identity_id}>
            <Text className="text-sm font-semibold text-blindForest dark:text-ivory">
              Linked {account.audience === "client" ? "Client" : "Admin"} account
            </Text>
            <Text className="text-xs text-basaltBlack dark:text-ivory">
              Account reference: {account.identity_id}
            </Text>
            <MobileButton
              label="Request unlink"
              variant="secondary"
              disabled={loading || !/^[0-9]{6}$/.test(totpCode)}
              onPress={() =>
                void withTotp(
                  () =>
                    session.services.identityLinks.requestUnlink(audience, {
                      target_identity_id: account.identity_id,
                      target_audience: account.audience,
                    }),
                  "Unlink request sent for the other account to confirm.",
                )
              }
            />
          </MobileSurface>
        ))
      ) : (
        <Text className="text-xs text-basaltBlack dark:text-ivory">
          No other UVSE account is linked to this verified person.
        </Text>
      )}
      <MobileField
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        label={`Other account email (${targetAudience})`}
        maxLength={320}
        onChangeText={setTargetEmail}
        value={targetEmail}
      />
      <MobileField
        autoComplete="one-time-code"
        keyboardType="number-pad"
        label="Authenticator code to confirm"
        maxLength={6}
        onChangeText={(value) => setTotpCode(value.replace(/[^0-9]/g, "").slice(0, 6))}
        value={totpCode}
      />
      <MobileButton
        label="Request account link"
        disabled={loading || !targetEmail.trim() || !/^[0-9]{6}$/.test(totpCode)}
        loading={loading}
        onPress={() =>
          void withTotp(
            () =>
              session.services.identityLinks.requestLink(audience, {
                target_email: targetEmail.trim(),
                target_audience: targetAudience,
              }),
            "If that verified account is eligible, it will receive a link request.",
          )
        }
      />
      {loading ? <MobileLoading label="Loading identity link requests" /> : null}
      {pending.map((item) => (
        <MobileSurface key={item.request_id}>
          <Text className="text-sm font-semibold text-blindForest dark:text-ivory">
            {item.kind === "link" ? "Account link request" : "Account unlink request"}
          </Text>
          <Text className="text-xs text-basaltBlack dark:text-ivory">
            Expires {new Date(item.expires_at).toLocaleString()}
          </Text>
          <View className="flex-row gap-2">
            <MobileButton
              label="Accept"
              disabled={loading || !/^[0-9]{6}$/.test(totpCode)}
              onPress={() =>
                void withTotp(
                  () =>
                    item.kind === "unlink"
                      ? session.services.identityLinks.acceptUnlink(audience, item.request_id)
                      : session.services.identityLinks.accept(audience, item.request_id),
                  "Identity request confirmed.",
                )
              }
            />
            <MobileButton
              label="Decline"
              variant="secondary"
              disabled={loading || !/^[0-9]{6}$/.test(totpCode)}
              onPress={() =>
                void withTotp(
                  () => session.services.identityLinks.decline(audience, item.request_id),
                  "Identity request declined.",
                )
              }
            />
          </View>
        </MobileSurface>
      ))}
      {error ? <MobileNotice message={error} tone="error" /> : null}
      {notice ? <MobileNotice message={notice} tone="success" /> : null}
    </>
  );
}

function FinanceContent() {
  const { audience, state } = useMobileSession();
  const session = useMobileSession();
  const theme = useMobileTheme();
  const [overview, setOverview] = useState<FinanceOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [direction, setDirection] = useState<"debit" | "credit" | undefined>();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [transferDestinations, setTransferDestinations] = useState<FinanceTransferDestinations | null>(null);
  const [financeRecipients, setFinanceRecipients] = useState<FinanceRecipientPage["items"]>([]);
  const [financeRequests, setFinanceRequests] = useState<FinanceRequestView[]>([]);
  const [reversalEligibility, setReversalEligibility] = useState<
    Record<string, ReversalEligibilityView>
  >({});
  const [clientStatusQueries, setClientStatusQueries] = useState<
    Record<string, FinanceStatusQueryView>
  >({});
  const [reversalPromptId, setReversalPromptId] = useState<string | null>(null);
  const [reversalIdempotencyKeys, setReversalIdempotencyKeys] = useState<Record<string, string>>({});
  const [requestDetailId, setRequestDetailId] = useState<string | null>(null);
  const [financeReconciliations, setFinanceReconciliations] = useState<FinanceReconciliationItem[]>([]);
  const [transferOpen, setTransferOpen] = useState(false);
  const [withdrawalOpen, setWithdrawalOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState("");
  const [depositPhone, setDepositPhone] = useState("");
  const [depositPhoneConfirmation, setDepositPhoneConfirmation] = useState("");
  const [depositIntent, setDepositIntent] = useState<DepositView | null>(null);
  const [approvalInboxOpen, setApprovalInboxOpen] = useState(false);
  const [transferSourceWalletId, setTransferSourceWalletId] = useState("");
  const [transferDestinationWalletId, setTransferDestinationWalletId] = useState("");
  const [transferDestinationMemberId, setTransferDestinationMemberId] = useState("");
  const [transferSplitMode, setTransferSplitMode] = useState(false);
  const [transferAllocationMode, setTransferAllocationMode] = useState<"amount" | "percentage">("amount");
  const [transferAllocationValues, setTransferAllocationValues] = useState<Record<string, string>>({});
  const [transferSplitDestinations, setTransferSplitDestinations] = useState<Array<{ id: string; kind: "wallet" | "member"; label: string }>>([]);
  const [transferAmount, setTransferAmount] = useState("");
  const [transferPin, setTransferPin] = useState("");
  const [transferJustification, setTransferJustification] = useState("");
  const [transferQuote, setTransferQuote] = useState<FinanceQuoteResponse | null>(null);
  const [branchTransferDestinations, setBranchTransferDestinations] = useState<BranchTransferDestinations | null>(null);
  const [branchTransferDestination, setBranchTransferDestination] = useState<{ kind: "wallet" | "member"; id: string; name: string } | null>(null);
  const [branchTransferAmount, setBranchTransferAmount] = useState("");
  const [branchTransferJustification, setBranchTransferJustification] = useState("");
  const [withdrawalQuote, setWithdrawalQuote] = useState<FinanceQuoteResponse | null>(null);
  const [withdrawalPhone, setWithdrawalPhone] = useState("");
  const [withdrawalPhoneConfirmation, setWithdrawalPhoneConfirmation] = useState("");
  const [withdrawalSourceWalletId, setWithdrawalSourceWalletId] = useState("");
  const [withdrawalAmount, setWithdrawalAmount] = useState("");
  const [withdrawalPin, setWithdrawalPin] = useState("");
  const [withdrawalTotp, setWithdrawalTotp] = useState("");
  const [financeActionBusy, setFinanceActionBusy] = useState(false);
  const [financeActionError, setFinanceActionError] = useState<string | null>(null);
  const [financeActionNotice, setFinanceActionNotice] = useState<string | null>(null);
  const [decisionReason, setDecisionReason] = useState("");
  const [decisionTotp, setDecisionTotp] = useState("");
  const [reconciliationTotp, setReconciliationTotp] = useState("");
  const [clientStatusQueryTotp, setClientStatusQueryTotp] = useState("");
  const financeReader = useRef(session.readFinance);
  const communityReader = useRef(session.readCommunity);
  useEffect(() => {
    financeReader.current = session.readFinance;
  }, [session.readFinance]);
  useEffect(() => {
    communityReader.current = session.readCommunity;
  }, [session.readCommunity]);
  const organizationId =
    audience === "admin" && state.kind === "business"
      ? state.session?.organization_id ?? undefined
      : undefined;
  const role = state.kind === "business" ? state.session?.role : undefined;
  const needsOrganizationChoice =
    audience === "admin" && role !== "cbo_admin" && role !== "group_leader";
  const [selectedOrganizationId, setSelectedOrganizationId] = useState<string>();
  const [financeOrganizations, setFinanceOrganizations] = useState<
    Array<{ id: string; kind: "cbo" | "group"; name: string }>
  >([]);
  const [financeScopeCursors, setFinanceScopeCursors] = useState<{
    cbo: string | null;
    group: string | null;
  }>({ cbo: null, group: null });
  const [financeScopeLoading, setFinanceScopeLoading] = useState(false);
  const organizationChoiceId = needsOrganizationChoice
    ? selectedOrganizationId
    : organizationId;
  const sessionId =
    state.kind === "business" ? state.session?.session_id : undefined;
  useEffect(() => {
    if (!needsOrganizationChoice || audience !== "admin" || !sessionId) {
      setFinanceOrganizations([]);
      setFinanceScopeCursors({ cbo: null, group: null });
      return;
    }
    let active = true;
    setFinanceScopeLoading(true);
    void Promise.all([
      communityReader.current(undefined, 100, undefined, "cbo"),
      communityReader.current(undefined, 100, undefined, "group"),
    ])
      .then(([cboResult, groupResult]) => {
        if (!active || !cboResult || !groupResult) return;
        const organizations = [
          ...(cboResult as AdminCommunityResponse).organizations,
          ...(groupResult as AdminCommunityResponse).organizations,
        ]
          .filter(
            (organization) =>
              organization.kind === "cbo" || organization.kind === "group",
          )
          .map((organization) => ({
            id: organization.id,
            kind: organization.kind as "cbo" | "group",
            name: organization.name,
          }));
        setFinanceOrganizations(organizations);
        setFinanceScopeCursors({
          cbo: (cboResult as AdminCommunityResponse).next_cursor,
          group: (groupResult as AdminCommunityResponse).next_cursor,
        });
        setSelectedOrganizationId((current) =>
          organizations.some((organization) => organization.id === current)
            ? current
            : organizations[0]?.id,
        );
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof ApiError
              ? failure.message
              : "Authorized finance scopes could not be loaded.",
          );
      })
      .finally(() => {
        if (active) setFinanceScopeLoading(false);
      });
    return () => {
      active = false;
    };
  }, [audience, needsOrganizationChoice, sessionId]);
  function loadMoreFinanceOrganizations(kind: "cbo" | "group") {
    const cursor = financeScopeCursors[kind];
    if (!cursor) return;
    setFinanceScopeLoading(true);
    void communityReader.current(cursor, 100, undefined, kind)
      .then((result) => {
        if (!result) return;
        const response = result as AdminCommunityResponse;
        const next = response.organizations
          .filter((organization) => organization.kind === kind)
          .map((organization) => ({
            id: organization.id,
            kind,
            name: organization.name,
          }));
        setFinanceOrganizations((current) => {
          const byId = new Map(current.map((organization) => [organization.id, organization]));
          for (const organization of next) byId.set(organization.id, organization);
          return [...byId.values()];
        });
        setFinanceScopeCursors((current) => ({
          ...current,
          [kind]: response.next_cursor,
        }));
      })
      .catch((failure: unknown) => {
        setError(
          failure instanceof ApiError
            ? failure.message
            : "More authorized finance scopes could not be loaded.",
        );
      })
      .finally(() => setFinanceScopeLoading(false));
  }
  useEffect(() => {
    let active = true;
    if (needsOrganizationChoice && !organizationChoiceId) {
      setOverview(null);
      setLoading(false);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    setError(null);
    void financeReader.current(
      organizationChoiceId,
      undefined,
      50,
      appliedSearch || undefined,
      direction,
    )
      .then((result) => {
        if (!active) return;
        setOverview(result ?? null);
      })
      .catch((failure: unknown) => {
        if (!active) return;
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Finance summary could not be loaded.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [audience, appliedSearch, direction, needsOrganizationChoice, organizationChoiceId, sessionId]);
  useEffect(() => {
    let active = true;
    if (audience === "client" && sessionId) {
      void Promise.all([
        session.services.finance.readClientFinanceTransferDestinations(),
        session.services.finance.readClientFinanceRecipients(),
        session.services.finance.readClientFinanceRequests(),
      ])
        .then(([destinations, recipients, requests]) => {
          if (!active) return;
          setTransferDestinations(destinations);
          setFinanceRecipients(recipients.items);
          setFinanceRequests(requests.items);
        })
        .catch((failure: unknown) => {
          if (active)
            setFinanceActionError(
              failure instanceof ApiError
                ? failure.message
                : "Finance requests could not be loaded.",
            );
        });
    } else if (
      audience === "admin" &&
      organizationChoiceId &&
      (role === "group_leader" || role === "cbo_admin")
    ) {
      void Promise.all([
        session.services.finance.readAdminFinanceRequests(organizationChoiceId),
        session.services.finance.readAdminFinanceReconciliation(organizationChoiceId),
      ])
        .then(([requests, reconciliations]) => {
          if (active) {
            setFinanceRequests(requests.items);
            setFinanceReconciliations(reconciliations.items);
          }
        })
        .catch((failure: unknown) => {
          if (active)
            setFinanceActionError(
              failure instanceof ApiError
                ? failure.message
                : "Finance approvals could not be loaded.",
            );
        });
    } else {
      setFinanceRequests([]);
      setFinanceReconciliations([]);
    }
    return () => {
      active = false;
    };
  }, [audience, organizationChoiceId, role, session.services.finance, sessionId]);

  useEffect(() => {
    let active = true;
    if (audience !== "client") {
      setReversalEligibility({});
      setReversalPromptId(null);
      return;
    }
    const eligibleRequests = financeRequests.filter(
      (item) => item.operation === "withdrawal" && item.state === "posted",
    );
    if (eligibleRequests.length === 0) {
      setReversalEligibility({});
      return;
    }
    void Promise.all(
      eligibleRequests.map(async (item) => [
        item.request_id,
        await session.services.finance.readClientFinanceReversalEligibility(item.request_id),
      ] as const),
    )
      .then((entries) => {
        if (active) setReversalEligibility(Object.fromEntries(entries));
      })
      .catch(() => {
        // The action stays hidden until the authoritative eligibility response loads.
      });
    return () => {
      active = false;
    };
  }, [audience, financeRequests, session.services.finance, sessionId]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const pendingIds = Object.entries(reversalEligibility)
      .filter(([, item]) =>
        item.reversal && ["ready", "dispatching", "processing"].includes(item.reversal.state),
      )
      .map(([requestId]) => requestId);
    if (audience !== "client" || pendingIds.length === 0) return;
    const poll = async () => {
      try {
        const entries = await Promise.all(
          pendingIds.map(async (requestId) => [
            requestId,
            await session.services.finance.readClientFinanceReversalEligibility(requestId),
          ] as const),
        );
        if (!active) return;
        setReversalEligibility((current) => ({ ...current, ...Object.fromEntries(entries) }));
      } catch {
        // A temporary read error leaves the last known provider state visible.
      }
      if (active) timer = setTimeout(() => void poll(), 5_000);
    };
    timer = setTimeout(() => void poll(), 3_000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [audience, reversalEligibility, session.services.finance]);

  useEffect(() => {
    let active = true;
    if (audience === "admin" && role === "branch_admin") {
      void session.services.finance
        .readAdminBranchTransferDestinations()
        .then((result) => {
          if (active) setBranchTransferDestinations(result);
        })
        .catch((failure: unknown) => {
          if (active)
            setFinanceActionError(
              failure instanceof ApiError
                ? failure.message
                : "Branch transfer destinations could not be loaded.",
            );
        });
    } else {
      setBranchTransferDestinations(null);
      setBranchTransferDestination(null);
    }
    return () => {
      active = false;
    };
  }, [audience, role, session.services.finance, sessionId]);

  const canApproveFinance =
    audience === "admin" && (role === "group_leader" || role === "cbo_admin");
  const transferSources = [
    ...(overview?.wallet.owner_kind === "personal"
      ? [{ wallet_id: overview.wallet.wallet_id, label: `Personal wallet · ${formatMinorKes(overview.wallet.available_minor)} available` }]
      : []),
    ...(transferDestinations?.items
      .filter((wallet) => wallet.can_initiate)
      .map((wallet) => ({
        wallet_id: wallet.wallet_id,
        label: `${wallet.organization_name} · executive wallet · ${formatMinorKes(wallet.available_minor)} available`,
      })) ?? []),
  ];
  const transferDestinationsForSource =
    transferDestinations?.items.filter(
      (wallet) => wallet.wallet_id !== transferSourceWalletId,
    ) ?? [];

  async function loadFinanceOverview() {
    const next = await financeReader.current(
      organizationChoiceId,
      undefined,
      50,
      appliedSearch || undefined,
      direction,
    );
    setOverview(next ?? null);
  }

  async function createTransferQuote() {
    if (!transferSourceWalletId || (!transferSplitMode && !transferDestinationWalletId && !transferDestinationMemberId)) {
      setFinanceActionError("Choose a source and destination wallet.");
      return;
    }
    if (transferSplitMode && transferSplitDestinations.length < 2) {
      setFinanceActionError("Choose at least two destinations for a split transfer.");
      return;
    }
    const amountMinor = parseFinanceMinorUnits(transferAmount);
    if (!amountMinor || amountMinor <= 0) {
      setFinanceActionError("Enter a valid KES amount.");
      return;
    }
    setFinanceActionBusy(true);
    setFinanceActionError(null);
    setTransferQuote(null);
    try {
      const allocations = transferSplitMode
        ? transferSplitDestinations.map((destination) => {
            const value = transferAllocationValues[`${destination.kind}:${destination.id}`] ?? "";
            if (transferAllocationMode === "amount") {
              const minor = parseFinanceMinorUnits(value);
              if (!minor || minor < 1) throw new Error("Enter a positive amount for every destination.");
              return destination.kind === "member"
                ? { destination_member_id: destination.id, amount_minor: minor }
                : { destination_wallet_id: destination.id, amount_minor: minor };
            }
            const percentage = Number(value);
            if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
              throw new Error("Enter a percentage greater than 0 and up to 100 for every destination.");
            }
            const basisPoints = Math.round(percentage * 100);
            return destination.kind === "member"
              ? { destination_member_id: destination.id, basis_points: basisPoints }
              : { destination_wallet_id: destination.id, basis_points: basisPoints };
          })
        : undefined;
      const quote = await session.services.finance.createClientFinanceQuote(
        {
          operation: "internal_transfer",
          source_wallet_id: transferSourceWalletId,
          ...(transferSplitMode
            ? { allocations }
            : transferDestinationMemberId
              ? { destination_member_id: transferDestinationMemberId }
              : { destination_wallet_id: transferDestinationWalletId }),
          amount_minor: String(amountMinor),
        },
        createMobileIdempotencyKey(),
      );
      setTransferQuote(quote);
    } catch (failure) {
      setFinanceActionError(failure instanceof Error ? failure.message : failure instanceof ApiError ? failure.message : "A transfer quote could not be created.");
    } finally {
      setFinanceActionBusy(false);
    }
  }

  async function submitTransferRequest() {
    if (!transferQuote) return;
    setFinanceActionBusy(true);
    setFinanceActionError(null);
    try {
      const result = await session.services.finance.createClientFinanceRequest(
        {
          quote_id: transferQuote.quote_id,
          wallet_pin: transferPin,
          justification: transferJustification.trim() || null,
        },
        createMobileIdempotencyKey(),
      );
      setFinanceRequests((current) => [result, ...current.filter((item) => item.request_id !== result.request_id)]);
      setFinanceActionNotice(
        result.state === "posted"
          ? "Transfer sent and posted."
          : "Request sent. The source organization approver must review it.",
      );
      setTransferQuote(null);
      setTransferPin("");
      setTransferAmount("");
      setTransferJustification("");
      await loadFinanceOverview();
    } catch (failure) {
      setFinanceActionError(
        failure instanceof ApiError ? failure.message : "The transfer could not be submitted.",
      );
    } finally {
      setFinanceActionBusy(false);
    }
  }

  async function submitBranchTransfer() {
    if (!overview || overview.wallet.owner_kind !== "branch" || !branchTransferDestination) {
      setFinanceActionError("Choose an eligible Branch transfer destination.");
      return;
    }
    const amountMinor = parseFinanceMinorUnits(branchTransferAmount);
    if (!amountMinor || amountMinor <= 0) {
      setFinanceActionError("Enter a valid KES amount.");
      return;
    }
    setFinanceActionBusy(true);
    setFinanceActionError(null);
    try {
      const result = await session.services.finance.createAdminBranchTransfer(
        {
          source_wallet_id: overview.wallet.wallet_id,
          amount_minor: String(amountMinor),
          justification: branchTransferJustification.trim() || null,
          ...(branchTransferDestination.kind === "member"
            ? { destination_member_id: branchTransferDestination.id }
            : { destination_wallet_id: branchTransferDestination.id }),
        },
        createMobileIdempotencyKey(),
      );
      setFinanceRequests((current) => [result, ...current.filter((item) => item.request_id !== result.request_id)]);
      setFinanceActionNotice(
        result.state === "posted"
          ? "Branch transfer posted. No approval was required."
          : "Branch transfer was submitted.",
      );
      setBranchTransferAmount("");
      setBranchTransferJustification("");
      setBranchTransferDestination(null);
      await loadFinanceOverview();
    } catch (failure) {
      setFinanceActionError(
        failure instanceof ApiError ? failure.message : "The Branch transfer could not be submitted.",
      );
    } finally {
      setFinanceActionBusy(false);
    }
  }

  async function createWithdrawalQuote() {
    if (!withdrawalSourceWalletId) {
      setFinanceActionError("Choose an available source wallet.");
      return;
    }
    const amountMinor = parseFinanceMinorUnits(withdrawalAmount);
    if (!amountMinor || amountMinor <= 0) {
      setFinanceActionError("Enter a valid KES amount.");
      return;
    }
    if (!/^\+254[17][0-9]{8}$/.test(withdrawalPhone)) {
      setFinanceActionError("Enter a valid Kenyan M-Pesa number in +254 format.");
      return;
    }
    setFinanceActionBusy(true);
    setFinanceActionError(null);
    setWithdrawalQuote(null);
    try {
      const quote = await session.services.finance.createClientFinanceQuote(
        {
          operation: "withdrawal",
          source_wallet_id: withdrawalSourceWalletId,
          amount_minor: String(amountMinor),
          recipient_phone: withdrawalPhone,
        },
        createMobileIdempotencyKey(),
      );
      setWithdrawalQuote(quote);
    } catch (failure) {
      setFinanceActionError(
        failure instanceof ApiError ? failure.message : "A withdrawal quote could not be created.",
      );
    } finally {
      setFinanceActionBusy(false);
    }
  }

  async function submitWithdrawalRequest() {
    if (!withdrawalQuote) return;
    if (withdrawalPhone !== withdrawalPhoneConfirmation) {
      setFinanceActionError("The M-Pesa number entries do not match.");
      return;
    }
    if (!/^[0-9]{6}$/.test(withdrawalTotp)) {
      setFinanceActionError("Enter the current six-digit authenticator code.");
      return;
    }
    if (!/^[0-9]{6}$/.test(withdrawalPin)) {
      setFinanceActionError("Enter your six-digit Wallet PIN.");
      return;
    }
    setFinanceActionBusy(true);
    setFinanceActionError(null);
    try {
      await session.proveBusinessTotp(withdrawalTotp);
      const result = await session.services.finance.createClientFinanceRequest(
        {
          quote_id: withdrawalQuote.quote_id,
          wallet_pin: withdrawalPin,
          justification: null,
        },
        createMobileIdempotencyKey(),
      );
      setFinanceRequests((current) => [result, ...current.filter((item) => item.request_id !== result.request_id)]);
      setFinanceActionNotice(
        result.state === "pending_approval"
          ? "Withdrawal requested. Funds are reserved while an authorized approver reviews it."
          : "Withdrawal request submitted. Funds are reserved until M-Pesa confirms the payout.",
      );
      setWithdrawalQuote(null);
      setWithdrawalPhone("");
      setWithdrawalPhoneConfirmation("");
      setWithdrawalSourceWalletId("");
      setWithdrawalAmount("");
      setWithdrawalPin("");
      setWithdrawalTotp("");
      await loadFinanceOverview();
    } catch (failure) {
      setFinanceActionError(
        failure instanceof ApiError ? failure.message : "The withdrawal request could not be submitted.",
      );
    } finally {
      setFinanceActionBusy(false);
    }
  }

  async function decideFinanceRequest(requestId: string, approve: boolean) {
    if (!/^[0-9]{6}$/.test(decisionTotp)) {
      setFinanceActionError("Enter the current six-digit authenticator code.");
      return;
    }
    setFinanceActionBusy(true);
    setFinanceActionError(null);
    try {
      await session.proveBusinessTotp(decisionTotp);
      await session.services.finance.decideAdminFinanceRequest(
        requestId,
        { approve, reason: decisionReason.trim() || null },
        createMobileIdempotencyKey(),
      );
      const requests = organizationChoiceId
        ? await session.services.finance.readAdminFinanceRequests(organizationChoiceId)
        : { items: [], next_cursor: null };
      setFinanceRequests(requests.items);
      setDecisionReason("");
      setDecisionTotp("");
      setFinanceActionNotice(
        approve
          ? "Request approved. Any withdrawal payout will be processed separately."
          : "Request rejected; reserved funds were released.",
      );
      await loadFinanceOverview();
    } catch (failure) {
      setFinanceActionError(
        failure instanceof ApiError ? failure.message : "The approval decision could not be saved.",
      );
    } finally {
      setFinanceActionBusy(false);
    }
  }

  async function queryWithdrawalStatus(requestId: string) {
    if (!organizationChoiceId) return;
    if (!/^[0-9]{6}$/.test(reconciliationTotp)) {
      setFinanceActionError("Enter the current six-digit authenticator code.");
      return;
    }
    setFinanceActionBusy(true);
    setFinanceActionError(null);
    try {
      await session.proveBusinessTotp(reconciliationTotp);
      await session.services.finance.requestAdminFinanceStatusQuery(
        requestId,
        organizationChoiceId,
        createMobileIdempotencyKey(),
      );
      const page = await session.services.finance.readAdminFinanceReconciliation(
        organizationChoiceId,
      );
      setFinanceReconciliations(page.items);
      setReconciliationTotp("");
      setFinanceActionNotice(
        "M-Pesa status query queued. Reserved funds stay in place until a verified result arrives.",
      );
    } catch (failure) {
      setFinanceActionError(
        failure instanceof ApiError
          ? failure.message
          : "The M-Pesa status query could not be queued.",
      );
    } finally {
      setFinanceActionBusy(false);
    }
  }

  async function requestClientWithdrawalStatusQuery(requestId: string) {
    if (!/^[0-9]{6}$/.test(clientStatusQueryTotp)) {
      setFinanceActionError("Enter the current six-digit authenticator code.");
      return;
    }
    setFinanceActionBusy(true);
    setFinanceActionError(null);
    setFinanceActionNotice(null);
    try {
      await session.proveBusinessTotp(clientStatusQueryTotp);
      const query = await session.services.finance.requestClientFinanceStatusQuery(
        requestId,
        createMobileIdempotencyKey(),
      );
      setClientStatusQueries((current) => ({ ...current, [requestId]: query }));
      setClientStatusQueryTotp("");
      setFinanceActionNotice(
        "M-Pesa status check queued. Your balance stays reserved until a verified provider result arrives; check this transaction again for the updated result.",
      );
    } catch (failure) {
      setFinanceActionError(
        failure instanceof ApiError
          ? failure.message
          : "The M-Pesa status check could not be queued.",
      );
    } finally {
      setFinanceActionBusy(false);
    }
  }

  async function cancelFinanceRequest(requestId: string) {
    setFinanceActionBusy(true);
    setFinanceActionError(null);
    try {
      const result = await session.services.finance.cancelClientFinanceRequest(
        requestId,
        createMobileIdempotencyKey(),
      );
      setFinanceRequests((current) => current.map((item) => item.request_id === requestId ? result : item));
      setFinanceActionNotice("Request cancelled and reserved funds released.");
      await loadFinanceOverview();
    } catch (failure) {
      setFinanceActionError(
        failure instanceof ApiError ? failure.message : "The transfer request could not be cancelled.",
      );
    } finally {
      setFinanceActionBusy(false);
    }
  }

  async function submitClientWithdrawalReversal(requestId: string) {
    let idempotencyKey = reversalIdempotencyKeys[requestId];
    if (!idempotencyKey) {
      const newIdempotencyKey = createMobileIdempotencyKey();
      idempotencyKey = newIdempotencyKey;
      setReversalIdempotencyKeys((current) => ({ ...current, [requestId]: newIdempotencyKey }));
    }
    setFinanceActionBusy(true);
    setFinanceActionError(null);
    setFinanceActionNotice(null);
    try {
      const reversal = await session.services.finance.createClientFinanceReversal(
        requestId,
        idempotencyKey,
      );
      setReversalEligibility((current) => ({
        ...current,
        [requestId]: { eligible: false, reason: "already_requested", reversal },
      }));
      setReversalIdempotencyKeys((current) => {
        const next = { ...current };
        delete next[requestId];
        return next;
      });
      setReversalPromptId(null);
      setFinanceActionNotice(
        "Full reversal requested. Your wallet and withdrawal fee update only after Daraja confirms completion.",
      );
    } catch (failure) {
      setFinanceActionError(
        failure instanceof ApiError
          ? failure.message
          : "The withdrawal reversal could not be requested.",
      );
    } finally {
      setFinanceActionBusy(false);
    }
  }

  async function submitClientDeposit() {
    const amountMinor = parseFinanceMinorUnits(depositAmount);
    const normalizePhone = (value: string) => {
      const compact = value.replace(/[\s()-]/g, "");
      if (compact.startsWith("+254")) return compact;
      if (compact.startsWith("254")) return `+${compact}`;
      if (compact.startsWith("0")) return `+254${compact.slice(1)}`;
      return compact;
    };
    const phone = normalizePhone(depositPhone);
    if (!amountMinor || amountMinor < 100) {
      setFinanceActionError("Enter a deposit amount of at least KES 1.00.");
      return;
    }
    if (!/^\+254[17][0-9]{8}$/.test(phone)) {
      setFinanceActionError("Enter a valid Kenyan M-Pesa number.");
      return;
    }
    if (phone !== normalizePhone(depositPhoneConfirmation)) {
      setFinanceActionError("The M-Pesa number entries do not match.");
      return;
    }
    setFinanceActionBusy(true);
    setFinanceActionError(null);
    setDepositIntent(null);
    try {
      const result = await session.services.finance.createClientFinanceDeposit(
        { amount_minor: String(amountMinor), payer_phone: phone },
        createMobileIdempotencyKey(),
      );
      setDepositIntent(result);
      setFinanceActionNotice(
        result.state === "settled"
          ? "Deposit received and added to your wallet."
          : "M-Pesa prompt sent. Approve it on your phone to finish the deposit.",
      );
      if (result.state === "settled") await loadFinanceOverview();
    } catch (failure) {
      setFinanceActionError(
        failure instanceof ApiError ? failure.message : "The M-Pesa deposit prompt could not be sent.",
      );
    } finally {
      setFinanceActionBusy(false);
    }
  }

  useEffect(() => {
    if (!depositIntent || !["ready", "dispatching", "processing"].includes(depositIntent.state))
      return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const latest = await session.services.finance.readClientFinanceDeposit(
          depositIntent.deposit_id,
        );
        if (!active) return;
        setDepositIntent(latest);
        if (["ready", "dispatching", "processing"].includes(latest.state)) {
          timer = setTimeout(() => void poll(), 3_000);
        } else if (latest.state === "settled") {
          setFinanceActionNotice("Deposit received and added to your wallet.");
          await loadFinanceOverview();
        } else if (latest.state === "failed") {
          setFinanceActionError("M-Pesa did not complete the deposit. No funds were added.");
        } else if (latest.state === "needs_reconciliation") {
          setFinanceActionNotice(
            "We are checking the M-Pesa result. Do not retry this deposit until its status is resolved.",
          );
        }
      } catch {
        if (active) timer = setTimeout(() => void poll(), 5_000);
      }
    };
    timer = setTimeout(() => void poll(), 2_000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [depositIntent?.deposit_id, session.services.finance]);

  const actions =
    audience === "client"
      ? ([
          { label: "Send", icon: "arrow-up-outline" },
          { label: "Request", icon: "arrow-down-outline" },
          { label: "Deposit", icon: "add-outline" },
          { label: "Withdraw", icon: "remove-outline" },
        ] as const)
      : ([
          { label: "Transfer", icon: "arrow-up-outline" },
          { label: "Deposit", icon: "add-outline" },
          { label: "Withdraw", icon: "remove-outline" },
          { label: "Approvals", icon: "checkmark-circle-outline" },
        ] as const);
  return (
    <>
      {audience === "admin" && state.kind === "business" ? (
        <Text
          style={{
            color: theme.colors.text,
            fontFamily: typography.fonts.body,
          }}
        >
          {state.session?.organization_name ?? "Platform administration"}
        </Text>
      ) : null}
      <MobileSectionTitle
        title="Available balance"
      />
      {needsOrganizationChoice ? (
        <>
          <MobileSectionTitle title="Authorized CBO and Group wallets" />
          {financeOrganizations.length ? (
            financeOrganizations.map((organization) => (
              <MobileSurface key={organization.id}>
                <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body }}>
                  {organization.name} · {organization.kind.toUpperCase()}
                </Text>
                <MobileButton
                  label={organizationChoiceId === organization.id ? "Selected wallet" : "View wallet"}
                  variant={organizationChoiceId === organization.id ? "primary" : "secondary"}
                  onPress={() => setSelectedOrganizationId(organization.id)}
                />
              </MobileSurface>
            ))
          ) : !financeScopeLoading ? (
            <MobileFeatureState
              kind="unavailable"
              title="No eligible organization wallets"
              description="An authorized CBO or Group scope is required to view an organization wallet."
            />
          ) : null}
          {financeScopeCursors.cbo ? (
            <MobileButton
              label="Load more CBO wallets"
              variant="secondary"
              loading={financeScopeLoading}
              disabled={financeScopeLoading}
              onPress={() => loadMoreFinanceOrganizations("cbo")}
            />
          ) : null}
          {financeScopeCursors.group ? (
            <MobileButton
              label="Load more Group wallets"
              variant="secondary"
              loading={financeScopeLoading}
              disabled={financeScopeLoading}
              onPress={() => loadMoreFinanceOrganizations("group")}
            />
          ) : null}
        </>
      ) : null}
      {loading ? <MobileLoading label="Loading finance summary" /> : null}
      {error ? (
        <MobileNotice tone="error" message={error} />
      ) : null}
      {overview ? (
        <MobileSurface>
          <Text
            accessibilityRole="header"
            style={{ color: theme.colors.text, fontFamily: typography.fonts.heading, fontSize: 26 }}
          >
            {formatMinorKes(overview.wallet.available_minor)}
          </Text>
          <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
            {overview.wallet.organization_name ?? "Personal wallet"}
          </Text>
          <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
            {formatMinorKes(overview.wallet.posted_minor)} posted · {formatMinorKes(overview.wallet.held_minor)} reserved
          </Text>
        </MobileSurface>
      ) : null}
      <MobileSectionTitle title="Recent activity" />
      <MobileField
        label="Search transactions"
        value={search}
        onChangeText={setSearch}
        returnKeyType="search"
        maxLength={64}
        autoComplete="off"
      />
      <View className="flex-row gap-2">
        <MobileButton
          label="All"
          variant={direction === undefined ? "primary" : "secondary"}
          onPress={() => setDirection(undefined)}
        />
        <MobileButton
          label="Money in"
          variant={direction === "credit" ? "primary" : "secondary"}
          onPress={() => setDirection("credit")}
        />
        <MobileButton
          label="Money out"
          variant={direction === "debit" ? "primary" : "secondary"}
          onPress={() => setDirection("debit")}
        />
        <MobileButton label="Apply search" onPress={() => setAppliedSearch(search.trim())} />
      </View>
      {overview ? (
        <MobileSurface>
          <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body }}>
            Past 30 days · In {formatMinorKes(overview.metrics.inflow_minor)} · Out {formatMinorKes(overview.metrics.outflow_minor)}
          </Text>
        </MobileSurface>
      ) : null}
      {overview?.items.length ? (
        overview.items.map((item) => (
          <MobileSurface key={item.entry_id}>
            <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body }}>
              {item.operation.replaceAll(".", " ").replaceAll("_", " ")}
            </Text>
            <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
              {item.direction === "credit" ? "+" : "−"}{formatMinorKes(item.amount_minor)} · {new Date(item.posted_at).toLocaleDateString()}
            </Text>
            <MobileButton
              label={detailId === item.entry_id ? "Hide details" : "Transaction details"}
              variant="secondary"
              onPress={() => setDetailId(detailId === item.entry_id ? null : item.entry_id)}
            />
            {detailId === item.entry_id ? (
              <View accessibilityRole="summary" className="gap-1">
                <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body }}>
                  Transaction reference: {item.entry_id}
                </Text>
                <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                  Posted {new Date(item.posted_at).toLocaleString()} · {item.direction === "credit" ? "Money in" : "Money out"}
                </Text>
                <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                  Activity: {item.operation}
                </Text>
              </View>
            ) : null}
          </MobileSurface>
        ))
      ) : overview ? (
        <MobileFeatureState
          kind="unavailable"
          title="No wallet activity yet"
          description="Your posted transactions will appear here."
        />
      ) : null}
      <MobileSectionTitle title="Financial actions" />
      <View className="gap-3">
        {[0, 2].map((offset) => (
          <View className="flex-row gap-3" key={offset}>
            {actions.slice(offset, offset + 2).map((action) => {
              const enabled = audience === "client"
                ? action.label === "Send" || action.label === "Deposit" || action.label === "Withdraw"
                : action.label === "Approvals" && canApproveFinance;
              return (
                <MobileActionTile
                  key={action.label}
                  {...action}
                  description={
                    enabled && action.label === "Send"
                      ? "Transfer to your CBO or Group, or request organization approval."
                      : enabled && action.label === "Deposit"
                        ? "Top up your personal wallet with a secure M-Pesa prompt."
                      : enabled && action.label === "Withdraw"
                        ? "Send money to an M-Pesa number after fee, number and security checks."
                      : enabled
                        ? "Review transfers from your assigned organization wallet."
                        : "This action will be available when its payment flow is ready."
                  }
                  disabled={!enabled}
                  onPress={
                    enabled
                      ? () => {
                          setFinanceActionError(null);
                          setFinanceActionNotice(null);
                          if (action.label === "Send") {
                            setTransferOpen((open) => !open);
                          }
                          if (action.label === "Deposit") setDepositOpen((open) => !open);
                          if (action.label === "Withdraw") {
                            setWithdrawalSourceWalletId(overview?.wallet.wallet_id ?? transferSources[0]?.wallet_id ?? "");
                            setWithdrawalOpen((open) => !open);
                          }
                          if (action.label === "Approvals") setApprovalInboxOpen((open) => !open);
                        }
                      : undefined
                  }
                />
              );
            })}
          </View>
        ))}
      </View>
      {audience === "admin" && role === "branch_admin" && branchTransferDestinations ? (
        <MobileSurface>
          <MobileSectionTitle title="Branch wallet transfer" />
          <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
            Transfers from your assigned Branch wallet post without approval. Only descendants and active members in this Branch are listed.
          </Text>
          <MobileSectionTitle title="Organization wallets" />
          {branchTransferDestinations.organizations.map((destination) => (
            <MobileButton
              key={destination.wallet_id}
              label={`${destination.organization_name} · ${destination.organization_kind.toUpperCase()} · ${formatMinorKes(destination.available_minor)}`}
              disabled={financeActionBusy}
              onPress={() => setBranchTransferDestination({ kind: "wallet", id: destination.wallet_id, name: destination.organization_name })}
            />
          ))}
          <MobileSectionTitle title="Active members" />
          {branchTransferDestinations.members.map((member) => (
            <MobileButton
              key={member.member_id}
              label={member.display_name}
              disabled={financeActionBusy}
              onPress={() => setBranchTransferDestination({ kind: "member", id: member.member_id, name: member.display_name })}
            />
          ))}
          {branchTransferDestination ? (
            <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body }}>
              Destination: {branchTransferDestination.name}
            </Text>
          ) : null}
          <MobileField
            label="Amount (KES)"
            value={branchTransferAmount}
            onChangeText={setBranchTransferAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
            editable={!financeActionBusy}
          />
          <MobileField
            label="Reason (optional)"
            value={branchTransferJustification}
            onChangeText={setBranchTransferJustification}
            maxLength={240}
            editable={!financeActionBusy}
          />
          <MobileButton
            label="Confirm Branch transfer"
            loading={financeActionBusy}
            disabled={financeActionBusy || !branchTransferDestination || !branchTransferAmount.trim()}
            onPress={() => void submitBranchTransfer()}
          />
        </MobileSurface>
      ) : null}
      {financeActionError ? <MobileNotice tone="error" message={financeActionError} /> : null}
      {financeActionNotice ? <MobileNotice tone="success" message={financeActionNotice} /> : null}
      {depositOpen && audience === "client" ? (
        <MobileSurface>
          <MobileSectionTitle title="Top up personal wallet" />
          <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
            We will send an M-Pesa prompt to your number. Confirm the amount and approve it on your phone. Your wallet is credited only after M-Pesa confirms payment.
          </Text>
          {!depositIntent || depositIntent.state === "failed" ? (
            <>
              <MobileField
                label="Amount (KES)"
                value={depositAmount}
                onChangeText={setDepositAmount}
                keyboardType="decimal-pad"
                placeholder="0.00"
                editable={!financeActionBusy}
              />
              <MobileField
                label="M-Pesa number"
                value={depositPhone}
                onChangeText={(value) => {
                  setDepositPhone(value);
                  setDepositPhoneConfirmation("");
                }}
                keyboardType="phone-pad"
                placeholder="+254712345678"
                editable={!financeActionBusy}
              />
              <MobileField
                label="Confirm M-Pesa number"
                value={depositPhoneConfirmation}
                onChangeText={setDepositPhoneConfirmation}
                keyboardType="phone-pad"
                placeholder="Re-enter your number"
                editable={!financeActionBusy}
              />
              <MobileButton
                label="Request M-Pesa prompt"
                loading={financeActionBusy}
                disabled={financeActionBusy || !depositAmount.trim() || !depositPhone || !depositPhoneConfirmation}
                onPress={() => void submitClientDeposit()}
              />
            </>
          ) : (
            <View className="gap-2">
              <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body, fontWeight: "700" }}>
                {depositIntent.state === "settled"
                  ? `Deposit received · ${formatMinorKes(depositIntent.amount_minor)}`
                  : depositIntent.state === "needs_reconciliation"
                    ? "M-Pesa is checking this payment."
                    : `Waiting for M-Pesa approval · ${formatMinorKes(depositIntent.amount_minor)}`}
              </Text>
              {depositIntent.state === "processing" || depositIntent.state === "ready" || depositIntent.state === "dispatching" ? (
                <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                  Approve the prompt on your phone. Keep this request open while we confirm the result.
                </Text>
              ) : null}
              {depositIntent.state === "needs_reconciliation" ? (
                <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                  Do not submit another deposit until this one has a final result.
                </Text>
              ) : null}
              {depositIntent.state === "settled" ? (
                <MobileButton
                  label="Start another deposit"
                  variant="secondary"
                  onPress={() => {
                    setDepositIntent(null);
                    setDepositAmount("");
                    setDepositPhoneConfirmation("");
                  }}
                />
              ) : null}
            </View>
          )}
          <MobileButton
            label="Close"
            variant="secondary"
            disabled={financeActionBusy}
            onPress={() => setDepositOpen(false)}
          />
        </MobileSurface>
      ) : null}
      {transferOpen && audience === "client" ? (
        <MobileSurface>
          <MobileSectionTitle title="Internal transfer" />
          <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
            Personal transfers require Wallet PIN and recent authenticator verification. Organization transfers wait for an independent source approver.
          </Text>
          <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body, fontWeight: "700" }}>
            From wallet
          </Text>
          {transferSources.map((wallet) => (
            <MobileButton
              key={wallet.wallet_id}
              label={`${wallet.label}${transferSourceWalletId === wallet.wallet_id ? " · selected" : ""}`}
              variant={transferSourceWalletId === wallet.wallet_id ? "primary" : "secondary"}
              onPress={() => {
                setTransferSourceWalletId(wallet.wallet_id);
                setTransferDestinationWalletId("");
                setTransferDestinationMemberId("");
                setTransferQuote(null);
              }}
            />
          ))}
          {!transferSources.length ? (
            <MobileFeatureState kind="unavailable" title="No source wallet available" description="A personal wallet or current executive appointment is required to initiate a transfer." />
          ) : null}
          <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body, fontWeight: "700" }}>
            To wallet
          </Text>
          <MobileButton
            label={transferSplitMode ? "Use one destination" : "Split or bulk transfer"}
            variant="secondary"
            onPress={() => {
              setTransferSplitMode((enabled) => !enabled);
              setTransferSplitDestinations([]);
              setTransferAllocationValues({});
              setTransferDestinationWalletId("");
              setTransferDestinationMemberId("");
              setTransferQuote(null);
            }}
          />
          {transferDestinationsForSource.map((wallet) => (
            <MobileButton
              key={wallet.wallet_id}
              label={`${wallet.organization_name} · ${wallet.organization_kind.toUpperCase()} · ${formatMinorKes(wallet.available_minor)} available${transferSplitMode ? transferSplitDestinations.some((item) => item.id === wallet.wallet_id) ? " · included" : "" : transferDestinationWalletId === wallet.wallet_id ? " · selected" : ""}`}
              variant={transferSplitMode
                ? transferSplitDestinations.some((item) => item.id === wallet.wallet_id) ? "primary" : "secondary"
                : transferDestinationWalletId === wallet.wallet_id ? "primary" : "secondary"}
              onPress={() => {
                if (transferSplitMode) {
                  setTransferSplitDestinations((items) => {
                    const exists = items.some((item) => item.id === wallet.wallet_id);
                    return exists
                      ? items.filter((item) => item.id !== wallet.wallet_id)
                      : [...items, { id: wallet.wallet_id, kind: "wallet", label: wallet.organization_name }];
                  });
                } else {
                  setTransferDestinationWalletId(wallet.wallet_id);
                  setTransferDestinationMemberId("");
                }
                setTransferQuote(null);
              }}
            />
          ))}
          <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body, fontWeight: "700" }}>
            To a CBO member
          </Text>
          {financeRecipients.map((recipient) => (
            <MobileButton
              key={recipient.member_id}
              label={`${recipient.display_name}${recipient.group_id ? " · Group member" : " · CBO member"}${transferSplitMode ? transferSplitDestinations.some((item) => item.id === recipient.member_id) ? " · included" : "" : transferDestinationMemberId === recipient.member_id ? " · selected" : ""}`}
              variant={transferSplitMode
                ? transferSplitDestinations.some((item) => item.id === recipient.member_id) ? "primary" : "secondary"
                : transferDestinationMemberId === recipient.member_id ? "primary" : "secondary"}
              onPress={() => {
                if (transferSplitMode) {
                  setTransferSplitDestinations((items) => {
                    const exists = items.some((item) => item.id === recipient.member_id);
                    return exists
                      ? items.filter((item) => item.id !== recipient.member_id)
                      : [...items, { id: recipient.member_id, kind: "member", label: recipient.display_name }];
                  });
                } else {
                  setTransferDestinationMemberId(recipient.member_id);
                  setTransferDestinationWalletId("");
                }
                setTransferQuote(null);
              }}
            />
          ))}
          {transferSplitMode && transferSplitDestinations.length ? (
            <View className="gap-2">
              <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body, fontWeight: "700" }}>
                Allocation by {transferAllocationMode === "amount" ? "amount" : "percentage"}
              </Text>
              <View className="flex-row gap-2">
                <MobileButton label="Amounts" variant={transferAllocationMode === "amount" ? "primary" : "secondary"} onPress={() => { setTransferAllocationMode("amount"); setTransferAllocationValues({}); setTransferQuote(null); }} />
                <MobileButton label="Percentages" variant={transferAllocationMode === "percentage" ? "primary" : "secondary"} onPress={() => { setTransferAllocationMode("percentage"); setTransferAllocationValues({}); setTransferQuote(null); }} />
              </View>
              {transferSplitDestinations.map((destination) => {
                const key = `${destination.kind}:${destination.id}`;
                return (
                  <MobileField
                    key={key}
                    label={`${destination.label} · ${transferAllocationMode === "amount" ? "KES amount" : "percent"}`}
                    value={transferAllocationValues[key] ?? ""}
                    onChangeText={(value) => {
                      setTransferAllocationValues((previous) => ({ ...previous, [key]: value }));
                      setTransferQuote(null);
                    }}
                    keyboardType="decimal-pad"
                    placeholder={transferAllocationMode === "amount" ? "0.00" : "0.00"}
                    editable={!financeActionBusy}
                  />
                );
              })}
            </View>
          ) : null}
          <MobileField
            label="Amount (KES)"
            value={transferAmount}
            onChangeText={(value) => {
              setTransferAmount(value);
              setTransferQuote(null);
            }}
            keyboardType="decimal-pad"
            placeholder="0.00"
            editable={!financeActionBusy}
          />
          <MobileField
            label="Reference or reason (optional)"
            value={transferJustification}
            onChangeText={setTransferJustification}
            maxLength={240}
            editable={!financeActionBusy}
          />
          {transferQuote ? (
            <View className="gap-2">
              <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body }}>
                Transfer {formatMinorKes(transferQuote.amount_minor)} · Fee {formatMinorKes(transferQuote.platform_fee_minor)} · Total {formatMinorKes(transferQuote.total_debit_minor)}
              </Text>
              {transferQuote.allocations && transferQuote.allocations.length > 1 ? transferQuote.allocations.map((leg, index) => (
                <Text key={`${leg.destination_wallet_id}:${index}`} style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                  Destination {index + 1} · {formatMinorKes(leg.amount_minor)}
                </Text>
              )) : null}
              <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                Quote valid until {new Date(transferQuote.expires_at).toLocaleTimeString()} · approval policy v{transferQuote.approval_policy_version}
              </Text>
              <MobileField
                label="Wallet PIN"
                value={transferPin}
                onChangeText={setTransferPin}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                editable={!financeActionBusy}
              />
              <MobileButton
                label={transferQuote.required_source_approvals > 0 ? "Request approval" : "Send transfer"}
                loading={financeActionBusy}
                disabled={financeActionBusy || transferPin.length !== 6}
                onPress={() => void submitTransferRequest()}
              />
            </View>
          ) : (
            <MobileButton
              label="Review transfer"
              loading={financeActionBusy}
              disabled={financeActionBusy || !transferSourceWalletId || (transferSplitMode ? transferSplitDestinations.length < 2 : !transferDestinationWalletId && !transferDestinationMemberId) || !transferAmount.trim()}
              onPress={() => void createTransferQuote()}
            />
          )}
          <MobileButton
            label="Close"
            variant="secondary"
            disabled={financeActionBusy}
            onPress={() => {
              setTransferOpen(false);
              setTransferQuote(null);
              setTransferPin("");
            }}
          />
        </MobileSurface>
      ) : null}
      {withdrawalOpen && audience === "client" ? (
        <MobileSurface>
          <MobileSectionTitle title="M-Pesa withdrawal" />
          <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
            Enter any Kenyan M-Pesa number. The fee and masked recipient are shown before you confirm. A withdrawal reserves funds and settles only after a verified provider result.
          </Text>
          {!withdrawalQuote ? (
            <>
              <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body, fontWeight: "700" }}>
                From wallet
              </Text>
              {transferSources.map((wallet) => (
                <MobileButton
                  key={wallet.wallet_id}
                  label={`${wallet.label}${withdrawalSourceWalletId === wallet.wallet_id ? " · selected" : ""}`}
                  variant={withdrawalSourceWalletId === wallet.wallet_id ? "primary" : "secondary"}
                  onPress={() => {
                    setWithdrawalSourceWalletId(wallet.wallet_id);
                    setWithdrawalQuote(null);
                  }}
                />
              ))}
              {!transferSources.length ? (
                <MobileFeatureState kind="unavailable" title="No source wallet available" description="A personal wallet or current executive appointment is required to request a withdrawal." />
              ) : null}
              <MobileField
                label="M-Pesa phone number"
                value={withdrawalPhone}
                onChangeText={(value) => {
                  setWithdrawalPhone(value.trim());
                  setWithdrawalPhoneConfirmation("");
                }}
                keyboardType="phone-pad"
                placeholder="+254712345678"
                editable={!financeActionBusy}
              />
              <MobileField
                label="Amount (KES)"
                value={withdrawalAmount}
                onChangeText={(value) => {
                  setWithdrawalAmount(value);
                  setWithdrawalQuote(null);
                }}
                keyboardType="decimal-pad"
                placeholder="0.00"
                editable={!financeActionBusy}
              />
              <MobileButton
                label="Review withdrawal"
                loading={financeActionBusy}
                disabled={financeActionBusy || !withdrawalSourceWalletId || !withdrawalPhone || !withdrawalAmount.trim()}
                onPress={() => void createWithdrawalQuote()}
              />
            </>
          ) : (
            <View className="gap-2">
              <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body, fontWeight: "700" }}>
                Payout {formatMinorKes(withdrawalQuote.amount_minor)} · Fee {formatMinorKes(withdrawalQuote.platform_fee_minor)} · Total {formatMinorKes(withdrawalQuote.total_debit_minor)}
              </Text>
              <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                Recipient ending in {withdrawalQuote.recipient_preview?.slice(-2) ?? "••"} · Quote expires {new Date(withdrawalQuote.expires_at).toLocaleTimeString()}
              </Text>
              <MobileField
                label="Confirm M-Pesa phone number"
                value={withdrawalPhoneConfirmation}
                onChangeText={setWithdrawalPhoneConfirmation}
                keyboardType="phone-pad"
                placeholder="Re-enter +254 number"
                editable={!financeActionBusy}
              />
              <MobileField
                label="Authenticator code"
                value={withdrawalTotp}
                onChangeText={setWithdrawalTotp}
                keyboardType="number-pad"
                maxLength={6}
                editable={!financeActionBusy}
              />
              <MobileField
                label="Wallet PIN"
                value={withdrawalPin}
                onChangeText={setWithdrawalPin}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                editable={!financeActionBusy}
              />
              <MobileButton
                label="Request withdrawal"
                loading={financeActionBusy}
                disabled={financeActionBusy || withdrawalPhone !== withdrawalPhoneConfirmation || withdrawalTotp.length !== 6 || withdrawalPin.length !== 6}
                onPress={() => void submitWithdrawalRequest()}
              />
              <MobileButton
                label="Edit withdrawal"
                variant="secondary"
                disabled={financeActionBusy}
                onPress={() => {
                  setWithdrawalQuote(null);
                  setWithdrawalPhoneConfirmation("");
                  setWithdrawalTotp("");
                  setWithdrawalPin("");
                }}
              />
            </View>
          )}
          <MobileButton
            label="Close withdrawal"
            variant="secondary"
            disabled={financeActionBusy}
            onPress={() => {
              setWithdrawalOpen(false);
              setWithdrawalQuote(null);
              setWithdrawalPhone("");
              setWithdrawalPhoneConfirmation("");
              setWithdrawalSourceWalletId("");
              setWithdrawalAmount("");
              setWithdrawalTotp("");
              setWithdrawalPin("");
            }}
          />
        </MobileSurface>
      ) : null}
      {approvalInboxOpen && audience === "admin" ? (
        <MobileSurface>
          <MobileSectionTitle title="Source wallet approvals" />
          {financeRequests.length ? financeRequests.map((item) => (
            <View className="gap-2 border-b border-radiantDawn py-3 dark:border-norfolkGreen" key={item.request_id}>
              <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body, fontWeight: "700" }}>
                {item.operation === "withdrawal" ? "Withdrawal" : "Internal transfer"} · {formatMinorKes(item.amount_minor)} · {item.state.replaceAll("_", " ")}
              </Text>
              <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                Source {item.source_organization_id === organizationChoiceId ? state.kind === "business" ? state.session?.organization_name : "assigned organization" : "assigned organization"} · Fee {formatMinorKes(item.platform_fee_minor)} · total {formatMinorKes(item.total_debit_minor)} · {item.completed_approvals}/{item.required_approvals} approvals · expires {new Date(item.expires_at).toLocaleString()}
              </Text>
              {item.allocations && item.allocations.length > 1 ? item.allocations.map((leg, index) => (
                <Text key={`${leg.destination_wallet_id}:${index}`} style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                  Destination {index + 1} · {formatMinorKes(leg.amount_minor)}
                </Text>
              )) : null}
              {item.justification ? <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body }}>{item.justification}</Text> : null}
              <View className="flex-row gap-2">
                <MobileButton label="Approve" disabled={financeActionBusy || decisionTotp.length !== 6} loading={financeActionBusy} onPress={() => void decideFinanceRequest(item.request_id, true)} />
                <MobileButton label="Reject" variant="secondary" disabled={financeActionBusy || decisionTotp.length !== 6 || !decisionReason.trim()} onPress={() => void decideFinanceRequest(item.request_id, false)} />
              </View>
            </View>
          )) : (
            <MobileFeatureState kind="unavailable" title="No pending finance requests" description="Requests from this source wallet will appear here." />
          )}
          {financeRequests.length ? (
            <>
              <MobileField label="Decision reason (required for rejection)" value={decisionReason} onChangeText={setDecisionReason} maxLength={240} editable={!financeActionBusy} />
              <MobileField label="Authenticator code" value={decisionTotp} onChangeText={setDecisionTotp} keyboardType="number-pad" maxLength={6} editable={!financeActionBusy} />
            </>
          ) : null}
          <MobileSectionTitle title="Payout reconciliation" />
          {financeReconciliations.length ? (
            financeReconciliations.map((item) => (
              <View className="gap-2 border-b border-radiantDawn py-3 dark:border-norfolkGreen" key={item.request.request_id}>
                <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body, fontWeight: "700" }}>
                  Withdrawal · {formatMinorKes(item.request.amount_minor)} · {item.provider_state.replaceAll("_", " ")}
                </Text>
                <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                  Fee {formatMinorKes(item.request.platform_fee_minor)} · total {formatMinorKes(item.request.total_debit_minor)} · latest query {item.latest_query_state?.replaceAll("_", " ") ?? "not queried"}
                </Text>
                {item.latest_query_at ? (
                  <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                    Checked {new Date(item.latest_query_at).toLocaleString()}
                  </Text>
                ) : null}
                <MobileButton
                  label={item.query_pending ? "Status query in progress" : "Query M-Pesa status"}
                  variant="secondary"
                  loading={financeActionBusy}
                  disabled={financeActionBusy || item.query_pending || !reconciliationTotp}
                  onPress={() => void queryWithdrawalStatus(item.request.request_id)}
                />
              </View>
            ))
          ) : (
            <MobileFeatureState
              kind="empty"
              title="No payouts need reconciliation"
              description="Timed out or ambiguous withdrawals for this assigned scope will appear here."
            />
          )}
          {financeReconciliations.length ? (
            <MobileField
              label="Authenticator code for status query"
              value={reconciliationTotp}
              onChangeText={setReconciliationTotp}
              keyboardType="number-pad"
              maxLength={6}
              editable={!financeActionBusy}
            />
          ) : null}
          <MobileButton label="Refresh approvals" variant="secondary" loading={financeActionBusy} disabled={financeActionBusy || !organizationChoiceId} onPress={() => {
            if (!organizationChoiceId) return;
            setFinanceActionBusy(true);
            void Promise.all([
              session.services.finance.readAdminFinanceRequests(organizationChoiceId),
              session.services.finance.readAdminFinanceReconciliation(organizationChoiceId),
            ])
              .then(([requests, reconciliations]) => {
                setFinanceRequests(requests.items);
                setFinanceReconciliations(reconciliations.items);
              })
              .catch((failure: unknown) => setFinanceActionError(failure instanceof ApiError ? failure.message : "Finance approvals could not be refreshed."))
              .finally(() => setFinanceActionBusy(false));
          }} />
          <MobileButton label="Close approvals" variant="secondary" onPress={() => setApprovalInboxOpen(false)} />
        </MobileSurface>
      ) : null}
      {audience === "client" ? (
        <MobileSurface>
          <MobileSectionTitle title="Finance requests" />
          {financeRequests.length ? financeRequests.map((item) => (
            <View className="gap-2 border-b border-radiantDawn py-3 dark:border-norfolkGreen" key={item.request_id}>
              <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body, fontWeight: "700" }}>
                {item.operation === "withdrawal" ? "Withdrawal" : "Internal transfer"} · {formatMinorKes(item.amount_minor)} · {item.state.replaceAll("_", " ")}
              </Text>
              <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
              Fee {formatMinorKes(item.platform_fee_minor ?? "0")} · Total {formatMinorKes(item.total_debit_minor)} · {item.completed_approvals}/{item.required_approvals} approvals
              </Text>
              {item.allocations && item.allocations.length > 1 ? item.allocations.map((leg, index) => (
                <Text key={`${leg.destination_wallet_id}:${index}`} style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                  Destination {index + 1} · {formatMinorKes(leg.amount_minor)}
                </Text>
              )) : null}
              <MobileButton
                label={requestDetailId === item.request_id ? "Hide details" : "Transaction details"}
                variant="secondary"
                onPress={() => setRequestDetailId(requestDetailId === item.request_id ? null : item.request_id)}
              />
              {requestDetailId === item.request_id ? (
                <View accessibilityRole="summary" className="gap-2">
                  <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                    Reference {item.request_id} · created {new Date(item.created_at).toLocaleString()}
                  </Text>
                  {item.operation === "withdrawal" && item.state === "posted" ? (() => {
                    const eligibility = reversalEligibility[item.request_id];
                    if (eligibility?.reversal) {
                      return (
                        <View className="gap-2">
                          <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body, fontWeight: "700" }}>
                            Reversal {eligibility.reversal.state.replaceAll("_", " ")}
                          </Text>
                          <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                            Full amount {formatMinorKes(eligibility.reversal.amount_minor)} · fee {formatMinorKes(eligibility.reversal.platform_fee_minor)} · total {formatMinorKes(eligibility.reversal.total_debit_minor)}
                          </Text>
                        </View>
                      );
                    }
                    if (!eligibility?.eligible) return null;
                    const isReviewing = reversalPromptId === item.request_id;
                    return (
                      <View className="gap-2 rounded-lg bg-radiantDawn p-3 dark:bg-norfolkGreen">
                        <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body }}>
                          A full reversal restores {formatMinorKes(item.total_debit_minor)} (withdrawal plus fee) only after Daraja confirms it. The request cannot be cancelled after it is sent.
                        </Text>
                        {isReviewing ? (
                          <>
                            <MobileButton
                              label="Request full reversal"
                              loading={financeActionBusy}
                              disabled={financeActionBusy}
                              onPress={() => void submitClientWithdrawalReversal(item.request_id)}
                            />
                            <MobileButton
                              label="Dismiss"
                              variant="secondary"
                              disabled={financeActionBusy}
                              onPress={() => setReversalPromptId(null)}
                            />
                          </>
                        ) : (
                          <MobileButton
                            label="Review full reversal"
                            variant="secondary"
                            disabled={financeActionBusy}
                            onPress={() => setReversalPromptId(item.request_id)}
                          />
                        )}
                      </View>
                    );
                  })() : null}
                  {audience === "client" &&
                  item.operation === "withdrawal" &&
                  (item.state === "processing" || item.state === "needs_reconciliation") ? (
                    <View className="gap-2 rounded-lg bg-radiantDawn p-3 dark:bg-norfolkGreen">
                      <Text style={{ color: theme.colors.text, fontFamily: typography.fonts.body }}>
                        The withdrawal is awaiting confirmation. Reserved funds stay in your wallet until M-Pesa confirms the result.
                      </Text>
                      {clientStatusQueries[item.request_id] ? (
                        <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                          Status check {clientStatusQueries[item.request_id]?.state.replaceAll("_", " ")} · request {clientStatusQueries[item.request_id]?.query_id}
                        </Text>
                      ) : null}
                      <MobileField
                        label="Authenticator code"
                        value={clientStatusQueryTotp}
                        onChangeText={setClientStatusQueryTotp}
                        keyboardType="number-pad"
                        maxLength={6}
                        autoComplete="one-time-code"
                      />
                      <MobileButton
                        label="Check M-Pesa status"
                        variant="secondary"
                        disabled={financeActionBusy || clientStatusQueryTotp.length !== 6}
                        loading={financeActionBusy}
                        onPress={() => void requestClientWithdrawalStatusQuery(item.request_id)}
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}
              {item.state === "pending_approval" && item.operation === "internal_transfer" ? <MobileButton label="Cancel request" variant="secondary" disabled={financeActionBusy} onPress={() => void cancelFinanceRequest(item.request_id)} /> : null}
            </View>
          )) : (
            <MobileFeatureState kind="unavailable" title="No finance requests" description="Your transfer receipts, withdrawals and approval progress will appear here." />
          )}
        </MobileSurface>
      ) : null}
      <FinancePolicyManagement />
    </>
  );
}

function FinancePolicyManagement() {
  const session = useMobileSession();
  const canManage =
    session.audience === "admin" &&
    session.state.kind === "business" &&
    session.state.session?.capabilities.includes("finance.policy.manage") === true;
  const [history, setHistory] = useState<FinancePolicyHistoryResponse | null>(null);
  const [thresholdKes, setThresholdKes] = useState("200.00");
  const [ratePercent, setRatePercent] = useState("2.00");
  const [approvalThresholdKes, setApprovalThresholdKes] = useState("");
  const [additionalApprovals, setAdditionalApprovals] = useState("0");
  const [totpCode, setTotpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function refresh() {
    const result = await session.services.finance.readAdminFinancePolicyHistory();
    setHistory(result);
  }

  useEffect(() => {
    if (!canManage) return;
    void refresh().catch((failure: unknown) =>
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Finance policy history could not be loaded.",
      ),
    );
  }, [canManage, session.services]);

  if (!canManage) return null;

  const feePolicies = history?.items.filter((item) => item.policy_type === "fee") ?? [];
  const approvalPolicies = history?.items.filter((item) => item.policy_type === "approval") ?? [];
  const currentFee = feePolicies.find((item) => item.state === "published");
  const feeDraft = feePolicies.find((item) => item.state === "draft");
  const nextVersion = feePolicies.reduce((latest, item) => Math.max(latest, item.version), 0);
  const currentApproval = approvalPolicies.find((item) => item.state === "published");
  const approvalDraft = approvalPolicies.find((item) => item.state === "draft");
  const nextApprovalVersion = approvalPolicies.reduce(
    (latest, item) => Math.max(latest, item.version),
    0,
  );

  async function mutate(action: () => Promise<unknown>, success: string) {
    if (!/^[0-9]{6}$/.test(totpCode)) {
      setError("Enter the current six-digit authenticator code.");
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      await session.proveBusinessTotp(totpCode);
      await action();
      setTotpCode("");
      setNotice(success);
      await refresh();
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "The finance policy change could not be completed.",
      );
    } finally {
      setLoading(false);
    }
  }

  function parseMinorUnits(value: string) {
    const match = /^(0|[1-9][0-9]{0,11})(?:\.([0-9]{1,2}))?$/.exec(value.trim());
    if (!match) return null;
    return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  }

  function parseBasisPoints(value: string) {
    const match = /^(0|[1-9][0-9]{0,2})(?:\.([0-9]{1,2}))?$/.exec(value.trim());
    if (!match) return null;
    const points = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
    return points <= 10_000 ? points : null;
  }

  return (
    <>
      <MobileSectionTitle title="Finance policy management" />
      <Text className="text-sm text-basaltBlack dark:text-ivory">
        Platform finance settings. Every change is versioned and requires a fresh authenticator code.
      </Text>
      {currentFee ? (
        <MobileSurface>
          <Text className="text-sm font-semibold text-blindForest dark:text-ivory">
            Published withdrawal fee · v{currentFee.version}
          </Text>
          <Text className="text-xs text-basaltBlack dark:text-ivory">
            Free through KES {formatMinorKes(currentFee.threshold_minor ?? "0")} · {((currentFee.rate_basis_points ?? 0) / 100).toFixed(2)}% above the threshold
          </Text>
        </MobileSurface>
      ) : null}
      {feePolicies.map((policy) => (
        <MobileSurface key={policy.policy_id}>
          <Text className="text-sm text-basaltBlack dark:text-ivory">
            Withdrawal fee v{policy.version} · {policy.state}
          </Text>
          {policy.state === "draft" ? (
            <MobileButton
              label="Publish fee policy"
              loading={loading}
              disabled={loading}
              onPress={() =>
                void mutate(
                  () =>
                    session.services.finance.publishAdminFinancePolicy(
                      "fee",
                      policy.policy_id,
                      { expected_version: policy.version },
                      createMobileIdempotencyKey(),
                    ),
                  "Withdrawal fee policy published.",
                )
              }
            />
          ) : null}
        </MobileSurface>
      ))}
      {!feeDraft ? (
        <MobileSurface>
          <MobileField
            label="Free withdrawal threshold (KES)"
            value={thresholdKes}
            onChangeText={setThresholdKes}
            keyboardType="decimal-pad"
          />
          <MobileField
            label="Fee above threshold (%)"
            value={ratePercent}
            onChangeText={setRatePercent}
            keyboardType="decimal-pad"
          />
          <MobileButton
            label="Save fee draft"
            loading={loading}
            disabled={loading}
            onPress={() => {
              const threshold = parseMinorUnits(thresholdKes);
              const rate = parseBasisPoints(ratePercent);
              if (threshold === null || rate === null) {
                setError("Enter a valid KES threshold and a fee rate from 0% to 100%.");
                return;
              }
              void mutate(
                () =>
                  session.services.finance.createAdminFeePolicyDraft(
                    {
                      expected_version: nextVersion,
                      threshold_minor: threshold,
                      rate_basis_points: rate,
                    },
                    createMobileIdempotencyKey(),
                  ),
                "Fee policy draft saved.",
              );
            }}
          />
        </MobileSurface>
      ) : null}
      {currentApproval ? (
        <MobileSurface>
          <Text className="text-sm font-semibold text-blindForest dark:text-ivory">
            Published source approvals · v{currentApproval.version}
          </Text>
          {(currentApproval.tiers ?? []).map((tier) => (
            <Text
              key={`${currentApproval.policy_id}:${tier.minimum_amount_minor}`}
              className="text-xs text-basaltBlack dark:text-ivory"
            >
              From KES {formatMinorKes(tier.minimum_amount_minor)} · {tier.additional_approvals} additional approval(s)
            </Text>
          ))}
        </MobileSurface>
      ) : null}
      {approvalPolicies.map((policy) => (
        <MobileSurface key={policy.policy_id}>
          <Text className="text-sm text-basaltBlack dark:text-ivory">
            Source approvals v{policy.version} · {policy.state}
          </Text>
          {policy.state === "draft" ? (
            <MobileButton
              label="Publish approval policy"
              loading={loading}
              disabled={loading}
              onPress={() =>
                void mutate(
                  () =>
                    session.services.finance.publishAdminFinancePolicy(
                      "approval",
                      policy.policy_id,
                      { expected_version: policy.version },
                      createMobileIdempotencyKey(),
                    ),
                  "Approval policy published.",
                )
              }
            />
          ) : null}
        </MobileSurface>
      ))}
      {!approvalDraft ? (
        <MobileSurface>
          <MobileField
            label="Threshold for extra source approvals (KES)"
            value={approvalThresholdKes}
            onChangeText={setApprovalThresholdKes}
            keyboardType="decimal-pad"
          />
          <MobileField
            label="Additional approvals at threshold"
            value={additionalApprovals}
            onChangeText={setAdditionalApprovals}
            keyboardType="number-pad"
          />
          <MobileButton
            label="Save approval draft"
            loading={loading}
            disabled={loading}
            onPress={() => {
              const threshold = approvalThresholdKes.trim()
                ? parseMinorUnits(approvalThresholdKes)
                : null;
              const extra = Number(additionalApprovals);
              if (
                !Number.isInteger(extra) ||
                extra < 0 ||
                extra > 10 ||
                ((threshold ?? 0) === 0) !== (extra === 0) ||
                threshold === null && extra !== 0
              ) {
                setError("Set both a positive KES threshold and 1–10 additional approvals, or leave both empty/zero.");
                return;
              }
              const tiers = [
                { minimum_amount_minor: 0, additional_approvals: 0 },
                ...(threshold !== null && extra > 0
                  ? [{ minimum_amount_minor: threshold, additional_approvals: extra }]
                  : []),
              ];
              void mutate(
                () =>
                  session.services.finance.createAdminApprovalPolicyDraft(
                    { expected_version: nextApprovalVersion, tiers },
                    createMobileIdempotencyKey(),
                  ),
                "Approval policy draft saved.",
              );
            }}
          />
        </MobileSurface>
      ) : null}
      <MobileField
        label="Authenticator code"
        value={totpCode}
        onChangeText={setTotpCode}
        keyboardType="number-pad"
        maxLength={6}
        secureTextEntry
      />
      {error ? <MobileNotice message={error} tone="error" /> : null}
      {notice ? <MobileNotice message={notice} tone="success" /> : null}
    </>
  );
}

function formatMinorKes(value: string) {
  const amount = BigInt(value);
  const whole = (amount / 100n).toLocaleString("en-KE");
  const fraction = String(amount % 100n).padStart(2, "0");
  return `KES ${whole}.${fraction}`;
}

function parseFinanceMinorUnits(value: string): number | null {
  const match = /^(0|[1-9][0-9]{0,11})(?:\.([0-9]{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const minor = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(minor) ? minor : null;
}

function MobileSessionManagement() {
  const session = useMobileSession();
  const theme = useMobileTheme();
  const [items, setItems] = useState<OwnSessionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const currentId =
    session.state.kind === "business"
      ? session.state.session?.session_id
      : undefined;
  async function load() {
    const ticket = ++generation.current;
    setLoading(true);
    setError(null);
    try {
      const result = await session.readOwnSessions();
      if (ticket === generation.current && result) setItems(result.items);
    } catch (failure) {
      if (ticket === generation.current)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load your sign-in sessions. Retry when you have a connection.",
        );
    } finally {
      if (ticket === generation.current) setLoading(false);
    }
  }
  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [session.services]);
  async function revoke(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await session.revokeSession(id);
      await load();
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Unable to revoke this session. Retry when you have a connection.",
      );
    } finally {
      setBusyId(null);
    }
  }
  const activeCount = items.filter((item) => item.status === "active").length;
  return (
    <View style={{ gap: 16 }}>
      <MobileSectionTitle title="Your sign-in sessions" />
      <Text
        style={{
          color: theme.colors.muted,
          fontFamily: typography.fonts.body,
          fontSize: 13,
          lineHeight: 19,
        }}
      >
        Review devices that have signed in to this account. Revoking a device
        ends its access.
      </Text>
      {error ? (
        <MobileFeatureState
          kind="error"
          title="Session information unavailable"
          description={error}
          onRetry={() => {
            void load();
          }}
        />
      ) : null}
      {loading ? (
        <MobileFeatureState
          kind="loading"
          title="Loading sessions"
          description="Checking the sessions registered for this account."
        />
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <MobileFeatureState
          kind="empty"
          title="No active business sessions"
          description="There are no business sessions to show for this account."
        />
      ) : null}
      {items.map((item) => {
        const isCurrent = item.session_id === currentId;
        return (
          <MobileSurface key={item.session_id}>
            <Text
              style={{
                color: theme.colors.text,
                fontFamily: typography.fonts.heading,
                fontSize: 17,
              }}
            >
              {isCurrent
                ? "This device"
                : (item.device_label ??
                  (item.device_platform
                    ? `${item.device_platform} device`
                    : "Signed-in device"))}
            </Text>
            <Text
              style={{
                color: theme.colors.muted,
                fontFamily: typography.fonts.body,
                fontSize: 13,
              }}
            >
              {`${item.status.replaceAll("_", " ")} · ${item.audience === "client" ? "Client" : "Admin"} · ${new Date(item.created_at).toLocaleDateString()}`}
            </Text>
            {item.status === "active" && !isCurrent ? (
              <MobileButton
                label="Revoke session"
                variant="secondary"
                loading={busyId === item.session_id}
                disabled={busyId !== null && busyId !== item.session_id}
                onPress={() => {
                  void revoke(item.session_id);
                }}
              />
            ) : null}
          </MobileSurface>
        );
      })}
      {activeCount > 1 ? (
        <MobileButton
          label="Sign out on all devices"
          variant="secondary"
          loading={busyId === "all"}
          disabled={busyId !== null}
          onPress={() => {
            setBusyId("all");
            setError(null);
            void session
              .logoutAllSessions()
              .catch((failure: unknown) => {
                setError(
                  failure instanceof ApiError
                    ? failure.message
                    : "Unable to end all sessions. Retry when you have a connection.",
                );
              })
              .finally(() => setBusyId(null));
          }}
        />
      ) : null}
      <MobileNotice message="Session details come from the account API. This screen does not expose access or refresh tokens." />
    </View>
  );
}

type KycDecision = "verified" | "needs_changes" | "rejected";
const kycDecisions: Record<
  KycDecision,
  { label: string; reason: string; description: string }
> = {
  verified: {
    label: "Verify documents",
    reason: "documents_match",
    description: "The submitted documents match the member’s identity.",
  },
  needs_changes: {
    label: "Request clearer documents",
    reason: "image_unclear",
    description: "The member needs to upload clearer or corrected images.",
  },
  rejected: {
    label: "Reject documents",
    reason: "invalid_document",
    description: "The submitted document is invalid for identity verification.",
  },
};

function imageAsDataUri(data: ArrayBuffer, mediaType: string) {
  const bytes = new Uint8Array(data);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return `data:${mediaType};base64,${globalThis.btoa(binary)}`;
}

function MobileKycReview() {
  const session = useMobileSession();
  const [organizations, setOrganizations] = useState<WorkspaceView["organizations"]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [cases, setCases] = useState<KycPendingResponse["cases"]>([]);
  const [scopeLoading, setScopeLoading] = useState(true);
  const [queueLoading, setQueueLoading] = useState(false);
  const [subjectId, setSubjectId] = useState("");
  const [snapshot, setSnapshot] = useState<KycView | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [pending, setPending] = useState<KycDecision | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const operation = useRef(0);
  const queueOperation = useRef(0);
  const mounted = useRef(false);
  const authorized =
    session.audience === "admin" &&
    session.state.kind === "business" &&
    session.state.session?.audience === "admin" &&
    session.state.session.capabilities.includes("kyc.review");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operation.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!authorized) {
      setScopeLoading(false);
      return;
    }
    let active = true;
    void session
      .readWorkspace()
      .then((result) => {
        if (!active || !result) return;
        setOrganizations(result.organizations);
        const currentOrganization =
          session.state.kind === "business"
            ? session.state.session?.organization_id
            : null;
        setOrganizationId(
          result.organizations.some((item) => item.id === currentOrganization)
            ? currentOrganization ?? ""
            : (result.organizations[0]?.id ?? ""),
        );
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof ApiError
              ? failure.message
              : "Unable to load review scopes. Please retry.",
          );
      })
      .finally(() => {
        if (active) setScopeLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authorized, session.services]);

  useEffect(() => {
    const ticket = ++queueOperation.current;
    setSnapshot(null);
    setSubjectId("");
    setImage(null);
    setPending(null);
    if (!authorized || !organizationId) {
      setCases([]);
      setQueueLoading(false);
      return;
    }
    setQueueLoading(true);
    setError(null);
    void session
      .readPendingAdminKyc(organizationId)
      .then((result) => {
        if (result && queueOperation.current === ticket)
          setCases(result.cases);
      })
      .catch((failure: unknown) => {
        if (queueOperation.current === ticket)
          setError(
            failure instanceof ApiError
              ? failure.message
              : "Unable to load pending identity reviews.",
          );
      })
      .finally(() => {
        if (queueOperation.current === ticket) setQueueLoading(false);
      });
    return () => {
      queueOperation.current++;
    };
  }, [authorized, organizationId, session.services]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") {
        setImage(null);
        setPending(null);
      }
    });
    return () => subscription.remove();
  }, []);

  async function run(action: (current: () => boolean) => Promise<void>) {
    if (busy || !authorized) return;
    const ticket = ++operation.current;
    const current = () => mounted.current && operation.current === ticket;
    setBusy(true);
    setError(null);
    try {
      await action(current);
    } catch (failure) {
      if (current()) {
        setImage(null);
        setError(
          failure instanceof ApiError
            ? failure.message
            : "The KYC request could not be completed. Check your review access, then retry.",
        );
      }
    } finally {
      if (current()) setBusy(false);
    }
  }

  if (!authorized)
    return (
      <MobileFeatureState
        kind="unavailable"
        title="KYC review is not available for this account"
        description="Use an admin workspace with KYC review access."
      />
    );

  return (
    <View className="gap-4">
      <MobileSectionTitle title="Organization scope" />
      {organizations.map((organization) => (
        <MobileButton
          key={organization.id}
          label={`${organization.name} · ${organization.kind}`}
          accessibilityLabel={`${organization.name}, ${organization.kind}`}
          disabled={busy}
          variant={organization.id === organizationId ? "primary" : "secondary"}
          onPress={() => setOrganizationId(organization.id)}
        />
      ))}
      {scopeLoading ? (
        <MobileFeatureState
          kind="loading"
          title="Loading review scopes"
          description="Loading organization scopes available to this Admin."
        />
      ) : organizations.length === 0 ? (
        <MobileFeatureState
          kind="empty"
          title="No review scopes available"
          description="This Admin workspace has no organization scopes to review."
        />
      ) : null}
      <MobileSectionTitle title="Pending identity reviews" />
      {queueLoading ? (
        <MobileFeatureState
          kind="loading"
          title="Loading pending reviews"
          description="Finding submitted identity documents in this scope."
        />
      ) : cases.length === 0 && organizationId ? (
        <MobileFeatureState
          kind="empty"
          title="No pending reviews"
          description="There are no submitted identity documents in this organization scope."
        />
      ) : (
        cases.map((item) => (
          <MobileButton
            key={item.subject_id}
            label={`${item.subject_id} · ${item.document_count} document${item.document_count === 1 ? "" : "s"}`}
            accessibilityLabel={`Open pending review for ${item.subject_id}`}
            disabled={busy}
            variant="secondary"
            onPress={() => {
              setSubjectId(item.subject_id);
              void run(async (current) => {
                const result = await session.readAdminKyc(item.subject_id);
                if (!current() || !result) return;
                setSnapshot(result);
                setImage(null);
                setPending(null);
              });
            }}
          />
        ))
      )}
      {snapshot ? (
        <>
          <MobileSectionTitle title="Identity documents" />
          <MobileNotice
            message={`Status: ${snapshot.status.replaceAll("_", " ")} · revision ${snapshot.revision}`}
          />
          {snapshot.documents.length === 0 ? (
            <MobileFeatureState
              kind="unavailable"
              title="No documents to review"
              description="This member has not submitted any identity documents."
            />
          ) : (
            snapshot.documents.map((document) => (
              <MobileButton
                key={document.id}
                label={`View ${document.document_type.replaceAll("_", " ")}`}
                disabled={busy}
                variant="secondary"
                onPress={() => {
                  setImage(null);
                  void run(async (current) => {
                    const result = await session.downloadAdminKycDocument(
                      document.id,
                    );
                    if (!current() || !result) return;
                    setImage(imageAsDataUri(result.data, result.mediaType));
                    setPending(null);
                  });
                }}
              />
            ))
          )}
          {image ? (
            <>
              <Image
                accessibilityLabel="Private identity document"
                resizeMode="contain"
                source={{ uri: image }}
                style={{ width: "100%", height: 300 }}
              />
              <MobileButton
                label="Hide private document"
                onPress={() => setImage(null)}
                variant="secondary"
              />
            </>
          ) : null}
          {snapshot.documents.length > 0 ? (
            <>
              <MobileSectionTitle title="Review decision" />
              {(Object.keys(kycDecisions) as KycDecision[]).map((decision) => (
                <MobileButton
                  key={decision}
                  label={kycDecisions[decision].label}
                  disabled={busy}
                  variant="secondary"
                  onPress={() => setPending(decision)}
                />
              ))}
              {pending ? (
                <MobileSurface>
                  <Text className="text-base text-blindForest dark:text-ivory">
                    {kycDecisions[pending].description} This decision is recorded in the audit trail.
                  </Text>
                  <MobileButton
                    label="Confirm review decision"
                    disabled={busy}
                    loading={busy}
                    onPress={() => {
                      void run(async (current) => {
                        const result = await session.reviewAdminKyc(
                          subjectId,
                          {
                            decision: pending,
                            expected_revision: snapshot.revision,
                            reason_code: kycDecisions[pending].reason,
                          },
                        );
                        if (!current() || !result) return;
                        setSnapshot(result);
                        setPending(null);
                        setImage(null);
                      });
                    }}
                  />
                  <MobileButton
                    label="Cancel review decision"
                    disabled={busy}
                    onPress={() => setPending(null)}
                    variant="secondary"
                  />
                </MobileSurface>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
      {error ? <MobileNotice tone="error" message={error} /> : null}
    </View>
  );
}

function MobileAuditTrail() {
  const session = useMobileSession();
  const [organizations, setOrganizations] = useState<WorkspaceView["organizations"]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [events, setEvents] = useState<AuditListResponse["events"]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const authorized =
    session.audience === "admin" &&
    session.state.kind === "business" &&
    session.state.session?.capabilities.includes("audit.read") === true;

  useEffect(() => {
    if (!authorized) {
      setLoading(false);
      return;
    }
    let active = true;
    void session
      .readWorkspace()
      .then((result) => {
        if (!active || !result) return;
        setOrganizations(result.organizations);
        const currentOrganization =
          session.state.kind === "business"
            ? session.state.session?.organization_id
            : null;
        setOrganizationId(
          result.organizations.some((item) => item.id === currentOrganization)
            ? currentOrganization ?? ""
            : (result.organizations[0]?.id ?? ""),
        );
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof ApiError
              ? failure.message
              : "Unable to load audit scopes. Please retry.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authorized, session.services]);

  useEffect(() => {
    const ticket = ++generation.current;
    if (!authorized || !organizationId) {
      setEvents([]);
      return;
    }
    setLoading(true);
    setError(null);
    void session
      .readAdminAudit(organizationId)
      .then((result) => {
        if (result && generation.current === ticket) setEvents(result.events);
      })
      .catch((failure: unknown) => {
        if (generation.current === ticket)
          setError(
            failure instanceof ApiError
              ? failure.message
              : "Unable to load audit events for this scope.",
          );
      })
      .finally(() => {
        if (generation.current === ticket) setLoading(false);
      });
    return () => {
      generation.current++;
    };
  }, [authorized, organizationId, session.services]);

  if (!authorized)
    return (
      <MobileFeatureState
        kind="unavailable"
        title="Audit trail is not available for this account"
        description="Use an Admin workspace with audit-read access."
      />
    );

  return (
    <View className="gap-4">
      <MobileSectionTitle title="Organization scope" />
      {organizations.map((organization) => (
        <MobileButton
          key={organization.id}
          label={`${organization.name} · ${organization.kind}`}
          accessibilityLabel={`${organization.name}, ${organization.kind}`}
          variant={organization.id === organizationId ? "primary" : "secondary"}
          onPress={() => setOrganizationId(organization.id)}
        />
      ))}
      {loading ? (
        <MobileFeatureState
          kind="loading"
          title="Loading audit events"
          description="Loading recent records for this organization scope."
        />
      ) : events.length === 0 ? (
        <MobileFeatureState
          kind="empty"
          title="No audit events in this scope"
          description="Recent scoped security and management actions will appear here."
        />
      ) : (
        events.map((event) => (
          <MobileSurface key={event.id}>
            <Text className="text-base font-bold text-blindForest dark:text-ivory">
              {event.action}
            </Text>
            <Text className="text-sm text-basaltBlack dark:text-ivory">
              {`${event.outcome} · ${event.resource_type} · ${new Date(event.occurred_at).toLocaleString()}`}
            </Text>
            <Text className="text-xs text-basaltBlack dark:text-ivory">
              {Object.entries(event.details)
                .map(([key, value]) => `${key}: ${String(value)}`)
                .join(" · ")}
            </Text>
          </MobileSurface>
        ))
      )}
      {error ? <MobileNotice message={error} tone="error" /> : null}
    </View>
  );
}

function MobileNotificationInbox() {
  const session = useMobileSession();
  const [inbox, setInbox] = useState<NotificationInboxResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const authorized =
    session.state.kind === "business" &&
    session.state.audience === session.audience &&
    session.state.session?.audience === session.audience &&
    session.state.session.purpose === "business";

  async function load() {
    const ticket = ++generation.current;
    setLoading(true);
    setError(null);
    try {
      const result = await session.readNotifications();
      if (result && generation.current === ticket) setInbox(result);
    } catch (failure) {
      if (generation.current === ticket)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load notifications. Please retry.",
        );
    } finally {
      if (generation.current === ticket) setLoading(false);
    }
  }

  useEffect(() => {
    if (!authorized) {
      setLoading(false);
      return;
    }
    void load();
    return () => {
      generation.current++;
    };
  }, [authorized, session.services]);

  async function markOneRead(notificationId: string) {
    if (busyId) return;
    setBusyId(notificationId);
    setError(null);
    try {
      const result = await session.markNotificationRead(notificationId);
      if (!result) return;
      setInbox((current) =>
        current
          ? {
              ...current,
              unread_count: Math.max(0, current.unread_count - 1),
              items: current.items.map((item) =>
                item.id === notificationId ? { ...item, read_at: result.read_at } : item,
              ),
            }
          : current,
      );
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Unable to update this notification. Please retry.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    if (busyId) return;
    setBusyId("all");
    setError(null);
    try {
      await session.markAllNotificationsRead();
      const result = await session.readNotifications();
      if (result) setInbox(result);
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Unable to update notifications. Please retry.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function archiveOne(notificationId: string) {
    if (busyId) return;
    setBusyId(notificationId);
    setError(null);
    try {
      await session.archiveNotification(notificationId);
      setInbox((current) =>
        current
          ? {
              ...current,
              unread_count: Math.max(
                0,
                current.unread_count -
                  (current.items.some(
                    (item) => item.id === notificationId && !item.read_at,
                  )
                    ? 1
                    : 0),
              ),
              items: current.items.filter((item) => item.id !== notificationId),
            }
          : current,
      );
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Unable to archive this notification. Please retry.",
      );
    } finally {
      setBusyId(null);
    }
  }

  if (!authorized)
    return (
      <MobileFeatureState
        kind="unavailable"
        title="Notifications are not available for this session"
        description="Sign in to the matching Client or Admin workspace to view account notices."
      />
    );

  return (
    <View className="gap-4">
      <MobileSectionTitle
        title={inbox ? `${inbox.unread_count} unread notifications` : "Account notifications"}
      />
      {inbox && inbox.unread_count > 0 ? (
        <MobileButton
          label="Mark all as read"
          disabled={busyId !== null}
          loading={busyId === "all"}
          onPress={() => void markAllRead()}
        />
      ) : null}
      {loading ? (
        <MobileFeatureState
          kind="loading"
          title="Loading notifications"
          description="Loading account security notices for this session."
        />
      ) : error && !inbox ? (
        <MobileFeatureState
          kind="error"
          title="Notifications could not be loaded"
          description={error}
          onRetry={() => void load()}
        />
      ) : inbox?.items.length === 0 ? (
        <MobileFeatureState
          kind="empty"
          title="No notifications yet"
          description="Account updates and security notices will appear here."
        />
      ) : (
        inbox?.items.map((item) => (
          <MobileSurface key={item.id}>
            <Text className="text-base font-bold text-blindForest dark:text-ivory">
              {item.title}
            </Text>
            <Text className="text-xs uppercase tracking-wide text-basaltBlack dark:text-ivory">
              {`${item.category} · ${item.severity}`}
            </Text>
            <Text className="text-sm text-basaltBlack dark:text-ivory">{item.message}</Text>
            <Text className="text-xs text-basaltBlack dark:text-ivory">
              {`${new Date(item.created_at).toLocaleString()} · ${item.read_at ? "Read" : "Unread"}`}
            </Text>
            {!item.read_at ? (
              <MobileButton
                label="Mark as read"
                disabled={busyId !== null}
                loading={busyId === item.id}
                variant="secondary"
                onPress={() => void markOneRead(item.id)}
              />
            ) : null}
            <MobileButton
              label="Archive"
              disabled={busyId !== null}
              loading={busyId === item.id}
              variant="secondary"
              onPress={() => void archiveOne(item.id)}
            />
          </MobileSurface>
        ))
      )}
      {error && inbox ? <MobileNotice message={error} tone="error" /> : null}
    </View>
  );
}

function MobileWorkspaceSwitcher({
  onNavigate,
}: {
  onNavigate: (screen: MobileBusinessDestination) => void;
}) {
  const session = useMobileSession();
  const [choices, setChoices] = useState<WorkspaceChoicesResponse["items"] | null>(null);
  const [selected, setSelected] = useState<ContextChoice | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  async function load() {
    const ticket = ++generation.current;
    setError(null);
    try {
      const result = await session.readOwnWorkspaces();
      if (result && ticket === generation.current) setChoices(result.items);
    } catch (failure) {
      if (ticket === generation.current)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load your active workspaces.",
        );
    }
  }
  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [session.services]);

  const current =
    session.state.kind === "business" ? session.state.session : null;
  function isCurrent(choice: ContextChoice) {
    if (!current) return false;
    return (
      (choice.reference.kind === "membership" &&
        choice.reference.id === current.membership_id) ||
      (choice.reference.kind === "admin_assignment" &&
        choice.reference.id === current.assignment_id) ||
      (choice.reference.kind === "platform_grant" &&
        choice.reference.id === current.platform_grant_id)
    );
  }
  async function switchWorkspace() {
    if (!selected || isCurrent(selected) || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    try {
      const switched = await session.switchWorkspace(selected.reference, code);
      setCode("");
      if (switched) onNavigate("home");
    } catch (failure) {
      setCode("");
      setError(
        failure instanceof ApiError
          ? failure.message
          : "The workspace could not be changed. Sign in again if your session ended.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 16 }}>
      <MobileSectionTitle title="Your active workspaces" />
      <Text className="text-sm leading-5 text-basaltBlack dark:text-ivory">
        Choose one workspace for this sign-in. Your access stays limited to that
        workspace. Switching requires a fresh authenticator code and ends this
        device’s current session.
      </Text>
      {error ? (
        <MobileFeatureState
          kind="error"
          title="Workspace switch unavailable"
          description={error}
          onRetry={() => void load()}
        />
      ) : choices === null ? (
        <MobileFeatureState
          kind="loading"
          title="Loading workspaces"
          description="Checking your current access."
        />
      ) : choices.length === 0 ? (
        <MobileFeatureState
          kind="empty"
          title="No active workspaces"
          description="Ask an administrator to review your access."
        />
      ) : (
        choices.map((choice) => {
          const selectedChoice =
            selected?.reference.kind === choice.reference.kind &&
            selected.reference.id === choice.reference.id;
          const currentChoice = isCurrent(choice);
          const title =
            choice.organization_name ??
            (choice.role === "platform_admin" ? "Platform administration" : "Workspace");
          return (
            <MobileSurface key={`${choice.reference.kind}:${choice.reference.id}`}>
              <Text className="text-base font-bold text-blindForest dark:text-ivory">
                {title}
              </Text>
              <Text className="text-sm text-basaltBlack dark:text-ivory">
                {choice.role.replaceAll("_", " ")}
              </Text>
              {currentChoice ? (
                <MobileNotice message="Current workspace" tone="info" />
              ) : (
                <MobileButton
                  label={selectedChoice ? "Selected" : "Choose workspace"}
                  variant={selectedChoice ? "primary" : "secondary"}
                  disabled={busy}
                  onPress={() => {
                    setSelected(choice);
                    setError(null);
                  }}
                />
              )}
            </MobileSurface>
          );
        })
      )}
      {selected && !isCurrent(selected) ? (
        <>
          <MobileField
            label="Fresh authenticator code"
            value={code}
            onChangeText={(value) =>
              setCode(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            maxLength={6}
            autoComplete="off"
            editable={!busy}
          />
          <MobileButton
            label="Switch workspace"
            loading={busy}
            disabled={busy || !/^\d{6}$/.test(code)}
            onPress={() => void switchWorkspace()}
          />
        </>
      ) : null}
      <MobileButton
        label="Back to settings"
        variant="secondary"
        disabled={busy}
        onPress={() => onNavigate("settings")}
      />
    </View>
  );
}

function BusinessPage({
  screen,
  onNavigate,
}: {
  screen: Exclude<MobileBusinessScreenName, "home">;
  onNavigate: (screen: MobileBusinessDestination) => void;
}) {
  const session = useMobileSession();
  const theme = useMobileTheme();
  const [workspace, setWorkspace] = useState<WorkspaceView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showKyc, setShowKyc] = useState(false);
  const generation = useRef(0);
  const needsWorkspace = screen === "account";
  async function load() {
    const ticket = ++generation.current;
    setError(null);
    try {
      const result = await session.readWorkspace();
      if (result && ticket === generation.current) setWorkspace(result);
    } catch (failure) {
      if (ticket === generation.current)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load your account. Please retry.",
        );
    }
  }
  useEffect(() => {
    if (needsWorkspace) void load();
    return () => {
      generation.current++;
    };
  }, [needsWorkspace, session.services]);
  const titles = {
    finance: "Finance",
    community: "Community",
    grow: "Grow",
    settings: "Settings",
    notifications: "Notifications",
    account: "Personal account",
    "wallet-pin": "Wallet PIN",
    security: "Security and devices",
    "kyc-review": "KYC review",
    audit: "Audit trail",
    "invite-member": "Invitation management",
    "workspace-switcher": "Switch workspace",
  };
  const subtitles = {
    finance:
      session.audience === "client"
        ? "Manage your personal financial actions."
        : "Finance information stays within your active management scope.",
    community:
      session.audience === "client"
        ? "Stay connected to your community."
        : "View and manage organizations inside your assigned scope.",
    grow:
      session.audience === "client"
        ? "Set goals, contribute together, and manage group rotations."
        : "Review scoped goals, invitations, escrow and releases.",
    settings:
      session.audience === "client"
        ? "Manage your personal account and app preferences."
        : "Manage your staff workspace and personal account.",
    notifications:
      session.audience === "client"
        ? "Account security notices for this Client session."
        : "Account security notices for this Admin session.",
    account: "Your personal details and optional identity documents.",
    "wallet-pin": "Protect your individual transactions.",
    security: "Review your active sign-in sessions.",
    "kyc-review": "Inspect private documents and record an authorized review decision.",
    audit: "Review actions recorded across your assigned scope.",
    "invite-member": "Invite people into an organization you manage.",
    "workspace-switcher": "Choose an active workspace for this sign-in.",
  };
  return (
    <MobileDashboardLayout
      activeTab={
        screen === "notifications" ||
        screen === "account" ||
        screen === "wallet-pin" ||
        screen === "security" ||
        screen === "kyc-review" ||
        screen === "audit" ||
        screen === "invite-member" ||
        screen === "workspace-switcher"
          ? "settings"
          : screen
      }
      audience={session.audience}
      title={titles[screen]}
      subtitle={subtitles[screen]}
      onNavigate={onNavigate}
      headerAccessory={
        <MobileIconButton
          accessibilityLabel="Open notifications"
          icon="notifications-outline"
          variant="subtle"
          onPress={() => onNavigate("notifications")}
        />
      }
    >
      {screen === "notifications" ||
      screen === "account" ||
      screen === "wallet-pin" ||
      screen === "security" ||
      screen === "kyc-review" ||
      screen === "audit" ||
      screen === "workspace-switcher" ? (
        <View className="items-start">
          <MobileIconButton
            accessibilityLabel="Back to Settings"
            icon="arrow-back-outline"
            label="Back"
            onPress={() => onNavigate("settings")}
          />
        </View>
      ) : null}
      {screen === "finance" ? <FinanceContent /> : null}
      {screen === "settings" ? (
        <SettingsContent onNavigate={onNavigate} />
      ) : null}
      {screen === "grow" ? (
        <MobileGrowScreen />
      ) : null}
      {screen === "community" ? (
        <MobileCommunityScreen onNavigate={onNavigate} />
      ) : null}
      {screen === "notifications" ? <MobileNotificationInbox /> : null}
      {screen === "audit" ? (
        <MobileAuditTrail />
      ) : null}
      {screen === "invite-member" ? <MobileInvitationManagement /> : null}
      {screen === "wallet-pin" ? <MobileWalletPinSecurity /> : null}
      {screen === "security" ? <MobileSessionManagement /> : null}
      {screen === "kyc-review" ? <MobileKycReview /> : null}
      {screen === "workspace-switcher" ? (
        <MobileWorkspaceSwitcher onNavigate={onNavigate} />
      ) : null}
      {needsWorkspace ? (
        error ? (
          <MobileFeatureState
            kind="error"
            title="Unable to load your account"
            description={error}
            onRetry={() => {
              void load();
            }}
          />
        ) : !workspace ? (
          <MobileFeatureState
            kind="loading"
            title="Loading your account"
            description="Checking your current account and organization scope."
          />
        ) : (
          <>
            <MobileSectionTitle
              title={
                screen === "account"
                  ? "Profile"
                  : session.audience === "client"
                    ? "Your membership"
                    : "Current scope"
              }
            />
            <MobileSurface>
              {screen === "account" && workspace.profile ? (
                <Text
                  style={{
                    color: theme.colors.text,
                    fontFamily: typography.fonts.heading,
                    fontSize: 20,
                  }}
                >
                  {[
                    workspace.profile.first_name,
                    workspace.profile.middle_name,
                    workspace.profile.last_name,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </Text>
              ) : null}
              {screen === "account" && workspace.profile ? (
                <Text
                  style={{
                    color: theme.colors.muted,
                    fontFamily: typography.fonts.body,
                  }}
                >
                  {workspace.profile.phone}
                </Text>
              ) : null}
              <Text
                style={{
                  color: theme.colors.text,
                  fontFamily: typography.fonts.body,
                }}
              >
                {workspace.session.organization_name ??
                  "Platform administration"}
              </Text>
              <Text
                style={{
                  color: theme.colors.muted,
                  fontFamily: typography.fonts.body,
                }}
              >
                {workspace.session.role.replaceAll("_", " ")}
              </Text>
            </MobileSurface>
            {screen === "account" ? (
              <>
                <MobileSectionTitle title="Identity documents" />
                <MobileSurface>
                  <Text
                    style={{
                      color: theme.colors.text,
                      fontFamily: typography.fonts.body,
                    }}
                  >
                    Status: {workspace.kyc.status.replaceAll("_", " ")}{" "}
                    (optional)
                  </Text>
                  <MobileButton
                    label={
                      showKyc
                        ? "Hide identity documents"
                        : "Manage identity documents"
                    }
                    variant="secondary"
                    onPress={() => setShowKyc(!showKyc)}
                  />
                </MobileSurface>
                {showKyc ? <MobileKycSetup /> : null}
                <MobileFeatureState
                  kind="unavailable"
                  title="Account and privacy tools"
                  description="Additional account editing and deletion tools are not available in this app yet."
                />
              </>
            ) : (
              <>
                <MobileSectionTitle title="Organizations" />
                <MobileSurface>
                  {workspace.organizations.length ? (
                    workspace.organizations.map((organization) => (
                      <Text
                        key={organization.id}
                        style={{
                          color: theme.colors.text,
                          fontFamily: typography.fonts.body,
                          lineHeight: 22,
                        }}
                      >
                        {organization.name} · {organization.kind}
                      </Text>
                    ))
                  ) : (
                    <Text
                      style={{
                        color: theme.colors.muted,
                        fontFamily: typography.fonts.body,
                      }}
                    >
                      No organizations are available in this workspace.
                    </Text>
                  )}
                </MobileSurface>
              </>
            )}
          </>
        )
      ) : null}
    </MobileDashboardLayout>
  );
}
