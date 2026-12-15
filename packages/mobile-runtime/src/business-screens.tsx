import { ApiError } from "@undugu/api";
import type {
  AuditListResponse,
  ContextChoice,
  DepositView,
  KycDocumentView,
  KycPendingResponse,
  KycReviewView,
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
  FinanceRecipientLookupItem,
  FinancePolicyHistoryResponse,
  IdentityLinkPendingResponse,
  IdentityLinkedAccountsResponse,
  OwnSessionResponse,
  ProfileAvatarView,
  ProfileView,
  ProfileWriteRequest,
  WorkspaceChoicesResponse,
  WorkspaceView,
} from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import type { ReactNode, SetStateAction } from "react";
import { AppState, Image, Linking, Pressable, ScrollView, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button, IconButton } from "@uvse/nativekit/components/buttons";
import { ListItem } from "@uvse/nativekit/components/data-display";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { Card, Divider, NKText, Surface } from "@uvse/nativekit/components/layouts";
import {
  AvatarGroup,
  PeopleDirectory,
  PersonCard,
  type PersonDisplay,
} from "@uvse/nativekit/components/people";
import { GradientBackground } from "@uvse/nativekit-charts";
import { PatternBackdrop } from "@uvse/nativekit-patterns";
import { Tabs } from "@uvse/nativekit/components/navigation";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { AnimatedProgressBar, SlideIn } from "@uvse/nativekit/components/motion";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useMobileAppearance, useOptionalMobileAppearance } from "./appearance";
import { PresentationBanner } from "./presentation-banner";
import { AdditionalAdminAssignment } from "./additional-admin-assignment";
import { ClientWalletHero, type ClientWalletAction } from "./client-wallet-hero";
import { ClientActivityControls, ClientActivityRow, ClientLedgerGroups, ClientWalletSummary, type ClientActivityFilter } from "./client-finance-layout";
import { MobileBusinessShell, type MobileTab } from "./business-shell";
import {
  MobileBusinessHome,
  MobileWalletPinSecurity,
  type MobileBusinessDestination,
  type MobileBusinessNavigation,
  type MobileFinanceAction,
  type MobileBusinessScreenName,
} from "./business-home";
import { MobileKycSetup } from "./kyc-setup";
import { MobileInvitationManagement } from "./invitation-management";
import { ProviderCaseManagement } from "./provider-case-management";
import { ReleaseAdminCases } from "./release-admin-cases";
import { ReleaseAdminCapital } from "./release-admin-capital";
import { ReleaseWelfare } from "./release-welfare";
import { ReleaseClientCases } from "./release-client-cases";
import { AdminEmergencyReviews, ClientEmergencyReview } from "./emergency-review";
import { AdminOrganizationSavings, ClientOrganizationSavings } from "./release-organization-savings";
import { ProviderStatementManagement } from "./provider-statement-management";
import { DebitLimitPolicyManagement } from "./debit-limit-policy-management";
import { CboSubscriptionSchedule } from "./cbo-subscription-schedule";
import { CboSubscriptionApprovals } from "./cbo-subscription-funding";
import { BranchEligibilityPolicyManagement } from "./branch-eligibility-policy-management";
import { ActivationFeeManagement } from "./activation-fee-management";
import { GroupPenaltyManagement } from "./group-penalty-management";
import { FixedDeposits } from "./fixed-deposits";
import { PersonalSavings } from "./personal-savings";
import { ShareCapital } from "./share-capital";
import { ClientCapitalSettlement } from "./capital-settlement";
import { CboSubscriptionPolicyManagement } from "./cbo-subscription-policy-management";
import { MobileCommunityScreen } from "./community-screen";
import { MobileGrowScreen } from "./grow-screen";
import { GrowMatchingSponsor } from "./grow-matching-sponsor";
import { useMobileSession } from "./session";
import { createMobileIdempotencyKey } from "./idempotency";
import { createDepositRetryState } from "./finance-deposit-retry";
import { pickPrivateDocument, PrivateDocumentError } from "./private-document";
import { OnboardingCheckbox } from "./onboarding-chrome";
import { MgrMemberNotice, mgrMemberNoticeKind } from "./mgr-member-notice";
import { MgrDisciplineQueue } from "./mgr-governance";
import { MgrCboGuaranteeWork } from "./mgr-cbo-guarantee-work";
import { MobileSupportScreen } from "./support-screen";

const EMPTY_FINANCE_REQUESTS: FinanceRequestView[] = [];
const DEBIT_LIMIT_MESSAGES = new Map<string, string>([
  ["finance_debit_transaction_limit_exceeded", "This debit exceeds the wallet’s per-transaction limit. Enter a smaller amount."],
  ["finance_debit_daily_limit_exceeded", "This debit exceeds the wallet’s remaining daily limit. Enter a smaller amount or try on the next business day."],
  ["finance_debit_monthly_limit_exceeded", "This debit exceeds the wallet’s remaining monthly limit. Enter a smaller amount or try next month."],
  ["finance_debit_limit_policy_unavailable", "Wallet debit limits are unavailable. Contact Finance support before trying again."],
]);
type FinanceMutationKind =
  | "client_transfer"
  | "client_withdrawal"
  | "branch_transfer";

type PrivateKycPdfRenderer = (data: ArrayBuffer, pageIndex: number) => Promise<string>;

export function MobileBusinessScreen({
  audience,
  screen,
  initialFinanceAction,
  initialGrowCategory,
  onNavigate,
  renderKycPdfPage,
}: {
  audience: "client" | "admin";
  screen: MobileBusinessScreenName;
  initialFinanceAction?: MobileFinanceAction;
  initialGrowCategory?: "goals" | "contributions";
  onNavigate: MobileBusinessNavigation;
  renderKycPdfPage?: PrivateKycPdfRenderer;
}) {
  const session = useMobileSession();
  if (
    session.audience !== audience ||
    session.state.kind !== "business" ||
    session.state.audience !== audience ||
    session.state.session?.audience !== audience
  )
    return (
      <StateCard
        state="loading"
        title="Checking authorized session"
        message="Confirming the active app audience and session."
      />
    );
  if (screen === "home") return <MobileBusinessHome onNavigate={onNavigate} />;
  return (
    <BusinessPage
      key={`${audience}:${session.state.session.session_id}:${screen}`}
      screen={screen}
      initialFinanceAction={initialFinanceAction}
      initialGrowCategory={initialGrowCategory}
      onNavigate={onNavigate}
      renderKycPdfPage={renderKycPdfPage}
    />
  );
}

function AppearancePreferences() {
  const appearance = useMobileAppearance();
  return (
    <View style={{ gap: 8 }}>
      <Tabs
        items={[
          { key: "system", label: "System" },
          { key: "light", label: "Light" },
          { key: "dark", label: "Dark" },
        ]}
        value={appearance.mode}
        variant="segmented"
        onChange={(value) => {
          if (value === "system" || value === "light" || value === "dark")
            void appearance.setMode(value);
        }}
      />
      {appearance.error ? (
        <InlineAlert tone="danger" message={appearance.error} />
      ) : null}
    </View>
  );
}

function BusinessSectionTitle({ title }: { title: string }) {
  return (
    <NKText accessibilityRole="header" variant="heading">
      {title}
    </NKText>
  );
}

function FinanceActionStepper({
  label,
  step,
  total,
  stages,
}: {
  label: string;
  step: number;
  total: number;
  stages?: readonly string[];
}) {
  const theme = useNativeKitTheme();
  return (
    <View style={{ gap: 8 }}>
      <NKText variant="caption" tone="muted">
        {`Step ${step} of ${total} · ${label}`}
      </NKText>
      {stages ? (
        <View
          accessible accessibilityRole="progressbar"
          accessibilityLabel={label}
          accessibilityValue={{ min: 1, max: total, now: step }}
          style={{ flexDirection: "row", gap: 4, padding: 4, borderRadius: 14, backgroundColor: theme.colors.inset }}
        >
          {stages.map((stage, index) => (
            <View key={stage} style={{ flex: 1, minWidth: 0, paddingVertical: 8, paddingHorizontal: 2, borderRadius: 10, backgroundColor: index + 1 === step ? theme.colors.primary : "transparent" }}>
              <NKText variant="caption" numberOfLines={1} adjustsFontSizeToFit style={{ textAlign: "center", fontSize: 10, color: index + 1 === step ? theme.colors.onPrimary : theme.colors.muted }}>{stage}</NKText>
            </View>
          ))}
        </View>
      ) : (
        <AnimatedProgressBar value={step} max={total} accessibilityLabel={`${label}, step ${step} of ${total}`} />
      )}
    </View>
  );
}

function AdminFinanceApprovalSummary({
  request,
  sourceName,
}: {
  request: FinanceRequestView;
  sourceName: string;
}) {
  const requestType = request.operation === "withdrawal" ? "Withdrawal" : "Internal transfer";
  const detail = (label: string, value: string) => (
    <View key={label} style={{ gap: 2 }}>
      <NKText variant="caption" tone="muted">{label}</NKText>
      <NKText>{value}</NKText>
    </View>
  );
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 3 }}>
        <NKText variant="caption" tone="muted">{requestType}</NKText>
        <NKText accessibilityRole="header" variant="title" numberOfLines={2} adjustsFontSizeToFit>
          {formatMinorKes(request.amount_minor)}
        </NKText>
        <NKText variant="label">{request.state.replaceAll("_", " ")}</NKText>
      </View>
      <View style={{ gap: 8 }}>
        {detail("Source wallet", sourceName)}
        {request.destination_account_number
          ? detail("Destination account", request.destination_account_number)
          : null}
        {request.allocations?.map((allocation, index) => (
          <View key={`${allocation.destination_wallet_id}:${index}`} style={{ gap: 2 }}>
            <NKText variant="caption" tone="muted">{`Destination ${index + 1}`}</NKText>
            <NKText>{`${allocation.account_number} · ${formatMinorKes(allocation.amount_minor)}`}</NKText>
          </View>
        ))}
        {detail("Service fee", formatMinorKes(request.platform_fee_minor))}
        {detail("Total source debit", formatMinorKes(request.total_debit_minor))}
        {detail("Approval progress", `${request.completed_approvals} of ${request.required_approvals}`)}
        {detail("Expires", new Date(request.expires_at).toLocaleString())}
        {detail("Request reference", request.request_id)}
      </View>
      {request.justification ? (
        <View style={{ gap: 3 }}>
          <NKText variant="caption" tone="muted">Reason provided</NKText>
          <NKText>{request.justification}</NKText>
        </View>
      ) : null}
    </View>
  );
}

function SettingsNavigationItem({
  description,
  disabled = false,
  icon,
  label,
  onPress,
}: {
  description: string;
  disabled?: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress?: () => void;
}) {
  const theme = useNativeKitTheme();
  return (
    <ListItem
      title={label}
      subtitle={description}
      leading={
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.colors.inset,
          }}
        >
          <Ionicons color={theme.colors.primary} name={icon} size={20} />
        </View>
      }
      trailing={
        disabled ? undefined : (
          <Ionicons color={theme.colors.muted} name="chevron-forward" size={18} />
        )
      }
      onPress={onPress}
      disabled={disabled}
    />
  );
}

function FinanceActionCard({
  description,
  disabled,
  icon,
  label,
  onPress,
}: {
  description: string;
  disabled: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress?: () => void;
}) {
  const theme = useNativeKitTheme();
  return (
    <Card
      accessibilityLabel={`${label}. ${description}`}
      variant="interactive"
      disabled={disabled}
      onPress={() => onPress?.()}
      style={{ flex: 1, minHeight: 120 }}
    >
      <View style={{ flex: 1, gap: 8 }}>
        <Ionicons color={theme.colors.primary} name={icon} size={20} />
        <NKText variant="label">{label}</NKText>
        <NKText variant="caption" tone="muted">
          {description}
        </NKText>
      </View>
    </Card>
  );
}

type SettingsLink = {
  label: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  onPress?: () => void;
};

function SettingsRowsGroup({
  title,
  items,
}: {
  title: string;
  items: SettingsLink[];
}) {
  return (
    <View style={{ gap: 6 }}>
      <BusinessSectionTitle title={title} />
      <Surface padding={0} style={{ gap: 0, overflow: "hidden" }}>
        {items.map((item, index) => (
          <View key={item.label}>
            <SettingsNavigationItem {...item} />
            {index < items.length - 1 ? (
              <Divider style={{ marginHorizontal: 14 }} />
            ) : null}
          </View>
        ))}
      </Surface>
    </View>
  );
}

function SettingsContent({
  onNavigate,
  workspace,
}: {
  onNavigate: (screen: MobileBusinessDestination) => void;
  workspace: WorkspaceView | null;
}) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
  const { audience, state } = session;
  const [acceptAssignmentOpen, setAcceptAssignmentOpen] = useState(false);
  const [assignmentAccepted, setAssignmentAccepted] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const profile = workspace?.profile;
  const profileName = profile
    ? [profile.first_name, profile.middle_name, profile.last_name]
        .filter((part): part is string => Boolean(part?.trim()))
        .join(" ")
    : "Complete your profile";
  const profileInitials = profile
    ? `${profile.first_name.trim().charAt(0)}${profile.last_name.trim().charAt(0)}`
    : "UV";
  const role = state.kind === "business" ? state.session?.role : undefined;
  const roleLabel = role
    ? role
        .split("_")
        .map((part) => (part === "admin" ? "administrator" : part))
        .join(" ")
    : audience === "client"
      ? "Member"
      : "Staff member";
  const organizationName =
    state.kind === "business"
      ? state.session?.organization_name ?? "Choose a workspace"
      : "Choose a workspace";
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
  const canUseSupport =
    audience === "client" ||
    (state.kind === "business" &&
      state.session?.role === "platform_admin" &&
      Boolean(state.session.platform_grant_id) &&
      state.session.capabilities.includes("support.case.read"));
  return (
    <>
      <PresentationBanner />
      <Card
        variant="outlined"
        accessibilityLabel={`Open profile for ${profileName}`}
        accessibilityHint="View your personal information and profile photo"
        onPress={() => onNavigate("account")}
        style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
      >
        <View
          style={{
            width: 54,
            height: 54,
            borderRadius: 16,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.colors.accent,
          }}
        >
          <NKText variant="label" style={{ color: theme.colors.onAccent }}>
            {profileInitials}
          </NKText>
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <NKText variant="label">{profileName}</NKText>
          {profile?.username ? (
            <NKText variant="caption" tone="muted">@{profile.username}</NKText>
          ) : null}
          <NKText variant="caption" tone="muted">
            {`${roleLabel} · ${organizationName}`}
          </NKText>
          <NKText variant="caption" style={{ color: theme.colors.primary }}>
            Edit profile →
          </NKText>
        </View>
      </Card>

      <SettingsRowsGroup
        title="Workspace"
        items={[
          {
            label: "Switch workspace",
            description: organizationName,
            icon: "swap-horizontal-outline",
            onPress: () => onNavigate("workspace-switcher"),
          },
          {
            label: "Community details",
            description: "Membership, people and roles",
            icon: "business-outline",
            onPress: () => onNavigate("community"),
          },
          ...(audience === "admin" ? [{
            label: "Accept a workspace invitation",
            description: "Add an authorized workspace to your existing Admin account",
            icon: "person-add-outline" as const,
            onPress: () => {
              setAssignmentAccepted(false);
              setAcceptAssignmentOpen(true);
            },
          }] : []),
        ]}
      />
      {acceptAssignmentOpen && audience === "admin" ? (
        <AdditionalAdminAssignment
          onClose={() => setAcceptAssignmentOpen(false)}
          onAccepted={() => {
            setAcceptAssignmentOpen(false);
            setAssignmentAccepted(true);
          }}
        />
      ) : null}
      {assignmentAccepted ? <InlineAlert tone="success" message="Assignment accepted. Switch workspace to use it." /> : null}
      <SettingsRowsGroup
        title="Account & security"
        items={[
          {
            label: "Personal information",
            description: "Name, contact and identity documents",
            icon: "person-outline",
            onPress: () => onNavigate("account"),
          },
          {
            label: "Security & devices",
            description: "MFA, Wallet PIN and signed-in devices",
            icon: "shield-checkmark-outline",
            onPress: () => onNavigate("security"),
          },
        ]}
      />
      <View style={{ gap: 6 }}>
        <BusinessSectionTitle title="Appearance" />
        <Surface style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: theme.colors.inset,
              }}
            >
              <Ionicons
                color={theme.colors.primary}
                name="sunny-outline"
                size={18}
              />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <NKText variant="label">Theme preference</NKText>
              <NKText variant="caption" tone="muted">
                Choose a comfortable view
              </NKText>
            </View>
          </View>
          <AppearancePreferences />
        </Surface>
      </View>

      {audience === "client" ? (
        <SettingsRowsGroup title="Financial security & membership" items={[
          { label: "Wallet & transactions", description: "Personal deposits, transfers and withdrawals", icon: "wallet-outline", onPress: () => onNavigate("finance") },
          { label: "Payment security", description: "Wallet PIN and authenticator safeguards", icon: "shield-checkmark-outline", onPress: () => onNavigate("wallet-pin") },
        ]} />
      ) : null}

      <SettingsRowsGroup
        title="Support & notifications"
        items={[
          {
            label: "Notifications",
            description: "Activity and security alerts",
            icon: "notifications-outline",
            onPress: () => onNavigate("notifications"),
          },
          ...(canUseSupport ? [{
            label: "Help & support",
            description:
              audience === "client"
                ? "Open and follow your support cases"
                : "Review the scoped support queue",
            icon: "help-circle-outline",
            onPress: () => onNavigate("support"),
          } as const] : []),
        ]}
      />

      {audience === "admin" && (canReviewKyc || canCreateInvitations || canReadAudit) ? (
        <SettingsRowsGroup
          title="Administration"
          items={[
            ...(canReviewKyc
              ? [{
                  label: "KYC review",
                  description: "Review submitted identity documents",
                  icon: "document-text-outline" as const,
                  onPress: () => onNavigate("kyc-review"),
                }]
              : []),
            ...(canCreateInvitations
              ? [{
                  label: "Invitation management",
                  description: "Invite people into an assigned organization",
                  icon: "person-add-outline" as const,
                  onPress: () => onNavigate("invite-member"),
                }]
              : []),
            ...(canReadAudit
              ? [{
                  label: "Audit trail",
                  description: "Review access and security events",
                  icon: "list-outline" as const,
                  onPress: () => onNavigate("audit"),
                }]
              : []),
          ]}
        />
      ) : null}

      <IdentityLinksSettings />
      <View style={{ gap: 8 }}>
        <BusinessSectionTitle title="Current session" />
        <Surface style={{ gap: 12 }}>
          <NKText variant="body">
            Sign out of this {audience === "client" ? "Client" : "Admin"} app on this device. Other active sessions stay signed in.
          </NKText>
          {signOutError ? <InlineAlert message={signOutError} tone="danger" /> : null}
          <Button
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
          >
            Sign out
          </Button>
        </Surface>
      </View>
    </>
  );
}

type IdentityLinkAction =
  | { kind: "link" }
  | { kind: "unlink"; identityId: string; targetAudience: "client" | "admin" }
  | { kind: "accept" | "decline"; item: IdentityLinkPendingResponse["items"][number] };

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
  const [activeAction, setActiveAction] = useState<IdentityLinkAction | null>(null);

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
      setError(failure instanceof ApiError ? failure.message : "Identity link requests could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [audience, session.services]);

  function openAction(action: IdentityLinkAction) {
    setError(null);
    setNotice(null);
    setTotpCode("");
    setActiveAction(action);
  }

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
      setActiveAction(null);
      await refresh();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The identity request could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  function submitActiveAction() {
    if (!activeAction) return;
    if (activeAction.kind === "link") {
      void withTotp(
        () => session.services.identityLinks.requestLink(audience, {
          target_email: targetEmail.trim(), target_audience: targetAudience,
        }),
        "If that verified account is eligible, it will receive a link request.",
      );
    } else if (activeAction.kind === "unlink") {
      void withTotp(
        () => session.services.identityLinks.requestUnlink(audience, {
          target_identity_id: activeAction.identityId,
          target_audience: activeAction.targetAudience,
        }),
        "Unlink request sent for the other account to confirm.",
      );
    } else if (activeAction.kind === "accept") {
      void withTotp(
        () => activeAction.item.kind === "unlink"
          ? session.services.identityLinks.acceptUnlink(audience, activeAction.item.request_id)
          : session.services.identityLinks.accept(audience, activeAction.item.request_id),
        "Identity request confirmed.",
      );
    } else {
      void withTotp(
        () => session.services.identityLinks.decline(audience, activeAction.item.request_id),
        "Identity request declined.",
      );
    }
  }

  const title = activeAction?.kind === "link"
    ? "Request account link"
    : activeAction?.kind === "unlink"
      ? "Request account unlink"
      : activeAction?.kind === "accept"
        ? "Confirm account request"
        : "Decline account request";

  return (
    <>
      <BusinessSectionTitle title="Linked UVSE accounts" />
      <NKText variant="body">
        Link a separate Client or Admin account only after verified photo ID review. The accounts keep separate roles and sign-in access.
      </NKText>
      {notice ? <InlineAlert message={notice} tone="success" /> : null}
      {error && !activeAction ? <InlineAlert message={error} tone="danger" /> : null}
      {linked.length ? linked.map((account) => (
        <Surface key={account.identity_id} style={{ gap: 12 }}>
          <NKText variant="label">Linked {account.audience === "client" ? "Client" : "Admin"} account</NKText>
          <NKText variant="caption">Account reference: {account.identity_id}</NKText>
          <Button variant="secondary" disabled={loading} onPress={() => openAction({
            kind: "unlink", identityId: account.identity_id, targetAudience: account.audience,
          })}>Request unlink</Button>
        </Surface>
      )) : <NKText variant="caption">No other UVSE account is linked to this verified person.</NKText>}
      <Button variant="secondary" disabled={loading} onPress={() => openAction({ kind: "link" })}>
        Request account link
      </Button>
      {loading ? <StateCard state="loading" title="Loading identity link requests" /> : null}
      {pending.map((item) => (
        <Surface key={item.request_id} style={{ gap: 12 }}>
          <NKText variant="label">{item.kind === "link" ? "Account link request" : "Account unlink request"}</NKText>
          <NKText variant="caption">Expires {new Date(item.expires_at).toLocaleString()}</NKText>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button disabled={loading} onPress={() => openAction({ kind: "accept", item })}>Accept</Button>
            <Button variant="secondary" disabled={loading} onPress={() => openAction({ kind: "decline", item })}>Decline</Button>
          </View>
        </Surface>
      ))}
      <BottomSheet
        visible={activeAction !== null}
        title={title}
        onClose={() => setActiveAction(null)}
        size="large"
        footer={(
          <Button
            fullWidth
            disabled={loading || !/^[0-9]{6}$/.test(totpCode) || (activeAction?.kind === "link" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail.trim()))}
            loading={loading}
            onPress={submitActiveAction}
          >Confirm with authenticator</Button>
        )}
      >
        <View style={{ gap: 12 }}>
          {error ? <InlineAlert message={error} tone="danger" /> : null}
          {activeAction?.kind === "link" ? (
            <TextField
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              label={`Other account email (${targetAudience})`}
              maxLength={320}
              onChangeText={setTargetEmail}
              value={targetEmail}
            />
          ) : null}
          <TOTPInput
            label="Authenticator code to confirm"
            value={totpCode}
            onChange={(value) => setTotpCode(value.replace(/[^0-9]/g, "").slice(0, 6))}
            length={6}
            disabled={loading}
          />
        </View>
      </BottomSheet>
    </>
  );
}

function FinanceContent({
  initialAction,
  onNavigate,
  renderEvidencePdfPage,
}: {
  initialAction?: MobileFinanceAction;
  onNavigate: MobileBusinessNavigation;
  renderEvidencePdfPage?: PrivateKycPdfRenderer;
}) {
  const { audience, state } = useMobileSession();
  const session = useMobileSession();
  const theme = useNativeKitTheme();
  const [overviewSnapshot, setOverviewSnapshot] = useState<{
    scopeKey: string;
    value: FinanceOverviewResponse;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [financeActivityLoadingMore, setFinanceActivityLoadingMore] = useState(false);
  const [financeActivityError, setFinanceActivityError] = useState<string | null>(null);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const appearance = useOptionalMobileAppearance();
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [direction, setDirection] = useState<"debit" | "credit" | undefined>();
  const [requestsOnly, setRequestsOnly] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [transferDestinationsSnapshot, setTransferDestinationsSnapshot] = useState<{
    scopeKey: string;
    value: FinanceTransferDestinations;
  } | null>(null);
  const [financeRecipientsSnapshot, setFinanceRecipientsSnapshot] = useState<{
    scopeKey: string;
    value: FinanceRecipientPage["items"];
  } | null>(null);
  const [recipientLookupInput, setRecipientLookupInput] = useState("");
  const [recipientLookupSnapshot, setRecipientLookupSnapshot] = useState<{
    scopeKey: string;
    value: FinanceRecipientLookupItem[];
  } | null>(null);
  const [recipientLookupBusy, setRecipientLookupBusy] = useState(false);
  const [financeRequestsSnapshot, setFinanceRequestsSnapshot] = useState<{
    scopeKey: string;
    value: FinanceRequestView[];
  } | null>(null);
  const [reversalEligibility, setReversalEligibility] = useState<
    Record<string, ReversalEligibilityView>
  >({});
  const [clientStatusQueries, setClientStatusQueries] = useState<
    Record<string, FinanceStatusQueryView>
  >({});
  const [reversalPromptId, setReversalPromptId] = useState<string | null>(null);
  const [reversalIdempotencyKeys, setReversalIdempotencyKeys] = useState<Record<string, string>>({});
  const [requestDetailId, setRequestDetailId] = useState<string | null>(null);
  const [financeReconciliationsSnapshot, setFinanceReconciliationsSnapshot] = useState<{
    scopeKey: string;
    value: FinanceReconciliationItem[];
  } | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [withdrawalOpen, setWithdrawalOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositReview, setDepositReview] = useState(false);
  const [branchTransferOpen, setBranchTransferOpen] = useState(false);
  const [branchTransferStep, setBranchTransferStep] = useState(1);
  const [branchTransferWalletTab, setBranchTransferWalletTab] = useState<"organization" | "member">("organization");
  const [branchTransferPeopleQuery, setBranchTransferPeopleQuery] = useState("");
  const [depositAmount, setDepositAmount] = useState("");
  const [depositPhone, setDepositPhone] = useState("");
  const [depositPhoneConfirmation, setDepositPhoneConfirmation] = useState("");
  const [depositIntent, setDepositIntent] = useState<DepositView | null>(null);
  const [depositRetry] = useState(() => createDepositRetryState(createMobileIdempotencyKey));
  const [depositNeedsRetry, setDepositNeedsRetry] = useState(false);
  const [depositStatusCheck, setDepositStatusCheck] = useState(0);
  const [depositStatusPaused, setDepositStatusPaused] = useState(false);
  const [approvalInboxOpen, setApprovalInboxOpen] = useState(false);
  const [approvalInboxError, setApprovalInboxError] = useState<{
    scopeKey: string;
    message: string;
  } | null>(null);
  const [approvalInboxReturn, setApprovalInboxReturn] = useState(false);
  const [approvalDialogRequestId, setApprovalDialogRequestId] = useState<string | null>(null);
  const [approvalStep, setApprovalStep] = useState(1);
  const [approvalDecision, setApprovalDecision] = useState<boolean | null>(null);
  const [reconciliationDialogRequestId, setReconciliationDialogRequestId] = useState<string | null>(null);
  const [reconciliationStep, setReconciliationStep] = useState(1);
  const [clientStatusDialogRequestId, setClientStatusDialogRequestId] = useState<string | null>(null);
  const [clientStatusStep, setClientStatusStep] = useState(1);
  const [transferSourceWalletId, setTransferSourceWalletId] = useState("");
  const [transferSourceWalletTab, setTransferSourceWalletTab] = useState<"member" | "organization">("member");
  const [transferDestinationWalletTab, setTransferDestinationWalletTab] = useState<"member" | "organization">("member");
  const [recipientDirectoryQuery, setRecipientDirectoryQuery] = useState("");
  const [transferDestinationWalletId, setTransferDestinationWalletId] = useState("");
  const [transferDestinationMemberId, setTransferDestinationMemberId] = useState("");
  const [transferSplitMode, setTransferSplitMode] = useState(false);
  const [transferAllocationMode, setTransferAllocationMode] = useState<"amount" | "percentage">("amount");
  const [transferAllocationValues, setTransferAllocationValues] = useState<Record<string, string>>({});
  const [transferSplitDestinations, setTransferSplitDestinations] = useState<Array<{ id: string; kind: "wallet" | "member"; label: string }>>([]);
  const [transferAmount, setTransferAmount] = useState("");
  const [transferPin, setTransferPin] = useState("");
  const [transferTotp, setTransferTotp] = useState("");
  const [transferJustification, setTransferJustification] = useState("");
  const [transferQuote, setTransferQuote] = useState<FinanceQuoteResponse | null>(null);
  const [branchTransferDestinationsSnapshot, setBranchTransferDestinationsSnapshot] = useState<{
    scopeKey: string;
    value: BranchTransferDestinations;
  } | null>(null);
  const [branchTransferDestinationSnapshot, setBranchTransferDestinationSnapshot] = useState<{
    scopeKey: string;
    value: { kind: "wallet" | "member"; id: string; name: string; accountNumber?: string };
  } | null>(null);
  const [branchTransferAmount, setBranchTransferAmount] = useState("");
  const [branchTransferJustification, setBranchTransferJustification] = useState("");
  const [withdrawalStep, setWithdrawalStep] = useState(1);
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
  const [financeRetryLocked, setFinanceRetryLocked] = useState(false);
  const financeMutationRef = useRef<{ kind: FinanceMutationKind; key: string } | null>(null);
  const [transferStep, setTransferStep] = useState(1);
  const [financeTab, setFinanceTab] = useState<"activity" | "savings" | "insights">("activity");
  const [decisionReason, setDecisionReason] = useState("");
  const [decisionTotp, setDecisionTotp] = useState("");
  const [reconciliationTotp, setReconciliationTotp] = useState("");
  const [clientStatusQueryTotp, setClientStatusQueryTotp] = useState("");
  useEffect(() => {
    if (audience !== "client") return;
    const debounce = setTimeout(() => setAppliedSearch(search.trim()), 250);
    return () => clearTimeout(debounce);
  }, [audience, search]);
  const clientActivityFilter: ClientActivityFilter = requestsOnly ? "requests" : direction ?? "all";
  const chooseClientActivityFilter = (value: ClientActivityFilter) => {
    setRequestsOnly(value === "requests");
    setDirection(value === "debit" || value === "credit" ? value : undefined);
  };
  const financeReader = useRef(session.readFinance);
  const financeActivityGeneration = useRef(0);
  const financeActivityLoadingMoreRef = useRef(false);
  const communityReader = useRef(session.readCommunity);

  function financeMutationKey(kind: FinanceMutationKind): string {
    if (financeMutationRef.current?.kind === kind)
      return financeMutationRef.current.key;
    const key = createMobileIdempotencyKey();
    financeMutationRef.current = { kind, key };
    setFinanceRetryLocked(false);
    return key;
  }

  function clearFinanceMutation(kind: FinanceMutationKind): void {
    if (financeMutationRef.current?.kind !== kind) return;
    financeMutationRef.current = null;
    setFinanceRetryLocked(false);
  }

  function failFinanceMutation(
    kind: FinanceMutationKind,
    failure: unknown,
    actionName: string,
  ): boolean {
    if (financeMutationRef.current?.kind !== kind) return false;
    const debitLimitMessage = failure instanceof ApiError ? DEBIT_LIMIT_MESSAGES.get(failure.code) : undefined;
    const definiteError = failure instanceof ApiError && (
      debitLimitMessage ||
      (failure.status >= 400 && failure.status < 500 && failure.status !== 408)
    );
    if (definiteError) {
      clearFinanceMutation(kind);
      setFinanceActionError(debitLimitMessage ?? failure.message);
      return false;
    }
    setFinanceRetryLocked(true);
    setFinanceActionError(
      `We couldn't confirm whether the ${actionName} was accepted. Retry this exact request to avoid a duplicate.`,
    );
    return true;
  }
  function closeBranchTransfer() {
    if (financeActionBusy || financeRetryLocked) return;
    recipientLookupGeneration.current += 1;
    setBranchTransferOpen(false);
    setBranchTransferStep(1);
    setBranchTransferWalletTab("organization");
    setBranchTransferPeopleQuery("");
    setBranchTransferDestination(null);
    setRecipientLookupInput("");
    setRecipientLookupItems([]);
    setRecipientLookupBusy(false);
    setBranchTransferAmount("");
    setBranchTransferJustification("");
  }
  function closeTransfer() {
    if (financeActionBusy || financeRetryLocked) return;
    recipientLookupGeneration.current += 1;
    setTransferOpen(false);
    setTransferStep(1);
    setTransferSourceWalletId("");
    setTransferDestinationWalletId("");
    setTransferDestinationMemberId("");
    setRecipientLookupInput("");
    setRecipientLookupItems([]);
    setRecipientLookupBusy(false);
    setTransferSplitMode(false);
    setTransferAllocationMode("amount");
    setTransferAllocationValues({});
    setTransferSplitDestinations([]);
    setTransferAmount("");
    setTransferJustification("");
    setTransferQuote(null);
    setTransferPin("");
    setTransferTotp("");
  }
  function closeWithdrawal() {
    if (financeActionBusy || financeRetryLocked) return;
    setWithdrawalOpen(false);
    setWithdrawalStep(1);
    setWithdrawalQuote(null);
    setWithdrawalPhone("");
    setWithdrawalPhoneConfirmation("");
    setWithdrawalSourceWalletId("");
    setWithdrawalAmount("");
    setWithdrawalPin("");
    setWithdrawalTotp("");
  }
  function closeDeposit() {
    if (financeActionBusy) return;
    setDepositOpen(false);
  }
  function closeApprovalDialog() {
    if (financeActionBusy) return;
    setApprovalDialogRequestId(null);
    setApprovalStep(1);
    setApprovalDecision(null);
    setDecisionReason("");
    setDecisionTotp("");
    setFinanceActionError(null);
    if (approvalInboxReturn) setApprovalInboxOpen(true);
    setApprovalInboxReturn(false);
  }
  function closeReconciliationDialog() {
    if (financeActionBusy) return;
    setReconciliationDialogRequestId(null);
    setReconciliationStep(1);
    setReconciliationTotp("");
    setFinanceActionError(null);
    if (approvalInboxReturn) setApprovalInboxOpen(true);
    setApprovalInboxReturn(false);
  }
  function closeClientStatusDialog() {
    if (financeActionBusy) return;
    setClientStatusDialogRequestId(null);
    setClientStatusStep(1);
    setClientStatusQueryTotp("");
    setFinanceActionError(null);
  }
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
  const businessSession = state.kind === "business" ? state.session : null;
  const assignedBranchId = audience === "admin" && role === "branch_admin" ? organizationId : undefined;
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
    ? selectedOrganizationId ?? assignedBranchId
    : organizationId;
  const financeWalletChoices = assignedBranchId
    ? [{ id: assignedBranchId, kind: "branch" as const, name: businessSession?.organization_name ?? "Assigned Branch" }, ...financeOrganizations]
    : financeOrganizations;
  const sessionId =
    state.kind === "business" ? state.session?.session_id : undefined;
  const financeScopeKey = JSON.stringify([
    audience,
    sessionId ?? null,
    role ?? null,
    businessSession?.organization_id ?? null,
    businessSession?.membership_id ?? null,
    businessSession?.assignment_id ?? null,
    businessSession?.platform_grant_id ?? null,
    organizationChoiceId ?? null,
  ]);
  const financeScopeKeyRef = useRef(financeScopeKey);
  financeScopeKeyRef.current = financeScopeKey;
  const recipientLookupGeneration = useRef(0);
  const previousFinanceScopeKey = useRef(financeScopeKey);
  const transferDestinations =
    transferDestinationsSnapshot?.scopeKey === financeScopeKey
      ? transferDestinationsSnapshot.value
      : null;
  const financeRecipients =
    financeRecipientsSnapshot?.scopeKey === financeScopeKey
      ? financeRecipientsSnapshot.value
      : [];
  const recipientLookupItems =
    recipientLookupSnapshot?.scopeKey === financeScopeKey
      ? recipientLookupSnapshot.value
      : [];
  const branchTransferDestinations =
    branchTransferDestinationsSnapshot?.scopeKey === financeScopeKey
      ? branchTransferDestinationsSnapshot.value
      : null;
  const branchTransferDestination =
    branchTransferDestinationSnapshot?.scopeKey === financeScopeKey
      ? branchTransferDestinationSnapshot.value
      : null;
  function setTransferDestinations(value: FinanceTransferDestinations | null) {
    setTransferDestinationsSnapshot(
      value === null ? null : { scopeKey: financeScopeKey, value },
    );
  }
  function setFinanceRecipients(value: FinanceRecipientPage["items"]) {
    setFinanceRecipientsSnapshot({ scopeKey: financeScopeKey, value });
  }
  function setRecipientLookupItems(value: FinanceRecipientLookupItem[]) {
    setRecipientLookupSnapshot({ scopeKey: financeScopeKey, value });
  }
  function setBranchTransferDestinations(value: BranchTransferDestinations | null) {
    setBranchTransferDestinationsSnapshot(
      value === null ? null : { scopeKey: financeScopeKey, value },
    );
  }
  function setBranchTransferDestination(
    value: { kind: "wallet" | "member"; id: string; name: string; accountNumber?: string } | null,
  ) {
    setBranchTransferDestinationSnapshot(
      value === null ? null : { scopeKey: financeScopeKey, value },
    );
  }
  useEffect(() => {
    if (previousFinanceScopeKey.current === financeScopeKey) return;
    previousFinanceScopeKey.current = financeScopeKey;
    recipientLookupGeneration.current += 1;
    setRecipientLookupItems([]);
    setRecipientLookupInput("");
    setRecipientLookupBusy(false);
    setTransferOpen(false);
    setTransferStep(1);
    setTransferSourceWalletId("");
    setTransferDestinationWalletId("");
    setTransferDestinationMemberId("");
    setTransferSplitDestinations([]);
    setTransferAllocationValues({});
    setTransferAmount("");
    setTransferQuote(null);
    setTransferPin("");
    setTransferTotp("");
    setBranchTransferOpen(false);
    setBranchTransferStep(1);
    setBranchTransferDestination(null);
    setBranchTransferAmount("");
    setBranchTransferJustification("");
    setFinanceActionError(null);
    setFinanceActionNotice(null);
  }, [financeScopeKey]);
  const overview =
    overviewSnapshot?.scopeKey === financeScopeKey
      ? overviewSnapshot.value
      : null;
  const branchWallet = assignedBranchId && overview?.wallet.owner_kind === "branch" &&
    overview.wallet.organization_id === assignedBranchId ? overview.wallet : null;
  const financeRequests =
    financeRequestsSnapshot?.scopeKey === financeScopeKey
      ? financeRequestsSnapshot.value
      : EMPTY_FINANCE_REQUESTS;
  const approvalLoadError =
    approvalInboxError?.scopeKey === financeScopeKey
      ? approvalInboxError.message
      : null;
  const approvalInboxLoaded = financeRequestsSnapshot?.scopeKey === financeScopeKey;
  const financeReconciliations =
    financeReconciliationsSnapshot?.scopeKey === financeScopeKey
      ? financeReconciliationsSnapshot.value
      : [];
  function setOverview(update: SetStateAction<FinanceOverviewResponse | null>) {
    setOverviewSnapshot((currentSnapshot) => {
      const current =
        currentSnapshot?.scopeKey === financeScopeKey
          ? currentSnapshot.value
          : null;
      const next = typeof update === "function" ? update(current) : update;
      return next === null ? null : { scopeKey: financeScopeKey, value: next };
    });
  }
  function setFinanceRequests(update: SetStateAction<FinanceRequestView[]>) {
    setFinanceRequestsSnapshot((currentSnapshot) => {
      const current =
        currentSnapshot?.scopeKey === financeScopeKey
          ? currentSnapshot.value
          : [];
      const next = typeof update === "function" ? update(current) : update;
      return { scopeKey: financeScopeKey, value: next };
    });
  }
  function setFinanceReconciliations(
    update: SetStateAction<FinanceReconciliationItem[]>,
  ) {
    setFinanceReconciliationsSnapshot((currentSnapshot) => {
      const current =
        currentSnapshot?.scopeKey === financeScopeKey
          ? currentSnapshot.value
          : [];
      const next = typeof update === "function" ? update(current) : update;
      return { scopeKey: financeScopeKey, value: next };
    });
  }
  useEffect(() => {
    if (!initialAction) return;
    if (audience === "client") {
      setDepositOpen(initialAction === "deposit");
      setDepositReview(false);
      setTransferOpen(initialAction === "transfer");
      setWithdrawalOpen(initialAction === "withdrawal");
      if (initialAction === "withdrawal" && overview) {
        setWithdrawalSourceWalletId(overview.wallet.wallet_id);
      }
    } else if (initialAction === "approvals") {
      if (role === "group_leader" || role === "cbo_admin") {
        setApprovalInboxOpen(true);
      }
    }
  }, [audience, initialAction, role]);
  useEffect(() => {
    if (audience !== "client" || initialAction !== "withdrawal" || !overview) return;
    setWithdrawalSourceWalletId((current) => current || overview.wallet.wallet_id);
  }, [audience, initialAction, overview]);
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
        setSelectedOrganizationId((current) => {
          if (current && (current === assignedBranchId || organizations.some((organization) => organization.id === current))) {
            return current;
          }
          return assignedBranchId ?? organizations[0]?.id;
        });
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
  }, [assignedBranchId, audience, financeScopeKey, needsOrganizationChoice, sessionId]);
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
    const generation = ++financeActivityGeneration.current;
    financeActivityLoadingMoreRef.current = false;
    setFinanceActivityLoadingMore(false);
    setFinanceActivityError(null);
    if (needsOrganizationChoice && !organizationChoiceId) {
      setOverview(null);
      setLoading(false);
      return () => {
        active = false;
        financeActivityGeneration.current += 1;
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
        if (!active || generation !== financeActivityGeneration.current) return;
        setOverview(result ?? null);
      })
      .catch((failure: unknown) => {
        if (!active || generation !== financeActivityGeneration.current) return;
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Finance summary could not be loaded.",
        );
      })
      .finally(() => {
        if (active && generation === financeActivityGeneration.current)
          setLoading(false);
      });
    return () => {
      active = false;
      financeActivityGeneration.current += 1;
    };
  }, [
    audience,
    appliedSearch,
    direction,
    financeScopeKey,
    needsOrganizationChoice,
    organizationChoiceId,
    sessionId,
  ]);
  function loadMoreFinanceActivity() {
    const cursor = overview?.next_cursor;
    if (!cursor || financeActivityLoadingMoreRef.current) return;
    const generation = financeActivityGeneration.current;
    financeActivityLoadingMoreRef.current = true;
    setFinanceActivityLoadingMore(true);
    setFinanceActivityError(null);
    void financeReader.current(
      organizationChoiceId,
      cursor,
      50,
      appliedSearch || undefined,
      direction,
    )
      .then((page) => {
        if (!page || generation !== financeActivityGeneration.current) return;
        setOverview((current) => {
          if (!current) return page;
          const itemsById = new Map(
            current.items.map((item) => [item.entry_id, item]),
          );
          for (const item of page.items) {
            if (!itemsById.has(item.entry_id))
              itemsById.set(item.entry_id, item);
          }
          return { ...page, items: [...itemsById.values()] };
        });
      })
      .catch((failure: unknown) => {
        if (generation !== financeActivityGeneration.current) return;
        setFinanceActivityError(
          failure instanceof ApiError
            ? failure.message
            : "More wallet activity could not be loaded.",
        );
      })
      .finally(() => {
        if (generation !== financeActivityGeneration.current) return;
        financeActivityLoadingMoreRef.current = false;
        setFinanceActivityLoadingMore(false);
      });
  }
  useEffect(() => {
    let active = true;
    if (audience === "client" && sessionId) {
      setTransferDestinations(null);
      setFinanceRecipients([]);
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
          if (active) {
            setTransferDestinations(null);
            setFinanceRecipients([]);
            setFinanceActionError(
              failure instanceof ApiError
                ? failure.message
                : "Finance requests could not be loaded.",
            );
          }
        });
    } else if (
      audience === "admin" &&
      organizationChoiceId &&
      (role === "group_leader" || role === "cbo_admin")
    ) {
      setApprovalInboxError(null);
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
          if (active) {
            setApprovalInboxError({
              scopeKey: financeScopeKey,
              message: failure instanceof ApiError
                ? failure.message
                : "Finance approvals could not be loaded.",
            });
          }
        });
    } else {
      setTransferDestinations(null);
      setFinanceRecipients([]);
      setFinanceRequests([]);
      setFinanceReconciliations([]);
    }
    return () => {
      active = false;
    };
  }, [audience, financeScopeKey, organizationChoiceId, role, session.services.finance, sessionId]);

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
      setBranchTransferDestinations(null);
      setBranchTransferDestination(null);
      void session.services.finance
        .readAdminBranchTransferDestinations()
        .then((result) => {
          if (active) setBranchTransferDestinations(result);
        })
        .catch((failure: unknown) => {
          if (active) {
            setBranchTransferDestinations(null);
            setBranchTransferDestination(null);
            setFinanceActionError(
              failure instanceof ApiError
                ? failure.message
                : "Branch transfer destinations could not be loaded.",
            );
          }
        });
    } else {
      setBranchTransferDestinations(null);
      setBranchTransferDestination(null);
    }
    return () => {
      active = false;
    };
  }, [audience, financeScopeKey, role, session.services.finance, sessionId]);

  const canApproveFinance =
    audience === "admin" && (role === "group_leader" || role === "cbo_admin");
  const financeApprovalAccessDenied =
    audience === "admin" &&
    initialAction === "approvals" &&
    role !== "group_leader" &&
    role !== "cbo_admin";
  const transferSources = [
    ...(overview?.wallet.owner_kind === "personal"
      ? [{ wallet_id: overview.wallet.wallet_id, label: `Personal wallet · Account ${overview.wallet.account_number}`, owner_kind: "personal" as const }]
      : []),
    ...(transferDestinations?.items
      .filter((wallet) => wallet.can_initiate)
      .map((wallet) => ({
        wallet_id: wallet.wallet_id,
        label: `${wallet.organization_name} · Account ${wallet.account_number} · executive wallet`,
        owner_kind: "organization" as const,
      })) ?? []),
  ];
  const transferSourcesForTab = transferSources.filter((wallet) =>
    transferSourceWalletTab === "member"
      ? wallet.owner_kind === "personal"
      : wallet.owner_kind === "organization",
  );
  const transferDestinationsForSource =
    transferDestinations?.items.filter(
      (wallet) => wallet.wallet_id !== transferSourceWalletId,
    ) ?? [];
  useEffect(() => {
    if (!transferOpen || overview?.wallet.owner_kind !== "personal") return;
    const personalWalletId = overview.wallet.wallet_id;
    setTransferSourceWalletId((current) => current || personalWalletId);
    setTransferSourceWalletTab((current) =>
      transferSourceWalletId ? current : "member",
    );
  }, [overview?.wallet.owner_kind, overview?.wallet.wallet_id, transferOpen, transferSourceWalletId]);
  const transferLookupItemsForTab = recipientLookupItems.filter((recipient) => {
    const isOrganizationWallet = recipient.owner_kind !== "personal" && recipient.wallet_id !== null;
    return transferDestinationWalletTab === "organization"
      ? isOrganizationWallet
      : !isOrganizationWallet;
  });
  const memberLookupIds = new Set(
    recipientLookupItems
      .filter((recipient) => recipient.owner_kind === "personal" || !recipient.wallet_id)
      .map((recipient) => recipient.member_id)
      .filter((memberId): memberId is string => memberId !== null),
  );
  const transferMemberDirectory = financeRecipients
    .filter((recipient) => !memberLookupIds.has(recipient.member_id))
    .map((recipient) => ({
      id: recipient.member_id,
      name: recipient.display_name,
      subtitle: recipient.group_id ? "Group member" : "CBO member",
      roleLabel: "Member wallet",
    }));
  const selectedTransferPeople: PersonDisplay[] = transferSplitMode
    ? transferSplitDestinations.map((destination) => ({
        id: destination.id,
        name: destination.label,
        roleLabel: destination.kind === "member" ? "Member wallet" : "Organization wallet",
      }))
    : transferDestinationMemberId
      ? (() => {
          const recipient = financeRecipients.find(
            (item) => item.member_id === transferDestinationMemberId,
          );
          return recipient
            ? [{
                id: recipient.member_id,
                name: recipient.display_name,
                subtitle: recipient.group_id ? "Group member" : "CBO member",
                roleLabel: "Member wallet",
              }]
            : [];
        })()
      : transferDestinationsForSource
          .filter((wallet) => wallet.wallet_id === transferDestinationWalletId)
          .map((wallet) => ({
            id: wallet.wallet_id,
            name: wallet.organization_name,
            subtitle: `${wallet.organization_kind.toUpperCase()} · Organization wallet`,
            roleLabel: "Organization wallet",
          }));
  const transferReviewStep =
    4 + (transferSplitMode ? transferSplitDestinations.length : 0);
  const transferAllocationIndex = transferStep - 4;
  const activeTransferAllocation =
    transferSplitMode &&
    transferAllocationIndex >= 0 &&
    transferAllocationIndex < transferSplitDestinations.length
      ? transferSplitDestinations[transferAllocationIndex]
      : null;
  const transferStepLabel =
    transferStep === 1
      ? "Choose source wallet"
      : transferStep === 2
        ? "Choose destinations"
        : transferStep === 3
          ? "Transfer details"
          : transferStep === transferReviewStep
            ? "Review and confirm"
            : `Allocation ${transferAllocationIndex + 1} of ${transferSplitDestinations.length}`;
  const activeAllocationValue = activeTransferAllocation
    ? transferAllocationValues[
        `${activeTransferAllocation.kind}:${activeTransferAllocation.id}`
      ] ?? ""
    : "";
  const activeAllocationIsValid =
    transferAllocationMode === "amount"
      ? (parseFinanceMinorUnits(activeAllocationValue) ?? 0) > 0
      : Number.isFinite(Number(activeAllocationValue)) &&
        Number(activeAllocationValue) > 0 &&
        Number(activeAllocationValue) <= 100;
  const transferDestinationIsValid = transferSplitMode
    ? transferSplitDestinations.length >= 2
    : !!transferDestinationWalletId || !!transferDestinationMemberId;
  const canAdvanceTransferStep =
    transferStep === 1
      ? !!transferSourceWalletId
      : transferStep === 2
        ? transferDestinationIsValid
        : transferStep === 3
          ? !!transferAmount.trim()
          : transferStep === transferReviewStep
            ? !!transferQuote && transferPin.length === 6 && transferTotp.length === 6
            : !!activeTransferAllocation && activeAllocationIsValid;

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

  async function searchFinanceRecipients(sourceWalletId: string) {
    if (!sourceWalletId || recipientLookupInput.trim().length < 3) {
      setFinanceActionError("Enter an email address, username, or account number.");
      return;
    }
    const requestedScopeKey = financeScopeKey;
    const generation = ++recipientLookupGeneration.current;
    setRecipientLookupBusy(true);
    setRecipientLookupItems([]);
    setFinanceActionError(null);
    try {
      const result = await session.services.finance.lookupFinanceRecipients(
        audience,
        sourceWalletId,
        recipientLookupInput,
      );
      if (
        generation !== recipientLookupGeneration.current ||
        financeScopeKeyRef.current !== requestedScopeKey
      )
        return;
      setRecipientLookupItems(result.items);
      if (!result.items.length) setFinanceActionNotice("No eligible recipient matched that identifier.");
      else setFinanceActionNotice(null);
    } catch (failure) {
      if (
        generation !== recipientLookupGeneration.current ||
        financeScopeKeyRef.current !== requestedScopeKey
      )
        return;
      setFinanceActionError(
        failure instanceof ApiError
          ? failure.message
          : failure instanceof Error
            ? failure.message
            : "Recipient lookup could not be completed.",
      );
    } finally {
      if (
        generation === recipientLookupGeneration.current &&
        financeScopeKeyRef.current === requestedScopeKey
      )
        setRecipientLookupBusy(false);
    }
  }

  function selectClientLookupRecipient(recipient: FinanceRecipientLookupItem) {
    const kind = recipient.owner_kind === "personal" || !recipient.wallet_id ? "member" : "wallet";
    const id = kind === "member"
      ? recipient.member_id ?? recipient.wallet_id
      : recipient.wallet_id;
    if (!id) return;
    const label = [
      recipient.display_name,
      recipient.username ? `@${recipient.username}` : null,
      recipient.account_number ? `Account ${recipient.account_number}` : null,
    ].filter(Boolean).join(" · ");
    if (transferSplitMode) {
      setTransferSplitDestinations((items) => {
        const exists = items.some((item) => item.id === id && item.kind === kind);
        return exists
          ? items.filter((item) => !(item.id === id && item.kind === kind))
          : [...items, { id, kind, label }];
      });
    } else {
      setTransferDestinationWalletId(kind === "wallet" ? id : "");
      setTransferDestinationMemberId(kind === "member" ? id : "");
    }
    setTransferQuote(null);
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
      setTransferStep(transferReviewStep);
    } catch (failure) {
      setFinanceActionError(failure instanceof Error ? failure.message : failure instanceof ApiError ? failure.message : "A transfer quote could not be created.");
    } finally {
      setFinanceActionBusy(false);
    }
  }

  async function submitTransferRequest() {
    if (!transferQuote) return;
    if (!/^[0-9]{6}$/.test(transferTotp)) {
      setFinanceActionError("Enter the current six-digit authenticator code.");
      return;
    }
    setFinanceActionBusy(true);
    setFinanceActionError(null);
    let requestKey: string | null = null;
    let requestAccepted = false;
    try {
      const authenticatorCode = transferTotp;
      setTransferTotp("");
      await session.proveBusinessTotp(authenticatorCode);
      requestKey = financeMutationKey("client_transfer");
      const result = await session.services.finance.createClientFinanceRequest(
        {
          quote_id: transferQuote.quote_id,
          wallet_pin: transferPin,
          justification: transferJustification.trim() || null,
        },
        requestKey,
      );
      requestAccepted = true;
      clearFinanceMutation("client_transfer");
      setFinanceRequests((current) => [result, ...current.filter((item) => item.request_id !== result.request_id)]);
      setFinanceActionNotice(
        result.state === "posted"
          ? "Transfer sent and posted."
          : "Request sent. The source organization approver must review it.",
      );
      setTransferQuote(null);
      setTransferPin("");
      setTransferTotp("");
      setTransferStep(1);
      setTransferOpen(false);
      setTransferSourceWalletId("");
      setTransferDestinationWalletId("");
      setTransferDestinationMemberId("");
      setRecipientLookupInput("");
      setRecipientLookupItems([]);
      setTransferSplitMode(false);
      setTransferAllocationValues({});
      setTransferSplitDestinations([]);
      setTransferAmount("");
      setTransferJustification("");
      await loadFinanceOverview();
    } catch (failure) {
      if (requestAccepted)
        setFinanceActionError("The transfer was accepted, but the wallet summary could not refresh. Review Finance activity before starting another transfer.");
      else if (requestKey) failFinanceMutation("client_transfer", failure, "transfer request");
      else setFinanceActionError(
        failure instanceof ApiError ? failure.message : "The transfer could not be submitted.",
      );
    } finally {
      setFinanceActionBusy(false);
    }
  }

  async function submitBranchTransfer() {
    if (!branchWallet || !branchTransferDestination) {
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
    let requestKey: string | null = null;
    let requestAccepted = false;
    try {
      requestKey = financeMutationKey("branch_transfer");
      const result = await session.services.finance.createAdminBranchTransfer(
        {
          source_wallet_id: branchWallet.wallet_id,
          amount_minor: String(amountMinor),
          justification: branchTransferJustification.trim() || null,
          ...(branchTransferDestination.kind === "member"
            ? { destination_member_id: branchTransferDestination.id }
            : { destination_wallet_id: branchTransferDestination.id }),
        },
        requestKey,
      );
      requestAccepted = true;
      clearFinanceMutation("branch_transfer");
      setFinanceRequests((current) => [result, ...current.filter((item) => item.request_id !== result.request_id)]);
      setFinanceActionNotice(
        result.state === "posted"
          ? "Branch transfer posted. No approval was required."
          : "Branch transfer was submitted.",
      );
      setBranchTransferAmount("");
      setBranchTransferJustification("");
      setBranchTransferDestination(null);
      setBranchTransferStep(1);
      setBranchTransferOpen(false);
      await loadFinanceOverview();
    } catch (failure) {
      if (requestAccepted)
        setFinanceActionError("The Branch transfer was accepted, but the wallet summary could not refresh. Review Finance activity before starting another transfer.");
      else if (requestKey) failFinanceMutation("branch_transfer", failure, "Branch transfer");
      else setFinanceActionError(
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
      setWithdrawalPhoneConfirmation("");
      setWithdrawalStep(3);
    } catch (failure) {
      setFinanceActionError(
        failure instanceof ApiError
          ? failure.code === "finance_withdrawal_destination_unverified"
            ? "Enter an M-Pesa number verified for this wallet."
            : failure.message
          : "A withdrawal quote could not be created.",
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
    let requestKey: string | null = null;
    let requestAccepted = false;
    try {
      const authenticatorCode = withdrawalTotp;
      setWithdrawalTotp("");
      await session.proveBusinessTotp(authenticatorCode);
      requestKey = financeMutationKey("client_withdrawal");
      const result = await session.services.finance.createClientFinanceRequest(
        {
          quote_id: withdrawalQuote.quote_id,
          wallet_pin: withdrawalPin,
          justification: null,
        },
        requestKey,
      );
      requestAccepted = true;
      clearFinanceMutation("client_withdrawal");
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
      setWithdrawalOpen(false);
      await loadFinanceOverview();
    } catch (failure) {
      if (requestAccepted)
        setFinanceActionError("The withdrawal request was accepted, but the wallet summary could not refresh. Review Finance activity before starting another withdrawal.");
      else if (
        requestKey && failure instanceof ApiError &&
        failure.code === "finance_withdrawal_destination_unverified"
      ) {
        clearFinanceMutation("client_withdrawal");
        setWithdrawalQuote(null);
        setWithdrawalPhoneConfirmation("");
        setWithdrawalPin("");
        setWithdrawalTotp("");
        setWithdrawalStep(2);
        setFinanceActionError("This number is no longer verified for this wallet. Enter a verified number and review the fees again.");
      } else if (requestKey) failFinanceMutation("client_withdrawal", failure, "withdrawal request");
      else setFinanceActionError(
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
      setApprovalDialogRequestId(null);
      setApprovalStep(1);
      setApprovalDecision(null);
      if (approvalInboxReturn) setApprovalInboxOpen(true);
      setApprovalInboxReturn(false);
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
      setReconciliationDialogRequestId(null);
      setReconciliationStep(1);
      if (approvalInboxReturn) setApprovalInboxOpen(true);
      setApprovalInboxReturn(false);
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
      setClientStatusDialogRequestId(null);
      setClientStatusStep(1);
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
    if (financeActionBusy) return;
    const amountMinor = parseFinanceMinorUnits(depositAmount);
    const normalizePhone = (value: string) => {
      const compact = value.replace(/[\s()-]/g, "");
      if (compact.startsWith("+254")) return compact;
      if (compact.startsWith("254")) return `+${compact}`;
      if (compact.startsWith("0")) return `+254${compact.slice(1)}`;
      return compact;
    };
    const phone = normalizePhone(depositPhone);
    if (!amountMinor || amountMinor < 100 || amountMinor % 100 !== 0) {
      setFinanceActionError("Enter a whole-shilling deposit of at least KES 1.");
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
    setFinanceActionNotice(null);
    setDepositIntent(null);
    setDepositStatusPaused(false);
    const operation = depositRetry.begin({ amount_minor: String(amountMinor), payer_phone: phone });
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 20_000);
    try {
      const result = await session.services.finance.createClientFinanceDeposit(
        operation.body,
        operation.key,
        controller.signal,
      );
      depositRetry.accepted(operation.key);
      setDepositNeedsRetry(false);
      setDepositIntent(result);
      if (result.state === "settled") {
        setFinanceActionNotice("Deposit received and added to your wallet.");
        setDepositOpen(false);
        setDepositReview(false);
        void loadFinanceOverview().catch(() => {
          setFinanceActionError("The deposit settled. The wallet summary could not refresh.");
        });
      } else if (result.state === "failed") {
        setDepositReview(false);
        setFinanceActionError("M-Pesa did not complete the deposit. No funds were added.");
      }
    } catch (failure) {
      const needsRetry = depositRetry.failed(operation.key, failure);
      setDepositNeedsRetry(needsRetry);
      if (!needsRetry) setDepositReview(false);
      setFinanceActionError(needsRetry
        ? "We could not confirm this deposit. Retry this request to check the same deposit."
        : failure instanceof ApiError && failure.code === "provider_unavailable"
          ? "M-Pesa deposits are currently unavailable. Try again later."
          : failure instanceof ApiError
            ? failure.message
            : "The M-Pesa deposit could not be submitted.");
    } finally {
      clearTimeout(deadline);
      setFinanceActionBusy(false);
    }
  }

  useEffect(() => {
    if (!depositOpen || !depositIntent || !["ready", "dispatching", "processing"].includes(depositIntent.state))
      return;
    let active = true;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController | undefined;
    function schedule(delay: number) {
      if (attempts >= 12) {
        setDepositStatusPaused(true);
        return;
      }
      timer = setTimeout(() => void poll(), delay);
    }
    const poll = async () => {
      attempts += 1;
      controller = new AbortController();
      const requestController = controller;
      const deadline = setTimeout(() => requestController.abort(), 10_000);
      try {
        const latest = await session.services.finance.readClientFinanceDeposit(
          depositIntent.deposit_id,
          requestController.signal,
        );
        if (!active) return;
        setDepositIntent(latest);
        if (["ready", "dispatching", "processing"].includes(latest.state)) {
          schedule(3_000);
        } else if (latest.state === "settled") {
          setFinanceActionNotice("Deposit received and added to your wallet.");
          setDepositOpen(false);
          setDepositReview(false);
          void loadFinanceOverview().catch(() => {
            if (active) setFinanceActionError("The deposit settled. The wallet summary could not refresh.");
          });
        } else if (latest.state === "failed") {
          setDepositReview(false);
          setFinanceActionError("M-Pesa did not complete the deposit. No funds were added.");
        }
      } catch {
        if (active) schedule(5_000);
      } finally {
        clearTimeout(deadline);
      }
    };
    setDepositStatusPaused(false);
    schedule(2_000);
    return () => {
      active = false;
      clearTimeout(timer);
      controller?.abort();
    };
  }, [depositOpen, depositIntent?.deposit_id, depositStatusCheck, session.services.finance]);

  const actions = [
    ...(branchWallet && branchTransferDestinations
      ? ([{ label: "Transfer", icon: "arrow-up-outline" }] as const)
      : []),
    ...(canApproveFinance
      ? ([{ label: "Approvals", icon: "checkmark-circle-outline" }] as const)
      : []),
  ];
  const clientActions: ClientWalletAction[] = [
    { label: "Deposit", icon: "add-outline", description: "Top up your personal wallet with a secure M-Pesa prompt.", onPress: () => openFinanceAction("Deposit") },
    { label: "Send", icon: "paper-plane-outline", description: "Transfer to your CBO or Group, or request organization approval.", onPress: () => openFinanceAction("Send") },
    { label: "Withdraw", icon: "arrow-up-outline", description: "Send money to an M-Pesa number after fee, number and security checks.", onPress: () => openFinanceAction("Withdraw") },
  ];
  const financeActionSheetOpen =
    branchTransferOpen || depositOpen || transferOpen || withdrawalOpen;
  function refreshWelfareContribution() {
    void loadFinanceOverview().catch(() => {
      setFinanceActionError("Welfare contribution posted. Refresh Finance to update your wallet balance.");
    });
  }
  const visibleClientRequests = appliedSearch
    ? financeRequests.filter((item) => [item.operation, item.state, item.request_id, item.destination_account_number]
        .some((value) => value?.replaceAll("_", " ").toLowerCase().includes(appliedSearch.toLowerCase())))
    : financeRequests;
  const showClientRequests = audience === "client" && financeTab === "activity" && (requestsOnly || (!direction && !appliedSearch));
  function openFinanceAction(label: string) {
    setFinanceActionError(null);
    setFinanceActionNotice(null);
    if (label === "Send") {
      setTransferStep(1);
      setTransferQuote(null);
      setTransferOpen(true);
    }
    if (label === "Deposit") {
      setDepositReview(depositRetry.current() !== null);
      setDepositOpen(true);
    }
    if (label === "Withdraw") {
      setWithdrawalStep(1);
      setWithdrawalQuote(null);
      setWithdrawalPhone("");
      setWithdrawalPhoneConfirmation("");
      setWithdrawalAmount("");
      setWithdrawalPin("");
      setWithdrawalTotp("");
      const preferredSource = transferSources.find(
        (wallet) => wallet.owner_kind === "personal",
      ) ?? transferSources[0];
      setTransferSourceWalletTab(
        preferredSource?.owner_kind === "personal" ? "member" : "organization",
      );
      setWithdrawalSourceWalletId(preferredSource?.wallet_id ?? "");
      setWithdrawalOpen(true);
    }
    if (label === "Approvals") setApprovalInboxOpen(true);
    if (label === "Transfer" && branchWallet) {
      setBranchTransferStep(1);
      setBranchTransferWalletTab("organization");
      setBranchTransferPeopleQuery("");
      setBranchTransferOpen(true);
    }
  }
  return (
    <>
      {audience === "admin" && state.kind === "business" ? (
        <NKText
          style={{
            color: theme.colors.foreground,
            }}
        >
          {state.session?.organization_name ?? "Platform administration"}
        </NKText>
      ) : null}
      {needsOrganizationChoice ? (
        <>
          <BusinessSectionTitle title={assignedBranchId ? "Authorized wallets" : "Authorized CBO and Group wallets"} />
          {financeWalletChoices.length ? (
            financeWalletChoices.map((organization) => (
              <Surface key={organization.id} style={{ gap: 12 }}>
                <NKText style={{ color: theme.colors.foreground, }}>
                  {organization.name} · {organization.kind.toUpperCase()}
                </NKText>
                <Button
                  variant={organizationChoiceId === organization.id ? "primary" : "secondary"}
                  onPress={() => setSelectedOrganizationId(organization.id)}>{organizationChoiceId === organization.id ? "Selected wallet" : "View wallet"}</Button>
              </Surface>
            ))
          ) : !financeScopeLoading ? (
            <StateCard
              state="offline"
              title="No eligible organization wallets"
              message="An authorized CBO or Group scope is required to view an organization wallet."
            />
          ) : null}
          {financeScopeCursors.cbo ? (
            <Button
              variant="secondary"
              loading={financeScopeLoading}
              disabled={financeScopeLoading}
              onPress={() => loadMoreFinanceOrganizations("cbo")}>{"Load more CBO wallets"}</Button>
          ) : null}
          {financeScopeCursors.group ? (
            <Button
              variant="secondary"
              loading={financeScopeLoading}
              disabled={financeScopeLoading}
              onPress={() => loadMoreFinanceOrganizations("group")}>{"Load more Group wallets"}</Button>
          ) : null}
        </>
      ) : null}
      {audience === "client" ? (
        <ReleaseWelfare format={formatMinorKes} onContributed={refreshWelfareContribution} />
      ) : null}
      {loading ? <StateCard state="loading" title="Loading finance summary" /> : null}
      {error ? (
        <InlineAlert tone="danger" message={error} />
      ) : null}
      {overview && audience === "client" ? (
        <ClientWalletHero
          key={overview.wallet.account_number}
          overview={overview}
          actions={clientActions}
          hideForSheet={financeActionSheetOpen}
        />
      ) : overview ? (
        <GradientBackground
          colors={["#194F42", "#123A34"]}
          radius={24}
          style={{ minHeight: 168, padding: 18, overflow: "hidden" }}
        >
          <PatternBackdrop
            pattern="topographic"
            intensity="ambient"
            opacity={0.035}
            colors={["#7FAF9D"]}
            mode="inherit"
            style={{ borderRadius: 24 }}
          />
          <View style={{ gap: 14 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons color="#E5F2EB" name="wallet-outline" size={17} />
                <NKText variant="label" style={{ color: "#E5F2EB", fontSize: 12 }}>
                  Funds across your scope
                </NKText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={balanceVisible ? "Hide wallet balance" : "Show wallet balance"}
                onPress={() => setBalanceVisible((current) => !current)}
                style={{
                  width: 40,
                  height: 40,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 12,
                  backgroundColor: "#FFFFFF20",
                }}
              >
                <Ionicons
                  color="#F1FBF5"
                  name={balanceVisible ? "eye-outline" : "eye-off-outline"}
                  size={18}
                />
              </Pressable>
            </View>
            <View style={{ gap: 4 }}>
              <NKText
                testID="finance-overview-available-balance"
                accessibilityRole="header"
                variant="display"
                style={{ color: "#FFFFFF", fontSize: 31 }}
              >
                {balanceVisible && !financeActionSheetOpen
                  ? formatMinorKes(overview.wallet.available_minor)
                  : "••••••••"}
              </NKText>
              <NKText variant="caption" style={{ color: "#D5E9DD" }}>
                {`${overview.wallet.organization_name ?? "Authorized organization wallet"} · KES`}
              </NKText>
              <NKText variant="caption" style={{ color: "#D5E9DD" }}>
                Account number · {overview.wallet.account_number}
              </NKText>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Ionicons color="#D5E9DD" name="shield-checkmark-outline" size={14} />
              <NKText testID="finance-overview-held-balance" variant="caption" style={{ color: "#D5E9DD" }}>
                Protected · {financeActionSheetOpen ? "••••••••" : formatMinorKes(overview.wallet.held_minor)} reserved
              </NKText>
            </View>
          </View>
        </GradientBackground>
      ) : null}
      {overview && audience === "admin" ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Surface style={{ flex: 1, gap: 3, padding: 12 }}>
            <NKText variant="caption" tone="muted">
              Incoming
            </NKText>
            <NKText variant="label">+ {formatMinorKes(overview.metrics.inflow_minor)}</NKText>
          </Surface>
          <Surface style={{ flex: 1, gap: 3, padding: 12 }}>
            <NKText variant="caption" tone="muted">
              Outgoing
            </NKText>
            <NKText variant="label">− {formatMinorKes(overview.metrics.outflow_minor)}</NKText>
          </Surface>
        </View>
      ) : null}
      {audience === "admin" && actions.length ? (
        <View style={{ gap: 12 }}>
          <BusinessSectionTitle title="Financial actions" />
          <View style={{ flexDirection: "row", gap: 12 }}>
            {actions.map((action) => {
              const enabled =
                action.label === "Approvals"
                  ? canApproveFinance
                  : action.label === "Transfer" &&
                    branchWallet !== null &&
                    branchTransferDestinations !== null;
              return (
                <FinanceActionCard
                  key={action.label}
                  {...action}
                  description={
                    action.label === "Approvals"
                      ? "Review transfer and withdrawal requests in your assigned scope."
                      : "Transfer funds within your assigned Branch scope."
                  }
                  disabled={!enabled}
                  onPress={() => openFinanceAction(action.label)}
                />
              );
            })}
          </View>
        </View>
      ) : null}
      {audience === "client" ? (
        <View style={{ gap: 10 }}>
          <BusinessSectionTitle title="Activity & insights" />
          <Tabs
            items={[
              { key: "activity", label: "Activity" },
              { key: "savings", label: "Savings" },
              { key: "insights", label: "Insights" },
            ]}
            value={financeTab}
            variant="segmented"
            size="sm"
            onChange={(value) => {
              if (value === "activity" || value === "savings" || value === "insights")
                setFinanceTab(value);
            }}
          />
        </View>
      ) : (
        <BusinessSectionTitle title="Recent activity" />
      )}
      {audience === "client" && financeTab !== "activity" && overview ? (
        <ClientWalletSummary
          overview={overview}
          tab={financeTab}
          hidden={appearance?.walletAmountsVisible === false || financeActionSheetOpen}
          onGrow={() => onNavigate("grow")}
        />
      ) : null}
      {audience === "client" && financeTab === "activity" ? (
        <ClientActivityControls
          filter={clientActivityFilter}
          search={search}
          onFilter={chooseClientActivityFilter}
          onSearch={setSearch}
          onApply={() => setAppliedSearch(search.trim())}
        />
      ) : null}
      {audience === "admin" ? (
        <>
          <TextField
            label="Search transactions"
            aria-label="Search transactions"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            maxLength={64}
            autoComplete="off"
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Button variant={direction === undefined ? "primary" : "secondary"} onPress={() => setDirection(undefined)}>All</Button>
            <Button variant={direction === "credit" ? "primary" : "secondary"} onPress={() => setDirection("credit")}>Money in</Button>
            <Button variant={direction === "debit" ? "primary" : "secondary"} onPress={() => setDirection("debit")}>Money out</Button>
            <Button onPress={() => setAppliedSearch(search.trim())}>Apply search</Button>
          </View>
        </>
      ) : null}
      {(audience === "admin" || (financeTab === "activity" && !requestsOnly)) ? (
        <>
          {overview?.items.length ? audience === "client" ? (
            <>
              <BusinessSectionTitle title="Transactions" />
              <ClientLedgerGroups items={overview.items} />
            </>
          ) : overview.items.map((item) => {
            const date = new Date(item.posted_at);
            return (
              <Surface style={{ gap: 12 }} key={item.entry_id}>
                <NKText style={{ color: theme.colors.foreground }}>{item.operation.replaceAll(/[._]/g, " ")}</NKText>
                <NKText style={{ color: theme.colors.foreground }}>{`${item.direction === "credit" ? "+" : "−"}${formatMinorKes(item.amount_minor)} · ${date.toLocaleDateString()}`}</NKText>
                <Button variant="secondary" onPress={() => setDetailId(detailId === item.entry_id ? null : item.entry_id)}>
                  {detailId === item.entry_id ? "Hide details" : "Transaction details"}
                </Button>
                {detailId === item.entry_id ? (
                  <View accessibilityRole="summary" style={{ gap: 4 }}>
                    <NKText>Transaction reference: {item.entry_id}</NKText>
                    <NKText tone="muted">Posted {date.toLocaleString()} · {item.direction === "credit" ? "Money in" : "Money out"}</NKText>
                    <NKText tone="muted">Activity: {item.operation}</NKText>
                  </View>
                ) : null}
              </Surface>
            );
          }) : overview ? (
            <StateCard state="empty" title={appliedSearch || direction ? "No matching transactions" : "No wallet activity yet"} message={appliedSearch || direction ? "Try another search or filter." : "Your posted transactions will appear here."} />
          ) : null}
          {financeActivityError ? <InlineAlert tone="danger" message={financeActivityError} /> : null}
          {overview?.next_cursor ? (
            <Button variant="secondary" loading={financeActivityLoadingMore} disabled={financeActivityLoadingMore} onPress={loadMoreFinanceActivity}>
              Load more activity
            </Button>
          ) : null}
        </>
      ) : null}
      {branchWallet && branchTransferDestinations ? (
        <Surface style={{ gap: 12 }}>
          <BusinessSectionTitle title="Branch wallet transfer" />
          <NKText style={{ color: theme.colors.muted, }}>
            Transfers from your assigned Branch wallet post without approval. Only descendants and active members in this Branch are listed.
          </NKText>
        </Surface>
      ) : null}
      {financeApprovalAccessDenied && !approvalInboxOpen ? (
        <InlineAlert
          tone="danger"
          message="Finance approvals are available to Group Leaders and CBO Admins in their assigned scopes."
        />
      ) : financeActionError && !branchTransferOpen && !depositOpen && !transferOpen && !withdrawalOpen && !approvalInboxOpen && approvalDialogRequestId === null && reconciliationDialogRequestId === null && clientStatusDialogRequestId === null ? (
        <InlineAlert tone="danger" message={financeActionError} />
      ) : null}
      {financeActionNotice && !branchTransferOpen && !depositOpen && !transferOpen && !withdrawalOpen ? (
        <InlineAlert tone="success" message={financeActionNotice} />
      ) : null}
      {branchTransferOpen && branchTransferDestinations && branchWallet ? (
        <BottomSheet
          visible={branchTransferOpen}
          title="Branch wallet transfer"
          onClose={closeBranchTransfer}
          size="large"
          footer={(
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  variant="secondary"
                  disabled={financeActionBusy || financeRetryLocked}
                  leading={<Ionicons name="chevron-back" size={16} color={theme.colors.primary} />}
                  onPress={() => {
                    if (branchTransferStep > 1) setBranchTransferStep((step) => step - 1);
                    else closeBranchTransfer();
                  }}
                >Back</Button>
              </View>
              <View style={{ flex: 2 }}>
                <Button
                  fullWidth
                  loading={financeActionBusy}
                  disabled={
                    financeActionBusy ||
                    (!financeRetryLocked && (
                      !branchTransferDestination ||
                      (branchTransferStep === 2 && !branchTransferAmount.trim()) ||
                      (branchTransferStep === 3 && !branchTransferAmount.trim())
                    ))
                  }
                  trailing={branchTransferStep < 3 ? <Ionicons name="chevron-forward" size={16} color={theme.colors.onPrimary} /> : undefined}
                  onPress={() => {
                    if (branchTransferStep === 1) setBranchTransferStep(2);
                    else if (branchTransferStep === 2) setBranchTransferStep(3);
                    else void submitBranchTransfer();
                  }}
                >{financeRetryLocked ? "Retry transfer" : branchTransferStep === 1 ? "Continue" : branchTransferStep === 2 ? "Review transfer" : "Confirm transfer"}</Button>
              </View>
            </View>
          )}
        >
          <FinanceActionStepper
            step={branchTransferStep}
            total={3}
            label={branchTransferStep === 1 ? "Choose destination" : branchTransferStep === 2 ? "Transfer details" : "Review transfer"}
          />
          {financeActionError ? <InlineAlert tone="danger" message={financeActionError} /> : null}
          {financeActionNotice ? <InlineAlert tone="success" message={financeActionNotice} /> : null}
          {branchTransferStep === 1 ? (
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: "58%" }}>
              <View style={{ gap: 12 }}>
                <NKText tone="muted">
                  Transfers from your assigned Branch wallet post without approval. Only descendants and active members in this Branch are listed.
                </NKText>
                <Tabs
                  items={[
                    { key: "organization", label: "Organization wallets" },
                    { key: "member", label: "Member wallets" },
                  ]}
                  value={branchTransferWalletTab}
                  variant="segmented"
                  onChange={(value) => {
                    if (value === "organization" || value === "member")
                      setBranchTransferWalletTab(value);
                  }}
                />
                <TextField
                  label="Email, username, or account number"
                  value={recipientLookupInput}
                  onChangeText={(value) => {
                    setRecipientLookupInput(value);
                    setRecipientLookupItems([]);
                    setFinanceActionNotice(null);
                  }}
                  maxLength={254}
                  autoCapitalize="none"
                  autoComplete="off"
                  editable={!recipientLookupBusy && !financeRetryLocked}
                />
                <Button
                  fullWidth
                  loading={recipientLookupBusy}
                  disabled={recipientLookupBusy || recipientLookupInput.trim().length < 3}
                  onPress={() => void searchFinanceRecipients(branchWallet.wallet_id)}
                >Find recipient</Button>
                {recipientLookupItems.length ? (
                  <View style={{ gap: 8 }}>
                    <BusinessSectionTitle title="Matching eligible destinations" />
                    {recipientLookupItems.map((recipient) => {
                      const kind = recipient.owner_kind === "personal" || !recipient.wallet_id ? "member" : "wallet";
                      if ((branchTransferWalletTab === "member") !== (kind === "member")) return null;
                      const id = kind === "member" ? recipient.member_id ?? recipient.wallet_id : recipient.wallet_id;
                      if (!id) return null;
                      const person: PersonDisplay = {
                        id,
                        name: recipient.display_name,
                        subtitle: [
                          recipient.username ? `@${recipient.username}` : null,
                          recipient.account_number ? `Account ${recipient.account_number}` : "Wallet setup required",
                        ].filter(Boolean).join(" · "),
                        roleLabel: kind === "member" ? "Member wallet" : "Organization wallet",
                      };
                      return (
                        <PersonCard
                          key={`${kind}:${id}`}
                          person={person}
                          selected={branchTransferDestination?.id === id}
                          onPress={() => setBranchTransferDestination({
                            kind,
                            id,
                            name: person.name,
                            accountNumber: recipient.account_number ?? undefined,
                          })}
                        />
                      );
                    })}
                  </View>
                ) : null}
                {branchTransferWalletTab === "organization" ? (
                  <View style={{ gap: 8 }}>
                    <BusinessSectionTitle title="Organization wallets" />
                    {branchTransferDestinations.organizations.map((destination) => (
                      <PersonCard
                        key={destination.wallet_id}
                        person={{
                          id: destination.wallet_id,
                          name: destination.organization_name,
                          subtitle: `${destination.organization_kind.toUpperCase()} · Account ${destination.account_number}`,
                          roleLabel: "Organization wallet",
                        }}
                        selected={branchTransferDestination?.id === destination.wallet_id}
                        onPress={() => setBranchTransferDestination({ kind: "wallet", id: destination.wallet_id, name: destination.organization_name, accountNumber: destination.account_number })}
                      />
                    ))}
                    {!branchTransferDestinations.organizations.length ? (
                      <StateCard state="empty" title="No organization wallets" message="This Branch has no eligible organization wallets." />
                    ) : null}
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    <BusinessSectionTitle title="Active members" />
                    <PeopleDirectory
                      people={branchTransferDestinations.members.map((member) => ({
                        id: member.member_id,
                        name: member.display_name,
                        subtitle: member.group_id ? "Group member" : "Branch member",
                        roleLabel: "Member wallet",
                      }))}
                      query={branchTransferPeopleQuery}
                      onQueryChange={setBranchTransferPeopleQuery}
                      emptyMessage="No active members match this search."
                      onPersonPress={(person) => setBranchTransferDestination({ kind: "member", id: person.id, name: person.name })}
                    />
                  </View>
                )}
              </View>
            </ScrollView>
          ) : branchTransferStep === 2 ? (
            <View style={{ gap: 12 }}>
              <NKText tone="muted">{`Destination: ${branchTransferDestination?.name ?? "Selected destination"}${branchTransferDestination?.accountNumber ? ` · Account ${branchTransferDestination.accountNumber}` : ""}`}</NKText>
              <TextField
                label="Amount (KES)"
                value={branchTransferAmount}
                onChangeText={setBranchTransferAmount}
                keyboardType="decimal-pad"
                placeholder="0.00"
                editable={!financeActionBusy && !financeRetryLocked}
              />
              <TextField
                label="Reason (optional)"
                value={branchTransferJustification}
                onChangeText={setBranchTransferJustification}
                maxLength={240}
                editable={!financeActionBusy && !financeRetryLocked}
              />
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <Surface style={{ gap: 8 }}>
                <NKText variant="label">Confirm transfer details</NKText>
                <NKText tone="muted">To: {branchTransferDestination?.name ?? "Choose a destination"}{branchTransferDestination?.accountNumber ? ` · Account ${branchTransferDestination.accountNumber}` : ""}</NKText>
                <NKText tone="muted">Amount: KES {branchTransferAmount}</NKText>
                {branchTransferJustification.trim() ? <NKText tone="muted">Reason: {branchTransferJustification.trim()}</NKText> : null}
                <NKText tone="muted">This transfer posts from the authorized Branch wallet.</NKText>
              </Surface>
            </View>
          )}
        </BottomSheet>
      ) : null}
      {depositOpen && audience === "client" ? (
        <BottomSheet
          visible={depositOpen}
          title="Deposit"
          onClose={closeDeposit}
          size="full"
          footer={depositIntent && depositIntent.state !== "failed" ? (
            depositIntent.state === "settled" ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}><Button fullWidth variant="secondary" onPress={() => setDepositOpen(false)}>Close</Button></View>
                <View style={{ flex: 2 }}><Button fullWidth onPress={() => {
                  setDepositIntent(null);
                  setDepositReview(false);
                  setDepositAmount("");
                  setDepositPhone("");
                  setDepositPhoneConfirmation("");
                }}>Start another deposit</Button></View>
              </View>
            ) : (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button fullWidth variant="secondary" disabled={financeActionBusy} onPress={closeDeposit}>Close</Button>
                </View>
                {depositStatusPaused ? (
                  <View style={{ flex: 2 }}>
                    <Button fullWidth onPress={() => setDepositStatusCheck((check) => check + 1)}>Check status</Button>
                  </View>
                ) : null}
              </View>
            )
          ) : (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  variant="secondary"
                  disabled={financeActionBusy}
                  leading={<Ionicons name="chevron-back" size={16} color={theme.colors.primary} />}
                  onPress={() => {
                    if (depositReview && !depositNeedsRetry) setDepositReview(false);
                    else closeDeposit();
                  }}
                >{depositNeedsRetry ? "Close" : "Back"}</Button>
              </View>
              <View style={{ flex: 2 }}>
                <Button
                  fullWidth
                  loading={financeActionBusy}
                  disabled={financeActionBusy || (!depositNeedsRetry && (!depositAmount.trim() || !depositPhone || !depositPhoneConfirmation))}
                  trailing={<Ionicons name="chevron-forward" size={16} color={theme.colors.onPrimary} />}
                  onPress={() => {
                    if (depositReview) void submitClientDeposit();
                    else setDepositReview(true);
                  }}
                >{depositNeedsRetry ? "Retry this deposit" : depositReview ? "Request M-Pesa prompt" : "Review deposit"}</Button>
              </View>
            </View>
          )}
        >
          <FinanceActionStepper
            step={depositIntent && depositIntent.state !== "failed" ? 3 : depositReview ? 2 : 1}
            total={3}
            stages={["M-Pesa & amount", "Review", "Result"]}
            label={depositIntent && depositIntent.state !== "failed" ? "M-Pesa confirmation" : depositReview ? "Review details" : "Deposit details"}
          />
          <View testID="client-deposit-details">
            <SlideIn key={`${depositReview}:${depositIntent?.state ?? "details"}`}>
              <View style={{ gap: 8 }}>
                <BusinessSectionTitle title="Top up personal wallet" />
                <NKText variant="caption" tone="muted">
                  Wallet updates after M-Pesa confirms payment.
                </NKText>
                {!depositIntent || depositIntent.state === "failed" ? (
                  depositReview ? (
                    <View style={{ gap: 12 }}>
                      <Surface style={{ gap: 8 }}>
                        <NKText variant="label">Confirm deposit details</NKText>
                        <NKText tone="muted">Amount: KES {depositAmount}</NKText>
                        <NKText tone="muted">M-Pesa number: {depositPhone}</NKText>
                      </Surface>
                    </View>
                  ) : (
                    <>
                      <TextField
                        label="Amount (KES)"
                        value={depositAmount}
                        onChangeText={setDepositAmount}
                        keyboardType="decimal-pad"
                        placeholder="0.00"
                        editable={!financeActionBusy && !depositNeedsRetry}
                      />
                      <TextField
                        label="M-Pesa number"
                        value={depositPhone}
                        onChangeText={(value) => {
                          setDepositPhone(value);
                          setDepositPhoneConfirmation("");
                        }}
                        keyboardType="phone-pad"
                        placeholder="+254712345678"
                        editable={!financeActionBusy && !depositNeedsRetry}
                      />
                      <TextField
                        label="Confirm M-Pesa number"
                        value={depositPhoneConfirmation}
                        onChangeText={setDepositPhoneConfirmation}
                        keyboardType="phone-pad"
                        placeholder="Re-enter your number"
                        editable={!financeActionBusy && !depositNeedsRetry}
                      />
                    </>
                  )
                ) : (
                  <View style={{ gap: 8 }}>
                    <NKText variant="label">
                      {depositIntent.state === "settled"
                        ? `Deposit received · ${formatMinorKes(depositIntent.amount_minor)}`
                        : depositIntent.state === "needs_reconciliation"
                          ? "M-Pesa is checking this payment."
                          : `Waiting for M-Pesa · ${formatMinorKes(depositIntent.amount_minor)}`}
                    </NKText>
                    {depositIntent.state === "processing" || depositIntent.state === "ready" || depositIntent.state === "dispatching" ? (
                      <NKText tone="muted">
                        Approve the prompt if it appears on your phone. You can close this sheet and open Deposit again to check the same request.
                      </NKText>
                    ) : null}
                    {depositIntent.state === "needs_reconciliation" ? (
                      <NKText tone="muted">
                        Do not submit another deposit until this one has a final result.
                      </NKText>
                    ) : null}
                    {depositStatusPaused ? (
                      <NKText tone="muted">Automatic status checks paused. Check status to see whether this deposit has settled.</NKText>
                    ) : null}
                  </View>
                )}
                {financeActionError ? <InlineAlert tone="danger" message={financeActionError} /> : null}
                {financeActionNotice ? <InlineAlert tone="success" message={financeActionNotice} /> : null}
              </View>
            </SlideIn>
          </View>
        </BottomSheet>
      ) : null}
      {transferOpen && audience === "client" ? (
        <BottomSheet
          visible={transferOpen}
          title="Send money"
          onClose={closeTransfer}
          size="full"
          footer={(
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  variant="secondary"
                  disabled={financeActionBusy || financeRetryLocked}
                  leading={<Ionicons name="chevron-back" size={16} color={theme.colors.primary} />}
                  onPress={() => {
                    if (transferStep === 1) {
                      closeTransfer();
                    } else if (transferStep === transferReviewStep) {
                      setTransferQuote(null);
                      setTransferPin("");
                      setTransferTotp("");
                      setTransferStep(transferStep - 1);
                    } else {
                      setTransferStep(transferStep - 1);
                    }
                  }}
                >Back</Button>
              </View>
              <View style={{ flex: 2 }}>
                <Button
                  fullWidth
                  loading={financeActionBusy}
                  disabled={financeActionBusy || (financeRetryLocked ? transferTotp.length !== 6 : !canAdvanceTransferStep)}
                  trailing={<Ionicons name="chevron-forward" size={16} color={theme.colors.onPrimary} />}
                  onPress={() => {
                    if (transferStep === transferReviewStep) {
                      void submitTransferRequest();
                    } else if (transferStep === transferReviewStep - 1) {
                      void createTransferQuote();
                    } else {
                      setFinanceActionError(null);
                      setTransferStep(transferStep + 1);
                    }
                  }}
                >{financeRetryLocked
                  ? "Retry transfer"
                  : transferStep === transferReviewStep
                  ? transferQuote?.required_source_approvals
                    ? "Request approval"
                    : "Send transfer"
                  : transferStep === transferReviewStep - 1
                    ? "Review transfer"
                    : "Continue"}</Button>
              </View>
            </View>
          )}
        >
          <FinanceActionStepper
            step={transferStep}
            total={transferReviewStep}
            stages={transferReviewStep === 4 ? ["Source", "Recipient", "Amount", "Review"] : undefined}
            label={transferStepLabel}
          />
          <View style={{ gap: 12 }}>
            {financeActionError ? <InlineAlert tone="danger" message={financeActionError} /> : null}
            {financeActionNotice ? <InlineAlert tone="success" message={financeActionNotice} /> : null}
            {transferStep === 1 ? (
              <SlideIn key="source-wallet">
                <View style={{ gap: 12 }}>
                  <BusinessSectionTitle title="Internal transfer" />
                  <NKText tone="muted">
                    Personal transfers require your Wallet PIN and recent authenticator verification.
                  </NKText>
                  <NKText variant="label">From wallet</NKText>
                  <Tabs
                    items={[
                      { key: "member", label: "Member wallets" },
                      { key: "organization", label: "Organization wallets" },
                    ]}
                    value={transferSourceWalletTab}
                    variant="segmented"
                    onChange={(value) => {
                      if (value === "member" || value === "organization")
                        setTransferSourceWalletTab(value);
                    }}
                  />
                  {transferSources.length ? (
                    <ScrollView
                      keyboardShouldPersistTaps="handled"
                      style={{ maxHeight: 220 }}
                    >
                      <View style={{ gap: 8 }}>
                        {transferSourcesForTab.map((wallet) => (
                          <PersonCard
                            key={wallet.wallet_id}
                            person={{
                              id: wallet.wallet_id,
                              name: wallet.owner_kind === "personal" ? "Personal wallet" : wallet.label.split(" · ")[0] ?? wallet.label,
                              subtitle: wallet.owner_kind === "personal"
                                ? `Account ${overview?.wallet.account_number ?? ""}`
                                : wallet.label.replace(`${wallet.label.split(" · ")[0]} · `, ""),
                              roleLabel: wallet.owner_kind === "personal" ? "Member wallet" : "Organization wallet",
                            }}
                            selected={transferSourceWalletId === wallet.wallet_id}
                            onPress={() => {
                              const sourceChanged = transferSourceWalletId !== wallet.wallet_id;
                              setTransferSourceWalletId(wallet.wallet_id);
                              setTransferDestinationWalletId("");
                              setTransferDestinationMemberId("");
                              setRecipientLookupInput("");
                              setRecipientLookupItems([]);
                              setRecipientDirectoryQuery("");
                              setTransferDestinationWalletTab("member");
                              if (sourceChanged) {
                                setTransferSplitDestinations([]);
                                setTransferAllocationValues({});
                                setTransferPin("");
                                setTransferTotp("");
                              }
                              setTransferQuote(null);
                            }}
                          />
                        ))}
                        {!transferSourcesForTab.length ? (
                          <StateCard
                            state="empty"
                            title={`No ${transferSourceWalletTab === "member" ? "member" : "organization"} source wallet`}
                            message="Switch wallet type or choose an available source wallet."
                          />
                        ) : null}
                      </View>
                    </ScrollView>
                  ) : (
                    <StateCard
                      state="offline"
                      title="No source wallet available"
                      message="A personal wallet or current executive appointment is required to initiate a transfer."
                    />
                  )}
                </View>
              </SlideIn>
            ) : null}
            {transferStep === 2 ? (
              <SlideIn key="destinations">
                <View style={{ gap: 12 }}>
                  <BusinessSectionTitle title="Choose destinations" />
                  <Tabs
                    items={[
                      { key: "member", label: "Member wallets" },
                      { key: "organization", label: "Organization wallets" },
                    ]}
                    value={transferDestinationWalletTab}
                    variant="segmented"
                    onChange={(value) => {
                      if (value === "member" || value === "organization") {
                        setTransferDestinationWalletTab(value);
                        setFinanceActionNotice(null);
                      }
                    }}
                  />
                  {selectedTransferPeople.length ? (
                    <View style={{ gap: 8 }}>
                      <NKText variant="label">Selected destinations</NKText>
                      <AvatarGroup people={selectedTransferPeople} maxVisible={4} />
                    </View>
                  ) : null}
                  <Button
                    variant="secondary"
                    onPress={() => {
                      setTransferSplitMode((enabled) => !enabled);
                      setTransferSplitDestinations([]);
                      setTransferAllocationValues({});
                      setTransferDestinationWalletId("");
                      setTransferDestinationMemberId("");
                      setTransferQuote(null);
                    }}
                  >
                    {transferSplitMode ? "Use one destination" : "Split or bulk transfer"}
                  </Button>
                  {transferDestinationWalletTab === "organization" ? (
                    <>
                      <TextField
                        label="Email, username, or account number"
                        value={recipientLookupInput}
                        onChangeText={(value) => {
                          setRecipientLookupInput(value);
                          setRecipientLookupItems([]);
                          setFinanceActionNotice(null);
                        }}
                        maxLength={254}
                        autoCapitalize="none"
                        autoComplete="off"
                        editable={!recipientLookupBusy}
                      />
                      <Button
                        fullWidth
                        loading={recipientLookupBusy}
                        disabled={recipientLookupBusy || recipientLookupInput.trim().length < 3}
                        onPress={() => void searchFinanceRecipients(transferSourceWalletId)}
                      >Find recipient</Button>
                    </>
                  ) : null}
                  <ScrollView
                    testID="client-transfer-destination-options-scroll"
                    keyboardShouldPersistTaps="handled"
                    style={{ maxHeight: 250 }}
                  >
                    <View style={{ gap: 12 }}>
                      {transferDestinationWalletTab === "member" ? (
                        <View style={{ gap: 8 }}>
                          <TextField
                            label="Email, username, or account number"
                            value={recipientLookupInput}
                            onChangeText={(value) => {
                              setRecipientLookupInput(value);
                              setRecipientLookupItems([]);
                              setFinanceActionNotice(null);
                            }}
                            maxLength={254}
                            autoCapitalize="none"
                            autoComplete="off"
                            editable={!recipientLookupBusy}
                          />
                          <Button
                            fullWidth
                            loading={recipientLookupBusy}
                            disabled={recipientLookupBusy || recipientLookupInput.trim().length < 3}
                            onPress={() => void searchFinanceRecipients(transferSourceWalletId)}
                          >Find recipient</Button>
                          {transferLookupItemsForTab.length ? (
                            <>
                              <BusinessSectionTitle title="Matching eligible wallets" />
                              {transferLookupItemsForTab.map((recipient) => {
                            const kind = recipient.owner_kind === "personal" || !recipient.wallet_id ? "member" : "wallet";
                            const id = kind === "member" ? recipient.member_id ?? recipient.wallet_id : recipient.wallet_id;
                            if (!id) return null;
                            const selected = transferSplitMode
                              ? transferSplitDestinations.some((item) => item.id === id && item.kind === kind)
                              : (kind === "wallet" ? transferDestinationWalletId : transferDestinationMemberId) === id;
                            const person: PersonDisplay = {
                              id,
                              name: recipient.display_name,
                              subtitle: [
                                recipient.username ? `@${recipient.username}` : null,
                                recipient.account_number ? `Account ${recipient.account_number}` : "Wallet setup required",
                              ].filter(Boolean).join(" · "),
                              roleLabel: kind === "member" ? "Member wallet" : "Organization wallet",
                            };
                            return <PersonCard key={`${kind}:${id}`} person={person} selected={selected} onPress={() => selectClientLookupRecipient(recipient)} />;
                          })}
                            </>
                          ) : null}
                          <PeopleDirectory
                            people={transferMemberDirectory}
                            query={recipientDirectoryQuery}
                            onQueryChange={setRecipientDirectoryQuery}
                            emptyMessage="No eligible member wallets match this search."
                            selectedIds={transferSplitMode
                              ? transferSplitDestinations.filter((item) => item.kind === "member").map((item) => item.id)
                              : transferDestinationMemberId ? [transferDestinationMemberId] : []}
                            onSelectionChange={(ids) => {
                              if (transferSplitMode) {
                                const memberPeople = new Map(transferMemberDirectory.map((person) => [person.id, person]));
                                const directoryIds = new Set(memberPeople.keys());
                                const selectedLookupMembers = transferSplitDestinations.filter(
                                  (item) => item.kind === "member" && !directoryIds.has(item.id),
                                );
                                const selectedDirectoryMembers = ids.flatMap((id) => {
                                  const person = memberPeople.get(id);
                                  return person ? [{ id, kind: "member" as const, label: person.name }] : [];
                                });
                                const selectedOrganizations = transferSplitDestinations.filter((item) => item.kind === "wallet");
                                setTransferSplitDestinations([...selectedOrganizations, ...selectedLookupMembers, ...selectedDirectoryMembers]);
                              } else {
                                const selectedId = ids.at(-1) ?? "";
                                setTransferDestinationMemberId(selectedId);
                                setTransferDestinationWalletId("");
                              }
                              setFinanceActionNotice(null);
                              setTransferQuote(null);
                            }}
                          />
                        </View>
                      ) : (
                        <View style={{ gap: 8 }}>
                          {transferDestinationsForSource.map((wallet) => {
                            const selected = transferSplitMode
                              ? transferSplitDestinations.some((item) => item.id === wallet.wallet_id && item.kind === "wallet")
                              : transferDestinationWalletId === wallet.wallet_id;
                            return (
                              <PersonCard
                                key={wallet.wallet_id}
                                person={{
                                  id: wallet.wallet_id,
                                  name: wallet.organization_name,
                                  subtitle: `${wallet.organization_kind.toUpperCase()} · Account ${wallet.account_number}`,
                                  roleLabel: "Organization wallet",
                                }}
                                selected={selected}
                                onPress={() => {
                                  if (transferSplitMode) {
                                    setTransferSplitDestinations((items) => items.some((item) => item.id === wallet.wallet_id && item.kind === "wallet")
                                      ? items.filter((item) => !(item.id === wallet.wallet_id && item.kind === "wallet"))
                                      : [...items, { id: wallet.wallet_id, kind: "wallet", label: wallet.organization_name }]);
                                  } else {
                                    setTransferDestinationWalletId(wallet.wallet_id);
                                    setTransferDestinationMemberId("");
                                  }
                                  setFinanceActionNotice(null);
                                  setTransferQuote(null);
                                }}
                              />
                            );
                          })}
                          {!transferDestinationsForSource.length ? (
                            <StateCard state="empty" title="No organization wallets available" message="There are no eligible organization wallets for this source." />
                          ) : null}
                        </View>
                      )}
                    </View>
                  </ScrollView>
                  {transferSplitMode ? (
                    <NKText tone="muted">
                      Select at least two destinations. You will set one allocation at a time in the next steps.
                    </NKText>
                  ) : null}
                </View>
              </SlideIn>
            ) : null}
            {transferStep === 3 ? (
              <SlideIn key="transfer-details">
                <View style={{ gap: 12 }}>
                  <BusinessSectionTitle title="Transfer details" />
                  <TextField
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
                  <TextField
                    label="Reference or reason (optional)"
                    value={transferJustification}
                    onChangeText={setTransferJustification}
                    maxLength={240}
                    editable={!financeActionBusy}
                  />
                  {transferSplitMode ? (
                    <View style={{ gap: 8 }}>
                      <NKText variant="label">Allocation type</NKText>
                      <View style={{ flexDirection: "row", gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <Button
                            fullWidth
                            variant={transferAllocationMode === "amount" ? "primary" : "secondary"}
                            onPress={() => {
                              setTransferAllocationMode("amount");
                              setTransferAllocationValues({});
                              setTransferQuote(null);
                            }}
                          >Amounts</Button>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Button
                            fullWidth
                            variant={transferAllocationMode === "percentage" ? "primary" : "secondary"}
                            onPress={() => {
                              setTransferAllocationMode("percentage");
                              setTransferAllocationValues({});
                              setTransferQuote(null);
                            }}
                          >Percentages</Button>
                        </View>
                      </View>
                    </View>
                  ) : null}
                </View>
              </SlideIn>
            ) : null}
            {activeTransferAllocation ? (
              <SlideIn key={`allocation-${activeTransferAllocation.kind}-${activeTransferAllocation.id}`}>
                <View style={{ gap: 12 }}>
                  <BusinessSectionTitle title={activeTransferAllocation.label} />
                  <NKText tone="muted">
                    Enter this destination’s {transferAllocationMode === "amount" ? "KES amount" : "percentage"} allocation.
                  </NKText>
                  <TextField
                    label={`${activeTransferAllocation.label} · ${transferAllocationMode === "amount" ? "KES amount" : "percent"}`}
                    value={activeAllocationValue}
                    onChangeText={(value) => {
                      setTransferAllocationValues((previous) => ({
                        ...previous,
                        [`${activeTransferAllocation.kind}:${activeTransferAllocation.id}`]: value,
                      }));
                      setTransferQuote(null);
                    }}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    editable={!financeActionBusy}
                  />
                </View>
              </SlideIn>
            ) : null}
            {transferStep === transferReviewStep ? (
              <SlideIn key="transfer-review">
                <View style={{ gap: 12 }}>
                  <BusinessSectionTitle title="Review transfer" />
                  {transferQuote ? (
                    <View style={{ gap: 8 }}>
                      <NKText>
                        Transfer {formatMinorKes(transferQuote.amount_minor)} · Fee {formatMinorKes(transferQuote.platform_fee_minor)} · Total {formatMinorKes(transferQuote.total_debit_minor)}
                      </NKText>
                      {transferQuote.destination_account_number ? (
                        <NKText tone="muted">
                          Destination account · {transferQuote.destination_account_number}
                        </NKText>
                      ) : null}
                      {transferQuote.allocations?.map((leg, index) => (
                        <NKText key={`${transferQuote.quote_id}:${index}`} tone="muted">
                          Destination {index + 1} · Account {leg.account_number} · {formatMinorKes(leg.amount_minor)}
                        </NKText>
                      ))}
                      <NKText tone="muted">
                        Quote valid until {new Date(transferQuote.expires_at).toLocaleTimeString()} · approval policy v{transferQuote.approval_policy_version}
                      </NKText>
                      <PasswordField
                        label="Wallet PIN"
                        value={transferPin}
                        onChangeText={(value) => setTransferPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
                        keyboardType="number-pad"
                        maxLength={6}
                        autoComplete="off"
                        editable={!financeActionBusy && !financeRetryLocked}
                      />
                      <TOTPInput
                        label="Authenticator code"
                        value={transferTotp}
                        onChange={(value) => setTransferTotp(value.replace(/[^0-9]/g, "").slice(0, 6))}
                        length={6}
                        disabled={financeActionBusy}
                      />
                    </View>
                  ) : (
                    <StateCard state="loading" title="Preparing transfer quote" />
                  )}
                </View>
              </SlideIn>
            ) : null}
          </View>
        </BottomSheet>
      ) : null}
      {withdrawalOpen && audience === "client" ? (
        <BottomSheet
          visible={withdrawalOpen}
          title="Withdraw money"
          onClose={closeWithdrawal}
          size="full"
          footer={(
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  variant="secondary"
                  disabled={financeActionBusy || financeRetryLocked}
                  leading={<Ionicons name="chevron-back" size={16} color={theme.colors.primary} />}
                  onPress={() => {
                    setFinanceActionError(null);
                    if (withdrawalStep === 4) {
                      setWithdrawalTotp("");
                      setWithdrawalPin("");
                      setWithdrawalStep(3);
                    } else if (withdrawalStep === 3) {
                      setWithdrawalQuote(null);
                      setWithdrawalPhoneConfirmation("");
                      setWithdrawalTotp("");
                      setWithdrawalPin("");
                      setWithdrawalStep(2);
                    } else if (withdrawalStep === 2) {
                      setWithdrawalStep(1);
                    } else {
                      closeWithdrawal();
                    }
                  }}
                >Back</Button>
              </View>
              <View style={{ flex: 2 }}>
                <Button
                  fullWidth
                  loading={financeActionBusy}
                  disabled={financeActionBusy || (financeRetryLocked
                    ? withdrawalTotp.length !== 6
                    : withdrawalStep === 1
                      ? !withdrawalSourceWalletId
                      : withdrawalStep === 2
                        ? !/^\+254[17][0-9]{8}$/.test(withdrawalPhone) || !((parseFinanceMinorUnits(withdrawalAmount) ?? 0) > 0)
                        : withdrawalStep === 3
                          ? !withdrawalQuote || withdrawalPhone !== withdrawalPhoneConfirmation
                          : !withdrawalQuote || withdrawalTotp.length !== 6 || withdrawalPin.length !== 6)}
                  trailing={<Ionicons name="chevron-forward" size={16} color={theme.colors.onPrimary} />}
                  onPress={() => {
                    setFinanceActionError(null);
                    if (financeRetryLocked || withdrawalStep === 4) void submitWithdrawalRequest();
                    else if (withdrawalStep === 1) setWithdrawalStep(2);
                    else if (withdrawalStep === 2) void createWithdrawalQuote();
                    else setWithdrawalStep(4);
                  }}
                >{financeRetryLocked
                  ? "Retry withdrawal"
                  : withdrawalStep === 1
                    ? "Continue"
                    : withdrawalStep === 2
                      ? "Review withdrawal"
                      : withdrawalStep === 3
                        ? "Continue to security"
                        : "Request withdrawal"}</Button>
              </View>
            </View>
          )}
        >
          <FinanceActionStepper
            step={withdrawalStep}
            total={4}
            stages={["Source", "M-Pesa & amount", "Review", "Security"]}
            label={["Source wallet", "Withdrawal details", "Review fees", "Secure confirmation"][withdrawalStep - 1] ?? "Source wallet"}
          />
          {financeActionError ? <InlineAlert tone="danger" message={financeActionError} /> : null}
          {financeActionNotice ? <InlineAlert tone="success" message={financeActionNotice} /> : null}
          <SlideIn key={`withdrawal-step-${withdrawalStep}`}>
            <Surface testID="client-withdrawal-step-content" style={{ gap: 12 }}>
              {withdrawalStep === 1 ? (
                <>
                  <BusinessSectionTitle title="Choose source wallet" />
                  <NKText variant="label">From wallet</NKText>
                  <Tabs
                    items={[
                      { key: "member", label: "Member wallets" },
                      { key: "organization", label: "Organization wallets" },
                    ]}
                    value={transferSourceWalletTab}
                    variant="segmented"
                    onChange={(value) => {
                      if (value === "member" || value === "organization")
                        setTransferSourceWalletTab(value);
                    }}
                  />
                  <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 260 }}>
                    <View style={{ gap: 8 }}>
                      {transferSourcesForTab.map((wallet) => (
                        <PersonCard
                          key={wallet.wallet_id}
                          person={{
                            id: wallet.wallet_id,
                            name: wallet.owner_kind === "personal"
                              ? "Personal wallet"
                              : wallet.label.split(" · ")[0] ?? wallet.label,
                            subtitle: wallet.owner_kind === "personal"
                              ? `Account ${overview?.wallet.account_number ?? ""}`
                              : wallet.label.replace(`${wallet.label.split(" · ")[0]} · `, ""),
                            roleLabel: wallet.owner_kind === "personal"
                              ? "Member wallet"
                              : "Organization wallet",
                          }}
                          selected={withdrawalSourceWalletId === wallet.wallet_id}
                          onPress={() => setWithdrawalSourceWalletId(wallet.wallet_id)}
                        />
                      ))}
                      {!transferSourcesForTab.length ? (
                        <StateCard
                          state="empty"
                          title={`No ${transferSourceWalletTab === "member" ? "member" : "organization"} wallet available`}
                          message="Choose another wallet type, or contact your organization administrator if you need access."
                        />
                      ) : null}
                    </View>
                  </ScrollView>
                </>
              ) : null}
              {withdrawalStep === 2 ? (
                <>
                  <BusinessSectionTitle title="M-Pesa withdrawal" />
                  <NKText variant="caption" tone="muted">
                    Funds settle only after provider confirmation.
                  </NKText>
                  <NKText variant="caption" tone="muted">
                    Use an M-Pesa number verified for the selected wallet.
                  </NKText>
                  <TextField
                    label="M-Pesa phone number"
                    aria-label="M-Pesa phone number"
                    value={withdrawalPhone}
                    onChangeText={(value) => {
                      setWithdrawalPhone(value.trim());
                      setWithdrawalPhoneConfirmation("");
                    }}
                    keyboardType="phone-pad"
                    placeholder="+254712345678"
                    editable={!financeActionBusy && !financeRetryLocked}
                  />
                  <TextField
                    label="Amount (KES)"
                    aria-label="Amount (KES)"
                    value={withdrawalAmount}
                    onChangeText={setWithdrawalAmount}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    editable={!financeActionBusy && !financeRetryLocked}
                  />
                </>
              ) : null}
              {withdrawalStep === 3 && withdrawalQuote ? (
                <>
                  <BusinessSectionTitle title="Review withdrawal fees" />
                  <NKText style={{ color: theme.colors.foreground, fontWeight: "700" }}>
                    Payout {formatMinorKes(withdrawalQuote.amount_minor)} · Fee {formatMinorKes(withdrawalQuote.platform_fee_minor)} · Total {formatMinorKes(withdrawalQuote.total_debit_minor)}
                  </NKText>
                  <NKText tone="muted">
                    Recipient ending in {withdrawalQuote.recipient_preview?.slice(-4) ?? "••••"} · Quote expires {new Date(withdrawalQuote.expires_at).toLocaleTimeString()}
                  </NKText>
                  <TextField
                    label="Confirm M-Pesa phone number"
                    aria-label="Confirm M-Pesa phone number"
                    value={withdrawalPhoneConfirmation}
                    onChangeText={setWithdrawalPhoneConfirmation}
                    keyboardType="phone-pad"
                    placeholder="Re-enter +254 number"
                    editable={!financeActionBusy && !financeRetryLocked}
                  />
                </>
              ) : null}
              {withdrawalStep === 4 && withdrawalQuote ? (
                <>
                  <BusinessSectionTitle title="Secure confirmation" />
                  <NKText tone="muted">
                    Request {formatMinorKes(withdrawalQuote.total_debit_minor)} to the M-Pesa number ending in {withdrawalQuote.recipient_preview?.slice(-4) ?? "••••"}.
                  </NKText>
                  <TOTPInput
                    label="Authenticator code"
                    value={withdrawalTotp}
                    onChange={(value) => setWithdrawalTotp(value.replace(/[^0-9]/g, "").slice(0, 6))}
                    length={6}
                    disabled={financeActionBusy}
                  />
                  <PasswordField
                    label="Wallet PIN"
                    aria-label="Wallet PIN"
                    value={withdrawalPin}
                    onChangeText={(value) => setWithdrawalPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
                    keyboardType="number-pad"
                    maxLength={6}
                    autoComplete="off"
                    editable={!financeActionBusy && !financeRetryLocked}
                  />
                </>
              ) : null}
            </Surface>
          </SlideIn>
        </BottomSheet>
      ) : null}
      {approvalInboxOpen && audience === "admin" ? (
        <BottomSheet
          visible={approvalInboxOpen}
          title="Finance approvals"
          onClose={() => setApprovalInboxOpen(false)}
          size="large"
          footer={<Button fullWidth variant="secondary" accessibilityLabel="Close finance approvals" onPress={() => setApprovalInboxOpen(false)}>Close approvals</Button>}
        >
          <View style={{ gap: 16, paddingBottom: 8 }}>
            {financeActionError ? <InlineAlert tone="danger" message={financeActionError} /> : null}
            {approvalLoadError ? <InlineAlert tone="danger" message={approvalLoadError} /> : null}
            {financeActionNotice ? <InlineAlert tone="success" message={financeActionNotice} /> : null}
            <View style={{ gap: 4 }}>
              <BusinessSectionTitle title="Requests needing review" />
              <NKText tone="muted">Confirm the amount, source wallet, fees and reason before recording a decision.</NKText>
            </View>
            {financeRequests.length ? financeRequests.map((item) => (
              <Surface key={item.request_id} padding="md" style={{ gap: 12 }}>
                <AdminFinanceApprovalSummary
                  request={item}
                  sourceName={item.source_organization_id === organizationChoiceId
                    ? state.kind === "business" ? state.session?.organization_name ?? "Assigned organization" : "Assigned organization"
                    : "Assigned organization"}
                />
                <Button
                  fullWidth
                  accessibilityHint="Open the request details and choose whether to approve or reject it."
                  accessibilityLabel={`Review ${item.operation === "withdrawal" ? "withdrawal" : "internal transfer"} for ${formatMinorKes(item.amount_minor)}`}
                  disabled={financeActionBusy}
                  onPress={() => {
                    setApprovalInboxReturn(true);
                    setApprovalInboxOpen(false);
                    setApprovalDialogRequestId(item.request_id);
                    setApprovalStep(1);
                    setApprovalDecision(null);
                    setDecisionReason("");
                    setDecisionTotp("");
                    setFinanceActionError(null);
                  }}
                >Review this request</Button>
              </Surface>
            )) : approvalInboxLoaded && !approvalLoadError ? (
              <StateCard state="offline" title="No pending finance requests" message="Requests from this source wallet will appear here." />
            ) : !approvalLoadError ? <StateCard state="loading" title="Loading finance approvals" /> : null}
            <View style={{ gap: 4 }}>
              <BusinessSectionTitle title="Payout reconciliation" />
              <NKText tone="muted">Check a timed out or unclear withdrawal against M-Pesa.</NKText>
            </View>
            {financeReconciliations.length ? financeReconciliations.map((item) => (
              <Surface key={item.request.request_id} padding="md" style={{ gap: 12 }}>
                <NKText accessibilityRole="header" variant="label">
                  Withdrawal · {formatMinorKes(item.request.amount_minor)}
                </NKText>
                <NKText tone="muted">
                  {`Provider status · ${item.provider_state.replaceAll("_", " ")}`}
                </NKText>
                <NKText tone="muted">
                  {`Fee ${formatMinorKes(item.request.platform_fee_minor)} · total debit ${formatMinorKes(item.request.total_debit_minor)} · latest query ${item.latest_query_state?.replaceAll("_", " ") ?? "not queried"}`}
                </NKText>
                {item.latest_query_at ? <NKText tone="muted">Checked {new Date(item.latest_query_at).toLocaleString()}</NKText> : null}
                <Button
                  fullWidth
                  accessibilityLabel={item.query_pending
                    ? `Status query in progress for withdrawal ${formatMinorKes(item.request.amount_minor)}`
                    : `Query M-Pesa status for withdrawal ${formatMinorKes(item.request.amount_minor)}`}
                  variant="secondary"
                  loading={financeActionBusy}
                  disabled={financeActionBusy || item.query_pending}
                  onPress={() => {
                    setApprovalInboxReturn(true);
                    setApprovalInboxOpen(false);
                    setReconciliationDialogRequestId(item.request.request_id);
                    setReconciliationStep(1);
                    setReconciliationTotp("");
                    setFinanceActionError(null);
                  }}
                >{item.query_pending ? "Status query in progress" : "Query M-Pesa status"}</Button>
              </Surface>
            )) : (
              <StateCard state="empty" title="No payouts need reconciliation" message="Timed out or ambiguous withdrawals for this assigned scope will appear here." />
            )}
            <Button
              fullWidth
              variant="secondary"
              loading={financeActionBusy}
              disabled={financeActionBusy || !organizationChoiceId}
              onPress={() => {
                if (!organizationChoiceId) return;
                setFinanceActionBusy(true);
                setFinanceActionError(null);
                setApprovalInboxError(null);
                void Promise.all([
                  session.services.finance.readAdminFinanceRequests(organizationChoiceId),
                  session.services.finance.readAdminFinanceReconciliation(organizationChoiceId),
                ])
                  .then(([requests, reconciliations]) => {
                    setFinanceRequests(requests.items);
                    setFinanceReconciliations(reconciliations.items);
                  })
                  .catch((failure: unknown) => setApprovalInboxError({
                    scopeKey: financeScopeKey,
                    message: failure instanceof ApiError ? failure.message : "Finance approvals could not be refreshed.",
                  }))
                  .finally(() => setFinanceActionBusy(false));
              }}
            >Refresh approvals</Button>
          </View>
        </BottomSheet>
      ) : null}
      {approvalDialogRequestId ? (() => {
        const item = financeRequests.find((request) => request.request_id === approvalDialogRequestId);
        if (!item) return null;
        return (
          <BottomSheet
            visible
            title="Review finance request"
            onClose={closeApprovalDialog}
            dismissible={!financeActionBusy}
            size="large"
            footer={(
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button fullWidth variant="secondary" disabled={financeActionBusy} leading={<Ionicons name="chevron-back" size={16} color={theme.colors.primary} />} onPress={() => {
                    if (approvalStep > 1) { setApprovalStep(1); setDecisionTotp(""); setDecisionReason(""); }
                    else closeApprovalDialog();
                  }}>{approvalStep > 1 ? "Back" : "Close"}</Button>
                </View>
                <View style={{ flex: 2 }}>
                  <Button
                    fullWidth
                    loading={financeActionBusy}
                    disabled={financeActionBusy || (approvalStep === 1 ? approvalDecision === null : decisionTotp.length !== 6 || (approvalDecision === false && !decisionReason.trim()))}
                    trailing={approvalStep === 1 ? <Ionicons name="chevron-forward" size={16} color={theme.colors.onPrimary} /> : undefined}
                    onPress={() => {
                      if (approvalStep === 1) setApprovalStep(2);
                      else if (approvalDecision !== null) void decideFinanceRequest(item.request_id, approvalDecision);
                    }}
                  >{approvalStep === 1 ? "Continue" : approvalDecision ? "Approve request" : "Reject request"}</Button>
                </View>
              </View>
            )}
          >
            <View style={{ gap: 12 }}>
              <FinanceActionStepper step={approvalStep} total={2} label={approvalStep === 1 ? "Review request" : "Confirm decision"} />
              {financeActionError ? <InlineAlert tone="danger" message={financeActionError} /> : null}
              {approvalStep === 1 ? (
                <>
                  <AdminFinanceApprovalSummary
                    request={item}
                    sourceName={item.source_organization_id === organizationChoiceId
                      ? state.kind === "business" ? state.session?.organization_name ?? "Assigned organization" : "Assigned organization"
                      : "Assigned organization"}
                  />
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 128 }}><Button fullWidth accessibilityLabel="Approve this finance request" variant={approvalDecision === true ? "primary" : "secondary"} onPress={() => setApprovalDecision(true)}>Approve</Button></View>
                    <View style={{ flex: 1, minWidth: 128 }}><Button fullWidth accessibilityLabel="Reject this finance request" variant={approvalDecision === false ? "primary" : "secondary"} onPress={() => setApprovalDecision(false)}>Reject</Button></View>
                  </View>
                </>
              ) : (
                <>
                  <Surface padding="md" style={{ gap: 8 }}>
                    <NKText variant="label">
                      {`${approvalDecision ? "Approve" : "Reject"} ${item.operation === "withdrawal" ? "withdrawal" : "internal transfer"}`}
                    </NKText>
                    <NKText accessibilityRole="header" variant="title" numberOfLines={2} adjustsFontSizeToFit>
                      {formatMinorKes(item.amount_minor)}
                    </NKText>
                    <NKText tone="muted">{`Total source debit · ${formatMinorKes(item.total_debit_minor)}`}</NKText>
                    {item.justification ? <NKText tone="muted">{`Reason · ${item.justification}`}</NKText> : null}
                  </Surface>
                  {approvalDecision === false ? <TextField label="Reason for rejection" value={decisionReason} onChangeText={setDecisionReason} maxLength={240} editable={!financeActionBusy} /> : null}
                  <TOTPInput label="Authenticator code" value={decisionTotp} onChange={setDecisionTotp} length={6} disabled={financeActionBusy} />
                </>
              )}
            </View>
          </BottomSheet>
        );
      })() : null}
      {reconciliationDialogRequestId ? (() => {
        const item = financeReconciliations.find((row) => row.request.request_id === reconciliationDialogRequestId);
        if (!item) return null;
        return (
          <BottomSheet
            visible
            title="Query payout status"
            onClose={closeReconciliationDialog}
            dismissible={!financeActionBusy}
            size="half"
            footer={(
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}><Button fullWidth variant="secondary" disabled={financeActionBusy} leading={<Ionicons name="chevron-back" size={16} color={theme.colors.primary} />} onPress={() => {
                  if (reconciliationStep > 1) { setReconciliationStep(1); setReconciliationTotp(""); }
                  else closeReconciliationDialog();
                }}>{reconciliationStep > 1 ? "Back" : "Close"}</Button></View>
                <View style={{ flex: 2 }}><Button fullWidth loading={financeActionBusy} disabled={financeActionBusy || (reconciliationStep === 2 && reconciliationTotp.length !== 6)} trailing={reconciliationStep === 1 ? <Ionicons name="chevron-forward" size={16} color={theme.colors.onPrimary} /> : undefined} onPress={() => {
                  if (reconciliationStep === 1) setReconciliationStep(2);
                  else void queryWithdrawalStatus(item.request.request_id);
                }}>{reconciliationStep === 1 ? "Continue" : "Query M-Pesa status"}</Button></View>
              </View>
            )}
          >
            <View style={{ gap: 12 }}>
              <FinanceActionStepper step={reconciliationStep} total={2} label={reconciliationStep === 1 ? "Payout details" : "Confirm status query"} />
              {financeActionError ? <InlineAlert tone="danger" message={financeActionError} /> : null}
              {reconciliationStep === 1 ? <NKText tone="muted">{`Withdrawal ${formatMinorKes(item.request.amount_minor)} · Fee ${formatMinorKes(item.request.platform_fee_minor)} · Total ${formatMinorKes(item.request.total_debit_minor)} · Provider ${item.provider_state.replaceAll("_", " ")}`}</NKText> : <TOTPInput label="Authenticator code for status query" value={reconciliationTotp} onChange={setReconciliationTotp} length={6} disabled={financeActionBusy} />}
            </View>
          </BottomSheet>
        );
      })() : null}
      {showClientRequests ? (
        <Surface style={{ gap: 12 }}>
          <BusinessSectionTitle title="Finance requests" />
          {visibleClientRequests.length ? visibleClientRequests.map((item) => (
            <View style={{ gap: 8, borderBottomWidth: 1, borderColor: theme.colors.border, paddingVertical: 12 }} key={item.request_id}>
              <ClientActivityRow
                title={item.destination_account_number ?? (item.operation === "withdrawal" ? "Withdrawal" : "Internal transfer")}
                subtitle={item.operation === "withdrawal" ? "M-Pesa withdrawal" : "Wallet transfer"}
                amount={item.amount_minor}
                incoming={false}
                status={item.state.replaceAll("_", " ")}
                pending={["pending_approval", "approved", "processing", "needs_reconciliation"].includes(item.state)}
                onPress={() => setRequestDetailId(requestDetailId === item.request_id ? null : item.request_id)}
              />
              {requestDetailId === item.request_id ? (
                <View accessibilityRole="summary" style={{ gap: 8 }}>
              <NKText style={{ color: theme.colors.muted, }}>
              Fee {formatMinorKes(item.platform_fee_minor ?? "0")} · Total {formatMinorKes(item.total_debit_minor)} · {item.completed_approvals}/{item.required_approvals} approvals
              </NKText>
              {item.allocations && item.allocations.length > 1 ? item.allocations.map((leg, index) => (
                <NKText key={`${leg.destination_wallet_id}:${index}`} style={{ color: theme.colors.muted, }}>
                  Destination {index + 1} · {formatMinorKes(leg.amount_minor)}
                </NKText>
              )) : null}

                  <NKText style={{ color: theme.colors.muted, }}>
                    Reference {item.request_id} · created {new Date(item.created_at).toLocaleString()}
                  </NKText>
                  <ClientEmergencyReview key={item.request_id} payment={item} />
                  {item.operation === "withdrawal" && item.state === "posted" ? (() => {
                    const eligibility = reversalEligibility[item.request_id];
                    if (eligibility?.reversal) {
                      return (
                        <View style={{ gap: 8 }}>
                          <NKText style={{ color: theme.colors.foreground, fontWeight: "700" }}>
                            Reversal {eligibility.reversal.state.replaceAll("_", " ")}
                          </NKText>
                          <NKText style={{ color: theme.colors.muted, }}>
                            Full amount {formatMinorKes(eligibility.reversal.amount_minor)} · fee {formatMinorKes(eligibility.reversal.platform_fee_minor)} · total {formatMinorKes(eligibility.reversal.total_debit_minor)}
                          </NKText>
                        </View>
                      );
                    }
                    if (!eligibility?.eligible) return null;
                    const isReviewing = reversalPromptId === item.request_id;
                    return (
                      <View style={{ gap: 8, borderRadius: theme.radius.md, backgroundColor: theme.colors.inset, padding: theme.spacing.md }}>
                        <NKText style={{ color: theme.colors.foreground, }}>
                          A full reversal restores {formatMinorKes(item.total_debit_minor)} (withdrawal plus fee) only after Daraja confirms it. The request cannot be cancelled after it is sent.
                        </NKText>
                        {isReviewing ? (
                          <>
                            <Button
                              loading={financeActionBusy}
                              disabled={financeActionBusy}
                              onPress={() => void submitClientWithdrawalReversal(item.request_id)}>{"Request full reversal"}</Button>
                            <Button
                              variant="secondary"
                              disabled={financeActionBusy}
                              onPress={() => setReversalPromptId(null)}>{"Dismiss"}</Button>
                          </>
                        ) : (
                          <Button
                            variant="secondary"
                            disabled={financeActionBusy}
                            onPress={() => setReversalPromptId(item.request_id)}>{"Review full reversal"}</Button>
                        )}
                      </View>
                    );
                  })() : null}
                  {audience === "client" &&
                  item.operation === "withdrawal" &&
                  (item.state === "processing" || item.state === "needs_reconciliation") ? (
                    <View style={{ gap: 8, borderRadius: theme.radius.md, backgroundColor: theme.colors.inset, padding: theme.spacing.md }}>
                      <NKText style={{ color: theme.colors.foreground, }}>
                        The withdrawal is awaiting confirmation. Reserved funds stay in your wallet until M-Pesa confirms the result.
                      </NKText>
                      {clientStatusQueries[item.request_id] ? (
                        <NKText style={{ color: theme.colors.muted, }}>
                          Status check {clientStatusQueries[item.request_id]?.state.replaceAll("_", " ")} · request {clientStatusQueries[item.request_id]?.query_id}
                        </NKText>
                      ) : null}
                      <Button
                        variant="secondary"
                        disabled={financeActionBusy}
                        loading={financeActionBusy}
                        onPress={() => {
                          setClientStatusDialogRequestId(item.request_id);
                          setClientStatusStep(1);
                          setClientStatusQueryTotp("");
                          setFinanceActionError(null);
                        }}>{"Check M-Pesa status"}</Button>
                    </View>
                  ) : null}
                </View>
              ) : null}
              {item.state === "pending_approval" && item.operation === "internal_transfer" ? <Button variant="secondary" disabled={financeActionBusy} onPress={() => void cancelFinanceRequest(item.request_id)}>{"Cancel request"}</Button> : null}
            </View>
          )) : (
            <StateCard state="offline" title="No finance requests" message="Your transfer receipts, withdrawals and approval progress will appear here." />
          )}
        </Surface>
      ) : null}
      {clientStatusDialogRequestId ? (() => {
        const item = financeRequests.find((request) => request.request_id === clientStatusDialogRequestId);
        if (!item) return null;
        return (
          <BottomSheet
            visible
            title="Check M-Pesa status"
            onClose={closeClientStatusDialog}
            dismissible={!financeActionBusy}
            size="half"
            footer={(
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    fullWidth
                    variant="secondary"
                    disabled={financeActionBusy}
                    leading={<Ionicons name="chevron-back" size={16} color={theme.colors.primary} />}
                    onPress={() => {
                      if (clientStatusStep > 1) {
                        setClientStatusStep(1);
                        setClientStatusQueryTotp("");
                      } else closeClientStatusDialog();
                    }}
                  >{clientStatusStep > 1 ? "Back" : "Close"}</Button>
                </View>
                <View style={{ flex: 2 }}>
                  <Button
                    fullWidth
                    loading={financeActionBusy}
                    disabled={financeActionBusy || (clientStatusStep === 2 && !/^\d{6}$/.test(clientStatusQueryTotp))}
                    trailing={clientStatusStep === 1 ? <Ionicons name="chevron-forward" size={16} color={theme.colors.onPrimary} /> : undefined}
                    onPress={() => {
                      if (clientStatusStep === 1) setClientStatusStep(2);
                      else void requestClientWithdrawalStatusQuery(item.request_id);
                    }}
                  >{clientStatusStep === 1 ? "Continue" : "Check status"}</Button>
                </View>
              </View>
            )}
          >
            <View style={{ gap: 12 }}>
              <FinanceActionStepper step={clientStatusStep} total={2} label={clientStatusStep === 1 ? "Withdrawal details" : "Confirm status check"} />
              {financeActionError ? <InlineAlert tone="danger" message={financeActionError} /> : null}
              {clientStatusStep === 1 ? (
                <NKText tone="muted">
                  {`Check the provider result for this ${formatMinorKes(item.amount_minor)} withdrawal. Reserved funds remain in your wallet until a verified M-Pesa result arrives.`}
                </NKText>
              ) : (
                <TOTPInput label="Authenticator code" value={clientStatusQueryTotp} onChange={setClientStatusQueryTotp} length={6} disabled={financeActionBusy} />
              )}
            </View>
          </BottomSheet>
        );
      })() : null}
      <FinancePolicyManagement />
      <BranchEligibilityPolicyManagement />
      <DebitLimitPolicyManagement format={formatMinorKes} />
      <ProviderStatementManagement />
      <ProviderCaseManagement />
      <ReleaseAdminCases />
      <ReleaseAdminCapital format={formatMinorKes} renderPdfPage={renderEvidencePdfPage} />
      {audience === "admin" ? <ReleaseWelfare format={formatMinorKes} onContributed={refreshWelfareContribution} /> : null}
      <AdminEmergencyReviews />
      <ReleaseClientCases />
      {audience === "admin" && state.kind === "business" && state.session?.role === "cbo_admin" &&
        state.session.organization_id && state.session.capabilities.includes("finance.contribution.manage") ? (
          <>
            <MgrDisciplineQueue key={state.session.organization_id} audience="admin" organizationId={state.session.organization_id} />
            <MgrCboGuaranteeWork />
          </>
        ) : null}
      <CboSubscriptionSchedule format={formatMinorKes} />
      <CboSubscriptionApprovals format={formatMinorKes} />
      <ActivationFeeManagement format={formatMinorKes} parse={parseFinanceMinorUnits} onPaid={() => {
        void loadFinanceOverview().catch(() => {
          setFinanceActionError("Payment posted. Refresh Finance to update your wallet balance.");
        });
      }} />
      <PersonalSavings format={formatMinorKes} parse={parseFinanceMinorUnits} onFunded={() => {
        void loadFinanceOverview().catch(() => {
          setFinanceActionError("Savings funding posted. Refresh Finance to update your wallet balance.");
        });
      }} />
      <ClientOrganizationSavings format={formatMinorKes} parse={parseFinanceMinorUnits} onContributed={() => {
        void loadFinanceOverview().catch(() => {
          setFinanceActionError("The contribution posted. Refresh Finance to update your wallet balance.");
        });
      }} />
      <AdminOrganizationSavings format={formatMinorKes} />
      <ShareCapital format={formatMinorKes}
        availableMinor={overview?.wallet.owner_kind === "personal" ? overview.wallet.available_minor : undefined}
        onPosted={() => {
          void loadFinanceOverview().catch(() => {
            setFinanceActionError("Share purchase posted. Refresh Finance to update your wallet balance.");
          });
        }} />
      <ClientCapitalSettlement format={formatMinorKes} />
      <FixedDeposits format={formatMinorKes} parse={parseFinanceMinorUnits} onPosted={() => {
        void loadFinanceOverview().catch(() => {
          setFinanceActionError("Fixed deposit funded. Refresh Finance to update your wallet balance.");
        });
      }} />
      <GroupPenaltyManagement format={formatMinorKes} onPaid={() => {
        void loadFinanceOverview().catch(() => {
          setFinanceActionError("Payment posted. Refresh Finance to update your wallet balance.");
        });
      }} />
      <CboSubscriptionPolicyManagement formatAmount={formatMinorKes} parseAmount={parseFinanceMinorUnits} />
    </>
  );
}

type FinancePolicySheetAction =
  | { kind: "create_fee" }
  | { kind: "create_approval" }
  | { kind: "publish_fee" | "publish_approval"; policyId: string; version: number };

function FinancePolicyManagement() {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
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
  const [sheetAction, setSheetAction] = useState<FinancePolicySheetAction | null>(null);
  const [step, setStep] = useState(1);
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
      setSheetAction(null);
      setStep(1);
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

  function openPolicyAction(action: FinancePolicySheetAction) {
    setSheetAction(action);
    setStep(1);
    setTotpCode("");
    setError(null);
    setNotice(null);
  }

  function closePolicyAction() {
    if (loading) return;
    setSheetAction(null);
    setStep(1);
    setTotpCode("");
    setError(null);
  }

  function policyInputsValid() {
    if (sheetAction?.kind === "create_fee")
      return parseMinorUnits(thresholdKes) !== null && parseBasisPoints(ratePercent) !== null;
    if (sheetAction?.kind === "create_approval") {
      const threshold = approvalThresholdKes.trim() ? parseMinorUnits(approvalThresholdKes) : null;
      const extra = Number(additionalApprovals);
      return Number.isInteger(extra) && extra >= 0 && extra <= 10 &&
        !(threshold === null && approvalThresholdKes.trim()) &&
        ((threshold ?? 0) === 0) === (extra === 0) &&
        !(threshold === null && extra !== 0);
    }
    return sheetAction !== null;
  }

  function submitPolicyAction() {
    if (!sheetAction) return;
    if (step === 1) {
      if (!policyInputsValid()) {
        setError(sheetAction.kind === "create_fee"
          ? "Enter a valid KES threshold and a fee rate from 0% to 100%."
          : "Set both a positive KES threshold and 1–10 additional approvals, or leave both empty/zero.");
        return;
      }
      setStep(2);
      setError(null);
      return;
    }
    if (sheetAction.kind === "create_fee") {
      const threshold = parseMinorUnits(thresholdKes);
      const rate = parseBasisPoints(ratePercent);
      if (threshold === null || rate === null) return;
      void mutate(
        () => session.services.finance.createAdminFeePolicyDraft(
          { expected_version: nextVersion, threshold_minor: threshold, rate_basis_points: rate },
          createMobileIdempotencyKey(),
        ),
        "Fee policy draft saved.",
      );
    } else if (sheetAction.kind === "create_approval") {
      const threshold = approvalThresholdKes.trim() ? parseMinorUnits(approvalThresholdKes) : null;
      const extra = Number(additionalApprovals);
      if (threshold === null && approvalThresholdKes.trim() || !Number.isInteger(extra) || extra < 0 || extra > 10) return;
      const tiers = [
        { minimum_amount_minor: 0, additional_approvals: 0 },
        ...(threshold !== null && threshold > 0 && extra > 0
          ? [{ minimum_amount_minor: threshold, additional_approvals: extra }]
          : []),
      ];
      void mutate(
        () => session.services.finance.createAdminApprovalPolicyDraft(
          { expected_version: nextApprovalVersion, tiers },
          createMobileIdempotencyKey(),
        ),
        "Approval policy draft saved.",
      );
    } else {
      void mutate(
        () => session.services.finance.publishAdminFinancePolicy(
          sheetAction.kind === "publish_fee" ? "fee" : "approval",
          sheetAction.policyId,
          { expected_version: sheetAction.version },
          createMobileIdempotencyKey(),
        ),
        sheetAction.kind === "publish_fee" ? "Withdrawal fee policy published." : "Approval policy published.",
      );
    }
  }

  return (
    <>
      <BusinessSectionTitle title="Finance policy management" />
      <NKText variant="body">
        Platform finance settings. Every change is versioned and requires a fresh authenticator code.
      </NKText>
      {currentFee ? (
        <Surface style={{ gap: 12 }}>
          <NKText variant="label">
            Published withdrawal fee · v{currentFee.version}
          </NKText>
          <NKText variant="caption">
            Free through KES {formatMinorKes(currentFee.threshold_minor ?? "0")} · {((currentFee.rate_basis_points ?? 0) / 100).toFixed(2)}% above the threshold
          </NKText>
        </Surface>
      ) : null}
      {feePolicies.map((policy) => (
        <Surface key={policy.policy_id} style={{ gap: 12 }}>
          <NKText variant="body">
            Withdrawal fee v{policy.version} · {policy.state}
          </NKText>
          {policy.state === "draft" ? (
            <Button
              loading={loading}
              disabled={loading}
              onPress={() => openPolicyAction({
                kind: "publish_fee",
                policyId: policy.policy_id,
                version: policy.version,
              })}
            >Publish fee policy</Button>
          ) : null}
        </Surface>
      ))}
      {!feeDraft ? (
        <Button
          fullWidth
          variant="secondary"
          disabled={loading}
          onPress={() => openPolicyAction({ kind: "create_fee" })}
        >Configure withdrawal fee</Button>
      ) : null}
      {currentApproval ? (
        <Surface style={{ gap: 12 }}>
          <NKText variant="label">
            Published source approvals · v{currentApproval.version}
          </NKText>
          {(currentApproval.tiers ?? []).map((tier) => (
            <NKText
              key={`${currentApproval.policy_id}:${tier.minimum_amount_minor}`}
              variant="caption"
            >
              From KES {formatMinorKes(tier.minimum_amount_minor)} · {tier.additional_approvals} additional approval(s)
            </NKText>
          ))}
        </Surface>
      ) : null}
      {approvalPolicies.map((policy) => (
        <Surface key={policy.policy_id} style={{ gap: 12 }}>
          <NKText variant="body">
            Source approvals v{policy.version} · {policy.state}
          </NKText>
          {policy.state === "draft" ? (
            <Button
              loading={loading}
              disabled={loading}
              onPress={() => openPolicyAction({
                kind: "publish_approval",
                policyId: policy.policy_id,
                version: policy.version,
              })}
            >Publish approval policy</Button>
          ) : null}
        </Surface>
      ))}
      {!approvalDraft ? (
        <Button
          fullWidth
          variant="secondary"
          disabled={loading}
          onPress={() => openPolicyAction({ kind: "create_approval" })}
        >Configure source approvals</Button>
      ) : null}
      {error && !sheetAction ? <InlineAlert message={error} tone="danger" /> : null}
      {notice ? <InlineAlert message={notice} tone="success" /> : null}
      <BottomSheet
        visible={sheetAction !== null}
        title={sheetAction?.kind === "create_fee"
          ? "Configure withdrawal fee"
          : sheetAction?.kind === "create_approval"
            ? "Configure source approvals"
            : sheetAction?.kind === "publish_fee"
              ? "Publish withdrawal fee"
              : "Publish source approvals"}
        onClose={closePolicyAction}
        dismissible={!loading}
        size="large"
        footer={sheetAction ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button
                fullWidth
                variant="secondary"
                disabled={loading}
                leading={<Ionicons name="chevron-back" size={16} color={theme.colors.primary} />}
                onPress={() => {
                  if (step > 1) {
                    setStep(1);
                    setTotpCode("");
                    setError(null);
                  } else closePolicyAction();
                }}
              >{step > 1 ? "Back" : "Close"}</Button>
            </View>
            <View style={{ flex: 2 }}>
              <Button
                fullWidth
                loading={loading}
                disabled={loading || (step === 1 ? !policyInputsValid() : !/^\d{6}$/.test(totpCode))}
                trailing={step === 1 ? <Ionicons name="chevron-forward" size={16} color={theme.colors.onPrimary} /> : undefined}
                onPress={submitPolicyAction}
              >{step === 1
                ? "Review"
                : sheetAction.kind === "create_fee"
                  ? "Save fee draft"
                  : sheetAction.kind === "create_approval"
                    ? "Save approval draft"
                    : sheetAction.kind === "publish_fee"
                      ? "Publish fee policy"
                      : "Publish approval policy"}</Button>
            </View>
          </View>
        ) : null}
      >
        {sheetAction ? (
          <View style={{ gap: 12 }}>
            <FinanceActionStepper
              step={step}
              total={2}
              label={step === 1 ? "Policy details" : "Confirm with authenticator"}
            />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {step === 1 && sheetAction.kind === "create_fee" ? (
              <>
                <TextField label="Free withdrawal threshold (KES)" value={thresholdKes} onChangeText={setThresholdKes} keyboardType="decimal-pad" />
                <TextField label="Fee above threshold (%)" value={ratePercent} onChangeText={setRatePercent} keyboardType="decimal-pad" />
              </>
            ) : null}
            {step === 1 && sheetAction.kind === "create_approval" ? (
              <>
                <TextField label="Threshold for extra source approvals (KES)" value={approvalThresholdKes} onChangeText={setApprovalThresholdKes} keyboardType="decimal-pad" />
                <TextField label="Additional approvals at threshold" value={additionalApprovals} onChangeText={setAdditionalApprovals} keyboardType="number-pad" />
              </>
            ) : null}
            {step === 1 && (sheetAction.kind === "publish_fee" || sheetAction.kind === "publish_approval") ? (
              <NKText variant="body" tone="muted">
                {`Review version ${sheetAction.version}. Publishing replaces the current ${sheetAction.kind === "publish_fee" ? "withdrawal fee" : "source approval"} policy.`}
              </NKText>
            ) : null}
            {step === 2 ? (
              <>
                <NKText variant="body" tone="muted">
                  {sheetAction.kind === "create_fee"
                    ? `Free through KES ${thresholdKes} · ${ratePercent}% above the threshold.`
                    : sheetAction.kind === "create_approval"
                      ? `Extra source approvals: ${additionalApprovals} at KES ${approvalThresholdKes || "0"}.`
                      : `Publish the selected ${sheetAction.kind === "publish_fee" ? "withdrawal fee" : "source approval"} policy, version ${sheetAction.version}.`}
                </NKText>
                <TOTPInput label="Authenticator code" value={totpCode} onChange={setTotpCode} length={6} disabled={loading} />
              </>
            ) : null}
          </View>
        ) : null}
      </BottomSheet>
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

function MobileSessionManagement({
  onNavigate,
}: {
  onNavigate: (screen: MobileBusinessDestination) => void;
}) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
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
      <Surface
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          backgroundColor: theme.colors.inset,
        }}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 13,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.colors.surface,
          }}
        >
          <Ionicons
            color={theme.colors.primary}
            name="shield-checkmark-outline"
            size={22}
          />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <NKText variant="label">Your account is protected</NKText>
          <NKText variant="caption" tone="muted">
            Authenticator verification is required for sensitive actions.
          </NKText>
        </View>
        <Ionicons
          color={theme.colors.success}
          name="checkmark-circle-outline"
          size={20}
        />
      </Surface>

      <SettingsRowsGroup
        title="Security methods"
        items={[
          {
            label: "Authenticator app",
            description: "MFA · Used to verify sensitive actions",
            icon: "key-outline",
            disabled: true,
          },
          {
            label: "Wallet PIN",
            description: "Required for sensitive transactions",
            icon: "lock-closed-outline",
            onPress: () => onNavigate("wallet-pin"),
          },
          {
            label: "Recovery codes",
            description: "Account recovery is available during sign in",
            icon: "document-text-outline",
            disabled: true,
          },
        ]}
      />

      <BusinessSectionTitle title="Signed-in devices" />
      <NKText
        style={{
          color: theme.colors.muted,
          fontSize: 13,
          lineHeight: 19,
        }}
      >
        Review devices that have signed in to this account. Revoking a device
        ends its access. This device stays signed in while you review others.
      </NKText>
      {error ? (
        <StateCard
          state="error"
          title="Session information unavailable"
          message={error}
          onAction={() => {
            void load();
          }}
         actionLabel="Try again"/>
      ) : null}
      {loading ? (
        <StateCard
          state="loading"
          title="Loading sessions"
          message="Checking the sessions registered for this account."
        />
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <StateCard
          state="empty"
          title="No active business sessions"
          message="There are no business sessions to show for this account."
        />
      ) : null}
      {items.map((item) => {
        const isCurrent = item.session_id === currentId;
        return (
          <Surface key={item.session_id} style={{ gap: 12 }}>
            <NKText
              style={{
                color: theme.colors.foreground,
                fontSize: 17,
              }}
            >
              {isCurrent
                ? "This device"
                : (item.device_label ??
                  (item.device_platform
                    ? `${item.device_platform} device`
                    : "Signed-in device"))}
            </NKText>
            <NKText
              style={{
                color: theme.colors.muted,
                fontSize: 13,
              }}
            >
              {`${item.status.replaceAll("_", " ")} · ${item.audience === "client" ? "Client" : "Admin"} · ${new Date(item.created_at).toLocaleDateString()}`}
            </NKText>
            {item.status === "active" && !isCurrent ? (
              <Button
                variant="secondary"
                loading={busyId === item.session_id}
                disabled={busyId !== null && busyId !== item.session_id}
                onPress={() => {
                  void revoke(item.session_id);
                }}>{"Revoke session"}</Button>
            ) : null}
          </Surface>
        );
      })}
      {activeCount > 1 ? (
        <Button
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
          }}>{"Sign out on all devices"}</Button>
      ) : null}
      <InlineAlert message="Session details come from the account API. This screen does not expose access or refresh tokens." />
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

const officialKraPinChecker = "https://itax.kra.go.ke/KRA-Portal/pinChecker.htm?actionCode=loadPage";

function MobileKycReview({ renderPdfPage }: { renderPdfPage?: PrivateKycPdfRenderer }) {
  const session = useMobileSession();
  const [organizations, setOrganizations] = useState<WorkspaceView["organizations"]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [cases, setCases] = useState<KycPendingResponse["cases"]>([]);
  const [scopeLoading, setScopeLoading] = useState(true);
  const [queueLoading, setQueueLoading] = useState(false);
  const [subjectId, setSubjectId] = useState("");
  const [snapshot, setSnapshot] = useState<KycReviewView | null>(null);
  const [preview, setPreview] = useState<{ uri: string; document: KycDocumentView; pageIndex: number } | null>(null);
  const [showIdentifiers, setShowIdentifiers] = useState(false);
  const [manualKraCheck, setManualKraCheck] = useState(false);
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
    operation.current += 1;
    setBusy(false);
    setSnapshot(null);
    setSubjectId("");
    setShowIdentifiers(false);
    setManualKraCheck(false);
    setPreview(null);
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
        operation.current += 1;
        setBusy(false);
        setPreview(null);
        setPending(null);
        setShowIdentifiers(false);
        setManualKraCheck(false);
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
        setPreview(null);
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

  function openDocument(document: KycDocumentView, pageIndex = 0) {
    setPreview(null);
    setPending(null);
    void run(async (current) => {
      const pdf = document.media_type === "application/pdf";
      if (pdf && (!renderPdfPage || !document.page_count)) {
        setError("Private PDF preview is unavailable in this app. Use the authorized KYC reviewer to inspect this file.");
        return;
      }
      const result = await session.downloadAdminKycDocument(document.id);
      if (!result) return;
      try {
        if (!current()) return;
        if (result.mediaType !== document.media_type) throw new Error("Unexpected KYC media type.");
        const uri = result.mediaType === "application/pdf"
          ? await renderPdfPage!(result.data, pageIndex)
          : imageAsDataUri(result.data, result.mediaType);
        if (current()) setPreview({ uri, document, pageIndex });
      } finally {
        new Uint8Array(result.data).fill(0);
      }
    });
  }

  function decideKraPin(decision: "verified" | "needs_changes") {
    if (!snapshot || !manualKraCheck || snapshot.kra_pin_status !== "pending_verification") return;
    void run(async (current) => {
      const result = await session.reviewAdminKraPin(subjectId, {
        decision,
        expected_revision: snapshot.revision,
        reason_code: decision === "verified" ? "kra_pin_checker_active" : "kra_pin_checker_mismatch",
        manual_check_completed: true,
      });
      if (!current() || !result) return;
      setSnapshot({ ...snapshot, ...result });
      setPreview(null);
      setManualKraCheck(false);
      setShowIdentifiers(false);
    });
  }

  if (!authorized)
    return (
      <StateCard
        state="offline"
        title="KYC review is not available for this account"
        message="Use an admin workspace with KYC review access."
      />
    );

  return (
    <View style={{ gap: 16 }}>
      <BusinessSectionTitle title="Organization scope" />
      {organizations.map((organization) => (
        <Button
          key={organization.id}
          accessibilityLabel={`${organization.name}, ${organization.kind}`}
          disabled={busy}
          variant={organization.id === organizationId ? "primary" : "secondary"}
          onPress={() => setOrganizationId(organization.id)}>{`${organization.name} · ${organization.kind}`}</Button>
      ))}
      {scopeLoading ? (
        <StateCard
          state="loading"
          title="Loading review scopes"
          message="Loading organization scopes available to this Admin."
        />
      ) : organizations.length === 0 ? (
        <StateCard
          state="empty"
          title="No review scopes available"
          message="This Admin workspace has no organization scopes to review."
        />
      ) : null}
      <BusinessSectionTitle title="Pending identity reviews" />
      {queueLoading ? (
        <StateCard
          state="loading"
          title="Loading pending reviews"
          message="Finding submitted identity documents in this scope."
        />
      ) : cases.length === 0 && organizationId ? (
        <StateCard
          state="empty"
          title="No pending reviews"
          message="There are no submitted identity documents in this organization scope."
        />
      ) : (
        cases.map((item) => (
          <Button
            key={item.subject_id}
            accessibilityLabel={`Open pending review for ${item.subject_id}`}
            disabled={busy}
            variant="secondary"
            onPress={() => {
              setSubjectId(item.subject_id);
              void run(async (current) => {
                const result = await session.readAdminKyc(item.subject_id);
                if (!current() || !result) return;
                setSnapshot(result);
                setPreview(null);
                setPending(null);
                setShowIdentifiers(false);
                setManualKraCheck(false);
              });
            }}>{`${item.subject_id} · ${item.document_count} document${item.document_count === 1 ? "" : "s"}`}</Button>
        ))
      )}
      {snapshot ? (
        <>
          <BusinessSectionTitle title="Identity documents" />
          <InlineAlert
            message={`Status: ${snapshot.status.replaceAll("_", " ")} · revision ${snapshot.revision}`}
          />
          {snapshot.documents.length === 0 ? (
            <StateCard
              state="offline"
              title="No documents to review"
              message="This member has not submitted any identity documents."
            />
          ) : (
            snapshot.documents.map((document) => (
              <Button
                key={document.id}
                disabled={busy}
                variant="secondary"
                onPress={() => openDocument(document)}>{`View ${document.document_type.replaceAll("_", " ")}`}</Button>
            ))
          )}
          {preview ? (
            <>
              <Image
                accessibilityLabel="Private identity document"
                resizeMode="contain"
                source={{ uri: preview.uri }}
                style={{ width: "100%", height: 420 }}
              />
              {preview.document.media_type === "application/pdf" && preview.document.page_count ? (
                <>
                  <NKText>{`Page ${preview.pageIndex + 1} of ${preview.document.page_count}`}</NKText>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Button disabled={busy || preview.pageIndex === 0} variant="secondary" onPress={() => openDocument(preview.document, preview.pageIndex - 1)}>Previous page</Button>
                    <Button disabled={busy || preview.pageIndex + 1 >= preview.document.page_count} variant="secondary" onPress={() => openDocument(preview.document, preview.pageIndex + 1)}>Next page</Button>
                  </View>
                </>
              ) : null}
              <Button onPress={() => setPreview(null)} variant="secondary">Hide private document</Button>
            </>
          ) : null}
          {snapshot.national_id_number || snapshot.passport_number || snapshot.kra_pin ? (
            <Surface style={{ gap: 8 }}>
              <Button variant="secondary" onPress={() => setShowIdentifiers(!showIdentifiers)}>{showIdentifiers ? "Hide submitted identifiers" : "Show submitted identifiers"}</Button>
              {showIdentifiers ? (
                <>
                  {snapshot.national_id_number ? <NKText>{`National ID: ${snapshot.national_id_number}`}</NKText> : null}
                  {snapshot.passport_number ? <NKText>{`Passport: ${snapshot.passport_number}`}</NKText> : null}
                  {snapshot.kra_pin ? <NKText>{`KRA PIN: ${snapshot.kra_pin}`}</NKText> : null}
                </>
              ) : null}
            </Surface>
          ) : null}
          {snapshot.kra_pin_status === "pending_verification" && snapshot.has_kra_pin_certificate ? (
            <Surface style={{ gap: 8 }}>
              <BusinessSectionTitle title="Manual KRA PIN review" />
              <Button variant="secondary" disabled={busy} onPress={() => void run(async () => { await Linking.openURL(officialKraPinChecker); })}>Open official KRA PIN Checker</Button>
              <OnboardingCheckbox checked={manualKraCheck} onChange={setManualKraCheck} disabled={busy} label="I compared the PIN and certificate with the official checker" />
              <Button disabled={busy || !manualKraCheck} onPress={() => decideKraPin("verified")}>Verify KRA PIN</Button>
              <Button variant="secondary" disabled={busy || !manualKraCheck} onPress={() => decideKraPin("needs_changes")}>Request KRA corrections</Button>
            </Surface>
          ) : null}
          {snapshot.documents.length > 0 ? (
            <>
              <BusinessSectionTitle title="Review decision" />
              {(Object.keys(kycDecisions) as KycDecision[]).map((decision) => (
                <Button
                  key={decision}
                  disabled={busy || (decision === "verified" && !!snapshot.kra_pin && snapshot.kra_pin_status !== "verified")}
                  variant="secondary"
                  onPress={() => setPending(decision)}>{kycDecisions[decision].label}</Button>
              ))}
              {pending ? (
                <Surface style={{ gap: 12 }}>
                  <NKText variant="body">
                    {kycDecisions[pending].description} This decision is recorded in the audit trail.
                  </NKText>
                  <Button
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
                        setSnapshot({ ...snapshot, ...result });
                        setPending(null);
                        setShowIdentifiers(false);
                        setPreview(null);
                      });
                    }}>{"Confirm review decision"}</Button>
                  <Button
                    disabled={busy}
                    onPress={() => setPending(null)}
                    variant="secondary">{"Cancel review decision"}</Button>
                </Surface>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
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
      <StateCard
        state="offline"
        title="Audit trail is not available for this account"
        message="Use an Admin workspace with audit-read access."
      />
    );

  return (
    <View style={{ gap: 16 }}>
      <BusinessSectionTitle title="Organization scope" />
      {organizations.map((organization) => (
        <Button
          key={organization.id}
          accessibilityLabel={`${organization.name}, ${organization.kind}`}
          variant={organization.id === organizationId ? "primary" : "secondary"}
          onPress={() => setOrganizationId(organization.id)}>{`${organization.name} · ${organization.kind}`}</Button>
      ))}
      {loading ? (
        <StateCard
          state="loading"
          title="Loading audit events"
          message="Loading recent records for this organization scope."
        />
      ) : events.length === 0 ? (
        <StateCard
          state="empty"
          title="No audit events in this scope"
          message="Recent scoped security and management actions will appear here."
        />
      ) : (
        events.map((event) => (
          <Surface key={event.id} style={{ gap: 12 }}>
            <NKText variant="heading">
              {event.action}
            </NKText>
            <NKText variant="body">
              {`${event.outcome} · ${event.resource_type} · ${new Date(event.occurred_at).toLocaleString()}`}
            </NKText>
            <NKText variant="caption">
              {Object.entries(event.details)
                .map(([key, value]) => `${key}: ${String(value)}`)
                .join(" · ")}
            </NKText>
          </Surface>
        ))
      )}
      {error ? <InlineAlert message={error} tone="danger" /> : null}
    </View>
  );
}

function MobileNotificationInbox() {
  const session = useMobileSession();
  const [inbox, setInbox] = useState<NotificationInboxResponse | null>(null);
  const [mgrNotice, setMgrNotice] = useState<{ id: string; kind: NonNullable<ReturnType<typeof mgrMemberNoticeKind>> }>();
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
      <StateCard
        state="offline"
        title="Notifications are not available for this session"
        message="Sign in to the matching Client or Admin workspace to view account notices."
      />
    );

  return (
    <View style={{ gap: 16 }}>
      <BusinessSectionTitle
        title={inbox ? `${inbox.unread_count} unread notifications` : "Account notifications"}
      />
      {inbox && inbox.unread_count > 0 ? (
        <Button
          disabled={busyId !== null}
          loading={busyId === "all"}
          onPress={() => void markAllRead()}>{"Mark all as read"}</Button>
      ) : null}
      {loading ? (
        <StateCard
          state="loading"
          title="Loading notifications"
          message="Loading account security notices for this session."
        />
      ) : error && !inbox ? (
        <StateCard
          state="error"
          title="Notifications could not be loaded"
          message={error}
          onAction={() => void load()}
         actionLabel="Try again"/>
      ) : inbox?.items.length === 0 ? (
        <StateCard
          state="empty"
          title="No notifications yet"
          message="Account updates and security notices will appear here."
        />
      ) : (
        inbox?.items.map((item) => {
          const kind = session.audience === "client" ? mgrMemberNoticeKind(item.notice_kind) : undefined;
          return (
          <Surface key={item.id} style={{ gap: 12 }}>
            <NKText variant="heading" accessibilityRole="header">
              {item.title}
            </NKText>
            <NKText variant="caption">
              {`${item.category} · ${item.severity}`}
            </NKText>
            <NKText variant="body">{item.message}</NKText>
            <NKText variant="caption">
              {`${new Date(item.created_at).toLocaleString()} · ${item.read_at ? "Read" : "Unread"}`}
            </NKText>
            {kind ? <Button variant="secondary" onPress={() => setMgrNotice({ id: item.id, kind })}>Review notice</Button> : null}
            {!item.read_at ? (
              <Button
                accessibilityLabel={`Mark ${item.title} as read`}
                disabled={busyId !== null}
                loading={busyId === item.id}
                variant="secondary"
                onPress={() => void markOneRead(item.id)}>{"Mark as read"}</Button>
            ) : null}
            <Button
              accessibilityLabel={`Archive ${item.title}`}
              disabled={busyId !== null}
              loading={busyId === item.id}
              variant="secondary"
              onPress={() => void archiveOne(item.id)}>{"Archive"}</Button>
          </Surface>
          );
        })
      )}
      {error && inbox ? <InlineAlert message={error} tone="danger" /> : null}
      {mgrNotice ? <MgrMemberNotice key={mgrNotice.id} {...mgrNotice} close={() => setMgrNotice(undefined)} /> : null}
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
      <BusinessSectionTitle title="Your active workspaces" />
      <NKText variant="body">
        Choose one workspace for this sign-in. Your access stays limited to that
        workspace. Switching requires a fresh authenticator code and ends this
        device’s current session.
      </NKText>
      {error ? (
        <StateCard
          state="error"
          title="Workspace switch unavailable"
          message={error}
          onAction={() => void load()}
         actionLabel="Try again"/>
      ) : choices === null ? (
        <StateCard
          state="loading"
          title="Loading workspaces"
          message="Checking your current access."
        />
      ) : choices.length === 0 ? (
        <StateCard
          state="empty"
          title="No active workspaces"
          message="Ask an administrator to review your access."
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
            <Surface key={`${choice.reference.kind}:${choice.reference.id}`} style={{ gap: 12 }}>
              <PersonCard
                person={{
                  id: `${choice.reference.kind}:${choice.reference.id}`,
                  name: title,
                  subtitle: choice.role.replaceAll("_", " "),
                  roleLabel: currentChoice ? "Current workspace" : selectedChoice ? "Selected" : "Available",
                }}
                selected={currentChoice || selectedChoice}
                onPress={() => {
                  if (!currentChoice) {
                    setSelected(choice);
                    setError(null);
                  }
                }}
              />
              {currentChoice ? (
                <InlineAlert message="Current workspace" tone="info" />
              ) : (
                <Button
                  variant={selectedChoice ? "primary" : "secondary"}
                  disabled={busy}
                  onPress={() => {
                    setSelected(choice);
                    setError(null);
                  }}>{selectedChoice ? "Selected" : "Choose workspace"}</Button>
              )}
            </Surface>
          );
        })
      )}
      {selected && !isCurrent(selected) ? (
        <>
          <TOTPInput label="Fresh authenticator code" value={code} onChange={(value) =>
              setCode(value.replace(/[^0-9]/g, "").slice(0, 6))
            } length={6} disabled={busy} />
          <Button
            loading={busy}
            disabled={busy || !/^\d{6}$/.test(code)}
            onPress={() => void switchWorkspace()}>{"Switch workspace"}</Button>
        </>
      ) : null}
      <Button
        variant="secondary"
        disabled={busy}
        onPress={() => onNavigate("settings")}>{"Back to settings"}</Button>
    </View>
  );
}

function ProfilePhoto({ profile, onChanged, onRefresh }: {
  profile: ProfileView;
  onChanged: (avatar: ProfileAvatarView | null) => void;
  onRefresh: () => Promise<void>;
}) {
  const session = useMobileSession();
  const [preview, setPreview] = useState<{ id: string; uri: string } | null>(null);
  const [absentVersion, setAbsentVersion] = useState<number | null>(null);
  const [retryVersion, setRetryVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const avatarId = profile.avatar?.id;
  const revision = profile.avatar?.version ?? absentVersion;
  useEffect(() => {
    let active = true;
    if (avatarId) {
      setAbsentVersion(null);
      void session.readBusinessProfileAvatar(avatarId).then((image) => {
        if (active && image) setPreview({ id: avatarId, uri: imageAsDataUri(image.data, image.mediaType) });
      }).catch(() => {
        if (active) setPreview(null);
      });
    } else {
      setPreview(null);
      void session.readBusinessProfileAvatarVersion().then((result) => {
        if (active && result) setAbsentVersion(result.version);
      }).catch(() => {
        if (active) setError("Unable to load your profile photo status. Please retry.");
      });
    }
    return () => { active = false; };
  }, [avatarId, retryVersion, session.services]);

  async function update(remove: boolean) {
    if (inFlight.current || revision === null) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (remove) {
        const result = await session.removeBusinessProfileAvatar(revision);
        if (result) {
          setAbsentVersion(result.version);
          onChanged(null);
        }
      } else {
        const image = await pickPrivateDocument();
        if (!image) return;
        const result = await session.uploadBusinessProfileAvatar(revision, image);
        if (result) onChanged(result);
      }
      setConfirmRemoval(false);
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === "profile_avatar_revision_conflict") {
        setConfirmRemoval(false);
        setAbsentVersion(null);
        await onRefresh();
        setRetryVersion((value) => value + 1);
        setError("Your saved photo changed. Review the current photo and retry.");
      } else {
        setError(failure instanceof ApiError || failure instanceof PrivateDocumentError
          ? failure.message
          : "Unable to update your profile photo. Please retry.");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <NKText variant="label">Profile photo</NKText>
      {preview && preview.id === avatarId ? (
        <Image source={{ uri: preview.uri }} accessibilityRole="image" accessibilityLabel="Your profile photo" accessible resizeMode="cover" style={{ width: 64, height: 64, borderRadius: 32 }} />
      ) : null}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
      {confirmRemoval ? (
        <>
          <Button tone="danger" disabled={busy} loading={busy} onPress={() => void update(true)}>Confirm removal</Button>
          <Button variant="secondary" disabled={busy} onPress={() => setConfirmRemoval(false)}>Keep profile photo</Button>
        </>
      ) : (
        <>
          <Button variant="secondary" disabled={busy || revision === null} loading={busy} onPress={() => void update(false)}>{avatarId ? "Change profile photo" : "Add profile photo"}</Button>
          {revision === null && error ? <Button variant="outline" onPress={() => {
            setError(null);
            setRetryVersion((value) => value + 1);
          }}>Retry photo status</Button> : null}
          {avatarId ? <Button variant="outline" disabled={busy} onPress={() => setConfirmRemoval(true)}>Remove profile photo</Button> : null}
        </>
      )}
    </View>
  );
}

function BusinessPage({
  screen,
  initialFinanceAction,
  initialGrowCategory,
  onNavigate,
  renderKycPdfPage,
}: {
  screen: Exclude<MobileBusinessScreenName, "home">;
  initialFinanceAction?: MobileFinanceAction;
  initialGrowCategory?: "goals" | "contributions";
  onNavigate: MobileBusinessNavigation;
  renderKycPdfPage?: PrivateKycPdfRenderer;
}) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
  const [growActionMenu, setGrowActionMenu] = useState<ReactNode | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showKyc, setShowKyc] = useState(false);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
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
    void load();
    return () => {
      generation.current++;
    };
  }, [needsWorkspace, session.services]);
  useEffect(() => {
    const profile = workspace?.profile;
    if (!profile) return;
    setFirstName(profile.first_name);
    setMiddleName(profile.middle_name ?? "");
    setLastName(profile.last_name);
    setPhone(profile.phone);
  }, [workspace?.profile?.revision]);
  function updateProfilePhoto(avatar: ProfileAvatarView | null) {
    setWorkspace((current) => current?.profile ? {
      ...current,
      profile: { ...current.profile, avatar },
    } : current);
  }
  function closeKyc() {
    setShowKyc(false);
    void load();
  }
  async function savePersonalDetails() {
    const profile = workspace?.profile;
    if (!profile || profileSaving) return;
    setProfileSaving(true);
    setProfileError(null);
    try {
      await session.saveBusinessProfile({
        first_name: firstName.trim(),
        middle_name: middleName.trim() || null,
        last_name: lastName.trim(),
        phone: phone.trim(),
        expected_revision: profile.revision,
      });
      await load();
      setProfileEditorOpen(false);
    } catch (failure) {
      setProfileError(
        failure instanceof ApiError && failure.code === "profile_revision_conflict"
          ? "Your profile changed in another session. Reload the account before saving again."
          : failure instanceof ApiError
            ? failure.message
            : "Unable to save your personal details. Please retry.",
      );
    } finally {
      setProfileSaving(false);
    }
  }
  const titles = {
    finance: "Finance",
    community: "Community",
    grow: "Grow",
    settings: "Settings",
    notifications: "Notifications",
    account: "Personal account",
    "wallet-pin": "Wallet PIN",
    security: "Security center",
    "kyc-review": "KYC review",
    audit: "Audit trail",
    "invite-member": "Invitation management",
    "workspace-switcher": "Switch workspace",
    support: "Help & support",
  };
  const subtitles = {
    finance:
      session.audience === "client"
        ? "Everything your money needs, in one place."
        : "See funds, transfers and approvals in one place.",
    community:
      session.audience === "client"
        ? "Stay connected to your group and the people in it."
        : "Manage people and organizations in your assigned scope.",
    grow:
      session.audience === "client"
        ? "Save, participate and build together."
        : "Manage programs, participation and escrow with confidence.",
    settings: "Everything personal, secure and in your control.",
    notifications:
      session.audience === "client"
        ? "Account security notices for this Client session."
        : "Account security notices for this Admin session.",
    account: "Your personal details and optional identity documents.",
    "wallet-pin": "Protect your individual transactions.",
    security: "Review the safeguards protecting your account and money.",
    "kyc-review": "Inspect private documents and record an authorized review decision.",
    audit: "Review actions recorded across your assigned scope.",
    "invite-member": "Invite people into an organization you manage.",
    "workspace-switcher": "Choose an active workspace for this sign-in.",
    support:
      session.audience === "client"
        ? "Open a private case or continue a conversation with support."
        : "Review and respond to cases in your authorized platform scope.",
  };
  const activeSession =
    session.state.kind === "business" ? session.state.session : null;
  const activeTab: MobileTab | "action" =
    session.audience === "admin"
      ? screen === "finance"
        ? "finance"
        : screen === "community"
          ? "community"
          : screen === "grow"
            ? "action"
            : screen === "settings" || screen === "notifications" || screen === "account" || screen === "wallet-pin" || screen === "security" || screen === "kyc-review" || screen === "audit" || screen === "invite-member" || screen === "workspace-switcher" || screen === "support"
              ? "settings"
              : "home"
      : screen === "notifications" || screen === "account" || screen === "wallet-pin" || screen === "security" || screen === "kyc-review" || screen === "audit" || screen === "invite-member" || screen === "workspace-switcher" || screen === "support"
        ? "settings"
        : screen;
  const pageTitle =
    screen === "finance"
      ? session.audience === "client"
        ? "My wallet"
        : "Finance overview"
      : screen === "grow"
        ? session.audience === "client"
          ? "Grow"
          : "Grow your community."
        : titles[screen];
  return (
    <MobileBusinessShell
      pageAction={screen === "grow" && session.audience === "client" ? growActionMenu : undefined}
      activeTab={activeTab}
      audience={session.audience}
      title={pageTitle}
      subtitle={subtitles[screen]}
      eyebrow={
        screen === "finance"
          ? session.audience === "client" ? "PERSONAL FINANCES" : "ORGANIZATION MONEY"
          : screen === "grow"
            ? session.audience === "client" ? "YOUR FUTURE" : "PROGRAMS & PARTICIPATION"
            : screen === "settings"
              ? "YOUR ACCOUNT"
              : screen === "security"
                ? "ACCOUNT PROTECTION"
              : screen === "community"
                ? "YOUR COMMUNITY"
                : undefined
      }
      organizationId={activeSession?.organization_id}
      organizationKind={workspace?.organizations.find(
        (organization) => organization.id === activeSession?.organization_id,
      )?.kind}
      platformWorkspace={Boolean(activeSession?.platform_grant_id)}
      profileName={
        workspace?.profile
          ? [workspace.profile.first_name, workspace.profile.middle_name, workspace.profile.last_name]
              .filter((part): part is string => Boolean(part?.trim()))
              .join(" ")
          : undefined
      }
      onNavigate={onNavigate}
    >
      {screen === "notifications" ||
      screen === "account" ||
      screen === "wallet-pin" ||
      screen === "security" ||
      screen === "kyc-review" ||
      screen === "audit" ||
      screen === "workspace-switcher" ||
      screen === "support" ? (
        <View style={{ alignItems: "flex-start" }}>
          <Button accessibilityLabel="Back to Settings" leading={<Ionicons name={"arrow-back-outline"} size={18} color={theme.colors.primary} />} variant="ghost" onPress={() => onNavigate("settings")}>Back</Button>
        </View>
      ) : null}
      {screen === "finance" ? (
        <FinanceContent
          initialAction={initialFinanceAction}
          onNavigate={onNavigate}
          renderEvidencePdfPage={renderKycPdfPage}
        />
      ) : null}
      {screen === "settings" ? (
        <SettingsContent onNavigate={onNavigate} workspace={workspace} />
      ) : null}
      {screen === "support" ? (
        <MobileSupportScreen audience={session.audience} />
      ) : null}
      {screen === "grow" ? (
        <>
          <GrowMatchingSponsor />
          <MobileGrowScreen initialCategory={initialGrowCategory} onFloatingActionChange={setGrowActionMenu} />
        </>
      ) : null}
      {screen === "community" ? (
        <MobileCommunityScreen onNavigate={onNavigate} />
      ) : null}
      {screen === "notifications" ? <MobileNotificationInbox /> : null}
      {screen === "audit" ? (
        <MobileAuditTrail />
      ) : null}
      {screen === "invite-member" ? <MobileInvitationManagement /> : null}
      {screen === "wallet-pin" ? (
        <MobileWalletPinSecurity
          visible
          onClose={() => onNavigate("settings")}
        />
      ) : null}
      {screen === "security" ? (
        <MobileSessionManagement onNavigate={onNavigate} />
      ) : null}
      {screen === "kyc-review" ? <MobileKycReview renderPdfPage={renderKycPdfPage} /> : null}
      {screen === "workspace-switcher" ? (
        <MobileWorkspaceSwitcher onNavigate={onNavigate} />
      ) : null}
      {needsWorkspace ? (
        error ? (
          <StateCard
            state="error"
            title="Unable to load your account"
            message={error}
            onAction={() => {
              void load();
            }}
           actionLabel="Try again"/>
        ) : !workspace ? (
          <StateCard
            state="loading"
            title="Loading your account"
            message="Checking your current account and organization scope."
          />
        ) : (
          <>
            <BusinessSectionTitle
              title={
                screen === "account"
                  ? "Profile"
                  : session.audience === "client"
                    ? "Your membership"
                    : "Current scope"
              }
            />
            <Surface style={{ gap: 12 }}>
              {screen === "account" && workspace.profile ? (
                <PersonCard
                  person={{
                    id: workspace.session.user_id,
                    name: [
                    workspace.profile.first_name,
                    workspace.profile.middle_name,
                    workspace.profile.last_name,
                  ]
                    .filter(Boolean)
                    .join(" ") || "Your profile",
                    subtitle: workspace.profile.username
                      ? `@${workspace.profile.username}`
                      : workspace.session.role.replaceAll("_", " "),
                    roleLabel: "Personal information",
                  }}
                  description={workspace.profile.phone}
                />
              ) : null}
              {screen === "account" && workspace.profile ? (
                <ProfilePhoto key={workspace.session.user_id} profile={workspace.profile} onChanged={updateProfilePhoto} onRefresh={load} />
              ) : null}
              {screen === "account" && workspace.profile ? (
                <Button
                  variant="secondary"
                  onPress={() => {
                    setProfileError(null);
                    setProfileEditorOpen(true);
                  }}
                >
                  Edit personal information
                </Button>
              ) : null}
              <NKText
                style={{
                  color: theme.colors.foreground,
                  }}
              >
                {workspace.session.organization_name ??
                  "Platform administration"}
              </NKText>
              <NKText
                style={{
                  color: theme.colors.muted,
                  }}
              >
                {workspace.session.role.replaceAll("_", " ")}
              </NKText>
            </Surface>
            {screen === "account" ? (
              <>
                <BusinessSectionTitle title="Identity documents" />
                <Surface style={{ gap: 12 }}>
                  <NKText
                    style={{
                      color: theme.colors.foreground,
                      }}
                  >
                    Status: {workspace.kyc.status.replaceAll("_", " ")}{" "}
                    (optional)
                  </NKText>
                  <Button
                    variant="secondary"
                    onPress={() => setShowKyc(true)}>
                    Manage identity documents
                  </Button>
                </Surface>
                <BottomSheet
                  visible={showKyc}
                  title="Identity documents"
                  onClose={closeKyc}
                  size="large"
                >
                  {showKyc ? <MobileKycSetup onClose={closeKyc} /> : null}
                </BottomSheet>
              </>
            ) : (
              <>
                <BusinessSectionTitle title="Organizations" />
                <Surface style={{ gap: 12 }}>
                  {workspace.organizations.length ? (
                    workspace.organizations.map((organization) => (
                      <NKText
                        key={organization.id}
                        style={{
                          color: theme.colors.foreground,
                          lineHeight: 22,
                        }}
                      >
                        {organization.name} · {organization.kind}
                      </NKText>
                    ))
                  ) : (
                    <NKText
                      style={{
                        color: theme.colors.muted,
                        }}
                    >
                      No organizations are available in this workspace.
                    </NKText>
                  )}
                </Surface>
              </>
            )}
          </>
        )
      ) : null}
      <BottomSheet
        visible={profileEditorOpen}
        title="Edit personal information"
        onClose={() => setProfileEditorOpen(false)}
        size="large"
        footer={(
          <Button
            fullWidth
            disabled={
              profileSaving ||
              !firstName.trim() ||
              !lastName.trim() ||
              !/^\+[1-9][0-9]{7,14}$/.test(phone.trim())
            }
            loading={profileSaving}
            onPress={() => void savePersonalDetails()}
          >
            Save changes
          </Button>
        )}
      >
        <View style={{ gap: 12 }}>
          {profileError ? <InlineAlert tone="danger" message={profileError} /> : null}
          <TextField label="First name" value={firstName} onChangeText={setFirstName} maxLength={80} editable={!profileSaving} />
          <TextField label="Middle name (optional)" value={middleName} onChangeText={setMiddleName} maxLength={80} editable={!profileSaving} />
          <TextField label="Last name" value={lastName} onChangeText={setLastName} maxLength={80} editable={!profileSaving} />
          <TextField label="Phone number" value={phone} onChangeText={setPhone} maxLength={16} keyboardType="phone-pad" autoComplete="tel" placeholder="+254712345678" editable={!profileSaving} />
        </View>
      </BottomSheet>
    </MobileBusinessShell>
  );
}
