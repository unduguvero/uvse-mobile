import { ApiError } from "@undugu/api";
import type {
  AdminCommunityResponse,
  AdminPeopleResponse,
  ClientCommunityResponse,
  OrganizationKind,
  ParticipationPage,
  ProgramPage,
  ProgramProposal,
  ProgramView,
  BranchEscrowCyclesPage,
  ReleaseQueuePage,
  ContributionAdminPaymentsPage,
  ContributionAdminHistoryPage,
  ContributionClientPaymentsPage,
  ContributionClientHistoryPage,
  ContributionAdminObligationPaymentPage,
  ContributionObligationPage,
  ContributionObligationPaymentPage,
  ContributionSubscriptionAdminPage,
  ContributionSubscriptionDecision,
  FinanceQuoteResponse,
  MerryGoRoundAdminStatus,
  MerryGoRoundAdminHistoryPage,
  MerryGoRoundClientStatus,
  MerryGoRoundClientHistoryPage,
} from "@undugu/contracts";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AppState, Platform, Pressable, ScrollView, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { Ionicons } from "@expo/vector-icons";
import { ChevronLeft, ChevronRight, RefreshCw, Sparkles, Target, TrendingUp, WalletCards } from "lucide-react-native";
import { Button } from "@uvse/nativekit/components/buttons";
import { BottomSheet, Dialog } from "@uvse/nativekit/components/overlays";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import {
  NKText,
  SectionHeader,
  Surface,
} from "@uvse/nativekit/components/layouts";
import { Tabs } from "@uvse/nativekit/components/navigation";
import { AnimatedProgressBar } from "@uvse/nativekit/components/motion";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { GradientBackground } from "@uvse/nativekit-charts";
import { Icon } from "@uvse/nativekit-icons";
import { PatternBackdrop } from "@uvse/nativekit-patterns";
import { createMobileIdempotencyKey } from "./idempotency";
import { resolveMobileApiBaseUrl } from "./api-url";
import {
  contributionPayoutStatusCopy,
  formatGrowKes,
  MAX_GROW_MINOR_UNITS,
  parseGrowKesMinor,
  personalGoalSavingsMinor,
} from "./grow-money";
import { useMobileSession } from "./session";
import { useOptionalMobileAppearance } from "./appearance";
import { InvestmentCatalogue } from "./investment-catalogue";
import { InvestmentGovernance } from "./investment-governance";
import { ReleaseClientGoals } from "./release-client-goals";
import { ClientCollectiveGoalGovernance } from "./release-collective-governance";
import { ReleaseAdminCollectiveInstallments } from "./release-admin-collective-installments";
import { ClientGrowMatching } from "./release-grow-matching";
import { GrowMatchingCboReview } from "./grow-matching-cbo-review";
import { MgrDisciplineQueue, MgrRotationTerms } from "./mgr-governance";
import { MgrCboGuaranteeWork } from "./mgr-cbo-guarantee-work";
import { MgrPenaltyPolicy } from "./mgr-penalty-policy";
import { MgrPenaltyWaivers } from "./mgr-penalty-waivers";
import { ClientGrowCatalogue } from "./grow-program-catalogue";
import {
  isClientMgrCurrentCycle,
  isClientMgrNextCycle,
  isClientMgrPaymentEligible,
} from "./client-mgr-current-cycle";

function deadlineForDate(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.toISOString().slice(0, 10) !== value) return null;
  return new Date(Date.UTC(year, month - 1, day, 20, 59, 59)).toISOString();
}

function supportsAdminGrowWorkspace(kind: OrganizationKind | null) {
  return kind === "branch" || kind === "cbo" || kind === "group";
}

const clientGrowTabIcons = {
  programs: Sparkles,
  goals: Target,
  rotations: RefreshCw,
  contributions: WalletCards,
  investments: TrendingUp,
};

type ContributionObligation = ContributionObligationPage["items"][number];
type PendingGoalPaymentIntent = {
  version: 1;
  status: "pending" | "confirmed";
  key: string;
  user_id: string;
  membership_id: string;
  active_organization_id: string;
  session_organization_id: string | null;
  program_scope_organization_id: string;
  program_id: string;
  program_type: "personal_goal" | "organization_goal";
  cycle_id: string;
  participation_id: string;
  amount_minor: string;
};
type GoalPaymentIntentBinding = Omit<PendingGoalPaymentIntent, "key">;
type GoalPaymentContext = {
  session_id: string | null;
  user_id: string | null;
  membership_id: string | null;
  selected_organization_id: string | null;
  active_scope_organization_id: string | null;
};

const mobileUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const goalPaymentStorageQueues = new Map<string, Promise<void>>();

function goalPaymentIntentStorageKey(userId: string) {
  try {
    const apiOrigin = resolveMobileApiBaseUrl(
      process.env.EXPO_PUBLIC_API_URL,
      Platform.OS,
      __DEV__,
    );
    const originNamespace = [...apiOrigin]
      .map((character) => character.charCodeAt(0).toString(16).padStart(2, "0"))
      .join("");
    return `undugu.grow.goal-payment.v1.${originNamespace}.${userId.toLowerCase()}`;
  } catch {
    return null;
  }
}

function parsePendingGoalPaymentIntent(value: string): PendingGoalPaymentIntent | null {
  try {
    const record = JSON.parse(value) as Partial<PendingGoalPaymentIntent>;
    if (
      record.version !== 1 ||
      (record.status !== "pending" && record.status !== "confirmed") ||
      typeof record.key !== "string" || !mobileUuid.test(record.key) ||
      typeof record.user_id !== "string" || !mobileUuid.test(record.user_id) ||
      typeof record.membership_id !== "string" || !mobileUuid.test(record.membership_id) ||
      typeof record.active_organization_id !== "string" || !mobileUuid.test(record.active_organization_id) ||
      !(record.session_organization_id === null ||
        (typeof record.session_organization_id === "string" && mobileUuid.test(record.session_organization_id))) ||
      typeof record.program_scope_organization_id !== "string" || !mobileUuid.test(record.program_scope_organization_id) ||
      typeof record.program_id !== "string" || !mobileUuid.test(record.program_id) ||
      (record.program_type !== "personal_goal" && record.program_type !== "organization_goal") ||
      typeof record.cycle_id !== "string" || !mobileUuid.test(record.cycle_id) ||
      typeof record.participation_id !== "string" || !mobileUuid.test(record.participation_id) ||
      typeof record.amount_minor !== "string" || !/^[1-9][0-9]{0,14}$/.test(record.amount_minor)
    ) return null;
    return record as PendingGoalPaymentIntent;
  } catch {
    return null;
  }
}

function sameGoalPaymentBinding(
  intent: PendingGoalPaymentIntent,
  binding: GoalPaymentIntentBinding,
) {
  return intent.user_id === binding.user_id &&
    intent.membership_id === binding.membership_id &&
    intent.active_organization_id === binding.active_organization_id &&
    intent.session_organization_id === binding.session_organization_id &&
    intent.program_scope_organization_id === binding.program_scope_organization_id &&
    intent.program_id === binding.program_id &&
    intent.program_type === binding.program_type &&
    intent.cycle_id === binding.cycle_id &&
    intent.participation_id === binding.participation_id &&
    intent.amount_minor === binding.amount_minor;
}

function sameGoalPaymentContext(left: GoalPaymentContext, right: GoalPaymentContext) {
  return left.session_id === right.session_id &&
    left.user_id === right.user_id &&
    left.membership_id === right.membership_id &&
    left.selected_organization_id === right.selected_organization_id &&
    left.active_scope_organization_id === right.active_scope_organization_id;
}

async function serializeGoalPaymentStorage<T>(storageKey: string, operation: () => Promise<T>): Promise<T> {
  const previous = goalPaymentStorageQueues.get(storageKey) ?? Promise.resolve();
  let release!: () => void;
  const queued = new Promise<void>((resolve) => {
    release = resolve;
  });
  goalPaymentStorageQueues.set(storageKey, queued);
  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (goalPaymentStorageQueues.get(storageKey) === queued) {
      goalPaymentStorageQueues.delete(storageKey);
    }
  }
}

function parseStoredGoalPaymentIntent(stored: string | null): PendingGoalPaymentIntent | null {
  if (stored === null) return null;
  const intent = parsePendingGoalPaymentIntent(stored);
  if (!intent) throw new Error("Saved payment recovery data is invalid.");
  return intent;
}

async function readStoredGoalPaymentIntent(storageKey: string) {
  return serializeGoalPaymentStorage(storageKey, async () =>
    parseStoredGoalPaymentIntent(await SecureStore.getItemAsync(storageKey)),
  );
}

async function saveGoalPaymentIntent(storageKey: string, candidate: PendingGoalPaymentIntent) {
  return serializeGoalPaymentStorage(storageKey, async () => {
    const existing = parseStoredGoalPaymentIntent(await SecureStore.getItemAsync(storageKey));
    if (existing) {
      if (!sameGoalPaymentBinding(existing, candidate)) {
        throw new Error("Another goal payment is still awaiting confirmation.");
      }
      return { intent: existing, existed: true };
    }
    await SecureStore.setItemAsync(
      storageKey,
      JSON.stringify(candidate),
      { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY },
    );
    return { intent: candidate, existed: false };
  });
}

async function markGoalPaymentIntentConfirmed(
  storageKey: string,
  expected: PendingGoalPaymentIntent,
) {
  return serializeGoalPaymentStorage(storageKey, async () => {
    const existing = parseStoredGoalPaymentIntent(await SecureStore.getItemAsync(storageKey));
    if (!existing) return null;
    if (existing.key !== expected.key || !sameGoalPaymentBinding(existing, expected)) {
      return existing;
    }
    if (existing.status === "confirmed") return existing;
    const confirmed = { ...existing, status: "confirmed" as const };
    await SecureStore.setItemAsync(
      storageKey,
      JSON.stringify(confirmed),
      { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY },
    );
    return confirmed;
  });
}

async function clearGoalPaymentIntentIfCurrent(
  storageKey: string,
  expected: PendingGoalPaymentIntent,
) {
  return serializeGoalPaymentStorage(storageKey, async () => {
    const existing = parseStoredGoalPaymentIntent(await SecureStore.getItemAsync(storageKey));
    if (!existing) return null;
    if (existing.key !== expected.key || !sameGoalPaymentBinding(existing, expected)) {
      return existing;
    }
    await SecureStore.deleteItemAsync(storageKey);
    return null;
  });
}

type ObligationPaymentHistory = {
  items: Array<{
    payment_id: string;
    amount_minor: string;
    created_at: string;
    payer_display_name?: string;
  }>;
  has_more: boolean;
  next_before_payment_id: string | null;
};
type ReleaseApprovalDraft = {
  release: ReleaseQueuePage["items"][number];
  approvalSide: ReleaseQueuePage["approval_side"];
  step: 1 | 2;
};
type ContributionDecisionAction = Extract<
  ContributionSubscriptionDecision["action"],
  "approve" | "decline" | "cancel"
>;

type GrowFormAction =
  | { kind: "merry_approval" | "contribution" | "extension"; program: ProgramView }
  | { kind: "closeout"; program: ProgramView; requestType: "completion" | "end" }
  | { kind: "closeout_decision"; program: ProgramView; decision: "approve" | "decline" }
  | {
      kind: "participant_approval";
      program: ProgramView;
      participant: ParticipationPage["items"][number];
    };

function goalProgressPercent(collectedMinor: string, targetMinor: string) {
  const target = BigInt(targetMinor);
  if (target <= 0n) return 0;
  return Math.min(100, Number((BigInt(collectedMinor) * 100n) / target));
}

function goalRemainingMinor(collectedMinor: string, targetMinor: string) {
  const remaining = BigInt(targetMinor) - BigInt(collectedMinor);
  return remaining > 0n ? remaining.toString() : "0";
}

function matchedTargetAfterAssignment(program: ProgramView, amount: string) {
  const assignedMinor = parseGrowKesMinor(amount);
  if (!assignedMinor) return null;
  const nextTarget = BigInt(program.target_minor) + BigInt(assignedMinor);
  return nextTarget <= MAX_GROW_MINOR_UNITS ? nextTarget.toString() : null;
}

function minorToGrowInput(value: string) {
  if (!/^(0|[1-9][0-9]{0,18})$/.test(value)) return "";
  const minor = BigInt(value);
  return `${minor / 100n}.${(minor % 100n).toString().padStart(2, "0")}`;
}

function isDefiniteApiRejection(failure: unknown) {
  return failure instanceof ApiError && failure.status >= 400 && failure.status < 500 && failure.status !== 408;
}

function GrowSectionTitle({
  action,
  title,
}: {
  action?: string;
  title: string;
}) {
  return (
    <SectionHeader
      title={title}
      trailing={
        action ? (
          <NKText variant="caption" tone="muted">
            {action}
          </NKText>
        ) : undefined
      }
    />
  );
}

function ContributionPayoutStatus({
  amountMinor,
  state,
}: {
  amountMinor: string | null | undefined;
  state: string | null | undefined;
}) {
  if (!state) return <NKText variant="body" tone="muted">No payout recorded</NKText>;
  const copy = contributionPayoutStatusCopy(state);
  return (
    <View style={{ gap: 8 }}>
      <NKText variant="body" tone="muted">
        {`${copy.label} · ${formatGrowKes(amountMinor ?? "0")}`}
      </NKText>
      {copy.detail ? <InlineAlert tone="warning" message={copy.detail} /> : null}
    </View>
  );
}

export function MobileGrowScreen({
  initialCategory,
  onFloatingActionChange,
}: {
  initialCategory?: "goals" | "contributions";
  onFloatingActionChange?: (action: ReactNode | null) => void;
}) {
  const session = useMobileSession();
  const goalPaymentOwner = session.audience === "client" && session.state.kind === "business"
    ? session.state.session
    : null;
  const pendingGoalPaymentStorageKey = goalPaymentOwner?.user_id
    ? goalPaymentIntentStorageKey(goalPaymentOwner.user_id)
    : null;
  const theme = useNativeKitTheme();
  const appearance = useOptionalMobileAppearance();
  const [items, setItems] = useState<ProgramPage["items"]>([]);
  const [contributionObligations, setContributionObligations] = useState<ContributionObligation[]>([]);
  const [adminObligationSubscriptions, setAdminObligationSubscriptions] = useState<Record<string, ContributionSubscriptionAdminPage["items"]>>({});
  const [obligationPaymentHistory, setObligationPaymentHistory] = useState<Record<string, ObligationPaymentHistory>>({});
  const [expandedObligationPayments, setExpandedObligationPayments] = useState<Record<string, boolean>>({});
  const [invitations, setInvitations] = useState<ParticipationPage["items"]>([]);
  const [clientDirectory, setClientDirectory] = useState<ClientCommunityResponse["members"]>([]);
  const [adminPeople, setAdminPeople] = useState<AdminPeopleResponse["memberships"]>([]);
  const [adminOrganizations, setAdminOrganizations] = useState<AdminCommunityResponse["organizations"]>([]);
  const [participants, setParticipants] = useState<Record<string, ParticipationPage["items"]>>({});
  const [clientRounds, setClientRounds] = useState<Record<string, MerryGoRoundClientStatus>>({});
  const [clientRoundFailures, setClientRoundFailures] = useState<Record<string, boolean>>({});
  const [clientRoundRefreshing, setClientRoundRefreshing] = useState<Record<string, boolean>>({});
  const [adminRounds, setAdminRounds] = useState<Record<string, MerryGoRoundAdminStatus>>({});
  const [clientCycleHistory, setClientCycleHistory] = useState<Record<string, MerryGoRoundClientHistoryPage>>({});
  const [adminCycleHistory, setAdminCycleHistory] = useState<Record<string, MerryGoRoundAdminHistoryPage>>({});
  const [expandedCycleHistory, setExpandedCycleHistory] = useState<Record<string, boolean>>({});
  const [clientContributionHistory, setClientContributionHistory] = useState<Record<string, ContributionClientHistoryPage>>({});
  const [adminContributionHistory, setAdminContributionHistory] = useState<Record<string, ContributionAdminHistoryPage>>({});
  const [expandedContributionHistory, setExpandedContributionHistory] = useState<Record<string, boolean>>({});
  const [clientContributionPayments, setClientContributionPayments] = useState<Record<string, ContributionClientPaymentsPage>>({});
  const [adminContributionPayments, setAdminContributionPayments] = useState<Record<string, ContributionAdminPaymentsPage>>({});
  const [expandedContributionPayments, setExpandedContributionPayments] = useState<Record<string, boolean>>({});
  const [historyLoading, setHistoryLoading] = useState<string | null>(null);
  const [selectedRoundMembers, setSelectedRoundMembers] = useState<Record<string, string[]>>({});
  const [releaseQueue, setReleaseQueue] = useState<ReleaseQueuePage | null>(null);
  const [releaseApprovalDraft, setReleaseApprovalDraft] = useState<ReleaseApprovalDraft | null>(null);
  const [releaseApprovalRetryLocked, setReleaseApprovalRetryLocked] = useState(false);
  const [branchEscrowCycles, setBranchEscrowCycles] = useState<BranchEscrowCyclesPage | null>(null);
  const [workspaceKind, setWorkspaceKind] = useState<OrganizationKind | null>(null);
  const [clientExecutiveOffice, setClientExecutiveOffice] = useState<
    Pick<ClientCommunityResponse, "cbo_executive_office" | "group_executive_office">
  >({ cbo_executive_office: null, group_executive_office: null });
  const [scopeId, setScopeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialLoadFailed, setInitialLoadFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>(initialCategory ?? "goals");
  const [proposalOpen, setProposalOpen] = useState(false);
  const [growActionsOpen, setGrowActionsOpen] = useState(false);
  const [catalogueSearch, setCatalogueSearch] = useState("");
  const [catalogueFilter, setCatalogueFilter] = useState<"all" | "mine" | "active" | "drafts" | "closed">("all");
  const [contributionCreateOpen, setContributionCreateOpen] = useState(false);
  const [contributionCreateStep, setContributionCreateStep] = useState(1);
  const [contributionCreateRetryLocked, setContributionCreateRetryLocked] = useState(false);
  const [contributionTitle, setContributionTitle] = useState("");
  const [contributionDescription, setContributionDescription] = useState("");
  const [contributionTarget, setContributionTarget] = useState("");
  const [contributionDueDate, setContributionDueDate] = useState("");
  const [contributionInviteObligation, setContributionInviteObligation] = useState<ContributionObligation | null>(null);
  const [subscriptionDecision, setSubscriptionDecision] = useState<{
    obligation: ContributionObligation;
    subscription: ContributionSubscriptionAdminPage["items"][number];
    action: ContributionDecisionAction;
  } | null>(null);
  const [subscriptionDecisionStep, setSubscriptionDecisionStep] = useState(1);
  const [subscriptionDecisionRetryLocked, setSubscriptionDecisionRetryLocked] = useState(false);
  const [subscriptionAmount, setSubscriptionAmount] = useState("");
  const [obligationPayment, setObligationPayment] = useState<ContributionObligation | null>(null);
  const [obligationPaymentStep, setObligationPaymentStep] = useState(1);
  const [obligationPaymentAmount, setObligationPaymentAmount] = useState("");
  const [obligationPaymentQuote, setObligationPaymentQuote] = useState<FinanceQuoteResponse | null>(null);
  const [obligationPaymentPin, setObligationPaymentPin] = useState("");
  const [obligationPaymentTotp, setObligationPaymentTotp] = useState("");
  const [obligationPaymentRetryLocked, setObligationPaymentRetryLocked] = useState(false);
  const [obligationInvitationRetryLocks, setObligationInvitationRetryLocks] = useState<Record<string, boolean>>({});
  const [growFormAction, setGrowFormAction] = useState<GrowFormAction | null>(null);
  const [growFormStep, setGrowFormStep] = useState(1);
  const [programToDecline, setProgramToDecline] = useState<ProgramView | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [refundConfirmation, setRefundConfirmation] = useState<ProgramView | null>(null);
  const [step, setStep] = useState(1);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [recurrence, setRecurrence] = useState<ProgramProposal["recurrence"]>(null);
  const [proposalType, setProposalType] = useState<"personal_goal" | "organization_goal" | "merry_go_round">("personal_goal");
  const [fundingMode, setFundingMode] = useState<"fixed_total" | "matched_per_participant">("fixed_total");
  const [paymentAmounts, setPaymentAmounts] = useState<Record<string, string>>({});
  const [goalPaymentPin, setGoalPaymentPin] = useState("");
  const [goalPaymentTotp, setGoalPaymentTotp] = useState("");
  const [goalPaymentRetryLocked, setGoalPaymentRetryLocked] = useState(false);
  const [goalPaymentCleanupOnly, setGoalPaymentCleanupOnly] = useState(false);
  const [pendingGoalPaymentIntent, setPendingGoalPaymentIntent] = useState<PendingGoalPaymentIntent | null>(null);
  const [pendingGoalPaymentReady, setPendingGoalPaymentReady] = useState(false);
  const [pendingGoalPaymentStoreFailed, setPendingGoalPaymentStoreFailed] = useState(false);
  const [assignmentAmounts, setAssignmentAmounts] = useState<Record<string, string>>({});
  const [extensionDates, setExtensionDates] = useState<Record<string, string>>({});
  const [extensionReasons, setExtensionReasons] = useState<Record<string, string>>({});
  const [closeoutReasons, setCloseoutReasons] = useState<Record<string, string>>({});
  const hasLoadedOnce = useRef(false);
  const loadGeneration = useRef(0);
  const historyLoads = useRef(new Set<string>());
  const intent = useRef<{ body: string; key: string } | null>(null);
  const paymentIntents = useRef<Record<string, { body: string; key: string }>>({});
  const approvalIntents = useRef<Record<string, string>>({});
  const releaseApprovalIntents = useRef<Record<string, { key: string; ambiguous: boolean }>>({});
  const declineIntents = useRef<Record<string, { body: string; key: string }>>({});
  const merryApprovalIntents = useRef<Record<string, { body: string; key: string }>>({});
  const merryLifecycleIntents = useRef<Record<string, { version: number; key: string }>>({});
  const participationIntents = useRef<Record<string, string>>({});
  const extensionIntents = useRef<Record<string, { body: string; key: string }>>({});
  const closeoutIntents = useRef<Record<string, { body: string; key: string }>>({});
  const closeoutDecisionIntents = useRef<Record<string, string>>({});
  const cycleScheduleIntents = useRef<Record<string, string>>({});
  const cycleOptOutIntents = useRef<Record<string, string>>({});
  const organizationInviteIntents = useRef<Record<string, string>>({});
  const goalPaymentPinRef = useRef("");
  const goalPaymentGeneration = useRef(0);
  const goalPaymentMounted = useRef(true);
  const pendingGoalPaymentReadGeneration = useRef(0);
  const goalPaymentForeground = useRef(
    AppState.currentState !== "background" && AppState.currentState !== "inactive",
  );
  const obligationCreateIntent = useRef<{ body: string; key: string } | null>(null);
  const obligationPaymentIntent = useRef<{ body: string; key: string } | null>(null);
  const obligationJoinIntents = useRef<Record<string, string>>({});
  const obligationInvitationIntents = useRef<Record<string, { accept: boolean; key: string }>>({});
  const obligationInviteIntents = useRef<Record<string, string>>({});
  const obligationDecisionIntents = useRef<Record<string, { body: string; key: string }>>({});
  const renderedGoalPaymentContext: GoalPaymentContext = {
    session_id: goalPaymentOwner?.session_id ?? null,
    user_id: goalPaymentOwner?.user_id ?? null,
    membership_id: goalPaymentOwner?.membership_id ?? null,
    selected_organization_id: goalPaymentOwner?.organization_id ?? null,
    active_scope_organization_id: scopeId,
  };
  const goalPaymentContextRef = useRef(renderedGoalPaymentContext);
  const previousGoalPaymentContextRef = useRef(renderedGoalPaymentContext);
  goalPaymentContextRef.current = renderedGoalPaymentContext;

  function clearGoalPaymentSecrets() {
    goalPaymentPinRef.current = "";
    if (goalPaymentMounted.current) {
      setGoalPaymentPin("");
      setGoalPaymentTotp("");
    }
  }

  useEffect(() => {
    const generation = ++pendingGoalPaymentReadGeneration.current;
    setPendingGoalPaymentIntent(null);
    setPendingGoalPaymentStoreFailed(false);
    if (!pendingGoalPaymentStorageKey) {
      setPendingGoalPaymentReady(true);
      return () => {
        pendingGoalPaymentReadGeneration.current += 1;
      };
    }
    setPendingGoalPaymentReady(false);
    void readStoredGoalPaymentIntent(pendingGoalPaymentStorageKey)
      .then((pending) => {
        if (pendingGoalPaymentReadGeneration.current !== generation) return;
        if (pending === null) {
          setPendingGoalPaymentIntent(null);
          setGoalPaymentCleanupOnly(false);
          setPendingGoalPaymentReady(true);
          return;
        }
        if (pending.user_id !== goalPaymentOwner?.user_id) {
          setPendingGoalPaymentStoreFailed(true);
        } else {
          setPendingGoalPaymentIntent(pending);
          setGoalPaymentCleanupOnly(pending.status === "confirmed");
        }
        setPendingGoalPaymentReady(true);
      })
      .catch(() => {
        if (pendingGoalPaymentReadGeneration.current !== generation) return;
        setPendingGoalPaymentStoreFailed(true);
        setPendingGoalPaymentReady(true);
      });
    return () => {
      pendingGoalPaymentReadGeneration.current += 1;
    };
  }, [pendingGoalPaymentStorageKey, goalPaymentOwner?.user_id]);

  useEffect(() => {
    const previous = previousGoalPaymentContextRef.current;
    const current = goalPaymentContextRef.current;
    previousGoalPaymentContextRef.current = current;
    goalPaymentGeneration.current += 1;
    clearGoalPaymentSecrets();
    if (
      previous.user_id !== current.user_id ||
      previous.membership_id !== current.membership_id ||
      previous.selected_organization_id !== current.selected_organization_id ||
      previous.active_scope_organization_id !== current.active_scope_organization_id
    ) {
      setGrowFormAction((action) => action?.kind === "contribution" ? null : action);
      setGrowFormStep(1);
      setGoalPaymentRetryLocked(false);
    }
    return () => {
      goalPaymentGeneration.current += 1;
    };
  }, [
    goalPaymentOwner?.session_id,
    goalPaymentOwner?.user_id,
    goalPaymentOwner?.membership_id,
    goalPaymentOwner?.organization_id,
    scopeId,
  ]);

  useEffect(() => {
    goalPaymentMounted.current = true;
    return () => {
      goalPaymentMounted.current = false;
      goalPaymentGeneration.current += 1;
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      const foreground = nextState === "active";
      goalPaymentForeground.current = foreground;
      if (!foreground) {
        goalPaymentGeneration.current += 1;
        clearGoalPaymentSecrets();
      }
    });
    return () => {
      goalPaymentGeneration.current += 1;
      subscription.remove();
    };
  }, []);

  const growActionMenu = useMemo(() => session.audience === "client" ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open Grow actions"
      onPress={() => setGrowActionsOpen(true)}
      style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" }}
    >
      <Ionicons name="add" size={24} color={theme.colors.onPrimary} />
    </Pressable>
  ) : null, [session.audience, theme.colors.onPrimary, theme.colors.primary]);

  function browseCategory(category: string) {
    setActiveTab(category);
    setCatalogueSearch("");
    setCatalogueFilter("all");
    setGrowActionsOpen(false);
  }

  function propose(type: typeof proposalType, category: string) {
    browseCategory(category);
    setProposalType(type);
    setRecurrence(type === "merry_go_round" ? "monthly" : null);
    setStep(1);
    setProposalOpen(true);
  }

  useEffect(() => {
    onFloatingActionChange?.(growActionMenu);
    return () => onFloatingActionChange?.(null);
  }, [growActionMenu, onFloatingActionChange]);

  const authorized =
    session.state.kind === "business" &&
    session.state.audience === session.audience &&
    session.state.session?.audience === session.audience;
  const adminCanManage =
    session.audience === "admin" &&
    session.state.kind === "business" &&
    session.state.session?.capabilities.includes("finance.contribution.manage") === true;
  const adminScope = session.audience === "admin" && session.state.kind === "business"
    ? session.state.session : null;
  const canManageInvestments = Boolean(adminScope?.organization_id &&
    ["foundation_admin", "branch_admin"].includes(adminScope.role) &&
    adminScope.capabilities.includes("finance.grow.program_catalogue.manage"));

  async function load() {
    const generation = ++loadGeneration.current;
    let loadSucceeded = false;
    setLoading(true);
    setInitialLoadFailed(false);
    setError(null);
    setClientCycleHistory({});
    setAdminCycleHistory({});
    setExpandedCycleHistory({});
    setClientContributionHistory({});
    setAdminContributionHistory({});
    setExpandedContributionHistory({});
    setContributionObligations([]);
    setAdminObligationSubscriptions({});
    setObligationPaymentHistory({});
    setExpandedObligationPayments({});
    setHistoryLoading(null);
    setClientRounds({});
    setClientRoundFailures({});
    setClientRoundRefreshing({});
    try {
      const workspace = await session.readWorkspace();
      if (!workspace || generation !== loadGeneration.current) return;
      const organizationId = workspace.session.organization_id;
      const activeWorkspaceKind =
        workspace.organizations.find((item) => item.id === organizationId)?.kind ??
        null;
      setScopeId(organizationId);
      setWorkspaceKind(activeWorkspaceKind);
      if (session.audience === "client") {
        const [page, invitePage, community, contributionPage] = await Promise.all([
          session.services.finance.readClientGrowPrograms(),
          session.services.finance.readClientGrowInvitations(),
          session.services.community.readClientCommunity(undefined, 100),
          session.services.finance.readClientContributions(),
        ]);
        if (generation === loadGeneration.current) {
          setItems(page.items);
          setContributionObligations(contributionPage.items);
          setInvitations(invitePage.items);
          setClientDirectory(community.members);
          setClientExecutiveOffice({
            cbo_executive_office: community.cbo_executive_office,
            group_executive_office: community.group_executive_office,
          });
          setReleaseQueue(null);
          setBranchEscrowCycles(null);
        }
        const roundStatuses = await Promise.all(
          page.items
            .filter((item) => item.program_type === "merry_go_round")
            .map(async (item) => {
              try {
                return {
                  programId: item.program_id,
                  status: await session.services.finance.readClientMerryGoRound(item.program_id),
                };
              } catch {
                return { programId: item.program_id, status: null };
              }
            }),
        );
        if (generation === loadGeneration.current) {
          setClientRounds(Object.fromEntries(
            roundStatuses.flatMap(({ programId, status }) => status ? [[programId, status] as const] : []),
          ));
          setClientRoundFailures(Object.fromEntries(
            roundStatuses.filter(({ status }) => !status).map(({ programId }) => [programId, true]),
          ));
        }
      } else if (
        adminCanManage &&
        organizationId &&
        supportsAdminGrowWorkspace(activeWorkspaceKind)
      ) {
        const workspaceKind = activeWorkspaceKind;
        const [releases, branchCycles] = await Promise.all([
          session.services.finance.readAdminGrowReleases(organizationId),
          workspaceKind === "branch"
            ? session.services.finance.readAdminBranchEscrowCycles(organizationId)
            : Promise.resolve(null),
        ]);
        const [page, people, community, organizationInvitations, obligationPage] = workspaceKind === "branch"
          ? [
              { items: [] as ProgramPage["items"] },
              { memberships: [] as AdminPeopleResponse["memberships"] },
              { organizations: [] as AdminCommunityResponse["organizations"] },
              { items: [] as ParticipationPage["items"] },
              { items: [] as ContributionObligationPage["items"] },
            ]
          : await Promise.all([
              session.services.finance.readAdminGrowPrograms(organizationId),
              session.services.community.readAdminPeople(organizationId, undefined, 50),
              session.services.community.readAdminCommunity(undefined, 100, undefined, "group"),
              workspaceKind === "group"
                ? session.services.finance.readAdminGrowOrganizationInvitations(organizationId)
                : Promise.resolve({ items: [] as ParticipationPage["items"] }),
              session.services.finance.readAdminContributions(organizationId),
            ]);
        if (generation === loadGeneration.current) {
          setItems(page.items);
          setContributionObligations(obligationPage.items);
          setAdminPeople(people.memberships);
          setAdminOrganizations(community.organizations);
          setInvitations(organizationInvitations.items);
          setReleaseQueue(releases);
          setBranchEscrowCycles(branchCycles);
        }
        const roundStatuses = await Promise.all(
          page.items
            .filter((item) => item.program_type === "merry_go_round")
            .map(async (item) => [item.program_id, await session.services.finance.readAdminMerryGoRound(item.program_id)] as const),
        );
        if (generation === loadGeneration.current)
          setAdminRounds(Object.fromEntries(roundStatuses));
      } else {
        setItems([]);
        setContributionObligations([]);
        setInvitations([]);
        setAdminOrganizations([]);
        setReleaseQueue(null);
        setBranchEscrowCycles(null);
      }
      loadSucceeded = true;
    } catch (failure) {
      if (generation === loadGeneration.current) {
        setInitialLoadFailed(!hasLoadedOnce.current);
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load Grow programs. Please retry.",
        );
      }
    } finally {
      if (generation === loadGeneration.current) {
        if (loadSucceeded) hasLoadedOnce.current = true;
        setLoading(false);
      }
    }
  }

  async function refreshClientRoundStatus(programId: string) {
    const generation = loadGeneration.current;
    setClientRoundRefreshing((current) => ({ ...current, [programId]: true }));
    setClientRoundFailures((current) => ({ ...current, [programId]: false }));
    setClientRounds((current) => {
      const next = { ...current };
      delete next[programId];
      return next;
    });
    try {
      const status = await session.services.finance.readClientMerryGoRound(programId);
      if (generation !== loadGeneration.current) return;
      setClientRounds((current) => ({ ...current, [programId]: status }));
      setClientRoundFailures((current) => ({ ...current, [programId]: false }));
    } catch {
      if (generation === loadGeneration.current)
        setClientRoundFailures((current) => ({ ...current, [programId]: true }));
    } finally {
      if (generation === loadGeneration.current)
        setClientRoundRefreshing((current) => ({ ...current, [programId]: false }));
    }
  }

  async function loadObligationPayments(obligationId: string, beforePaymentId?: string) {
    const loadKey = `obligation:${obligationId}`;
    if (historyLoads.current.has(loadKey)) return;
    historyLoads.current.add(loadKey);
    const generation = loadGeneration.current;
    setHistoryLoading(loadKey);
    setError(null);
    try {
      const page: ContributionObligationPaymentPage | ContributionAdminObligationPaymentPage = session.audience === "client"
        ? await session.services.finance.readClientContributionObligationPayments(obligationId, beforePaymentId)
        : await session.services.finance.readAdminContributionObligationPayments(obligationId, beforePaymentId);
      if (generation !== loadGeneration.current) return;
      setObligationPaymentHistory((current) => {
        const previous = current[obligationId];
        const nextItems: ObligationPaymentHistory["items"] = page.items.map((item) => {
          const common = {
            payment_id: item.payment_id,
            amount_minor: item.amount_minor,
            created_at: item.created_at,
          };
          return "payer_display_name" in item && typeof item.payer_display_name === "string"
            ? { ...common, payer_display_name: item.payer_display_name }
            : common;
        });
        const items = beforePaymentId === undefined
          ? nextItems
          : [
              ...(previous?.items ?? []),
              ...nextItems.filter((item) => !previous?.items.some((existing) => existing.payment_id === item.payment_id)),
            ];
        return { ...current, [obligationId]: { ...page, items } };
      });
    } catch (failure) {
      if (generation === loadGeneration.current)
        setError(failure instanceof ApiError ? failure.message : "Contribution payment history could not be loaded.");
    } finally {
      historyLoads.current.delete(loadKey);
      setHistoryLoading((current) => current === loadKey ? null : current);
    }
  }

  async function toggleAdminObligationSubscriptions(obligationId: string) {
    const loadKey = `subscriptions:${obligationId}`;
    setHistoryLoading(loadKey);
    setError(null);
    try {
      const page = await session.services.finance.readAdminContributionSubscriptions(obligationId);
      setAdminObligationSubscriptions((current) => ({ ...current, [obligationId]: page.items }));
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Contribution participants could not be loaded.");
    } finally {
      setHistoryLoading((current) => current === loadKey ? null : current);
    }
  }

  async function requestContributionJoin(obligation: ContributionObligation) {
    const id = obligation.obligation_id;
    const key = obligationJoinIntents.current[id] ?? createMobileIdempotencyKey();
    obligationJoinIntents.current[id] = key;
    setBusyId(`obligation:${id}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.requestClientContributionJoin(id, key);
      delete obligationJoinIntents.current[id];
      setNotice("Your request to join was sent to the contribution Admin.");
      await load();
    } catch (failure) {
      if (isDefiniteApiRejection(failure)) delete obligationJoinIntents.current[id];
      setError(failure instanceof ApiError ? failure.message : "Your contribution join request could not be confirmed. Retry this request before starting another.");
    } finally {
      setBusyId(null);
    }
  }

  async function decideContributionInvitation(obligation: ContributionObligation, accept: boolean) {
    const id = obligation.obligation_id;
    const existingIntent = obligationInvitationIntents.current[id];
    if (existingIntent && existingIntent.accept !== accept) return;
    const key = existingIntent?.key ?? createMobileIdempotencyKey();
    obligationInvitationIntents.current[id] = { accept, key };
    setBusyId(`obligation:${id}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.decideClientContributionInvitation(id, { accept }, key);
      delete obligationInvitationIntents.current[id];
      setObligationInvitationRetryLocks((current) => ({ ...current, [id]: false }));
      setNotice(accept ? "You accepted the contribution invitation." : "You declined the contribution invitation.");
      await load();
    } catch (failure) {
      if (isDefiniteApiRejection(failure)) {
        delete obligationInvitationIntents.current[id];
        setObligationInvitationRetryLocks((current) => ({ ...current, [id]: false }));
      } else {
        setObligationInvitationRetryLocks((current) => ({ ...current, [id]: true }));
      }
      setError(failure instanceof ApiError ? failure.message : "Your invitation response could not be confirmed. Retry this response before making another decision.");
    } finally {
      setBusyId(null);
    }
  }

  function openObligationPayment(obligation: ContributionObligation) {
    const maxMinor = obligation.member_remaining_minor ?? obligation.remaining_minor;
    setObligationPayment(obligation);
    setObligationPaymentStep(1);
    setObligationPaymentAmount(minorToGrowInput(maxMinor));
    setObligationPaymentQuote(null);
    setObligationPaymentPin("");
    setObligationPaymentTotp("");
    setObligationPaymentRetryLocked(false);
    obligationPaymentIntent.current = null;
    setError(null);
  }

  function closeObligationPayment() {
    if (busyId !== null || obligationPaymentRetryLocked) return;
    setObligationPayment(null);
    setObligationPaymentStep(1);
    setObligationPaymentAmount("");
    setObligationPaymentQuote(null);
    setObligationPaymentPin("");
    setObligationPaymentTotp("");
    setError(null);
  }

  async function createObligationPaymentQuote() {
    if (!obligationPayment) return;
    const amount = parseGrowKesMinor(obligationPaymentAmount);
    if (!amount) {
      setError("Enter a valid contribution amount in KES.");
      return;
    }
    const maximumMinor = BigInt(obligationPayment.member_remaining_minor ?? obligationPayment.remaining_minor);
    if (BigInt(amount) > maximumMinor) {
      setError(`Enter an amount up to ${formatGrowKes(maximumMinor.toString())}.`);
      return;
    }
    setBusyId(`quote:${obligationPayment.obligation_id}`);
    setError(null);
    try {
      const [overview, destinations] = await Promise.all([
        session.services.finance.readClientFinance(),
        session.services.finance.readClientFinanceTransferDestinations(),
      ]);
      // can_initiate describes executive authority to initiate a transfer from
      // an organization wallet; it does not govern personal-wallet contribution
      // debits, which the finance API authorizes against the active obligation.
      const destination = destinations.items.find((item) =>
        item.organization_id === obligationPayment.organization_id,
      );
      if (!destination) throw new Error("The contribution wallet is unavailable for your current membership.");
      const quote = await session.services.finance.createClientFinanceQuote(
        {
          operation: "internal_transfer",
          source_wallet_id: overview.wallet.wallet_id,
          destination_wallet_id: destination.wallet_id,
          amount_minor: amount,
        },
        createMobileIdempotencyKey(),
      );
      setObligationPaymentQuote(quote);
      setObligationPaymentStep(2);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : failure instanceof Error ? failure.message : "A contribution quote could not be created.");
    } finally {
      setBusyId(null);
    }
  }

  async function submitObligationPayment() {
    if (!obligationPayment || !obligationPaymentQuote) return;
    if (!/^[0-9]{6}$/.test(obligationPaymentPin)) {
      setError("Enter your six-digit Wallet PIN.");
      return;
    }
    if (!/^[0-9]{6}$/.test(obligationPaymentTotp)) {
      setError("Enter the current six-digit authenticator code.");
      return;
    }
    const requestBody = {
      quote_id: obligationPaymentQuote.quote_id,
      contribution_obligation_id: obligationPayment.obligation_id,
      wallet_pin: obligationPaymentPin,
      justification: obligationPayment.title,
    };
    const bodyKey = JSON.stringify(requestBody);
    if (!obligationPaymentIntent.current || obligationPaymentIntent.current.body !== bodyKey) {
      obligationPaymentIntent.current = { body: bodyKey, key: createMobileIdempotencyKey() };
    }
    const requestKey = obligationPaymentIntent.current.key;
    setBusyId(`payment:${obligationPayment.obligation_id}`);
    setError(null);
    setNotice(null);
    setObligationPaymentTotp("");
    let requestAttempted = false;
    try {
      await session.proveBusinessTotp(obligationPaymentTotp);
      requestAttempted = true;
      const result = await session.services.finance.createClientFinanceRequest(requestBody, requestKey);
      obligationPaymentIntent.current = null;
      setObligationPaymentRetryLocked(false);
      setNotice(result.state === "posted" ? "Your contribution payment was posted." : "Your contribution payment request was submitted for review.");
      setObligationPayment(null);
      setObligationPaymentQuote(null);
      setObligationPaymentPin("");
      setObligationPaymentStep(1);
      await load();
    } catch (failure) {
      if (requestAttempted && !isDefiniteApiRejection(failure)) {
        setObligationPaymentRetryLocked(true);
        setError("We could not confirm whether this payment was accepted. Retry the same payment with a fresh authenticator code.");
      } else {
        if (requestAttempted && isDefiniteApiRejection(failure)) {
          obligationPaymentIntent.current = null;
          setObligationPaymentQuote(null);
          setObligationPaymentStep(1);
          setObligationPaymentPin("");
        }
        setError(failure instanceof ApiError ? failure.message : "Your contribution payment could not be submitted.");
      }
    } finally {
      setBusyId(null);
    }
  }

  async function createContributionObligation() {
    if (!scopeId) return;
    const dueAt = deadlineForDate(contributionDueDate);
    const targetMinor = parseGrowKesMinor(contributionTarget);
    if (!contributionTitle.trim() || contributionTitle.trim().length > 120) {
      setError("Enter a contribution title between 1 and 120 characters.");
      return;
    }
    if (!targetMinor || !dueAt || new Date(dueAt) <= new Date()) {
      setError("Enter a valid target amount and a future deadline.");
      return;
    }
    const body = {
      organization_id: scopeId,
      title: contributionTitle.trim(),
      description: contributionDescription.trim() || null,
      target_minor: targetMinor,
      due_at: dueAt,
    };
    const bodyKey = JSON.stringify(body);
    if (!obligationCreateIntent.current || obligationCreateIntent.current.body !== bodyKey)
      obligationCreateIntent.current = { body: bodyKey, key: createMobileIdempotencyKey() };
    setBusyId("contribution-create");
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.createAdminContributionObligation(body, obligationCreateIntent.current.key);
      obligationCreateIntent.current = null;
      setContributionCreateRetryLocked(false);
      setContributionCreateOpen(false);
      setContributionCreateStep(1);
      setContributionTitle("");
      setContributionDescription("");
      setContributionTarget("");
      setContributionDueDate("");
      setNotice("The contribution request was created.");
      await load();
    } catch (failure) {
      if (isDefiniteApiRejection(failure)) {
        obligationCreateIntent.current = null;
        setContributionCreateRetryLocked(false);
      } else {
        setContributionCreateRetryLocked(true);
      }
      setError(failure instanceof ApiError ? failure.message : "Contribution creation could not be confirmed. Retry with the same details.");
    } finally {
      setBusyId(null);
    }
  }

  function openSubscriptionDecision(
    obligation: ContributionObligation,
    subscription: ContributionSubscriptionAdminPage["items"][number],
    action: ContributionDecisionAction,
  ) {
    setSubscriptionDecision({ obligation, subscription, action });
    setSubscriptionDecisionStep(1);
    setSubscriptionDecisionRetryLocked(false);
    setSubscriptionAmount(action === "approve" ? minorToGrowInput(subscription.assigned_amount_minor ?? obligation.remaining_minor) : "");
    setError(null);
  }

  async function submitSubscriptionDecision() {
    if (!subscriptionDecision) return;
    const assignedAmount = subscriptionDecision.action === "approve"
      ? parseGrowKesMinor(subscriptionAmount)
      : undefined;
    if (subscriptionDecision.action === "approve" && !assignedAmount) {
      setError("Enter a valid assigned amount in KES.");
      return;
    }
    const body = {
      action: subscriptionDecision.action,
      ...(assignedAmount ? { assigned_amount_minor: assignedAmount } : {}),
    } satisfies ContributionSubscriptionDecision;
    const bodyKey = JSON.stringify(body);
    const subscriptionId = subscriptionDecision.subscription.subscription_id;
    const currentIntent = obligationDecisionIntents.current[subscriptionId];
    if (!currentIntent || currentIntent.body !== bodyKey)
      obligationDecisionIntents.current[subscriptionId] = { body: bodyKey, key: createMobileIdempotencyKey() };
    const intent = obligationDecisionIntents.current[subscriptionId]!;
    setBusyId(`decision:${subscriptionId}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.decideAdminContributionSubscription(subscriptionId, body, intent.key);
      delete obligationDecisionIntents.current[subscriptionId];
      setSubscriptionDecisionRetryLocked(false);
      setSubscriptionDecision(null);
      setNotice(subscriptionDecision.action === "approve" ? "The member was approved with an assigned amount." : subscriptionDecision.action === "decline" ? "The contribution request was declined." : "The member's contribution access was cancelled.");
      await load();
      await toggleAdminObligationSubscriptions(subscriptionDecision.obligation.obligation_id);
    } catch (failure) {
      if (isDefiniteApiRejection(failure)) {
        delete obligationDecisionIntents.current[subscriptionId];
        setSubscriptionDecisionRetryLocked(false);
      } else {
        setSubscriptionDecisionRetryLocked(true);
      }
      setError(failure instanceof ApiError ? failure.message : "The participant decision could not be confirmed. Retry the same decision.");
    } finally {
      setBusyId(null);
    }
  }

  async function inviteContributionMember(obligation: ContributionObligation, membershipId: string) {
    const keyName = `${obligation.obligation_id}:${membershipId}`;
    const key = obligationInviteIntents.current[keyName] ?? createMobileIdempotencyKey();
    obligationInviteIntents.current[keyName] = key;
    setBusyId(`invite:${keyName}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.inviteAdminContributionMember(obligation.obligation_id, { membership_id: membershipId }, key);
      delete obligationInviteIntents.current[keyName];
      setContributionInviteObligation(null);
      setNotice("The member was invited to this contribution request.");
      await load();
      await toggleAdminObligationSubscriptions(obligation.obligation_id);
    } catch (failure) {
      if (isDefiniteApiRejection(failure)) delete obligationInviteIntents.current[keyName];
      setError(failure instanceof ApiError ? failure.message : "The contribution invitation could not be confirmed. Retry before inviting again.");
    } finally {
      setBusyId(null);
    }
  }

  async function loadMerryGoRoundHistory(
    programId: string,
    beforeCycleNumber?: number,
  ) {
    if (historyLoads.current.has(programId)) return;
    historyLoads.current.add(programId);
    const generation = loadGeneration.current;
    setHistoryLoading(programId);
    setError(null);
    try {
      if (session.audience === "client") {
        const page = await session.services.finance.readClientMerryGoRoundHistory(
          programId,
          beforeCycleNumber,
        );
        if (generation !== loadGeneration.current) return;
        setClientCycleHistory((current) => {
          const previous = current[programId];
          const items =
            beforeCycleNumber === undefined
              ? page.items
              : [
                  ...(previous?.items ?? []),
                  ...page.items.filter(
                    (item) =>
                      !previous?.items.some(
                        (existing) => existing.cycle.cycle_id === item.cycle.cycle_id,
                      ),
                  ),
                ];
          return { ...current, [programId]: { ...page, items } };
        });
      } else if (adminCanManage) {
        const page = await session.services.finance.readAdminMerryGoRoundHistory(
          programId,
          beforeCycleNumber,
        );
        if (generation !== loadGeneration.current) return;
        setAdminCycleHistory((current) => {
          const previous = current[programId];
          const items =
            beforeCycleNumber === undefined
              ? page.items
              : [
                  ...(previous?.items ?? []),
                  ...page.items.filter(
                    (item) =>
                      !previous?.items.some(
                        (existing) => existing.cycle.cycle_id === item.cycle.cycle_id,
                      ),
                  ),
                ];
          return { ...current, [programId]: { ...page, items } };
        });
      }
    } catch (failure) {
      if (generation === loadGeneration.current)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load merry-go-round cycle history. Please retry.",
        );
    } finally {
      historyLoads.current.delete(programId);
      setHistoryLoading((current) => (current === programId ? null : current));
    }
  }

  async function loadContributionCycleHistory(
    programId: string,
    beforeCycleNumber?: number,
  ) {
    if (historyLoads.current.has(programId)) return;
    historyLoads.current.add(programId);
    const generation = loadGeneration.current;
    setHistoryLoading(programId);
    setError(null);
    try {
      if (session.audience === "client") {
        const page = await session.services.finance.readClientGrowContributionHistory(
          programId,
          beforeCycleNumber,
        );
        if (generation !== loadGeneration.current) return;
        setClientContributionHistory((current) => {
          const previous = current[programId];
          const items =
            beforeCycleNumber === undefined
              ? page.items
              : [
                  ...(previous?.items ?? []),
                  ...page.items.filter(
                    (item) =>
                      !previous?.items.some(
                        (existing) => existing.cycle.cycle_id === item.cycle.cycle_id,
                      ),
                  ),
                ];
          return { ...current, [programId]: { ...page, items } };
        });
      } else if (adminCanManage) {
        const page = await session.services.finance.readAdminGrowContributionHistory(
          programId,
          beforeCycleNumber,
        );
        if (generation !== loadGeneration.current) return;
        setAdminContributionHistory((current) => {
          const previous = current[programId];
          const items =
            beforeCycleNumber === undefined
              ? page.items
              : [
                  ...(previous?.items ?? []),
                  ...page.items.filter(
                    (item) =>
                      !previous?.items.some(
                        (existing) => existing.cycle.cycle_id === item.cycle.cycle_id,
                      ),
                  ),
                ];
          return { ...current, [programId]: { ...page, items } };
        });
      }
    } catch (failure) {
      if (generation === loadGeneration.current)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load contribution cycle history. Please retry.",
        );
    } finally {
      historyLoads.current.delete(programId);
      setHistoryLoading((current) => (current === programId ? null : current));
    }
  }

  async function loadContributionPaymentHistory(
    programId: string,
    beforePaymentId?: string,
  ) {
    if (historyLoads.current.has(programId)) return;
    historyLoads.current.add(programId);
    const generation = loadGeneration.current;
    setHistoryLoading(programId);
    setError(null);
    try {
      if (session.audience === "client") {
        const page = await session.services.finance.readClientGrowContributionPayments(
          programId,
          beforePaymentId,
        );
        if (generation !== loadGeneration.current) return;
        setClientContributionPayments((current) => {
          const previous = current[programId];
          const items =
            beforePaymentId === undefined
              ? page.items
              : [
                  ...(previous?.items ?? []),
                  ...page.items.filter(
                    (item) =>
                      !previous?.items.some(
                        (existing) => existing.payment_id === item.payment_id,
                      ),
                  ),
                ];
          return { ...current, [programId]: { ...page, items } };
        });
      } else if (adminCanManage) {
        const page = await session.services.finance.readAdminGrowContributionPayments(
          programId,
          beforePaymentId,
        );
        if (generation !== loadGeneration.current) return;
        setAdminContributionPayments((current) => {
          const previous = current[programId];
          const items =
            beforePaymentId === undefined
              ? page.items
              : [
                  ...(previous?.items ?? []),
                  ...page.items.filter(
                    (item) =>
                      !previous?.items.some(
                        (existing) => existing.payment_id === item.payment_id,
                      ),
                  ),
                ];
          return { ...current, [programId]: { ...page, items } };
        });
      }
    } catch (failure) {
      if (generation === loadGeneration.current)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load contribution payment history. Please retry.",
        );
    } finally {
      historyLoads.current.delete(programId);
      setHistoryLoading((current) => (current === programId ? null : current));
    }
  }

  async function loadAdminContributionParticipants(
    programId: string,
    cycleNumber: number,
    beforeParticipationId: string,
  ) {
    const loadKey = `${programId}:participants:${cycleNumber}`;
    if (historyLoads.current.has(programId) || historyLoads.current.has(loadKey)) return;
    historyLoads.current.add(loadKey);
    const generation = loadGeneration.current;
    setHistoryLoading(programId);
    setError(null);
    try {
      const page = await session.services.finance.readAdminGrowContributionCycleParticipants(
        programId,
        cycleNumber,
        beforeParticipationId,
      );
      if (generation !== loadGeneration.current) return;
      setAdminContributionHistory((current) => {
        const history = current[programId];
        if (!history) return current;
        return {
          ...current,
          [programId]: {
            ...history,
            items: history.items.map((item) => {
              if (item.cycle.cycle_number !== cycleNumber) return item;
              return {
                ...item,
                participants: [...item.participants, ...page.items],
                participants_has_more: page.has_more,
                next_before_participation_id: page.next_before_participation_id,
              };
            }),
          },
        };
      });
    } catch (failure) {
      if (generation === loadGeneration.current)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load contribution participants. Please retry.",
        );
    } finally {
      historyLoads.current.delete(loadKey);
      setHistoryLoading((current) => (current === programId ? null : current));
    }
  }

  useEffect(() => {
    if (authorized) void load();
    else setLoading(false);
    return () => {
      loadGeneration.current++;
    };
  }, [authorized, adminCanManage, session.services, session.audience]);

  useEffect(() => {
    setActiveTab(
      session.audience === "client"
        ? initialCategory ?? "goals"
        : workspaceKind === "branch"
          ? "escrow"
          : "programs",
    );
  }, [session.audience, workspaceKind, initialCategory]);

  async function createProgram() {
    if (!scopeId) return;
    const dueAt = deadlineForDate(dueDate);
    const targetMinor = parseGrowKesMinor(targetAmount);
    if (!dueAt) {
      setError("Enter a valid deadline using YYYY-MM-DD.");
      return;
    }
    if (!targetMinor) {
      setError("Enter a valid goal amount in KES (up to two decimal places).");
      return;
    }
    const body: ProgramProposal = {
      scope_organization_id: scopeId,
      program_type: proposalType,
      funding_mode: proposalType === "merry_go_round" ? "rotation" : fundingMode,
      title: title.trim(),
      description: description.trim(),
      target_minor: targetMinor,
      due_at: dueAt,
      recurrence: recurrence ?? null,
    };
    if (proposalType === "merry_go_round") {
      if (!recurrence) {
        setError("Choose weekly or monthly rounds for a merry-go-round.");
        return;
      }
    }
    const bodyKey = JSON.stringify(body);
    if (!intent.current || intent.current.body !== bodyKey)
      intent.current = { body: bodyKey, key: createMobileIdempotencyKey() };
    setBusyId("create");
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.createClientGrowProgram(body, intent.current.key);
      intent.current = null;
      setTitle("");
      setDescription("");
      setTargetAmount("");
      setDueDate("");
      setRecurrence(null);
      setProposalType("personal_goal");
      setFundingMode("fixed_total");
      setStep(1);
      setProposalOpen(false);
      setNotice("Your goal was submitted for Admin review.");
      await load();
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "The goal could not be submitted. Your details are still saved on this screen.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function approveMerryGoRound(program: ProgramView) {
    const rows = participants[program.program_id] ?? [];
    const selected = selectedRoundMembers[program.program_id] ?? [];
    const ready = selected
      .map((membershipId) => rows.find((row) => row.membership_id === membershipId))
      .filter((row): row is ParticipationPage["items"][number] => Boolean(row?.membership_id && (row.state === "requested" || row.state === "accepted")));
    const amount = parseGrowKesMinor(assignmentAmounts[program.program_id] ?? "");
    if (ready.length < 2 || ready.length !== selected.length) {
      setError("Select at least two members who requested or accepted this round.");
      return;
    }
    if (!amount) {
      setError("Enter the contribution amount each member will pay per round.");
      return;
    }
    const body = {
      expected_program_version: program.version,
      participant_membership_ids: ready.map((row) => row.membership_id!),
      per_member_minor: amount,
    };
    const bodyKey = JSON.stringify(body);
    const intent = merryApprovalIntents.current[program.program_id];
    const key = intent?.body === bodyKey
      ? intent.key
      : createMobileIdempotencyKey();
    merryApprovalIntents.current[program.program_id] = { body: bodyKey, key };
    setBusyId(program.program_id);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.approveAdminMerryGoRound(
        program.program_id,
        body,
        key,
      );
      delete merryApprovalIntents.current[program.program_id];
      setGrowFormAction(null);
      setGrowFormStep(1);
      setAssignmentAmounts((current) => {
        const next = { ...current };
        delete next[program.program_id];
        return next;
      });
      setNotice("Rotation approved. The system randomly assigned the recipient order.");
      await load();
      await loadParticipants(program.program_id);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The rotation could not be approved. Refresh and review the member requests.");
    } finally {
      setBusyId(null);
    }
  }

  async function changeMerryGoRoundState(program: ProgramView, action: "restart" | "stop") {
    const intentId = `${action}:${program.program_id}`;
    const priorIntent = merryLifecycleIntents.current[intentId];
    const key = priorIntent?.version === program.version
      ? priorIntent.key
      : createMobileIdempotencyKey();
    merryLifecycleIntents.current[intentId] = { version: program.version, key };
    setBusyId(intentId);
    setError(null);
    setNotice(null);
    try {
      const body = { expected_program_version: program.version };
      if (action === "restart") await session.services.finance.restartAdminMerryGoRound(program.program_id, body, key);
      else await session.services.finance.stopAdminMerryGoRound(program.program_id, body, key);
      delete merryLifecycleIntents.current[intentId];
      setNotice(action === "restart" ? "The next rotation round is prepared for scheduling." : "The merry-go-round was stopped.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The merry-go-round state could not be changed.");
    } finally {
      setBusyId(null);
    }
  }

  async function approveProgram(programId: string) {
    setBusyId(programId);
    setError(null);
    setNotice(null);
    try {
      const key = approvalIntents.current[programId] ?? createMobileIdempotencyKey();
      approvalIntents.current[programId] = key;
      await session.services.finance.approveAdminGrowProgram(
        programId,
        key,
      );
      delete approvalIntents.current[programId];
      setNotice("The goal was approved and its first cycle is active.");
      await load();
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "The goal could not be approved. Refresh and check its current state.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function declineProgramProposal(program: ProgramView) {
    const reason = declineReason.trim();
    if (reason.length < 10 || reason.length > 500) {
      setError("Enter a reason between 10 and 500 characters.");
      return;
    }
    const body = { expected_version: program.version, reason };
    const serialized = JSON.stringify(body);
    const intent = declineIntents.current[program.program_id];
    if (!intent || intent.body !== serialized) {
      declineIntents.current[program.program_id] = {
        body: serialized,
        key: createMobileIdempotencyKey(),
      };
    }
    setBusyId(`decline:${program.program_id}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.declineAdminGrowProgram(
        program.program_id,
        body,
        declineIntents.current[program.program_id]!.key,
      );
      delete declineIntents.current[program.program_id];
      setProgramToDecline(null);
      setDeclineReason("");
      setNotice(program.program_type === "merry_go_round"
        ? "The rotation proposal was declined, and the Group Executive can review your reason."
        : "The proposal was declined, and the member can review your reason.");
      await load();
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "The proposal could not be declined. Refresh and check its current state.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function scheduleCycle(program: ProgramView) {
    if (!program.cycle_id) return;
    const cycleId = program.cycle_id;
    const key = cycleScheduleIntents.current[cycleId] ?? createMobileIdempotencyKey();
    cycleScheduleIntents.current[cycleId] = key;
    setBusyId(`schedule:${cycleId}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.scheduleAdminGrowCycle(cycleId, {}, key);
      delete cycleScheduleIntents.current[cycleId];
      setNotice("The next contribution cycle is scheduled. Members can opt out before it starts.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The next cycle could not be scheduled.");
    } finally {
      setBusyId(null);
    }
  }

  async function optOutCycle(program: ProgramView) {
    if (!program.cycle_id) return;
    const cycleId = program.cycle_id;
    const key = cycleOptOutIntents.current[cycleId] ?? createMobileIdempotencyKey();
    cycleOptOutIntents.current[cycleId] = key;
    setBusyId(`opt-out:${cycleId}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.optOutClientGrowCycle(cycleId, key);
      delete cycleOptOutIntents.current[cycleId];
      setNotice("You will not be included in this contribution cycle.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "You could not opt out of this cycle.");
    } finally {
      setBusyId(null);
    }
  }

  function currentGoalPaymentBinding(
    program: ProgramView,
    amountMinor: string,
  ): GoalPaymentIntentBinding | null {
    if (
      !goalPaymentOwner?.user_id || !goalPaymentOwner.membership_id || !scopeId ||
      !program.scope_organization_id || !program.cycle_id || !program.participation_id ||
      (program.program_type !== "personal_goal" && program.program_type !== "organization_goal")
    ) return null;
    return {
      version: 1,
      status: "pending",
      user_id: goalPaymentOwner.user_id,
      membership_id: goalPaymentOwner.membership_id,
      active_organization_id: scopeId,
      session_organization_id: goalPaymentOwner.organization_id,
      program_scope_organization_id: program.scope_organization_id,
      program_id: program.program_id,
      program_type: program.program_type,
      cycle_id: program.cycle_id,
      participation_id: program.participation_id,
      amount_minor: amountMinor,
    };
  }

  function pendingGoalPaymentMatchesProgram(
    pending: PendingGoalPaymentIntent,
    program: ProgramView,
  ) {
    const binding = currentGoalPaymentBinding(program, pending.amount_minor);
    return binding !== null && sameGoalPaymentBinding(pending, binding);
  }

  async function payProgram(program: ProgramView) {
    if (!program.cycle_id || !program.participation_id) return;
    const requiresGoalStepUp =
      program.program_type === "personal_goal" || program.program_type === "organization_goal";
    const amount = parseGrowKesMinor(paymentAmounts[program.program_id] ?? "");
    if (!amount) {
      setError("Enter a contribution amount in KES (up to two decimal places).");
      return;
    }
    if (requiresGoalStepUp) {
      if (Platform.OS === "web") {
        setError("Goal payments are available in the mobile app with secure recovery enabled.");
        return;
      }
      if (!pendingGoalPaymentReady || pendingGoalPaymentStoreFailed || !pendingGoalPaymentStorageKey) {
        setError("Secure payment recovery is unavailable. No payment was sent.");
        return;
      }
      if (
        !goalPaymentOwner?.user_id ||
        !goalPaymentOwner.membership_id ||
        !scopeId ||
        !program.scope_organization_id
      ) {
        setError("Refresh your active membership before paying this goal.");
        return;
      }
      if (!/^[0-9]{6}$/.test(goalPaymentPinRef.current)) {
        setError("Enter your six-digit Wallet PIN.");
        return;
      }
      if (!/^[0-9]{6}$/.test(goalPaymentTotp)) {
        setError("Enter the current six-digit authenticator code.");
        return;
      }
    }
    if (program.program_type === "merry_go_round") {
      const currentProgram = items.find((item) => item.program_id === program.program_id);
      const currentRound = clientRounds[program.program_id];
      const remaining = currentRound?.remaining_minor;
      if (
        currentProgram?.cycle_id !== program.cycle_id ||
        currentProgram.participation_id !== program.participation_id ||
        currentRound?.is_overdue === true ||
        !isClientMgrPaymentEligible(currentProgram, currentRound) ||
        !remaining
      ) {
        setError("This rotation changed. Close the payment and review the current round.");
        return;
      }
      if (BigInt(amount) > BigInt(remaining)) {
        setError(`Enter up to ${formatGrowKes(remaining)} for this round.`);
        setGrowFormStep(1);
        return;
      }
    }
    const binding = requiresGoalStepUp
      ? currentGoalPaymentBinding(program, amount)
      : null;
    if (requiresGoalStepUp && !binding) {
      setError("Refresh your active membership before paying this goal.");
      return;
    }
    const pendingAtStart = pendingGoalPaymentIntent;
    if (requiresGoalStepUp && pendingAtStart?.status === "confirmed") {
      setGoalPaymentCleanupOnly(true);
      setGrowFormAction(null);
      setGrowFormStep(1);
      setError("This payment was already accepted. Clear its saved confirmation without sending another payment.");
      return;
    }
    if (requiresGoalStepUp && pendingAtStart && !sameGoalPaymentBinding(pendingAtStart, binding!)) {
      setError("A previous goal payment is still awaiting confirmation. Resume that exact payment before starting another.");
      return;
    }
    const body = {
      participation_id: program.participation_id,
      amount_minor: amount,
    };
    const bodyKey = requiresGoalStepUp
      ? JSON.stringify(binding)
      : JSON.stringify({ cycle_id: program.cycle_id, ...body });
    const priorIntent = paymentIntents.current[program.program_id];
    let intentKey = requiresGoalStepUp && pendingAtStart
      ? pendingAtStart.key
      : priorIntent?.body === bodyKey ? priorIntent.key : createMobileIdempotencyKey();
    let goalIntent: PendingGoalPaymentIntent | null = binding
      ? { ...binding, key: intentKey }
      : null;
    paymentIntents.current[program.program_id] = { body: bodyKey, key: intentKey };
    let hadPendingAtStart = requiresGoalStepUp && pendingAtStart !== null;
    let totpCode = requiresGoalStepUp ? goalPaymentTotp : "";
    let intentPersisted = false;
    let requestAttempted = false;
    let paymentPosted = false;
    const paymentGeneration = goalPaymentGeneration.current;
    const paymentContext = { ...goalPaymentContextRef.current };
    setBusyId(program.program_id);
    setError(null);
    setNotice(null);
    if (requiresGoalStepUp) setGoalPaymentTotp("");
    try {
      if (requiresGoalStepUp) {
        setGoalPaymentRetryLocked(true);
        const saved = await saveGoalPaymentIntent(
          pendingGoalPaymentStorageKey!,
          goalIntent!,
        );
        intentPersisted = true;
        intentKey = saved.intent.key;
        goalIntent = saved.intent;
        hadPendingAtStart ||= saved.existed;
        paymentIntents.current[program.program_id] = { body: bodyKey, key: intentKey };
        setPendingGoalPaymentIntent(saved.intent);
        setPendingGoalPaymentStoreFailed(false);
        if (saved.intent.status === "confirmed") {
          setGoalPaymentCleanupOnly(true);
          setGrowFormAction(null);
          setGrowFormStep(1);
          setGoalPaymentRetryLocked(false);
          setError("This payment was already accepted. Clear its saved confirmation without sending another payment.");
          return;
        }
        if (
          !goalPaymentMounted.current ||
          !goalPaymentForeground.current ||
          paymentGeneration !== goalPaymentGeneration.current ||
          !sameGoalPaymentContext(paymentContext, goalPaymentContextRef.current)
        ) return;
        const proof = await session.proveBusinessTotp(totpCode);
        totpCode = "";
        setGoalPaymentTotp("");
        if (proof?.verified !== true) {
          throw new Error("Authenticator code could not be verified. Enter a fresh code and try again.");
        }
        if (
          !goalPaymentForeground.current ||
          paymentGeneration !== goalPaymentGeneration.current ||
          !sameGoalPaymentContext(paymentContext, goalPaymentContextRef.current)
        ) {
          return;
        }
        const walletPin = goalPaymentPinRef.current;
        if (!/^[0-9]{6}$/.test(walletPin)) {
          setError("The Wallet PIN was cleared. Enter it again to retry this exact payment.");
          return;
        }
        requestAttempted = true;
        const paymentPromise = session.services.finance.payClientGrowCycle(
          program.cycle_id,
          { ...body, wallet_pin: walletPin },
          intentKey,
        );
        clearGoalPaymentSecrets();
        const response = await paymentPromise;
        if (
          typeof response?.cycle_id !== "string" ||
          response.cycle_id.toLowerCase() !== program.cycle_id.toLowerCase()
        ) {
          throw new Error("The payment response did not match the reviewed goal cycle.");
        }
        paymentPosted = true;
        if (paymentIntents.current[program.program_id]?.key === intentKey) {
          delete paymentIntents.current[program.program_id];
        }
        try {
          const confirmedIntent = await markGoalPaymentIntentConfirmed(
            pendingGoalPaymentStorageKey!,
            goalIntent!,
          );
          if (
            confirmedIntent &&
            confirmedIntent.key === goalIntent!.key &&
            sameGoalPaymentBinding(confirmedIntent, goalIntent!)
          ) {
            const remainingIntent = await clearGoalPaymentIntentIfCurrent(
              pendingGoalPaymentStorageKey!,
              confirmedIntent,
            );
            if (goalPaymentMounted.current) {
              setPendingGoalPaymentIntent(remainingIntent);
              setPendingGoalPaymentStoreFailed(false);
              setGoalPaymentCleanupOnly(remainingIntent?.status === "confirmed");
            }
          } else if (goalPaymentMounted.current) {
            setPendingGoalPaymentIntent(confirmedIntent);
            setPendingGoalPaymentStoreFailed(false);
            setGoalPaymentCleanupOnly(confirmedIntent?.status === "confirmed");
          }
        } catch {
          holdConfirmedGoalPaymentMarker(
            { ...goalIntent!, status: "confirmed" },
            true,
          );
          return;
        }
        if (goalPaymentMounted.current) {
          setGoalPaymentRetryLocked(false);
        }
      } else {
        requestAttempted = true;
        const response = await session.services.finance.payClientGrowCycle(
          program.cycle_id,
          body,
          intentKey,
        );
        if (
          typeof response?.cycle_id !== "string" ||
          response.cycle_id.toLowerCase() !== program.cycle_id.toLowerCase()
        ) {
          throw new Error("The payment response did not match the reviewed goal cycle.");
        }
        paymentPosted = true;
      }
      if (!goalPaymentMounted.current && requiresGoalStepUp) return;
      delete paymentIntents.current[program.program_id];
      if (goalPaymentMounted.current) {
        setGoalPaymentRetryLocked(false);
        clearGoalPaymentSecrets();
        setGrowFormAction(null);
        setGrowFormStep(1);
        setPaymentAmounts((current) => {
          const next = { ...current };
          delete next[program.program_id];
          return next;
        });
        setNotice("Your contribution payment was posted.");
        await load();
      }
    } catch (failure) {
      if (
        requiresGoalStepUp &&
        (!goalPaymentMounted.current || (!requestAttempted && paymentGeneration !== goalPaymentGeneration.current))
      ) return;
      const definiteRejection = isDefiniteApiRejection(failure);
      if (requiresGoalStepUp && intentPersisted && !paymentPosted &&
        !hadPendingAtStart && (!requestAttempted || definiteRejection)) {
        try {
          const remainingIntent = await clearGoalPaymentIntentIfCurrent(
            pendingGoalPaymentStorageKey!,
            goalIntent!,
          );
          if (goalPaymentMounted.current) {
            setPendingGoalPaymentIntent(remainingIntent);
            setPendingGoalPaymentStoreFailed(false);
            setGoalPaymentCleanupOnly(remainingIntent?.status === "confirmed");
            setGoalPaymentRetryLocked(remainingIntent?.status === "pending");
            if (remainingIntent) {
              setGrowFormAction(null);
              setGrowFormStep(1);
            }
          }
          if (paymentIntents.current[program.program_id]?.key === intentKey) {
            delete paymentIntents.current[program.program_id];
          }
        } catch {
          if (goalPaymentMounted.current) {
            setPendingGoalPaymentIntent(goalIntent);
            setGoalPaymentRetryLocked(true);
            setError("The payment status could not be safely cleared. Retry the same payment with fresh credentials.");
          }
          return;
        }
      }
      if (requiresGoalStepUp && !intentPersisted && !hadPendingAtStart) {
        try {
          const stored = await readStoredGoalPaymentIntent(pendingGoalPaymentStorageKey!);
          setPendingGoalPaymentIntent(stored);
          setPendingGoalPaymentStoreFailed(false);
          setGoalPaymentRetryLocked(stored !== null);
        } catch {
          setPendingGoalPaymentStoreFailed(true);
          setGoalPaymentRetryLocked(true);
        }
      }
      if (!goalPaymentMounted.current) return;
      if (
        requiresGoalStepUp && requestAttempted && !paymentPosted &&
        (!definiteRejection || hadPendingAtStart)
      ) {
        setGoalPaymentRetryLocked(true);
        setError(hadPendingAtStart && definiteRejection
          ? "The latest attempt was rejected, but the original payment is still unresolved. Retry the same amount and cycle with fresh credentials."
          : "We could not confirm whether this payment was accepted. Retry the same amount and cycle with a fresh Wallet PIN and authenticator code.");
      } else if (requiresGoalStepUp && hadPendingAtStart) {
        setGoalPaymentRetryLocked(true);
        setError("The authenticator check did not complete. The original payment remains saved; enter fresh credentials to retry it.");
      } else {
        setError(failure instanceof ApiError
          ? failure.message
          : "The payment could not be completed. Check the details and retry.");
      }
    } finally {
      totpCode = "";
      clearGoalPaymentSecrets();
      if (goalPaymentMounted.current) setBusyId(null);
    }
  }

  async function requestExtension(program: ProgramView) {
    if (!program.cycle_id) return;
    const dueAt = deadlineForDate(extensionDates[program.cycle_id] ?? "");
    const reason = (extensionReasons[program.cycle_id] ?? "").trim();
    if (!dueAt || new Date(dueAt) <= new Date(program.due_at)) {
      setError("Choose a new deadline after the current deadline.");
      return;
    }
    if (reason.length < 10 || reason.length > 500) {
      setError("Explain why the goal needs more time (10 to 500 characters).");
      return;
    }
    const body = { requested_due_at: dueAt, reason };
    const bodyKey = JSON.stringify(body);
    const prior = extensionIntents.current[program.cycle_id];
    const key = prior?.body === bodyKey ? prior.key : createMobileIdempotencyKey();
    extensionIntents.current[program.cycle_id] = { body: bodyKey, key };
    setBusyId(`extension:${program.cycle_id}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.requestClientGrowExtension(program.cycle_id, body, key);
      delete extensionIntents.current[program.cycle_id];
      setGrowFormAction(null);
      setGrowFormStep(1);
      setExtensionDates((current) => {
        const next = { ...current };
        delete next[program.cycle_id!];
        return next;
      });
      setExtensionReasons((current) => {
        const next = { ...current };
        delete next[program.cycle_id!];
        return next;
      });
      setNotice("Your extension request was sent to the Admin for review.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The extension request could not be sent.");
    } finally {
      setBusyId(null);
    }
  }

  async function decideExtension(program: ProgramView, decision: "approve" | "decline") {
    const extensionId = program.extension_request_id;
    if (!extensionId) return;
    const intentId = `${extensionId}:${decision}`;
    setBusyId(intentId);
    setError(null);
    setNotice(null);
    try {
      const key = approvalIntents.current[intentId] ?? createMobileIdempotencyKey();
      approvalIntents.current[intentId] = key;
      await session.services.finance.decideAdminGrowExtension(extensionId, { decision }, key);
      delete approvalIntents.current[intentId];
      setNotice(decision === "approve" ? "The new contribution deadline was approved." : "The extension request was declined.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The extension decision could not be saved.");
    } finally {
      setBusyId(null);
    }
  }

  async function requestCloseout(
    program: ProgramView,
    requestType: "completion" | "end",
  ) {
    const cycleId = program.cycle_id;
    const cycleVersion = program.cycle_version;
    if (!cycleId || cycleVersion === undefined || cycleVersion === null) return;
    const reason = (closeoutReasons[cycleId] ?? "").trim();
    if (reason.length < 10 || reason.length > 500) {
      setError("Explain why the goal should close (10 to 500 characters).");
      return;
    }
    const body = { request_type: requestType, expected_cycle_version: cycleVersion, reason };
    const bodyKey = JSON.stringify(body);
    const prior = closeoutIntents.current[cycleId];
    const key = prior?.body === bodyKey ? prior.key : createMobileIdempotencyKey();
    closeoutIntents.current[cycleId] = { body: bodyKey, key };
    setBusyId(`closeout:${cycleId}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.requestClientGrowCloseout(cycleId, body, key);
      delete closeoutIntents.current[cycleId];
      setGrowFormAction(null);
      setGrowFormStep(1);
      setCloseoutReasons((current) => {
        const next = { ...current };
        delete next[cycleId];
        return next;
      });
      setNotice(
        requestType === "completion"
          ? "Your completion request was sent to the Admin for review."
          : "Your request to end the goal was sent to the Admin for review.",
      );
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The closeout request could not be sent.");
    } finally {
      setBusyId(null);
    }
  }

  async function decideCloseout(
    program: ProgramView,
    decision: "approve" | "decline",
  ) {
    const closeoutId = program.closeout_request_id;
    const cycleVersion = program.cycle_version;
    if (!closeoutId || cycleVersion === undefined || cycleVersion === null) return;
    const intentId = `${closeoutId}:${decision}`;
    setBusyId(intentId);
    setError(null);
    setNotice(null);
    try {
      const key = closeoutDecisionIntents.current[intentId] ?? createMobileIdempotencyKey();
      closeoutDecisionIntents.current[intentId] = key;
      const result = await session.services.finance.decideAdminGrowCloseout(
        closeoutId,
        { decision, expected_cycle_version: cycleVersion },
        key,
      );
      delete closeoutDecisionIntents.current[intentId];
      setGrowFormAction(null);
      setGrowFormStep(1);
      if (result.resolution_type === "residual_review") {
        setNotice("The goal was closed. Open the collective goal’s remaining-funds case to review the proportional refunds.");
      } else {
        setNotice(decision === "approve"
          ? "The closeout was approved. Any payout or refunds continue through their separate approval workflow."
          : "The closeout request was declined.");
      }
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The closeout decision could not be saved.");
    } finally {
      setBusyId(null);
    }
  }

  async function requestParticipation(program: ProgramView) {
    setBusyId(program.program_id);
    setError(null);
    setNotice(null);
    try {
      const key = participationIntents.current[program.program_id] ?? createMobileIdempotencyKey();
      participationIntents.current[program.program_id] = key;
      await session.services.finance.requestClientGrowParticipation(program.program_id, key);
      delete participationIntents.current[program.program_id];
      setNotice("Your request to join is waiting for Admin review.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Your join request could not be sent.");
    } finally {
      setBusyId(null);
    }
  }

  async function respondInvitation(programId: string, decision: "accept" | "decline") {
    setBusyId(programId);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.respondClientGrowInvitation(
        programId,
        { decision },
        createMobileIdempotencyKey(),
      );
      setNotice(decision === "accept" ? "Invitation accepted. An Admin will assign your amount." : "Invitation declined.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Your invitation response could not be saved.");
    } finally {
      setBusyId(null);
    }
  }

  async function suggestParticipant(program: ProgramView, membershipId: string) {
    setBusyId(program.program_id);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.suggestClientGrowParticipant(
        program.program_id,
        { membership_id: membershipId },
        createMobileIdempotencyKey(),
      );
      setNotice("Your invitation suggestion was sent for Admin review.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Your invitation suggestion could not be sent.");
    } finally {
      setBusyId(null);
    }
  }

  async function loadParticipants(programId: string, selectProposalStarter = false) {
    setBusyId(`participants:${programId}`);
    setError(null);
    try {
      const page = await session.services.finance.readAdminGrowParticipants(programId);
      setParticipants((current) => ({ ...current, [programId]: page.items }));
      if (selectProposalStarter && page.items[0]?.membership_id) {
        setSelectedRoundMembers((current) => current[programId]?.length
          ? current
          : { ...current, [programId]: [page.items[0]!.membership_id!] });
      }
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Participants could not be loaded.");
    } finally {
      setBusyId(null);
    }
  }

  async function approveRelease(
    releaseId: string,
    releaseType: "payout" | "refund",
    approvalSide: ReleaseQueuePage["approval_side"],
  ) {
    if (!releaseQueue || releaseQueue.approval_side !== approvalSide) {
      setError("Your workspace changed. Close this sheet and review the current release queue.");
      return;
    }
    const intentId = `${releaseType}:${releaseId}:${approvalSide}`;
    const existingIntent = releaseApprovalIntents.current[intentId];
    const idempotencyKey = existingIntent?.key ?? createMobileIdempotencyKey();
    releaseApprovalIntents.current[intentId] = {
      key: idempotencyKey,
      ambiguous: existingIntent?.ambiguous ?? false,
    };
    setBusyId(releaseId);
    setError(null);
    setNotice(null);
    try {
      if (releaseType === "payout") {
        const result = await session.services.finance.approveAdminGrowPayout(
          releaseId,
          approvalSide,
          idempotencyKey,
        );
        const payoutCopy = contributionPayoutStatusCopy(result.state);
        setNotice(
          result.state === "held_for_review"
            ? payoutCopy.detail ?? "The payout remains held for review."
            : result.state === "posted"
              ? "The payout was posted from group escrow."
              : "Payout approval was recorded.",
        );
      } else {
        await session.services.finance.approveAdminGrowRefund(
          releaseId,
          approvalSide,
          idempotencyKey,
        );
        setNotice("Refund approval was recorded.");
      }
      delete releaseApprovalIntents.current[intentId];
      setReleaseApprovalRetryLocked(false);
      setReleaseApprovalDraft(null);
      await load();
    } catch (failure) {
      const ambiguous =
        !(failure instanceof ApiError) ||
        failure.status >= 500 ||
        failure.code === "response_invalid";
      releaseApprovalIntents.current[intentId] = { key: idempotencyKey, ambiguous };
      setReleaseApprovalRetryLocked(ambiguous);
      setError(
        ambiguous
          ? "We couldn't confirm whether the release approval was accepted. Retry this exact approval to avoid a duplicate."
          : failure.message,
      );
    } finally {
      setBusyId(null);
    }
  }

  async function reconcileCycle(cycleId: string) {
    if (!scopeId) return;
    setBusyId(`reconcile:${cycleId}`);
    setError(null);
    setNotice(null);
    try {
      const result = await session.services.finance.reconcileAdminGrowCycle(
        cycleId,
        scopeId,
        createMobileIdempotencyKey(),
      );
      setNotice(`Escrow balanced at ${formatGrowKes(result.ledger_balance_minor)}.`);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Escrow reconciliation could not be completed.");
    } finally {
      setBusyId(null);
    }
  }

  async function loadMoreBranchEscrowCycles() {
    if (
      !scopeId ||
      !branchEscrowCycles?.has_more ||
      !branchEscrowCycles.next_before_cycle_id ||
      busyId !== null
    )
      return;
    const organizationId = scopeId;
    const beforeCycleId = branchEscrowCycles.next_before_cycle_id;
    setBusyId("branch-escrow-more");
    setError(null);
    try {
      const page = await session.services.finance.readAdminBranchEscrowCycles(
        organizationId,
        beforeCycleId,
      );
      setBranchEscrowCycles((current) =>
        current?.organization_id === organizationId
          ? { ...page, items: [...current.items, ...page.items] }
          : current,
      );
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "More escrow cycles could not be loaded.");
    } finally {
      setBusyId(null);
    }
  }

  async function requestPayout(program: ProgramView) {
    if (!program.cycle_id) return;
    setBusyId(program.program_id);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.requestAdminGrowPayout(
        program.cycle_id,
        createMobileIdempotencyKey(),
      );
      setNotice(
        program.program_type === "merry_go_round"
          ? "Rotation payout sent to the Branch custodian and Group Leader approval queue."
          : "Payout sent to the Branch custodian and goal-owner Admin approval queue.",
      );
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The payout request could not be created.");
    } finally {
      setBusyId(null);
    }
  }

  function confirmRefundRequest(program: ProgramView) {
    if (!program.cycle_id) return;
    setRefundConfirmation(program);
  }

  async function requestRefunds(program: ProgramView) {
    if (!program.cycle_id) return;
    setBusyId(program.program_id);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.requestAdminGrowRefunds(
        program.cycle_id,
        createMobileIdempotencyKey(),
      );
      setNotice("Payer refunds were sent to the Branch and goal-owner approval queue.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The refund request could not be created.");
    } finally {
      setBusyId(null);
    }
  }

  function confirmSelectedRefundRequest() {
    const program = refundConfirmation;
    setRefundConfirmation(null);
    if (program) void requestRefunds(program);
  }

  async function inviteParticipant(program: ProgramView, membershipId: string) {
    setBusyId(`invite:${membershipId}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.inviteAdminGrowParticipant(
        program.program_id,
        membershipId,
        createMobileIdempotencyKey(),
      );
      setNotice("Invitation sent. The member must accept before an amount is assigned.");
      await loadParticipants(program.program_id, true);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The invitation could not be sent.");
    } finally {
      setBusyId(null);
    }
  }

  async function inviteOrganization(program: ProgramView, organizationId: string) {
    const intentKey = `${program.program_id}:${organizationId}`;
    const key = organizationInviteIntents.current[intentKey] ?? createMobileIdempotencyKey();
    organizationInviteIntents.current[intentKey] = key;
    setBusyId(`organization-invite:${organizationId}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.inviteAdminGrowOrganization(
        program.program_id,
        organizationId,
        key,
      );
      delete organizationInviteIntents.current[intentKey];
      setNotice("Group invitation sent. Its Group Leader must accept before members can join.");
      await loadParticipants(program.program_id, true);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The Group invitation could not be sent.");
    } finally {
      setBusyId(null);
    }
  }

  async function respondToOrganizationInvitation(
    participationId: string,
    decision: "accept" | "decline",
  ) {
    setBusyId(participationId);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.respondAdminGrowOrganizationInvitation(
        participationId,
        { decision },
        createMobileIdempotencyKey(),
      );
      setNotice(decision === "accept" ? "Group invitation accepted." : "Group invitation declined.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The Group invitation could not be updated.");
    } finally {
      setBusyId(null);
    }
  }

  async function approveParticipant(
    program: ProgramView,
    participant: ParticipationPage["items"][number],
  ) {
    if (!participant.membership_id) return;
    const amount = parseGrowKesMinor(assignmentAmounts[participant.participation_id] ?? "");
    if (!amount) {
      setError("Enter a valid assigned amount in KES.");
      return;
    }
    setBusyId(participant.participation_id);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.approveAdminGrowParticipant(
        program.program_id,
        participant.membership_id,
        { assigned_minor: amount, expected_program_version: participant.program_version },
        createMobileIdempotencyKey(),
      );
      setGrowFormAction(null);
      setGrowFormStep(1);
      setAssignmentAmounts((current) => {
        const next = { ...current };
        delete next[participant.participation_id];
        return next;
      });
      setNotice("Member amount approved and saved.");
      await load();
      await loadParticipants(program.program_id);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The member amount could not be approved.");
    } finally {
      setBusyId(null);
    }
  }

  function openGrowForm(action: GrowFormAction) {
    if (
      action.kind === "contribution" &&
      (action.program.program_type === "personal_goal" || action.program.program_type === "organization_goal")
    ) {
      if (
        Platform.OS === "web" || !pendingGoalPaymentReady || pendingGoalPaymentStoreFailed ||
        pendingGoalPaymentIntent !== null
      ) {
        setError("A goal payment is unavailable until secure recovery is ready and any earlier payment is resolved.");
        return;
      }
    }
    setGrowFormAction(action);
    setGrowFormStep(1);
    setGoalPaymentPin("");
    goalPaymentPinRef.current = "";
    setGoalPaymentTotp("");
    setGoalPaymentRetryLocked(false);
    setError(null);
    setNotice(null);
  }

  function openPendingGoalPayment(program: ProgramView) {
    const pending = pendingGoalPaymentIntent;
    if (pending?.status === "confirmed") {
      setGoalPaymentCleanupOnly(true);
      setError("This payment was already accepted. Clear its saved confirmation without sending another payment.");
      return;
    }
    if (
      !pending || !pendingGoalPaymentReady || pendingGoalPaymentStoreFailed ||
      Platform.OS === "web" || !pendingGoalPaymentMatchesProgram(pending, program)
    ) {
      setError("The saved goal payment cannot be resumed in this membership scope. Contact support to reconcile it.");
      return;
    }
    setPaymentAmounts((current) => ({
      ...current,
      [program.program_id]: minorToGrowInput(pending.amount_minor),
    }));
    setGrowFormAction({ kind: "contribution", program });
    setGrowFormStep(2);
    setGoalPaymentPin("");
    goalPaymentPinRef.current = "";
    setGoalPaymentTotp("");
    setGoalPaymentRetryLocked(true);
    setError(null);
    setNotice(null);
  }

  async function clearConfirmedPendingGoalPayment() {
    const pending = pendingGoalPaymentIntent;
    if (
      !pending ||
      (!goalPaymentCleanupOnly && pending.status !== "confirmed") ||
      !pendingGoalPaymentStorageKey
    ) return;
    setBusyId("goal-payment-cleanup");
    setError(null);
    setNotice(null);
    try {
      const remaining = await clearGoalPaymentIntentIfCurrent(
        pendingGoalPaymentStorageKey,
        pending,
      );
      if (paymentIntents.current[pending.program_id]?.key === pending.key) {
        delete paymentIntents.current[pending.program_id];
      }
      if (!goalPaymentMounted.current) return;
      setPendingGoalPaymentIntent(remaining);
      setPendingGoalPaymentStoreFailed(false);
      setGoalPaymentCleanupOnly(remaining?.status === "confirmed");
      setGoalPaymentRetryLocked(false);
      setGrowFormAction(null);
      setGrowFormStep(1);
      setNotice(remaining
        ? "The confirmed payment marker was cleared. Another saved goal payment still needs review."
        : "The payment was already accepted. Its saved confirmation was cleared without sending another payment.");
    } catch {
      if (!goalPaymentMounted.current) return;
      setPendingGoalPaymentStoreFailed(true);
      setGoalPaymentCleanupOnly(true);
      setError("The payment was already accepted, but its saved confirmation could not be cleared. Contact support; no payment will be sent again from this screen.");
    } finally {
      if (goalPaymentMounted.current) setBusyId(null);
    }
  }

  function holdConfirmedGoalPaymentMarker(
    intent: PendingGoalPaymentIntent,
    storageUnavailable: boolean,
  ) {
    if (!goalPaymentMounted.current) return;
    setPendingGoalPaymentIntent(intent);
    setPendingGoalPaymentStoreFailed(storageUnavailable);
    setGoalPaymentCleanupOnly(true);
    setGoalPaymentRetryLocked(false);
    setGrowFormAction(null);
    setGrowFormStep(1);
    clearGoalPaymentSecrets();
    setError(null);
    setNotice("Payment accepted. The saved confirmation needs cleanup; no further payment will be sent from this screen.");
  }

  function closeGrowForm() {
    if (busyId !== null || (goalPaymentRetryLocked && !goalPaymentCleanupOnly)) return;
    setGrowFormAction(null);
    setGrowFormStep(1);
    setGoalPaymentPin("");
    goalPaymentPinRef.current = "";
    setGoalPaymentTotp("");
    setError(null);
  }

  function growFormReady() {
    if (!growFormAction) return false;
    if (growFormStep === 2) {
      if (
        growFormAction.kind === "contribution" &&
        (growFormAction.program.program_type === "personal_goal" ||
          growFormAction.program.program_type === "organization_goal")
      ) {
        return /^[0-9]{6}$/.test(goalPaymentPin) && /^[0-9]{6}$/.test(goalPaymentTotp);
      }
      if (
        growFormAction.kind === "participant_approval" &&
        growFormAction.program.funding_mode === "matched_per_participant"
      ) {
        return matchedTargetAfterAssignment(
          growFormAction.program,
          assignmentAmounts[growFormAction.participant.participation_id] ?? "",
        ) !== null;
      }
      return true;
    }
    switch (growFormAction.kind) {
      case "merry_approval":
        return (selectedRoundMembers[growFormAction.program.program_id] ?? []).length >= 2 &&
          Boolean(parseGrowKesMinor(assignmentAmounts[growFormAction.program.program_id] ?? ""));
      case "participant_approval":
        return Boolean(parseGrowKesMinor(assignmentAmounts[growFormAction.participant.participation_id] ?? ""));
      case "contribution":
        return Boolean(parseGrowKesMinor(paymentAmounts[growFormAction.program.program_id] ?? ""));
      case "extension": {
        const cycleId = growFormAction.program.cycle_id;
        if (!cycleId) return false;
        const dueAt = deadlineForDate(extensionDates[cycleId] ?? "");
        const reason = (extensionReasons[cycleId] ?? "").trim();
        return Boolean(dueAt && new Date(dueAt) > new Date(growFormAction.program.due_at) && reason.length >= 10 && reason.length <= 500);
      }
      case "closeout": {
        const cycleId = growFormAction.program.cycle_id;
        const reason = (closeoutReasons[cycleId ?? ""] ?? "").trim();
        return Boolean(
          cycleId &&
            growFormAction.program.cycle_version &&
            reason.length >= 10 &&
            reason.length <= 500,
        );
      }
      case "closeout_decision":
        return Boolean(
          growFormAction.program.closeout_request_id &&
            growFormAction.program.cycle_version,
        );
    }
  }

  function submitGrowForm() {
    if (!growFormAction) return;
    if (growFormStep === 1) {
      if (!growFormReady()) {
        setError(growFormAction.kind === "extension"
          ? "Choose a deadline after the current one and explain the request in 10 to 500 characters."
          : growFormAction.kind === "closeout"
            ? "Explain why the goal should close (10 to 500 characters)."
          : growFormAction.kind === "merry_approval"
            ? "Select at least two eligible members and enter the amount per member."
            : "Enter a valid amount in KES.");
        return;
      }
      if (
        growFormAction.kind === "contribution" &&
        growFormAction.program.program_type === "merry_go_round"
      ) {
        const program = growFormAction.program;
        const currentProgram = items.find((item) => item.program_id === program.program_id);
        const currentRound = clientRounds[program.program_id];
        const remaining = currentRound?.remaining_minor;
        const amount = parseGrowKesMinor(paymentAmounts[program.program_id] ?? "");
        if (
          !currentProgram ||
          currentProgram.cycle_id !== program.cycle_id ||
          currentProgram.participation_id !== program.participation_id ||
          currentRound?.is_overdue === true ||
          !isClientMgrPaymentEligible(currentProgram, currentRound) ||
          !remaining ||
          !amount
        ) {
          setError("This rotation changed. Close the payment and review the current round.");
          return;
        }
        if (BigInt(amount) > BigInt(remaining)) {
          setError(`Enter up to ${formatGrowKes(remaining)} for this round.`);
          return;
        }
      }
      setError(null);
      setGrowFormStep(2);
      return;
    }
    switch (growFormAction.kind) {
      case "merry_approval":
        void approveMerryGoRound(growFormAction.program);
        break;
      case "participant_approval":
        void approveParticipant(growFormAction.program, growFormAction.participant);
        break;
      case "contribution":
        void payProgram(growFormAction.program);
        break;
      case "extension":
        void requestExtension(growFormAction.program);
        break;
      case "closeout":
        void requestCloseout(growFormAction.program, growFormAction.requestType);
        break;
      case "closeout_decision":
        void decideCloseout(growFormAction.program, growFormAction.decision);
        break;
    }
  }

  const matchedTargetPreview = growFormAction?.kind === "participant_approval" &&
    growFormAction.program.funding_mode === "matched_per_participant"
    ? matchedTargetAfterAssignment(
        growFormAction.program,
        assignmentAmounts[growFormAction.participant.participation_id] ?? "",
      )
    : null;

  if (!authorized)
    return (
      <StateCard
        state="unauthorized"
        title="Grow needs an active business session"
        message="Sign in to the correct Client or Admin app to continue."
      />
    );
  if (canManageInvestments && (adminScope?.role === "foundation_admin" || !adminCanManage)) {
    return <InvestmentGovernance />;
  }
  if (loading) return <StateCard state="loading" title="Loading Grow programs" />;
  if (initialLoadFailed && items.length === 0)
    return (
      <StateCard
        state="error"
        title="Grow programs did not load"
        message={error ?? "Unable to load Grow programs. Please retry."}
        onAction={() => void load()}
       actionLabel="Try again"/>
    );

  if (
    session.audience === "admin" &&
    (!adminCanManage || !supportsAdminGrowWorkspace(workspaceKind))
  )
    return (
      <StateCard
        state="unauthorized"
        title="Grow is not available in this workspace"
        message="Contribution review is available in Branch Admin, CBO Admin, and Group Leader workspaces."
      />
    );

  const tabs = session.audience === "client"
    ? [
        { id: "programs", label: "Programs", count: items.filter((item) => item.program_type === "organization_goal").length },
        { id: "goals", label: "Goals", count: items.filter((item) => item.program_type === "personal_goal").length },
        { id: "rotations", label: "Rotations", count: items.filter((item) => item.program_type === "merry_go_round").length },
        { id: "contributions", label: "Contributions", count: contributionObligations.length },
        { id: "investments", label: "Investments", count: 0 },
      ]
    : [
        { id: "programs", label: "Programs", count: items.length },
        { id: "participation", label: "Participation", count: invitations.length },
        ...(workspaceKind === "branch" ? [] : [{ id: "contributions", label: "Contributions", count: contributionObligations.length }]),
        { id: "escrow", label: "Escrow", count: releaseQueue?.items.length ?? 0 },
        ...(canManageInvestments ? [{ id: "investments", label: "Investments", count: 0 }] : []),
      ];
  const selectedTab = tabs.some((tab) => tab.id === activeTab)
    ? activeTab
    : tabs[0]?.id ?? "programs";
  const query = catalogueSearch.trim().toLowerCase();
  function matchesCatalogue(title: string, state: string, mine: boolean) {
    if (query && ![title, state].some((item) => item.toLowerCase().includes(query))) return false;
    if (catalogueFilter === "mine") return mine;
    if (catalogueFilter === "active") return state === "active" || state === "open";
    if (catalogueFilter === "drafts") return state === "draft" || state === "proposed";
    if (catalogueFilter === "closed") return ["closed", "completed", "cancelled", "expired", "ended"].includes(state);
    return true;
  }
  const displayedPrograms = items.filter((program) => {
    if (session.audience === "admin") return selectedTab === "programs" || selectedTab === "participation";
    const expectedType = selectedTab === "goals" ? "personal_goal"
      : selectedTab === "programs" ? "organization_goal"
      : selectedTab === "rotations" ? "merry_go_round" : null;
    return program.program_type === expectedType && matchesCatalogue(
      program.title, program.state, program.program_type === "personal_goal" || Boolean(program.participation_id),
    );
  });
  const displayedObligations = contributionObligations.filter((obligation) => matchesCatalogue(
    obligation.title, obligation.state, Boolean(obligation.assigned_minor),
  ));
  const canProposeOrganizationGoal =
    (workspaceKind === "cbo" && clientExecutiveOffice.cbo_executive_office !== null)
    || (workspaceKind === "group" && clientExecutiveOffice.group_executive_office !== null);
  const canProposeRotation = workspaceKind === "group" && clientExecutiveOffice.group_executive_office !== null;
  const personalGoals = items.filter((item) => item.program_type === "personal_goal");
  const goalSavings = personalGoalSavingsMinor(personalGoals);
  const activeGoals = personalGoals.filter((item) => item.state === "active").length;
  const pendingGoals = personalGoals.filter((item) => item.closeout_state === "pending" || item.extension_request_id).length;
  const categories = [
    { id: "programs", title: "Programs", description: "Community initiatives", glyph: "albums-outline", newLabel: canProposeOrganizationGoal ? "Propose program" : null, proposal: "organization_goal" },
    { id: "goals", title: "Goals", description: "Personal and shared savings", glyph: "flag-outline", newLabel: "New goal", proposal: "personal_goal" },
    { id: "rotations", title: "Rotations", description: "Merry-go-round circles", glyph: "sync-outline", newLabel: canProposeRotation ? "Propose rotation" : null, proposal: "merry_go_round" },
    { id: "contributions", title: "Contributions", description: "Community commitments", glyph: "people-outline", newLabel: null, proposal: null },
    { id: "investments", title: "Investments", description: "Financial products", glyph: "trending-up-outline", newLabel: null, proposal: null },
  ] as const;
  const pendingGoalPaymentScopeMatches = Boolean(
    pendingGoalPaymentIntent &&
    goalPaymentOwner?.user_id === pendingGoalPaymentIntent.user_id &&
    goalPaymentOwner.membership_id === pendingGoalPaymentIntent.membership_id &&
    scopeId === pendingGoalPaymentIntent.active_organization_id &&
    goalPaymentOwner.organization_id === pendingGoalPaymentIntent.session_organization_id,
  );
  const pendingGoalBaseProgram = pendingGoalPaymentIntent
    ? items.find((program) =>
        program.program_id === pendingGoalPaymentIntent.program_id &&
        program.program_type === pendingGoalPaymentIntent.program_type,
      )
    : null;
  const pendingGoalRetryProgram = pendingGoalPaymentIntent && pendingGoalBaseProgram &&
    pendingGoalPaymentMatchesProgram(pendingGoalPaymentIntent, pendingGoalBaseProgram)
    ? pendingGoalBaseProgram
    : null;
  const canResumePendingGoalPayment = Boolean(
    pendingGoalPaymentIntent && pendingGoalPaymentReady && !pendingGoalPaymentStoreFailed &&
    pendingGoalPaymentIntent.status === "pending" &&
    Platform.OS !== "web" && pendingGoalPaymentScopeMatches && pendingGoalRetryProgram,
  );
  const pendingGoalPaymentConfirmed = Boolean(
    goalPaymentCleanupOnly || pendingGoalPaymentIntent?.status === "confirmed",
  );

  return (
    <View style={{ gap: 20 }}>
      {error ? <InlineAlert message={error} tone="danger" /> : null}
      {notice ? <InlineAlert message={notice} tone="success" /> : null}
      {session.audience === "client" && pendingGoalPaymentStoreFailed ? (
        <InlineAlert tone="warning" message="Secure payment recovery could not be read. Goal payments are paused. Contact support to reconcile any saved request." />
      ) : null}
      {session.audience === "client" && Platform.OS === "web" ? (
        <InlineAlert message="Goal payments are available in the mobile app with secure recovery enabled." />
      ) : null}
      {session.audience === "client" && pendingGoalPaymentIntent ? (
        <Surface style={{ gap: theme.spacing.md }}>
          <NKText variant="label">{pendingGoalPaymentConfirmed ? "Goal payment already accepted" : "Goal payment confirmation needed"}</NKText>
          <NKText variant="body" tone="muted">{!pendingGoalPaymentScopeMatches
            ? pendingGoalPaymentConfirmed
              ? "A saved confirmation marker from another membership scope can be cleared without sending a payment."
              : "A saved goal payment from another membership scope is awaiting reconciliation. New goal payments are paused."
            : pendingGoalPaymentConfirmed
              ? `${appearance?.walletAmountsVisible === false ? "Amounts hidden" : formatGrowKes(pendingGoalPaymentIntent.amount_minor)} was already accepted. Its saved confirmation can be cleared without sending another payment.`
              : `${appearance?.walletAmountsVisible === false ? "Amounts hidden" : formatGrowKes(pendingGoalPaymentIntent.amount_minor)} for this goal is saved with its original cycle and request key. New goal payments are paused until it is resolved.`}</NKText>
          {pendingGoalPaymentConfirmed ? (
            <Button disabled={busyId !== null} onPress={() => void clearConfirmedPendingGoalPayment()}>
              Clear saved confirmation
            </Button>
          ) : canResumePendingGoalPayment && pendingGoalRetryProgram ? (
            <Button disabled={busyId !== null} onPress={() => openPendingGoalPayment(pendingGoalRetryProgram)}>
              Review and retry the same payment
            </Button>
          ) : (
            <InlineAlert tone="warning" message={pendingGoalPaymentScopeMatches ? "The saved goal is not available in this workspace. Contact support to reconcile it." : "This payment belongs to a different membership scope. Switch back to that scope or contact support before making another goal payment."} />
          )}
        </Surface>
      ) : null}
      {session.audience === "client" && hasLoadedOnce.current ? (
        <GradientBackground colors={["#174D3F", "#09332C"]} radius={22} style={{ gap: 10, padding: 17, overflow: "hidden" }}>
          <PatternBackdrop pattern="topographic" intensity="ambient" opacity={0.035} colors={["#D1E7DD"]} mode="inherit" />
          <NKText variant="label" style={{ color: "#D1E7DD", fontSize: 10, letterSpacing: 1 }}>PERSONAL GOAL SAVINGS</NKText>
          <NKText variant="numeric" style={{ color: "#FFFFFF", fontSize: 25 }}>{appearance?.walletAmountsVisible === false ? "••••••••" : formatGrowKes(goalSavings)}</NKText>
          <View style={{ flexDirection: "row", gap: 12, borderTopWidth: 1, borderTopColor: "#FFFFFF35", paddingTop: 8 }}>
            <View style={{ flex: 1 }}>
              <NKText variant="numeric" style={{ color: "#FFFFFF" }}>{activeGoals}</NKText>
              <NKText variant="caption" style={{ color: "#D1E7DD" }}>Active goals</NKText>
            </View>
            <View style={{ flex: 1 }}>
              <NKText variant="numeric" style={{ color: "#FFFFFF" }}>{pendingGoals}</NKText>
              <NKText variant="caption" style={{ color: "#D1E7DD" }}>Pending goal requests</NKText>
            </View>
          </View>
        </GradientBackground>
      ) : null}
      {session.audience === "client" ? (
        <View
          accessibilityRole="tablist"
          style={{
            flexDirection: "row",
            alignItems: "stretch",
            gap: 4,
            padding: 4,
            borderRadius: 18,
            backgroundColor: theme.colors.inset,
          }}
        >
          {tabs.map((tab) => {
            const selected = selectedTab === tab.id;
            const icon = clientGrowTabIcons[tab.id as keyof typeof clientGrowTabIcons];
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected }}
                onPress={() => browseCategory(tab.id)}
                style={({ pressed }) => ({
                  flex: 1,
                  minWidth: 0,
                  minHeight: 58,
                  paddingHorizontal: 2,
                  paddingVertical: 6,
                  borderRadius: 14,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3,
                  backgroundColor: selected ? theme.colors.surface : "transparent",
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Icon
                  component={icon}
                  color={selected ? theme.colors.primary : theme.colors.muted}
                  size={17}
                />
                <NKText
                  variant="caption"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={{
                    color: selected ? theme.colors.primary : theme.colors.muted,
                    fontSize: 10,
                    fontWeight: selected ? "700" : "600",
                    lineHeight: 12,
                    textAlign: "center",
                  }}
                >
                  {tab.label}
                </NKText>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Tabs
          items={tabs.map((tab) => ({
            key: tab.id,
            label: tab.label,
          }))}
          value={selectedTab}
          variant="segmented"
          size="sm"
          density="compact"
          onChange={setActiveTab}
        />
      )}
      {session.audience === "admin" && selectedTab === "investments" ? <InvestmentGovernance /> : null}
      {session.audience === "admin" && selectedTab === "programs" ? <ReleaseAdminCollectiveInstallments format={formatGrowKes} /> : null}
      {session.audience === "admin" && selectedTab === "programs" ? <GrowMatchingCboReview /> : null}
      {session.audience === "client" ? (
        <>
          <BottomSheet visible={growActionsOpen} title="Grow actions" onClose={() => setGrowActionsOpen(false)} size="large">
            <Surface style={{ gap: 0 }}>
              {categories.map(({ id, title, description, glyph, newLabel, proposal }, index) => (
                <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: 6, borderTopWidth: index ? 1 : 0, borderColor: theme.colors.border }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Browse ${title}`} onPress={() => browseCategory(id)} style={{ flex: 1, flexDirection: "row", alignItems: "center", minHeight: 60, gap: 8 }}>
                    <View style={{ width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.inset }}>
                      <Ionicons name={glyph} size={18} color={theme.colors.primary} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <NKText variant="label">{title}</NKText>
                      <NKText variant="caption" tone="muted">{description}</NKText>
                    </View>
                  </Pressable>
                  {newLabel && proposal ? <Button size="sm" variant="secondary" onPress={() => propose(proposal, id)}>{newLabel}</Button> : null}
                </View>
              ))}
            </Surface>
          </BottomSheet>
          {selectedTab !== "investments" ? (
            <View style={{ gap: 9 }}>
              <TextField label="Search Grow" placeholder={`Search ${selectedTab}`} value={catalogueSearch} onChangeText={setCatalogueSearch} />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>
                {([ ["all", "All"], ["mine", "My items"], ["active", "Active"], ["drafts", "Drafts"], ["closed", "Closed"] ] as const).map(([key, label]) => (
                  <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: catalogueFilter === key }} onPress={() => setCatalogueFilter(key)} style={{ minHeight: 44, justifyContent: "center", borderRadius: 999, paddingHorizontal: 9, backgroundColor: catalogueFilter === key ? theme.colors.primary : theme.colors.inset }}>
                    <NKText variant="caption" style={{ color: catalogueFilter === key ? theme.colors.onPrimary : theme.colors.muted }}>{label}</NKText>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
          {selectedTab === "goals" ? (
            <>
              <GrowSectionTitle title="Your personal goals" action={`${displayedPrograms.length} goals`} />
              {displayedPrograms.length === 0 && catalogueFilter === "all" && !query ? (
                <Button onPress={() => propose("personal_goal", "goals")}>
                  {canProposeOrganizationGoal ? "Start a goal" : "Start a personal goal"}
                </Button>
              ) : null}
            </>
          ) : null}
          {selectedTab === "investments" ? <InvestmentCatalogue /> : null}
          {selectedTab === "programs" ? <ClientCollectiveGoalGovernance format={formatGrowKes} /> : null}
          {selectedTab === "programs" ? <ClientGrowMatching /> : null}
          {selectedTab === "programs" ? <ClientGrowCatalogue /> : null}
          {selectedTab === "rotations" && workspaceKind === "group" && scopeId ? (
            <>
              <MgrDisciplineQueue key={scopeId} audience="client" organizationId={scopeId} />
              <MgrPenaltyPolicy key={`penalties:${scopeId}`} groupId={scopeId}
                office={clientExecutiveOffice.group_executive_office} />
              <MgrPenaltyWaivers key={`waivers:${scopeId}`} groupId={scopeId}
                executiveOffice={clientExecutiveOffice.group_executive_office} />
            </>
          ) : null}
          {selectedTab === "rotations" && workspaceKind === "cbo" ? (
            <MgrCboGuaranteeWork office={clientExecutiveOffice.cbo_executive_office} />
          ) : null}
          {selectedTab === "contributions" ? (
            <>
              <GrowSectionTitle title="Community contributions" action={`${displayedObligations.length} available`} />
              {displayedObligations.length === 0 ? (
                <InlineAlert message={query || catalogueFilter !== "all" ? "No matching contributions." : "There are no community contribution requests in your active CBO or Group workspace."} />
              ) : displayedObligations.map((obligation) => (
                <Surface key={obligation.obligation_id} style={{ gap: theme.spacing.md }}>
                  <View style={{ gap: theme.spacing.xs }}>
                    <NKText variant="subtitle">{obligation.title}</NKText>
                    {obligation.description ? <NKText variant="body" tone="muted">{obligation.description}</NKText> : null}
                    <NKText variant="caption" tone="muted">{obligation.organization_kind.toUpperCase()} · Due {obligation.due_at?.slice(0, 10) ?? "No due date"} · {obligation.state}</NKText>
                  </View>
                  <NKText variant="body">{appearance?.walletAmountsVisible === false ? "Amounts hidden" : `${formatGrowKes(obligation.paid_minor)} raised of ${formatGrowKes(obligation.target_minor)} · ${formatGrowKes(obligation.remaining_minor)} remaining`}</NKText>
                  {obligation.subscription_state === "invited" ? (
                    <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
                      <View style={{ flex: 1 }}><Button disabled={busyId !== null || (obligationInvitationRetryLocks[obligation.obligation_id] === true && obligationInvitationIntents.current[obligation.obligation_id]?.accept !== true)} loading={busyId === `obligation:${obligation.obligation_id}`} onPress={() => void decideContributionInvitation(obligation, true)}>{obligationInvitationRetryLocks[obligation.obligation_id] === true && obligationInvitationIntents.current[obligation.obligation_id]?.accept === true ? "Retry acceptance" : "Accept invitation"}</Button></View>
                      <View style={{ flex: 1 }}><Button variant="secondary" disabled={busyId !== null || (obligationInvitationRetryLocks[obligation.obligation_id] === true && obligationInvitationIntents.current[obligation.obligation_id]?.accept !== false)} loading={busyId === `obligation:${obligation.obligation_id}`} onPress={() => void decideContributionInvitation(obligation, false)}>{obligationInvitationRetryLocks[obligation.obligation_id] === true && obligationInvitationIntents.current[obligation.obligation_id]?.accept === false ? "Retry decline" : "Decline"}</Button></View>
                    </View>
                  ) : obligation.subscription_state === "requested" ? (
                    <InlineAlert message="Your request to join is waiting for Admin review." />
                  ) : obligation.subscription_state === "not_subscribed" && obligation.state === "open" ? (
                    <Button disabled={busyId !== null} loading={busyId === `obligation:${obligation.obligation_id}`} onPress={() => void requestContributionJoin(obligation)}>Request to join</Button>
                  ) : null}
                  {obligation.can_pay ? (
                    <Button disabled={busyId !== null} onPress={() => openObligationPayment(obligation)}>{`Pay contribution${obligation.member_remaining_minor ? ` · ${formatGrowKes(obligation.member_remaining_minor)} assigned remaining` : ""}`}</Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    loading={historyLoading === `obligation:${obligation.obligation_id}`}
                    onPress={() => {
                      const expanded = expandedObligationPayments[obligation.obligation_id] === true;
                      setExpandedObligationPayments((current) => ({ ...current, [obligation.obligation_id]: !expanded }));
                      if (!expanded && !obligationPaymentHistory[obligation.obligation_id]) void loadObligationPayments(obligation.obligation_id);
                    }}
                  >{expandedObligationPayments[obligation.obligation_id] ? "Hide my payment history" : "Show my payment history"}</Button>
                  {expandedObligationPayments[obligation.obligation_id] ? (
                    <View style={{ gap: theme.spacing.sm }}>
                      {(obligationPaymentHistory[obligation.obligation_id]?.items ?? []).map((payment) => (
                        <View key={payment.payment_id} style={{ flexDirection: "row", justifyContent: "space-between", gap: theme.spacing.sm }}>
                          <NKText variant="caption" tone="muted">{new Date(payment.created_at).toLocaleDateString()}</NKText>
                          <NKText variant="caption">{formatGrowKes(payment.amount_minor)}</NKText>
                        </View>
                      ))}
                      {obligationPaymentHistory[obligation.obligation_id]?.has_more ? (
                        <Button variant="secondary" loading={historyLoading === `obligation:${obligation.obligation_id}`} onPress={() => void loadObligationPayments(obligation.obligation_id, obligationPaymentHistory[obligation.obligation_id]?.next_before_payment_id ?? undefined)}>Load older payments</Button>
                      ) : null}
                      {obligationPaymentHistory[obligation.obligation_id]?.items.length === 0 ? <NKText variant="caption" tone="muted">No payments yet.</NKText> : null}
                    </View>
                  ) : null}
                </Surface>
              ))}
            </>
          ) : null}
          {selectedTab === "programs" && invitations.length > 0 ? (
            <>
              <GrowSectionTitle title="Contribution invitations" action={`${invitations.length} pending`} />
              {invitations.map((invitation) => (
                <Surface key={invitation.participation_id} style={{ gap: theme.spacing.md }}>
                  <NKText variant="subtitle">{invitation.title}</NKText>
                  <NKText variant="body" tone="muted">Accept to join. An Admin assigns your contribution amount after acceptance.</NKText>
                  <View style={{ flexDirection: "row", gap: theme.spacing.md }}>
                    <View style={{ flex: 1 }}><Button loading={busyId === invitation.program_id} disabled={busyId !== null} onPress={() => void respondInvitation(invitation.program_id, "accept")}>{"Accept"}</Button></View>
                    <View style={{ flex: 1 }}><Button variant="secondary" loading={busyId === invitation.program_id} disabled={busyId !== null} onPress={() => void respondInvitation(invitation.program_id, "decline")}>{"Decline"}</Button></View>
                  </View>
                </Surface>
              ))}
            </>
          ) : null}
        </>
      ) : adminCanManage ? (
        <>
          {workspaceKind === "branch" && selectedTab !== "escrow" ? (
            <InlineAlert message={selectedTab === "programs" ? "Goal programs are managed by their CBO or Group Admin. Use Escrow to review Branch release custody." : "Participation is managed by the assigned CBO or Group Admin. Use Escrow to review Branch release custody."} />
          ) : selectedTab === "programs" || selectedTab === "participation" || selectedTab === "escrow" ? <>
            <GrowSectionTitle title={selectedTab === "escrow" ? (workspaceKind === "branch" ? "Branch release workspace" : "Escrow and releases") : selectedTab === "participation" ? "Community participation" : "Scoped goal review"} />
            {selectedTab !== "escrow" ? <InlineAlert message="Goal review and participant access follow your active CBO or Group assignment. Branch Admins review release custody in their Branch workspace." /> : null}
          </> : null}
        </>
      ) : (
        <StateCard
          state="unauthorized"
          title="No contribution review access"
          message="Select a CBO Admin or Group Leader workspace to review scoped goals."
        />
      )}

      {session.audience === "admin" && selectedTab === "participation" ? (
        <>
          <GrowSectionTitle title="Organization invitations" action={`${invitations.length} pending`} />
          {workspaceKind !== "group" ? (
            <InlineAlert message="CBO Group invitations are sent from each eligible goal. Group Leaders review incoming invitations here." />
          ) : invitations.length === 0 ? (
            <InlineAlert message="No organization invitations are waiting for this Group." />
          ) : invitations.map((invitation) => (
            <Surface key={invitation.participation_id} style={{ gap: theme.spacing.md }}>
              <NKText variant="subtitle">{invitation.title}</NKText>
              <NKText variant="body" tone="muted">Your Group was invited to participate in this CBO goal. Accepting makes eligible Group members able to request to join.</NKText>
              <View style={{ flexDirection: "row", gap: theme.spacing.md }}>
                <View style={{ flex: 1 }}><Button loading={busyId === invitation.participation_id} disabled={busyId !== null} onPress={() => void respondToOrganizationInvitation(invitation.participation_id, "accept")}>{"Accept Group invite"}</Button></View>
                <View style={{ flex: 1 }}><Button variant="secondary" loading={busyId === invitation.participation_id} disabled={busyId !== null} onPress={() => void respondToOrganizationInvitation(invitation.participation_id, "decline")}>{"Decline"}</Button></View>
              </View>
            </Surface>
          ))}
        </>
      ) : null}

      {session.audience === "admin" && selectedTab === "contributions" ? (
        <>
          <GrowSectionTitle title="Contribution obligations" action={`${contributionObligations.length} in this scope`} />
          <Button onPress={() => { setContributionCreateStep(1); setContributionCreateOpen(true); setError(null); }}>Create contribution request</Button>
          {contributionObligations.length === 0 ? <InlineAlert message="No contribution requests are available in this CBO or Group workspace." /> : null}
          {contributionObligations.map((obligation) => (
            <Surface key={obligation.obligation_id} style={{ gap: theme.spacing.md }}>
              <View style={{ gap: theme.spacing.xs }}>
                <NKText variant="subtitle">{obligation.title}</NKText>
                {obligation.description ? <NKText variant="body" tone="muted">{obligation.description}</NKText> : null}
                <NKText variant="caption" tone="muted">Due {obligation.due_at?.slice(0, 10) ?? "No due date"} · {obligation.state}</NKText>
              </View>
              <NKText variant="body">{formatGrowKes(obligation.paid_minor)} raised of {formatGrowKes(obligation.target_minor)} · {formatGrowKes(obligation.remaining_minor)} remaining</NKText>
              <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
                <View style={{ flex: 1 }}><Button variant="secondary" disabled={busyId !== null} loading={historyLoading === `subscriptions:${obligation.obligation_id}`} onPress={() => void toggleAdminObligationSubscriptions(obligation.obligation_id)}>{adminObligationSubscriptions[obligation.obligation_id] ? "Refresh participants" : "Manage participants"}</Button></View>
                <View style={{ flex: 1 }}><Button variant="secondary" disabled={busyId !== null} onPress={() => setContributionInviteObligation(obligation)}>Invite member</Button></View>
              </View>
              {adminObligationSubscriptions[obligation.obligation_id]?.map((subscription) => (
                <View key={subscription.subscription_id} style={{ gap: theme.spacing.xs, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.sm }}>
                  <NKText variant="label">{subscription.display_name}</NKText>
                  <NKText variant="caption" tone="muted">{subscription.state} · paid {formatGrowKes(subscription.member_paid_minor)}{subscription.assigned_amount_minor ? ` of ${formatGrowKes(subscription.assigned_amount_minor)} assigned` : ""}</NKText>
                  {subscription.state === "requested" ? (
                    <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
                      <View style={{ flex: 1 }}><Button disabled={busyId !== null} onPress={() => openSubscriptionDecision(obligation, subscription, "approve")}>Assign & approve</Button></View>
                      <View style={{ flex: 1 }}><Button variant="secondary" disabled={busyId !== null} onPress={() => openSubscriptionDecision(obligation, subscription, "decline")}>Decline</Button></View>
                    </View>
                  ) : subscription.state === "active" ? (
                    <Button variant="secondary" disabled={busyId !== null} onPress={() => openSubscriptionDecision(obligation, subscription, "cancel")}>End participation</Button>
                  ) : null}
                </View>
              ))}
              <Button
                variant="secondary"
                loading={historyLoading === `obligation:${obligation.obligation_id}`}
                onPress={() => {
                  const expanded = expandedObligationPayments[obligation.obligation_id] === true;
                  setExpandedObligationPayments((current) => ({ ...current, [obligation.obligation_id]: !expanded }));
                  if (!expanded && !obligationPaymentHistory[obligation.obligation_id]) void loadObligationPayments(obligation.obligation_id);
                }}
              >{expandedObligationPayments[obligation.obligation_id] ? "Hide payment history" : "Review payment history"}</Button>
              {expandedObligationPayments[obligation.obligation_id] ? (
                <View style={{ gap: theme.spacing.sm }}>
                  {(obligationPaymentHistory[obligation.obligation_id]?.items ?? []).map((payment) => (
                    <View key={payment.payment_id} style={{ flexDirection: "row", justifyContent: "space-between", gap: theme.spacing.sm }}>
                      <NKText variant="caption">{payment.payer_display_name ?? "Member"}</NKText>
                      <NKText variant="caption">{formatGrowKes(payment.amount_minor)} · {new Date(payment.created_at).toLocaleDateString()}</NKText>
                    </View>
                  ))}
                  {obligationPaymentHistory[obligation.obligation_id]?.has_more ? (
                    <Button variant="secondary" loading={historyLoading === `obligation:${obligation.obligation_id}`} onPress={() => void loadObligationPayments(obligation.obligation_id, obligationPaymentHistory[obligation.obligation_id]?.next_before_payment_id ?? undefined)}>Load older payments</Button>
                  ) : null}
                  {obligationPaymentHistory[obligation.obligation_id]?.items.length === 0 ? <NKText variant="caption" tone="muted">No payments yet.</NKText> : null}
                </View>
              ) : null}
            </Surface>
          ))}
        </>
      ) : null}

      {session.audience === "admin" && selectedTab === "escrow" && releaseQueue ? (
        <>
          <GrowSectionTitle
            title={releaseQueue.approval_side === "branch_custodian" ? "Branch release approvals" : "Goal-owner release approvals"}
            action={`${releaseQueue.items.length} pending`}
          />
          {releaseQueue.items.length === 0 ? (
            <InlineAlert message="No payout or refund approvals are waiting in this workspace." />
          ) : null}
          {releaseQueue.items.map((release) => {
            const isMerryGoRound = release.program_type === "merry_go_round";
            const ownerLabel = isMerryGoRound ? "Group Leader" : "Goal owner";
            const payoutCopy = release.release_type === "payout"
              ? contributionPayoutStatusCopy(release.state)
              : null;

            return (
              <Surface key={`${release.release_type}:${release.release_id}`} style={{ gap: theme.spacing.md }}>
                <NKText variant="subtitle">{release.title}</NKText>
                <NKText variant="body" tone="muted">
                  {release.release_type === "payout"
                    ? isMerryGoRound
                      ? "Rotation payout"
                      : "Goal payout"
                    : "Payer refunds"} · {formatGrowKes(release.amount_minor)} · {release.state.replaceAll("_", " ")}
                </NKText>
                {payoutCopy?.detail ? <InlineAlert tone="warning" message={payoutCopy.detail} /> : null}
                <NKText variant="body" tone="muted">
                  Branch {release.branch_approved ? "approved" : "waiting"} · {ownerLabel} {release.owner_approved ? "approved" : "waiting"}
                </NKText>
                <Button
                  loading={busyId === release.release_id}
                  disabled={busyId !== null}
                  onPress={() => {
                    const intentId = `${release.release_type}:${release.release_id}:${releaseQueue.approval_side}`;
                    const existingIntent = releaseApprovalIntents.current[intentId];
                    setReleaseApprovalDraft({
                      release,
                      approvalSide: releaseQueue.approval_side,
                      step: existingIntent?.ambiguous ? 2 : 1,
                    });
                    setReleaseApprovalRetryLocked(existingIntent?.ambiguous ?? false);
                    setError(null);
                    setNotice(null);
                  }}>
                  {release.state === "held_for_review"
                    ? "Review and retry payout"
                    : releaseQueue.approval_side === "branch_custodian"
                    ? "Approve Branch release"
                    : isMerryGoRound
                      ? `Approve ${ownerLabel} release`
                      : "Approve goal-owner release"}
                </Button>
              </Surface>
            );
          })}
          {workspaceKind === "branch" && branchEscrowCycles ? (
            <>
              <GrowSectionTitle
                title="Branch escrow cycle portfolio"
                action={`${branchEscrowCycles.items.length} cycles`}
              />
              {branchEscrowCycles.items.length === 0 ? (
                <InlineAlert message="No contribution cycles are available in this Branch." />
              ) : null}
              {branchEscrowCycles.items.map((cycle) => (
                <Surface key={cycle.cycle_id} style={{ gap: theme.spacing.md }}>
                  <NKText variant="subtitle">{cycle.title}</NKText>
                  <NKText variant="body" tone="muted">
                    {cycle.scope_organization_name} · Cycle {cycle.cycle_number} · {cycle.cycle_state.replaceAll("_", " ")}
                  </NKText>
                  <NKText variant="body" tone="muted">
                    Collected {formatGrowKes(cycle.collected_minor)} of {formatGrowKes(cycle.target_minor)}
                  </NKText>
                  <Button
                    loading={busyId === `reconcile:${cycle.cycle_id}`}
                    disabled={busyId !== null}
                    onPress={() => void reconcileCycle(cycle.cycle_id)}>
                    {"Reconcile escrow"}
                  </Button>
                </Surface>
              ))}
              {branchEscrowCycles.has_more ? (
                <Button
                  variant="secondary"
                  loading={busyId === "branch-escrow-more"}
                  disabled={busyId !== null}
                  onPress={() => void loadMoreBranchEscrowCycles()}>
                  {"Load more cycles"}
                </Button>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}

      {displayedPrograms.length ? (
        <>
          {!(session.audience === "client" && selectedTab === "goals") ? (
            <GrowSectionTitle
              title={
                session.audience === "admin"
                  ? "Programs in this scope"
                  : selectedTab === "rotations"
                    ? "Merry-go-rounds"
                    : "Community programs"
              }
            />
          ) : null}
          {displayedPrograms.map((program) => {
            const clientRound = clientRounds[program.program_id];
            const merryGoRound = program.program_type === "merry_go_round";
            const requiresGoalStepUp = program.program_type === "personal_goal" ||
              program.program_type === "organization_goal";
            const goalPaymentBlocked = requiresGoalStepUp && (
              Platform.OS === "web" || !pendingGoalPaymentReady || pendingGoalPaymentStoreFailed ||
              pendingGoalPaymentIntent !== null
            );
            const canPayCurrentRound = session.audience === "client" &&
              clientRound?.is_overdue !== true &&
              isClientMgrPaymentEligible(program, clientRound);
            const matchesClientCurrentRound = session.audience === "client" &&
              isClientMgrCurrentCycle(program, clientRound);
            const nextCycle = merryGoRound && isClientMgrNextCycle(program, clientRound);
            const clientRoundHasActiveCycle = clientRound?.cycle_state === "active";

            return (
            <Surface key={program.program_id} style={{ gap: theme.spacing.md }}>
              {session.audience === "client" && selectedTab === "goals" && program.program_type === "personal_goal" ? (
                <GradientBackground
                  colors={["#194F42", "#123A34"]}
                  radius={22}
                  style={{ gap: theme.spacing.md, overflow: "hidden", padding: theme.spacing.lg }}
                >
                  <PatternBackdrop
                    pattern="topographic"
                    intensity="ambient"
                    opacity={0.035}
                    colors={["#7FAF9D"]}
                    mode="inherit"
                    style={{ borderRadius: 22 }}
                  />
                  <View style={{ gap: theme.spacing.md }}>
                    <View style={{ gap: theme.spacing.xs }}>
                      <NKText variant="label" style={{ color: "#D5E9DD", letterSpacing: 1.1 }}>
                        MY SAVINGS GOAL
                      </NKText>
                      <NKText variant="heading" style={{ color: "#FFFFFF", fontSize: 22, lineHeight: 28 }}>
                        {program.title}
                      </NKText>
                      <NKText variant="caption" style={{ color: "#D5E9DD" }}>
                        {program.state.replaceAll("_", " ")} · target by {program.due_at.slice(0, 10)}
                      </NKText>
                      {session.audience === "client" && program.decline_reason ? (
                        <NKText variant="caption" style={{ color: "#D5E9DD" }}>
                          Admin&apos;s reason: {program.decline_reason}
                        </NKText>
                      ) : null}
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "baseline", gap: theme.spacing.xs }}>
                      <NKText variant="display" style={{ color: "#FFFFFF", fontSize: 25 }}>
                        {formatGrowKes(program.collected_minor)}
                      </NKText>
                      <NKText variant="caption" style={{ color: "#D5E9DD" }}>
                        of {formatGrowKes(program.target_minor)}
                      </NKText>
                    </View>
                    <AnimatedProgressBar
                      value={goalProgressPercent(program.collected_minor, program.target_minor)}
                      max={100}
                      accessibilityLabel={`${program.title}, ${goalProgressPercent(program.collected_minor, program.target_minor)} percent achieved`}
                    />
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }}>
                      <NKText variant="caption" style={{ color: "#D5E9DD" }}>
                        {`${goalProgressPercent(program.collected_minor, program.target_minor)}% achieved`}
                      </NKText>
                      <NKText variant="caption" numberOfLines={1} style={{ color: "#D5E9DD", flexShrink: 1, textAlign: "right" }}>
                        {`${formatGrowKes(goalRemainingMinor(program.collected_minor, program.target_minor))} to go`}
                      </NKText>
                    </View>
                  </View>
                </GradientBackground>
              ) : (
                <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: theme.spacing.md }}>
                  <View style={{ flex: 1, gap: theme.spacing.xs }}>
                    <NKText variant="subtitle">{program.title}</NKText>
                    <NKText variant="body" tone="muted">{formatGrowKes(program.target_minor)} · due {program.due_at.slice(0, 10)}</NKText>
                    <NKText variant="body" tone="muted">Collected {formatGrowKes(program.collected_minor)}</NKText>
                    <NKText variant="body" tone="muted">{program.state.replaceAll("_", " ")}</NKText>
                    {program.recurrence ? <NKText variant="body" tone="muted">Cycle {program.cycle_number ?? 1} · repeats {program.recurrence}</NKText> : null}
                    {session.audience === "client" && program.decline_reason ? <NKText variant="body" tone="muted">Admin&apos;s reason: {program.decline_reason}</NKText> : null}
                  </View>
                </View>
              )}
              {session.audience === "admin" && program.state === "proposed" && program.program_type !== "merry_go_round" ? (
                <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Button
                      variant="secondary"
                      disabled={busyId !== null}
                      onPress={() => {
                        setError(null);
                        setDeclineReason("");
                        setProgramToDecline(program);
                      }}>{"Decline proposal"}</Button>
                  </View>
                  <View style={{ flex: 2 }}>
                    <Button
                      loading={busyId === program.program_id}
                      disabled={busyId !== null}
                      onPress={() => void approveProgram(program.program_id)}>{"Approve and start cycle"}</Button>
                  </View>
                </View>
              ) : null}
              {session.audience === "admin" && program.state === "proposed" && program.program_type === "merry_go_round" ? (
                <View style={{ gap: theme.spacing.md, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg }}>
                  <NKText variant="label">Review rotation roster</NKText>
                  <NKText variant="body" tone="muted">Select at least two members who requested to join or accepted an invitation. The proposal starter is included. The system randomly assigns the recipient order after approval.</NKText>
                  <Button
                    variant="secondary"
                    disabled={busyId !== null}
                    onPress={() => {
                      setError(null);
                      setDeclineReason("");
                      setProgramToDecline(program);
                    }}>Decline rotation proposal</Button>
                  <Button
                    variant="secondary"
                    loading={busyId === `participants:${program.program_id}`}
                    disabled={busyId !== null}
                    onPress={() => void loadParticipants(program.program_id, true)}>{participants[program.program_id] ? "Refresh member requests" : "Load member requests"}</Button>
                  {participants[program.program_id]?.filter((row) => row.state === "requested" || row.state === "accepted").map((participant) => {
                    const member = adminPeople.find((item) => item.membership_id === participant.membership_id);
                    const selected = (selectedRoundMembers[program.program_id] ?? []).includes(participant.membership_id ?? "");
                    const isStarter = participant.membership_id === participants[program.program_id]?.[0]?.membership_id;
                    return participant.membership_id ? <Button
                      key={participant.participation_id}
                      variant={selected ? "primary" : "secondary"}
                      disabled={busyId !== null || (isStarter && selected)}
                      onPress={() => setSelectedRoundMembers((current) => {
                        const existing = current[program.program_id] ?? [];
                        return { ...current, [program.program_id]: selected ? existing.filter((id) => id !== participant.membership_id) : [...existing, participant.membership_id!] };
                      })}>{`${selected ? "Selected · " : "＋ "}${isStarter ? "Proposal starter · " : ""}${member?.display_name ?? "Member"} · ${participant.state}`}</Button> : null;
                  })}
                  {participants[program.program_id] ? <>
                    <NKText variant="body" tone="muted">Invite eligible Group members</NKText>
                    {adminPeople.filter((member) => member.group_id === program.scope_organization_id && !(participants[program.program_id] ?? []).some((participant) => participant.membership_id === member.membership_id)).slice(0, 10).map((member) => <Button
                      key={member.membership_id}
                      variant="secondary"
                      loading={busyId === `invite:${member.membership_id}`}
                      disabled={busyId !== null}
                      onPress={() => void inviteParticipant(program, member.membership_id)}>{`Invite ${member.display_name}`}</Button>)}
                    <Button
                      variant="secondary"
                      disabled={busyId !== null || (selectedRoundMembers[program.program_id] ?? []).length < 2}
                      onPress={() => openGrowForm({ kind: "merry_approval", program })}>Set round amount</Button>
                  </> : null}
                </View>
              ) : null}
              {session.audience === "admin" && program.state === "active" && program.recurrence && program.cycle_state === "enrolling" ? (
                <View style={{ gap: theme.spacing.sm, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg }}>
                  <NKText variant="body" tone="muted">
                    Review cycle {program.cycle_number} · target {formatGrowKes(program.target_minor)} · starts {program.cycle_starts_at?.slice(0, 10)} · due {program.due_at.slice(0, 10)}
                  </NKText>
                  <Button
                    loading={busyId === `schedule:${program.cycle_id}`}
                    disabled={busyId !== null || !program.cycle_id}
                    onPress={() => void scheduleCycle(program)}>{"Confirm and schedule cycle"}</Button>
                </View>
              ) : null}
              {session.audience === "admin" && program.extension_request_id ? (
                <View style={{ gap: theme.spacing.md, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg }}>
                  <NKText variant="label">Deadline extension request</NKText>
                  <NKText variant="body" tone="muted">New deadline: {program.extension_requested_due_at?.slice(0, 10)}</NKText>
                  <NKText variant="body" tone="muted">{program.extension_reason}</NKText>
                  <View style={{ flexDirection: "row", gap: theme.spacing.md }}>
                    <View style={{ flex: 1 }}>
                      <Button
                        variant="secondary"
                        loading={busyId === `${program.extension_request_id}:decline`}
                        disabled={busyId !== null}
                        onPress={() => void decideExtension(program, "decline")}>{"Decline"}</Button>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        loading={busyId === `${program.extension_request_id}:approve`}
                        disabled={busyId !== null}
                        onPress={() => void decideExtension(program, "approve")}>{"Approve deadline"}</Button>
                    </View>
                  </View>
                </View>
              ) : null}
              {session.audience === "admin" &&
              program.closeout_request_id &&
              program.closeout_state === "pending" ? (
                <View style={{ gap: theme.spacing.md, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg }}>
                  <NKText variant="label">{program.closeout_request_type === "completion" ? "Goal completion request" : "Request to end goal"}</NKText>
                  <NKText variant="body" tone="muted">{program.closeout_reason}</NKText>
                  <NKText variant="caption" tone="muted">Approval may start the separate payout or refund approval process.</NKText>
                  <View style={{ flexDirection: "row", gap: theme.spacing.md }}>
                    <View style={{ flex: 1 }}>
                      <Button
                        variant="secondary"
                        loading={busyId === `${program.closeout_request_id}:decline`}
                        disabled={busyId !== null}
                        onPress={() => openGrowForm({ kind: "closeout_decision", program, decision: "decline" })}>Decline</Button>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        loading={busyId === `${program.closeout_request_id}:approve`}
                        disabled={busyId !== null}
                        onPress={() => openGrowForm({ kind: "closeout_decision", program, decision: "approve" })}>Review closeout</Button>
                    </View>
                  </View>
                </View>
              ) : null}
              {session.audience === "admin" && program.state === "active" ? (
                <>
                  {program.program_type === "merry_go_round" && adminRounds[program.program_id] ? (
                    <View style={{ gap: theme.spacing.sm, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg }}>
                      <NKText variant="label">Round {adminRounds[program.program_id]!.round_number ?? 1} · {adminRounds[program.program_id]!.round_state ?? adminRounds[program.program_id]!.cycle_state ?? "preparing"}</NKText>
                      <NKText variant="body" tone="muted">Recipient: {adminPeople.find((member) => member.membership_id === adminRounds[program.program_id]!.recipient_membership_id)?.display_name ?? "Not selected"}</NKText>
                      <NKText variant="body" tone="muted">Escrow target {formatGrowKes(adminRounds[program.program_id]!.target_minor ?? "0")} · collected {formatGrowKes(adminRounds[program.program_id]!.collected_minor ?? "0")}</NKText>
                      {adminRounds[program.program_id]!.participants.map((participant) => <NKText key={participant.membership_id} variant="body" tone="muted">{participant.position}. {adminPeople.find((member) => member.membership_id === participant.membership_id)?.display_name ?? "Member"}: paid {formatGrowKes(participant.paid_minor)}{participant.remaining_minor ? ` · remaining ${formatGrowKes(participant.remaining_minor)}` : ""}{participant.is_overdue ? " · past due" : ""}</NKText>)}
                    </View>
                  ) : null}
                  {program.cycle_id ? (
                    <Button
                      variant="secondary"
                      loading={busyId === `reconcile:${program.cycle_id}`}
                      disabled={busyId !== null}
                      onPress={() => program.cycle_id && void reconcileCycle(program.cycle_id)}>{"Reconcile escrow"}</Button>
                  ) : null}
                  {program.cycle_id && program.cycle_state === "active" && BigInt(program.collected_minor) >= BigInt(program.target_minor) ? (
                    <Button
                      loading={busyId === program.program_id}
                      disabled={busyId !== null}
                      onPress={() => void requestPayout(program)}>{program.program_type === "merry_go_round" ? "Request rotation payout" : "Request goal payout"}</Button>
                  ) : null}
                  {program.cycle_id && ["active", "expired"].includes(program.cycle_state ?? "") && BigInt(program.collected_minor) > 0n && BigInt(program.collected_minor) < BigInt(program.target_minor) ? (
                    <Button
                      variant="secondary"
                      loading={busyId === program.program_id}
                      disabled={busyId !== null}
                      onPress={() => confirmRefundRequest(program)}>{"Request payer refunds"}</Button>
                  ) : null}
                  {program.program_type !== "merry_go_round" ? <Button
                    loading={busyId === `participants:${program.program_id}`}
                    disabled={busyId !== null}
                    variant="secondary"
                    onPress={() => void loadParticipants(program.program_id)}>{participants[program.program_id] ? "Refresh participation" : "Manage participation"}</Button> : null}
                  {program.program_type !== "merry_go_round" ? (participants[program.program_id] ?? []).map((participant) => {
                    const member = adminPeople.find((item) => item.membership_id === participant.membership_id);
                    return (
                      <View style={{ gap: theme.spacing.sm, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.md }} key={participant.participation_id}>
                        <NKText variant="label">
                          {member?.display_name ?? "Member"} · {participant.state.replaceAll("_", " ")}
                        </NKText>
                        {participant.state === "invited" ? (
                          <NKText variant="body" tone="muted">Waiting for the member to accept.</NKText>
                        ) : null}
                        {participant.state === "accepted" || participant.state === "requested" ? (
                          <Button
                            variant="secondary"
                            disabled={busyId !== null || !member}
                            onPress={() => openGrowForm({ kind: "participant_approval", program, participant })}>Set contribution amount</Button>
                        ) : null}
                        {participant.state === "approved" && participant.assigned_minor ? (
                          <NKText variant="body" tone="muted">Assigned {formatGrowKes(participant.assigned_minor)}</NKText>
                        ) : null}
                      </View>
                    );
                  }) : null}
                  {(selectedRoundMembers[program.program_id] ?? []).length ? <View style={{ gap: theme.spacing.sm, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.md }}><NKText variant="label">Recipient order</NKText>{(selectedRoundMembers[program.program_id] ?? []).map((membershipId, index, ordered) => <View key={membershipId} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }}><NKText variant="body" tone="muted" style={{ flex: 1 }}>{index + 1}. {adminPeople.find((member) => member.membership_id === membershipId)?.display_name ?? "Member"}</NKText>{index > 0 ? <Button variant="secondary" onPress={() => setSelectedRoundMembers((current) => { const members = [...(current[program.program_id] ?? [])]; [members[index - 1], members[index]] = [members[index]!, members[index - 1]!]; return { ...current, [program.program_id]: members }; })}>{"Move earlier"}</Button> : null}{index < ordered.length - 1 ? <Button variant="secondary" onPress={() => setSelectedRoundMembers((current) => { const members = [...(current[program.program_id] ?? [])]; [members[index], members[index + 1]] = [members[index + 1]!, members[index]!]; return { ...current, [program.program_id]: members }; })}>{"Move later"}</Button> : null}</View>)}</View> : null}
                  {program.program_type !== "merry_go_round" && participants[program.program_id]
                    ? adminPeople
                        .filter((member) =>
                          (program.scope_organization_id === member.cbo_id || program.scope_organization_id === member.group_id) &&
                          !(participants[program.program_id] ?? []).some((participant) => participant.membership_id === member.membership_id),
                        )
                        .slice(0, 10)
                        .map((member) => (
                          <Button
                            key={member.membership_id}
                            variant="secondary"
                            loading={busyId === `invite:${member.membership_id}`}
                            disabled={busyId !== null || !participants[program.program_id]}
                            onPress={() => void inviteParticipant(program, member.membership_id)}>{`Invite ${member.display_name}`}</Button>
                        ))
                    : null}
                  {workspaceKind === "cbo" && program.program_type === "organization_goal" ? (
                    <View style={{ gap: theme.spacing.sm, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.md }}>
                      <NKText variant="label">Child Group participation</NKText>
                      <NKText variant="body" tone="muted">Invite a Group to the goal. Its Group Leader must accept before its members can join.</NKText>
                      {!participants[program.program_id] ? (
                        <Button variant="secondary" loading={busyId === `participants:${program.program_id}`} disabled={busyId !== null} onPress={() => void loadParticipants(program.program_id, true)}>{"Load Group participation"}</Button>
                      ) : null}
                      {adminOrganizations.filter((organization) => organization.kind === "group" && organization.parent_id === program.scope_organization_id).map((organization) => {
                        const participation = participants[program.program_id]?.find((row) => row.target_organization_id === organization.id);
                        return (
                          <View key={organization.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm }}>
                            <View style={{ flex: 1 }}>
                              <NKText variant="label">{organization.name}</NKText>
                              {participation ? <NKText variant="caption" tone="muted" style={{ textTransform: "capitalize" }}>{participation.state.replaceAll("_", " ")}</NKText> : null}
                            </View>
                            {!participation || participation.state === "declined" || participation.state === "removed" ? (
                              <Button variant="secondary" loading={busyId === `organization-invite:${organization.id}`} disabled={busyId !== null} onPress={() => void inviteOrganization(program, organization.id)}>{"Invite"}</Button>
                            ) : null}
                          </View>
                        );
                      })}
                      {adminOrganizations.every((organization) => organization.kind !== "group" || organization.parent_id !== program.scope_organization_id) ? <InlineAlert message="No active child Groups are available in this CBO scope." /> : null}
                    </View>
                  ) : null}
                  {program.program_type === "merry_go_round" && adminRounds[program.program_id]?.program_state === "paused" ? <View style={{ flexDirection: "row", gap: theme.spacing.md }}><View style={{ flex: 1 }}><Button loading={busyId === `restart:${program.program_id}`} disabled={busyId !== null} onPress={() => void changeMerryGoRoundState(program, "restart")}>{"Restart rotation"}</Button></View><View style={{ flex: 1 }}><Button variant="secondary" loading={busyId === `stop:${program.program_id}`} disabled={busyId !== null} onPress={() => void changeMerryGoRoundState(program, "stop")}>{"Stop rotation"}</Button></View></View> : null}
                </>
              ) : null}
              {session.audience === "client" && (program.program_type === "merry_go_round" ? program.state === "proposed" : program.state === "active") && !program.participation_id ? (
                <Button
                  loading={busyId === program.program_id}
                  disabled={busyId !== null}
                  onPress={() => void requestParticipation(program)}>{"Request to join"}</Button>
              ) : null}
              {session.audience === "admin" && program.program_type === "merry_go_round" && program.state === "paused" && adminRounds[program.program_id] ? (
                <View style={{ gap: theme.spacing.md, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg }}>
                  <NKText variant="label">Rotation paused · round {adminRounds[program.program_id]!.round_number ?? "complete"}</NKText>
                  <NKText variant="body" tone="muted">The prior round is terminal. Restart prepares the next scheduled turn; stop completes this program.</NKText>
                  <View style={{ flexDirection: "row", gap: theme.spacing.md }}><View style={{ flex: 1 }}><Button loading={busyId === `restart:${program.program_id}`} disabled={busyId !== null} onPress={() => void changeMerryGoRoundState(program, "restart")}>{"Restart rotation"}</Button></View><View style={{ flex: 1 }}><Button variant="secondary" loading={busyId === `stop:${program.program_id}`} disabled={busyId !== null} onPress={() => void changeMerryGoRoundState(program, "stop")}>{"Stop rotation"}</Button></View></View>
                </View>
              ) : null}
              {session.audience === "admin" && program.program_type !== "merry_go_round" && program.cycle_id ? (
                <View style={{ gap: theme.spacing.md, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.md }}>
                  <Button
                    variant="secondary"
                    loading={historyLoading === program.program_id}
                    disabled={historyLoading !== null}
                    onPress={() => {
                      const expanded = expandedContributionHistory[program.program_id] === true;
                      setExpandedContributionHistory((current) => ({ ...current, [program.program_id]: !expanded }));
                      if (!expanded && !adminContributionHistory[program.program_id])
                        void loadContributionCycleHistory(program.program_id);
                    }}>{expandedContributionHistory[program.program_id] ? "Hide contribution history" : "View contribution history"}</Button>
                  {expandedContributionHistory[program.program_id] ? (
                    <View style={{ gap: theme.spacing.md }}>
                      {adminContributionHistory[program.program_id]?.items.map((statement) => {
                        const { cycle, participants: cycleParticipants } = statement;
                        return (
                          <View key={cycle.cycle_id} style={{ gap: theme.spacing.xs, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.md }}>
                            <NKText variant="label">{`Cycle ${cycle.cycle_number} · ${cycle.cycle_state.replaceAll("_", " ")}`}</NKText>
                            <NKText variant="body" tone="muted">{`Collected ${formatGrowKes(cycle.collected_minor)} / ${formatGrowKes(cycle.target_minor)}`}</NKText>
                            {cycleParticipants.map((participant, index) => (
                              <NKText key={participant.membership_id ?? `${cycle.cycle_id}:${index}`} variant="caption" tone="muted">
                                {`${adminPeople.find((member) => member.membership_id === participant.membership_id)?.display_name ?? "Participant"}: paid ${formatGrowKes(participant.paid_minor)} · refunded ${formatGrowKes(participant.refunded_minor)} · remaining ${formatGrowKes(participant.remaining_minor ?? "0")}${participant.is_overdue ? " · past due" : ""}`}
                              </NKText>
                            ))}
                            {statement.participants_has_more && statement.next_before_participation_id ? (
                              <Button
                                variant="secondary"
                                loading={historyLoading === program.program_id}
                                disabled={historyLoading !== null}
                                onPress={() =>
                                  void loadAdminContributionParticipants(
                                    program.program_id,
                                    cycle.cycle_number,
                                    statement.next_before_participation_id!,
                                  )
                                }
                              >
                                Load more participants
                              </Button>
                            ) : null}
                          </View>
                        );
                      })}
                      {adminContributionHistory[program.program_id]?.items.length === 0 ? <NKText variant="body" tone="muted">No contribution statements are available yet.</NKText> : null}
                      {adminContributionHistory[program.program_id]?.has_more && adminContributionHistory[program.program_id]?.next_before_cycle_number ? (
                        <Button
                          variant="secondary"
                          loading={historyLoading === program.program_id}
                          disabled={historyLoading !== null}
                          onPress={() => void loadContributionCycleHistory(program.program_id, adminContributionHistory[program.program_id]!.next_before_cycle_number!)}>Load more cycles</Button>
                      ) : null}
                    </View>
                  ) : null}
                  <Button
                    variant="secondary"
                    loading={historyLoading === program.program_id}
                    disabled={historyLoading !== null}
                    onPress={() => {
                      const expanded = expandedContributionPayments[program.program_id] === true;
                      setExpandedContributionPayments((current) => ({ ...current, [program.program_id]: !expanded }));
                      if (!expanded && !adminContributionPayments[program.program_id])
                        void loadContributionPaymentHistory(program.program_id);
                    }}
                  >{expandedContributionPayments[program.program_id] ? "Hide payment history" : "View payment history"}</Button>
                  {expandedContributionPayments[program.program_id] ? (
                    <View style={{ gap: theme.spacing.md }}>
                      {adminContributionPayments[program.program_id]?.items.map((payment) => (
                        <View key={payment.payment_id} style={{ gap: theme.spacing.xs, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.md }}>
                          <NKText variant="label">
                            {`${adminPeople.find((member) => member.membership_id === payment.membership_id)?.display_name ?? "Participant"} · Cycle ${payment.cycle_number} · ${payment.created_at.slice(0, 10)}`}
                          </NKText>
                          <NKText variant="caption" tone="muted">
                            {`paid ${formatGrowKes(payment.net_paid_minor)} · refunded ${formatGrowKes(payment.refunded_minor)} · gross ${formatGrowKes(payment.amount_minor)}`}
                          </NKText>
                        </View>
                      ))}
                      {adminContributionPayments[program.program_id]?.items.length === 0 ? <NKText variant="body" tone="muted">No contribution payments are available yet.</NKText> : null}
                      {adminContributionPayments[program.program_id]?.has_more && adminContributionPayments[program.program_id]?.next_before_payment_id ? (
                        <Button
                          variant="secondary"
                          loading={historyLoading === program.program_id}
                          disabled={historyLoading !== null}
                          onPress={() => void loadContributionPaymentHistory(program.program_id, adminContributionPayments[program.program_id]!.next_before_payment_id!)}
                        >Load more payments</Button>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              ) : null}
              {session.audience === "admin" && program.program_type === "merry_go_round" && program.state !== "proposed" ? (
                <View style={{ gap: theme.spacing.md, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg }}>
                  <Button
                    variant="secondary"
                    loading={historyLoading === program.program_id}
                    disabled={historyLoading !== null}
                    onPress={() => {
                      const expanded = expandedCycleHistory[program.program_id] === true;
                      setExpandedCycleHistory((current) => ({ ...current, [program.program_id]: !expanded }));
                      if (!expanded && !adminCycleHistory[program.program_id])
                        void loadMerryGoRoundHistory(program.program_id);
                    }}>{expandedCycleHistory[program.program_id] ? "Hide cycle history" : "View cycle history"}</Button>
                  {expandedCycleHistory[program.program_id] ? (
                    <View style={{ gap: theme.spacing.md }}>
                      {adminCycleHistory[program.program_id]?.items.map(({ cycle, participants: cycleParticipants }) => (
                        <View key={cycle.cycle_id} style={{ gap: theme.spacing.xs, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.md }}>
                          <NKText variant="label">{`Cycle ${cycle.cycle_number} · ${(cycle.round_state ?? cycle.cycle_state).replaceAll("_", " ")}`}</NKText>
                          <NKText variant="body" tone="muted">{`Recipient: ${adminPeople.find((member) => member.membership_id === cycle.recipient_membership_id)?.display_name ?? "Member"} · escrow ${formatGrowKes(cycle.collected_minor)} / ${formatGrowKes(cycle.target_minor)}`}</NKText>
                          <ContributionPayoutStatus
                            amountMinor={cycle.payout_amount_minor}
                            state={cycle.payout_state}
                          />
                          {cycleParticipants.map((participant) => (
                            <NKText key={participant.membership_id} variant="caption" tone="muted">
                              {`${participant.position}. ${adminPeople.find((member) => member.membership_id === participant.membership_id)?.display_name ?? "Member"}: paid ${formatGrowKes(participant.paid_minor)} · refunded ${formatGrowKes(participant.refunded_minor)} · remaining ${formatGrowKes(participant.remaining_minor ?? "0")}${participant.is_recipient ? " · recipient" : ""}${participant.is_overdue ? " · past due" : ""}`}
                            </NKText>
                          ))}
                        </View>
                      ))}
                      {adminCycleHistory[program.program_id]?.items.length === 0 ? <NKText variant="body" tone="muted">No cycle statements are available yet.</NKText> : null}
                      {adminCycleHistory[program.program_id]?.has_more && adminCycleHistory[program.program_id]?.next_before_cycle_number ? (
                        <Button
                          variant="secondary"
                          loading={historyLoading === program.program_id}
                          disabled={historyLoading !== null}
                          onPress={() => void loadMerryGoRoundHistory(program.program_id, adminCycleHistory[program.program_id]!.next_before_cycle_number!)}>Load more cycles</Button>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              ) : null}
              {session.audience === "client" && program.program_type !== "merry_go_round" && program.participation_id ? (
                <View style={{ gap: theme.spacing.md, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.md }}>
                  <Button
                    variant="secondary"
                    loading={historyLoading === program.program_id}
                    disabled={historyLoading !== null}
                    onPress={() => {
                      const expanded = expandedContributionHistory[program.program_id] === true;
                      setExpandedContributionHistory((current) => ({ ...current, [program.program_id]: !expanded }));
                      if (!expanded && !clientContributionHistory[program.program_id])
                        void loadContributionCycleHistory(program.program_id);
                    }}>{expandedContributionHistory[program.program_id] ? "Hide contribution history" : "View contribution history"}</Button>
                  {expandedContributionHistory[program.program_id] ? (
                    <View style={{ gap: theme.spacing.md }}>
                      {clientContributionHistory[program.program_id]?.items.map(({ cycle, participant }) => (
                        <View key={cycle.cycle_id} style={{ gap: theme.spacing.xs, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.md }}>
                          <NKText variant="label">{`Cycle ${cycle.cycle_number} · ${cycle.cycle_state.replaceAll("_", " ")}`}</NKText>
                          <NKText variant="body" tone="muted">{`Collected ${formatGrowKes(cycle.collected_minor)} / ${formatGrowKes(cycle.target_minor)}`}</NKText>
                          <NKText variant="body" tone="muted">{`You paid ${formatGrowKes(participant.paid_minor)} · refunded ${formatGrowKes(participant.refunded_minor)} · remaining ${formatGrowKes(participant.remaining_minor ?? "0")}`}</NKText>
                          {participant.is_overdue ? <NKText variant="label" tone="warning">Your contribution is past due.</NKText> : null}
                        </View>
                      ))}
                      {clientContributionHistory[program.program_id]?.items.length === 0 ? <NKText variant="body" tone="muted">No contribution statements are available yet.</NKText> : null}
                      {clientContributionHistory[program.program_id]?.has_more && clientContributionHistory[program.program_id]?.next_before_cycle_number ? (
                        <Button
                          variant="secondary"
                          loading={historyLoading === program.program_id}
                          disabled={historyLoading !== null}
                          onPress={() => void loadContributionCycleHistory(program.program_id, clientContributionHistory[program.program_id]!.next_before_cycle_number!)}>Load more cycles</Button>
                      ) : null}
                    </View>
                  ) : null}
                  <Button
                    variant="secondary"
                    loading={historyLoading === program.program_id}
                    disabled={historyLoading !== null}
                    onPress={() => {
                      const expanded = expandedContributionPayments[program.program_id] === true;
                      setExpandedContributionPayments((current) => ({ ...current, [program.program_id]: !expanded }));
                      if (!expanded && !clientContributionPayments[program.program_id])
                        void loadContributionPaymentHistory(program.program_id);
                    }}
                  >{expandedContributionPayments[program.program_id] ? "Hide payment history" : "View payment history"}</Button>
                  {expandedContributionPayments[program.program_id] ? (
                    <View style={{ gap: theme.spacing.md }}>
                      {clientContributionPayments[program.program_id]?.items.map((payment) => (
                        <View key={payment.payment_id} style={{ gap: theme.spacing.xs, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.md }}>
                          <NKText variant="label">{`Cycle ${payment.cycle_number} · ${payment.created_at.slice(0, 10)}`}</NKText>
                          <NKText variant="caption" tone="muted">
                            {`You paid ${formatGrowKes(payment.net_paid_minor)} · refunded ${formatGrowKes(payment.refunded_minor)} · gross ${formatGrowKes(payment.amount_minor)}`}
                          </NKText>
                        </View>
                      ))}
                      {clientContributionPayments[program.program_id]?.items.length === 0 ? <NKText variant="body" tone="muted">No contribution payments are available yet.</NKText> : null}
                      {clientContributionPayments[program.program_id]?.has_more && clientContributionPayments[program.program_id]?.next_before_payment_id ? (
                        <Button
                          variant="secondary"
                          loading={historyLoading === program.program_id}
                          disabled={historyLoading !== null}
                          onPress={() => void loadContributionPaymentHistory(program.program_id, clientContributionPayments[program.program_id]!.next_before_payment_id!)}
                        >Load more payments</Button>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              ) : null}
              {session.audience === "client" && merryGoRound ? (
                <View style={{ gap: theme.spacing.md, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.md }}>
                  {clientRound ? (
                    <>
                      <View style={{ gap: theme.spacing.xs }}>
                        <NKText variant="label">
                          {clientRound.round_number != null && clientRound.round_state
                            ? `Round ${clientRound.round_number} · ${clientRound.round_state.replaceAll("_", " ")}`
                            : clientRound.cycle_state === "enrolling" || clientRound.cycle_state === "scheduled"
                              ? `Next rotation · Cycle ${clientRound.cycle_number ?? ""}`
                              : program.state === "proposed"
                                ? "Rotation proposal"
                                : "No current collecting round"}
                        </NKText>
                        {clientRoundHasActiveCycle && clientRound.recipient_membership_id ? (
                          <NKText variant="body" tone="muted">
                            {`Current recipient: ${clientDirectory.find((member) => member.membership_id === clientRound.recipient_membership_id)?.display_name ?? "Group member"}`}
                          </NKText>
                        ) : null}
                        {clientRoundHasActiveCycle && clientRound.assigned_minor != null ? (
                          <NKText variant="body" tone="muted">
                            {`Your round amount ${formatGrowKes(clientRound.assigned_minor)}${clientRound.paid_minor != null ? ` · paid ${formatGrowKes(clientRound.paid_minor)}` : ""}${clientRound.remaining_minor != null ? ` · remaining ${formatGrowKes(clientRound.remaining_minor)}` : ""}`}
                          </NKText>
                        ) : null}
                        {clientRound.is_overdue ? <NKText variant="label" tone="warning">Your rotation contribution is past due.</NKText> : null}
                        {clientRoundHasActiveCycle && clientRound.round_state != null && clientRound.collected_minor != null && clientRound.target_minor != null ? (
                          <NKText variant="body" tone="muted">{`Group escrow ${formatGrowKes(clientRound.collected_minor)} / ${formatGrowKes(clientRound.target_minor)}`}</NKText>
                        ) : null}
                      </View>
                      {canPayCurrentRound && clientRound.remaining_minor != null ? (
                        <View style={{ gap: theme.spacing.sm }}>
                          <NKText variant="label">{`Outstanding contribution ${formatGrowKes(clientRound.remaining_minor)}`}</NKText>
                          <Button
                            fullWidth
                            disabled={busyId !== null}
                            onPress={() => {
                              setPaymentAmounts((current) => ({
                                ...current,
                                [program.program_id]: minorToGrowInput(clientRound.remaining_minor ?? ""),
                              }));
                              openGrowForm({ kind: "contribution", program });
                            }}
                          >Pay current rotation contribution</Button>
                        </View>
                      ) : null}
                      {nextCycle ? (
                        <NKText variant="caption" tone="muted">
                          {`Cycle ${program.cycle_number} is for your next rotation. The current round remains above.`}
                        </NKText>
                      ) : null}
                      {clientRound.round_state === "collecting" && !matchesClientCurrentRound ? (
                        <View style={{ gap: theme.spacing.sm }}>
                          <InlineAlert message="Payment is paused until the program and round records identify the same collecting cycle." />
                          <Button fullWidth variant="secondary" loading={clientRoundRefreshing[program.program_id]} onPress={() => void refreshClientRoundStatus(program.program_id)}>Refresh current round</Button>
                        </View>
                      ) : null}
                      {clientRound.participation_state === "approved" ? (
                        <>
                          <Button
                            variant="secondary"
                            loading={historyLoading === program.program_id}
                            disabled={historyLoading !== null}
                            onPress={() => {
                              const expanded = expandedCycleHistory[program.program_id] === true;
                              setExpandedCycleHistory((current) => ({ ...current, [program.program_id]: !expanded }));
                              if (!expanded && !clientCycleHistory[program.program_id])
                                void loadMerryGoRoundHistory(program.program_id);
                            }}>{expandedCycleHistory[program.program_id] ? "Hide cycle history" : "View cycle history"}</Button>
                          {expandedCycleHistory[program.program_id] ? (
                            <View style={{ gap: theme.spacing.md }}>
                              {clientCycleHistory[program.program_id]?.items.map(({ cycle, participant }) => (
                                <View key={cycle.cycle_id} style={{ gap: theme.spacing.xs, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.md }}>
                                  <NKText variant="label">{`Cycle ${cycle.cycle_number} · ${(cycle.round_state ?? cycle.cycle_state).replaceAll("_", " ")}`}</NKText>
                                  <NKText variant="body" tone="muted">{participant.is_recipient ? "Your payout turn" : `Recipient: ${clientDirectory.find((member) => member.membership_id === cycle.recipient_membership_id)?.display_name ?? "Group member"}`}</NKText>
                                  <NKText variant="body" tone="muted">{`You paid ${formatGrowKes(participant.paid_minor)} · refunded ${formatGrowKes(participant.refunded_minor)}${participant.remaining_minor != null ? ` · remaining ${formatGrowKes(participant.remaining_minor)}` : ""}`}</NKText>
                                  <ContributionPayoutStatus
                                    amountMinor={cycle.payout_amount_minor}
                                    state={cycle.payout_state}
                                  />
                                  {participant.is_overdue ? <NKText variant="label" tone="warning">Your contribution is past due.</NKText> : null}
                                </View>
                              ))}
                              {clientCycleHistory[program.program_id]?.items.length === 0 ? <NKText variant="body" tone="muted">No cycle statements are available yet.</NKText> : null}
                              {clientCycleHistory[program.program_id]?.has_more && clientCycleHistory[program.program_id]?.next_before_cycle_number ? (
                                <Button
                                  variant="secondary"
                                  loading={historyLoading === program.program_id}
                                  disabled={historyLoading !== null}
                                  onPress={() => void loadMerryGoRoundHistory(program.program_id, clientCycleHistory[program.program_id]!.next_before_cycle_number!)}>Load more cycles</Button>
                              ) : null}
                            </View>
                          ) : null}
                        </>
                      ) : null}
                    </>
                  ) : clientRoundFailures[program.program_id] ? (
                    <>
                      <InlineAlert message="Current rotation details are unavailable. Payment stays paused until they can be verified." />
                      <Button fullWidth variant="secondary" loading={clientRoundRefreshing[program.program_id]} onPress={() => void refreshClientRoundStatus(program.program_id)}>Refresh rotation details</Button>
                    </>
                  ) : (
                    <>
                      <InlineAlert message="Loading current rotation details. Payment will appear after the enrolled cycle is verified." />
                      <Button fullWidth variant="secondary" loading={clientRoundRefreshing[program.program_id]} onPress={() => void refreshClientRoundStatus(program.program_id)}>Refresh rotation details</Button>
                    </>
                  )}
                </View>
              ) : null}
              {session.audience === "client" && (program.state === "active" || program.program_type === "merry_go_round") && program.participation_state === "requested" ? (
                <InlineAlert message="Your request to join is waiting for Admin review." />
              ) : null}
              {session.audience === "client" && program.state === "active" && program.participation_state === "accepted" ? (
                <InlineAlert message="You accepted this invitation. An Admin must assign your amount before you contribute." />
              ) : null}
              {session.audience === "client" && program.extension_request_id ? (
                <InlineAlert message="Your deadline extension request is waiting for Admin review. Contributions are paused until it is decided." />
              ) : null}
              {session.audience === "client" && program.program_type === "personal_goal" ? (
                <ReleaseClientGoals program={program} onChanged={() => { void load(); }} />
                ) : null}
              {session.audience === "client" && workspaceKind === "group" && program.program_type === "merry_go_round" &&
                program.state === "active" && program.scope_organization_id === scopeId ? (
                  <MgrRotationTerms programId={program.program_id} executiveOffice={clientExecutiveOffice.group_executive_office} />
                ) : null}
              {session.audience === "client" &&
              program.closeout_request_id &&
              program.closeout_state === "pending" ? (
                <InlineAlert message="Your closeout request is waiting for Admin review. Contributions are paused until it is decided." />
              ) : null}
              {session.audience === "client" &&
              program.state === "active" &&
              program.cycle_id &&
              program.cycle_version &&
              (program.can_request_completion || program.can_request_end) ? (
                <View style={{ gap: theme.spacing.md, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg }}>
                  <NKText variant="label">Close this goal</NKText>
                  <NKText variant="body" tone="muted">An Admin reviews the request. Any payout or refunds still follow their separate approval workflow.</NKText>
                  {program.can_request_completion && BigInt(program.collected_minor) >= BigInt(program.target_minor) ? (
                    <Button
                      variant="secondary"
                      disabled={busyId !== null}
                      onPress={() => openGrowForm({ kind: "closeout", program, requestType: "completion" })}>Request completion</Button>
                  ) : null}
                  {program.can_request_end ? (
                    <Button
                      variant="secondary"
                      disabled={busyId !== null}
                      onPress={() => openGrowForm({ kind: "closeout", program, requestType: "end" })}>Request to end</Button>
                  ) : null}
                </View>
              ) : null}
              {session.audience === "client" && program.can_request_extension && program.cycle_id && !program.extension_request_id && (program.cycle_state === "active" || program.cycle_state === "expired") && BigInt(program.collected_minor) < BigInt(program.target_minor) ? (
                <View style={{ gap: theme.spacing.md, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg }}>
                  <NKText variant="label">Need more time?</NKText>
                  <Button
                    disabled={busyId !== null}
                    variant="secondary"
                    onPress={() => openGrowForm({ kind: "extension", program })}>Request more time</Button>
                </View>
              ) : null}
              {session.audience === "client" && program.state === "active" && program.cycle_state === "extension_requested" ? (
                <InlineAlert message={program.can_request_extension ? "Your deadline extension request is waiting for Admin review. Contributions are paused until it is decided." : "Contributions are temporarily paused while an Admin reviews a deadline request."} />
              ) : null}
              {session.audience === "client" && program.recurrence && program.cycle_id && program.cycle_participation_state === "enrolled" && (program.cycle_state === "enrolling" || program.cycle_state === "scheduled") && program.cycle_starts_at && new Date(program.cycle_starts_at) > new Date() ? (
                <View style={{ gap: theme.spacing.sm, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.md }}>
                  <NKText variant="label">{merryGoRound ? "Next rotation enrollment" : "Next contribution cycle"}</NKText>
                  <NKText variant="body" tone="muted" style={{ flexShrink: 1 }}>
                    {`Cycle ${program.cycle_number} starts ${program.cycle_starts_at.slice(0, 10)}. You can opt out before then.`}
                  </NKText>
                  <Button
                    fullWidth
                    variant="secondary"
                    loading={busyId === `opt-out:${program.cycle_id}`}
                    disabled={busyId !== null}
                    onPress={() => void optOutCycle(program)}>{"Opt out of this cycle"}</Button>
                </View>
              ) : null}
              {session.audience === "client" && !merryGoRound && program.recurrence && program.cycle_state === "scheduled" && program.cycle_starts_at ? (
                <InlineAlert message={`Next cycle starts ${program.cycle_starts_at.slice(0, 10)}. Contributions open at that time.`} />
              ) : null}
              {session.audience === "client" && !merryGoRound && program.state === "active" && program.cycle_state === "active" && program.participation_id && program.participation_state === "approved" ? (
                <>
                  {program.cycle_assigned_minor ?? program.assigned_minor ? <NKText variant="body" tone="muted">Assigned amount: {formatGrowKes(program.cycle_assigned_minor ?? program.assigned_minor!)}</NKText> : null}
                  <Button
                    disabled={busyId !== null || goalPaymentBlocked}
                    onPress={() => openGrowForm({ kind: "contribution", program })}>Contribute from my wallet</Button>
                </>
              ) : null}
              {session.audience === "client" && program.program_type !== "merry_go_round" && program.state === "active" && clientDirectory.length > 0 ? (
                <View style={{ gap: theme.spacing.sm, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: theme.spacing.md }}>
                  <NKText variant="label">Suggest a member to invite</NKText>
                  {clientDirectory.slice(0, 10).map((member) => (
                    <Button
                      key={member.membership_id}
                      variant="secondary"
                      disabled={busyId !== null || program.participation_state === "suggested"}
                      onPress={() => void suggestParticipant(program, member.membership_id)}>{`Suggest ${member.display_name}`}</Button>
                  ))}
                </View>
              ) : null}
            </Surface>
            );
          })}
        </>
      ) : null}
      {displayedPrograms.length === 0 && (
        (session.audience === "client" && selectedTab !== "investments" && selectedTab !== "contributions" && !(selectedTab === "programs" && invitations.length > 0)) ||
        (adminCanManage && workspaceKind !== "branch" && selectedTab !== "participation" && selectedTab !== "contributions" && selectedTab !== "escrow")
      ) ? (
        <InlineAlert
          message={
            session.audience === "admin"
              ? "No goals are waiting for review in this workspace."
              : selectedTab === "rotations"
                ? "No merry-go-rounds are available yet."
                : selectedTab === "programs"
                  ? "No community programs are active yet."
                  : "No community goals are active yet."
          }
        />
      ) : null}
      <BottomSheet
        visible={contributionCreateOpen}
        title="Create contribution request"
        onClose={() => {
          if (busyId !== null || contributionCreateRetryLocked) return;
          setContributionCreateOpen(false);
          setContributionCreateStep(1);
          setError(null);
        }}
        dismissible={busyId === null && !contributionCreateRetryLocked}
        size="large"
        footer={(
          <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button fullWidth variant="secondary" disabled={busyId !== null || contributionCreateRetryLocked} leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />} onPress={() => {
                if (contributionCreateStep > 1) setContributionCreateStep((current) => current - 1);
                else setContributionCreateOpen(false);
              }}>{contributionCreateStep > 1 ? "Back" : "Close"}</Button>
            </View>
            <View style={{ flex: 2 }}>
              <Button fullWidth loading={busyId === "contribution-create"} disabled={busyId !== null || (contributionCreateStep === 1 && contributionTitle.trim().length < 3) || (contributionCreateStep === 2 && (!parseGrowKesMinor(contributionTarget) || !deadlineForDate(contributionDueDate) || new Date(deadlineForDate(contributionDueDate) ?? 0) <= new Date()))} trailing={contributionCreateStep < 3 && !contributionCreateRetryLocked ? <Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} /> : undefined} onPress={() => {
                if (contributionCreateRetryLocked) void createContributionObligation();
                else if (contributionCreateStep < 3) setContributionCreateStep((current) => current + 1);
                else void createContributionObligation();
              }}>{contributionCreateRetryLocked ? "Retry create" : contributionCreateStep === 1 ? "Next" : contributionCreateStep === 2 ? "Review" : "Create request"}</Button>
            </View>
          </View>
        )}
      >
        <View style={{ gap: theme.spacing.md }}>
          {error ? <InlineAlert tone="danger" message={error} /> : null}
          <NKText variant="caption" tone="muted">{`Step ${contributionCreateStep} of 3`}</NKText>
          <AnimatedProgressBar value={contributionCreateStep} max={3} accessibilityLabel={`Contribution request setup, step ${contributionCreateStep} of 3`} />
          {contributionCreateStep === 1 ? (
            <>
              <TextField label="Contribution title" value={contributionTitle} onChangeText={setContributionTitle} maxLength={120} editable={!contributionCreateRetryLocked} placeholder="For example, school supplies" />
              <TextField label="Description (optional)" value={contributionDescription} onChangeText={setContributionDescription} maxLength={500} multiline editable={!contributionCreateRetryLocked} placeholder="Explain what this contribution supports" />
            </>
          ) : null}
          {contributionCreateStep === 2 ? (
            <>
              <TextField label="Target amount (KES)" value={contributionTarget} onChangeText={setContributionTarget} keyboardType="decimal-pad" editable={!contributionCreateRetryLocked} placeholder="0.00" />
              <TextField label="Due date (YYYY-MM-DD)" value={contributionDueDate} onChangeText={setContributionDueDate} editable={!contributionCreateRetryLocked} placeholder="YYYY-MM-DD" />
              <InlineAlert message="Members must be invited or request to join. An Admin assigns each approved member's contribution amount." />
            </>
          ) : null}
          {contributionCreateStep === 3 ? (
            <>
              <NKText variant="subtitle">{contributionTitle.trim()}</NKText>
              <NKText variant="body" tone="muted">{contributionDescription.trim() || "Community contribution"}</NKText>
              <NKText variant="body">Target: {formatGrowKes(parseGrowKesMinor(contributionTarget) ?? "0")}</NKText>
              <NKText variant="body">Due: {contributionDueDate}</NKText>
              <InlineAlert message="The request will open for member enrollment. Payments remain linked to the shared wallet ledger and can be reviewed by authorized Admins." />
            </>
          ) : null}
        </View>
      </BottomSheet>
      <BottomSheet
        visible={contributionInviteObligation !== null}
        title="Invite a member"
        onClose={() => setContributionInviteObligation(null)}
        size="large"
        footer={<Button fullWidth variant="secondary" disabled={busyId !== null} onPress={() => setContributionInviteObligation(null)}>Close</Button>}
      >
        {contributionInviteObligation ? (
          <View style={{ gap: theme.spacing.md }}>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            <NKText variant="body" tone="muted">Choose an active member to invite to “{contributionInviteObligation.title}”.</NKText>
            <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: theme.spacing.sm }}>
              {adminPeople.filter((member) => member.state === "active").map((member) => (
                <Button
                  key={member.membership_id}
                  variant="secondary"
                  disabled={busyId !== null}
                  loading={busyId === `invite:${contributionInviteObligation.obligation_id}:${member.membership_id}`}
                  onPress={() => void inviteContributionMember(contributionInviteObligation, member.membership_id)}
                >{member.display_name}</Button>
              ))}
              {adminPeople.filter((member) => member.state === "active").length === 0 ? <InlineAlert message="No active members are available to invite in this workspace." /> : null}
            </ScrollView>
          </View>
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={subscriptionDecision !== null}
        title={subscriptionDecision?.action === "approve" ? "Assign contribution amount" : subscriptionDecision?.action === "decline" ? "Decline member request" : "End contribution participation"}
        onClose={() => {
          if (busyId !== null || subscriptionDecisionRetryLocked) return;
          setSubscriptionDecision(null);
          setSubscriptionDecisionStep(1);
        }}
        dismissible={busyId === null && !subscriptionDecisionRetryLocked}
        size="large"
        footer={subscriptionDecision ? (
          <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button fullWidth variant="secondary" disabled={busyId !== null || subscriptionDecisionRetryLocked} leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />} onPress={() => {
                if (subscriptionDecisionStep > 1) setSubscriptionDecisionStep(1);
                else setSubscriptionDecision(null);
              }}>{subscriptionDecisionStep > 1 ? "Back" : "Close"}</Button>
            </View>
            <View style={{ flex: 2 }}>
              <Button fullWidth loading={busyId?.startsWith("decision:") === true} disabled={busyId !== null || (subscriptionDecision.action === "approve" && subscriptionDecisionStep === 1 && !parseGrowKesMinor(subscriptionAmount))} trailing={subscriptionDecisionStep === 1 && !subscriptionDecisionRetryLocked ? <Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} /> : undefined} onPress={() => {
                if (subscriptionDecisionRetryLocked) void submitSubscriptionDecision();
                else if (subscriptionDecisionStep === 1) setSubscriptionDecisionStep(2);
                else void submitSubscriptionDecision();
              }}>{subscriptionDecisionRetryLocked ? "Retry decision" : subscriptionDecisionStep === 1 ? "Review" : subscriptionDecision.action === "approve" ? "Approve member" : subscriptionDecision.action === "decline" ? "Decline request" : "End participation"}</Button>
            </View>
          </View>
        ) : undefined}
      >
        {subscriptionDecision ? (
          <View style={{ gap: theme.spacing.md }}>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {subscriptionDecision.action === "approve" && subscriptionDecisionStep === 1 ? <TextField label="Assigned amount (KES)" value={subscriptionAmount} onChangeText={setSubscriptionAmount} keyboardType="decimal-pad" editable={!subscriptionDecisionRetryLocked} placeholder="0.00" /> : null}
            {subscriptionDecisionStep === 2 ? (
              <>
                <NKText variant="subtitle">{subscriptionDecision.subscription.display_name}</NKText>
                <NKText variant="body">{subscriptionDecision.action === "approve" ? `Assign ${formatGrowKes(parseGrowKesMinor(subscriptionAmount) ?? "0")} and approve participation?` : subscriptionDecision.action === "decline" ? "Decline this member's request to join?" : "Cancel this member's participation? Existing payment history will remain available."}</NKText>
              </>
            ) : null}
          </View>
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={obligationPayment !== null}
        title={obligationPayment ? `Pay ${obligationPayment.title}` : "Pay contribution"}
        onClose={closeObligationPayment}
        dismissible={busyId === null && !obligationPaymentRetryLocked}
        size="large"
        footer={(
          <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button fullWidth variant="secondary" disabled={busyId !== null || obligationPaymentRetryLocked} leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />} onPress={() => {
                if (obligationPaymentStep > 1 && !obligationPaymentRetryLocked) {
                  setObligationPaymentStep(1);
                  setObligationPaymentQuote(null);
                  setObligationPaymentPin("");
                  setObligationPaymentTotp("");
                } else closeObligationPayment();
              }}>{obligationPaymentStep > 1 ? "Back" : "Close"}</Button>
            </View>
            <View style={{ flex: 2 }}>
              <Button fullWidth loading={busyId?.startsWith("quote:") === true || busyId?.startsWith("payment:") === true} disabled={busyId !== null || (obligationPaymentStep === 1 && !parseGrowKesMinor(obligationPaymentAmount)) || (obligationPaymentStep === 2 && (obligationPaymentPin.length !== 6 || obligationPaymentTotp.length !== 6))} trailing={obligationPaymentStep === 1 ? <Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} /> : undefined} onPress={() => {
                if (obligationPaymentStep === 1) void createObligationPaymentQuote();
                else void submitObligationPayment();
              }}>{obligationPaymentStep === 1 ? "Get quote" : obligationPaymentRetryLocked ? "Retry same payment" : "Confirm payment"}</Button>
            </View>
          </View>
        )}
      >
        {obligationPayment ? (
          <View style={{ gap: theme.spacing.md }}>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {obligationPaymentStep === 1 ? (
              <>
                <NKText variant="body" tone="muted">Pay from your personal wallet into {obligationPayment.organization_kind.toUpperCase()} funds. Your payment will be recorded against this contribution request.</NKText>
                <TextField label="Amount (KES)" value={obligationPaymentAmount} onChangeText={(value) => { setObligationPaymentAmount(value); setObligationPaymentQuote(null); }} keyboardType="decimal-pad" editable={!obligationPaymentRetryLocked} placeholder="0.00" />
                <NKText variant="caption" tone="muted">Maximum available for this request: {formatGrowKes(obligationPayment.member_remaining_minor ?? obligationPayment.remaining_minor)}</NKText>
              </>
            ) : obligationPaymentQuote ? (
              <>
                <NKText variant="subtitle">Review contribution payment</NKText>
                <NKText variant="body">Amount {formatGrowKes(obligationPaymentQuote.amount_minor)} · Fee {formatGrowKes(obligationPaymentQuote.platform_fee_minor)} · Total {formatGrowKes(obligationPaymentQuote.total_debit_minor)}</NKText>
                {obligationPaymentQuote.destination_account_number ? <NKText variant="caption" tone="muted">Contribution wallet account {obligationPaymentQuote.destination_account_number}</NKText> : null}
                <PasswordField label="Wallet PIN" value={obligationPaymentPin} onChangeText={(value) => setObligationPaymentPin(value.replace(/[^0-9]/g, "").slice(0, 6))} keyboardType="number-pad" maxLength={6} autoComplete="off" editable={!obligationPaymentRetryLocked && busyId === null} />
                <TOTPInput label="Authenticator code" value={obligationPaymentTotp} onChange={(value) => setObligationPaymentTotp(value.replace(/[^0-9]/g, "").slice(0, 6))} length={6} disabled={busyId !== null} />
                {obligationPaymentRetryLocked ? <InlineAlert tone="warning" message="The request result is unknown. The amount, wallet PIN, quote and request key are locked; enter a fresh authenticator code to retry safely." /> : null}
              </>
            ) : <StateCard state="loading" title="Preparing contribution quote" />}
          </View>
        ) : null}
      </BottomSheet>
      <BottomSheet
        visible={proposalOpen}
        title={proposalType === "merry_go_round"
          ? "Propose a merry-go-round"
          : proposalType === "organization_goal"
            ? "Propose an organization goal"
            : "Create a personal goal"}
        onClose={() => setProposalOpen(false)}
        size="large"
        footer={(
          <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                fullWidth
                variant="secondary"
                disabled={busyId !== null}
                leading={step > 1 ? <Icon component={ChevronLeft} color={theme.colors.primary} size={16} /> : undefined}
                onPress={() => {
                  if (step > 1) setStep((current) => (current === 3 ? 2 : 1));
                  else setProposalOpen(false);
                }}
              >{step > 1 ? "Back" : "Close"}</Button>
            </View>
            <View style={{ flex: 2 }}>
              <Button
                fullWidth
                loading={step === 3 && busyId === "create"}
                disabled={step === 1
                  ? title.trim().length < 3
                  : step === 2
                    ? !parseGrowKesMinor(targetAmount) || !deadlineForDate(dueDate)
                    : busyId !== null}
                trailing={step < 3 ? <Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} /> : undefined}
                onPress={() => {
                  if (step === 1) setStep(2);
                  else if (step === 2) setStep(3);
                  else void createProgram();
                }}
              >{step === 1 ? "Next" : step === 2 ? "Review" : "Submit goal"}</Button>
            </View>
          </View>
        )}
      >
        <ScrollView
          style={{ maxHeight: 560 }}
          contentContainerStyle={{ gap: theme.spacing.md, paddingBottom: theme.spacing.sm }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ gap: theme.spacing.xs }}>
            <NKText variant="caption" tone="muted">{`Step ${step} of 3`}</NKText>
              <NKText variant="label" tone="muted">{step === 1 ? "Your goal" : step === 2 ? "Target and deadline" : "Review"}</NKText>
            <AnimatedProgressBar value={step} max={3} accessibilityLabel={`Goal setup, step ${step} of 3`} />
          </View>
          {step === 1 ? (
            <>
              <NKText variant="label">What would you like to start?</NKText>
              <View style={{ gap: theme.spacing.sm }}>
                <Button fullWidth variant={proposalType === "personal_goal" ? "primary" : "secondary"} onPress={() => { setProposalType("personal_goal"); setRecurrence(null); }}>Personal goal</Button>
                {canProposeOrganizationGoal ? (
                  <Button fullWidth variant={proposalType === "organization_goal" ? "primary" : "secondary"} onPress={() => { setProposalType("organization_goal"); setRecurrence(null); }}>Organization goal</Button>
                ) : null}
                {workspaceKind === "group" && clientExecutiveOffice.group_executive_office ? (
                  <Button fullWidth variant={proposalType === "merry_go_round" ? "primary" : "secondary"} onPress={() => { setProposalType("merry_go_round"); setRecurrence("monthly"); }}>Merry-go-round</Button>
                ) : null}
              </View>
              {proposalType === "merry_go_round" ? <InlineAlert message="A Group Executive can propose a recurring rotation. Members request or accept invitations first; the Group Leader approves the roster and equal per-round amount." /> : null}
              <TextField
                label={proposalType === "merry_go_round" ? "Rotation name" : "Goal name"}
                value={title}
                onChangeText={setTitle}
                maxLength={160}
                placeholder="For example, school fees"
              />
              <TextField
                label="What are you saving toward?"
                value={description}
                onChangeText={setDescription}
                maxLength={2000}
                multiline
                placeholder="Add a short description"
              />
            </>
          ) : null}
          {step === 2 ? (
            <>
              {proposalType !== "merry_go_round" ? (
                <View style={{ gap: theme.spacing.sm }}>
                  <NKText variant="label">How should the target work?</NKText>
                  <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
                    <View style={{ flex: 1 }}>
                      <Button
                        fullWidth
                        variant={fundingMode === "fixed_total" ? "primary" : "secondary"}
                        onPress={() => setFundingMode("fixed_total")}
                      >Fixed total</Button>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        fullWidth
                        variant={fundingMode === "matched_per_participant" ? "primary" : "secondary"}
                        onPress={() => setFundingMode("matched_per_participant")}
                      >Matched per participant</Button>
                    </View>
                  </View>
                  <NKText variant="caption" tone="muted">
                    {fundingMode === "matched_per_participant"
                      ? "Each Admin-approved participant adds their assigned amount to the target."
                      : "The target stays fixed while an Admin assigns amounts against it."}
                  </NKText>
                </View>
              ) : null}
              <TextField
                label={proposalType === "merry_go_round" ? "Proposed amount per member (KES)" : "Target amount (KES)"}
                value={targetAmount}
                onChangeText={setTargetAmount}
                keyboardType="decimal-pad"
                placeholder="0.00"
              />
              <TextField
                label="Deadline (YYYY-MM-DD)"
                value={dueDate}
                onChangeText={setDueDate}
                placeholder="YYYY-MM-DD"
              />
              <View style={{ gap: theme.spacing.sm }}>
                <NKText variant="label">Repeat this goal</NKText>
                <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
                  {proposalType !== "merry_go_round" ? <View style={{ flex: 1 }}><Button variant={recurrence === null ? "primary" : "secondary"} onPress={() => setRecurrence(null)}>No repeat</Button></View> : null}
                  <View style={{ flex: 1 }}><Button variant={recurrence === "weekly" ? "primary" : "secondary"} onPress={() => setRecurrence("weekly")}>Weekly</Button></View>
                  <View style={{ flex: 1 }}><Button variant={recurrence === "monthly" ? "primary" : "secondary"} onPress={() => setRecurrence("monthly")}>Monthly</Button></View>
                </View>
                {recurrence ? <InlineAlert message={proposalType === "merry_go_round" ? `The recipient rotation repeats ${recurrence}. The Group Leader schedules each round after review.` : `A new cycle is prepared ${recurrence}. An Admin confirms it before it opens.`} /> : null}
              </View>
            </>
          ) : null}
          {step === 3 ? (
            <>
              <NKText variant="subtitle">{proposalType === "organization_goal" ? `Organization goal · ${title}` : title}</NKText>
              <NKText variant="body" tone="muted">{description || (proposalType === "merry_go_round" ? "Member rotation" : proposalType === "organization_goal" ? "Organization goal" : "Personal goal")}</NKText>
              {proposalType !== "merry_go_round" ? (
                <NKText variant="body">Funding: {fundingMode === "matched_per_participant" ? "Matched per participant" : "Fixed total"}</NKText>
              ) : null}
              <NKText variant="body">{proposalType === "merry_go_round" ? "Proposed amount per member:" : fundingMode === "matched_per_participant" ? "Base target:" : proposalType === "organization_goal" ? "Organization target:" : "Target:"} {formatGrowKes(parseGrowKesMinor(targetAmount) ?? "0")}</NKText>
              <NKText variant="body">Deadline: {dueDate}</NKText>
              {recurrence ? <NKText variant="body">Repeats: {recurrence}</NKText> : null}
              {proposalType !== "merry_go_round" && fundingMode === "matched_per_participant" ? (
                <InlineAlert message="Each approved participant adds their assigned amount to the target. The Admin will show the new total before approval." />
              ) : null}
              <InlineAlert message={proposalType === "merry_go_round" ? "The Group Leader confirms the roster and equal contribution. The system randomly assigns the recipient order." : proposalType === "organization_goal" ? "An Admin must approve this organization goal before its first contribution cycle begins." : "An Admin must approve your goal before its first contribution cycle begins."} />
            </>
          ) : null}
        </ScrollView>
      </BottomSheet>
      <BottomSheet
        visible={growFormAction !== null}
        title={growFormAction?.kind === "merry_approval"
          ? "Approve rotation roster"
          : growFormAction?.kind === "participant_approval"
            ? "Set contribution amount"
            : growFormAction?.kind === "contribution"
              ? "Contribute to goal"
              : growFormAction?.kind === "closeout"
                ? growFormAction.requestType === "completion" ? "Request goal completion" : "Request to end goal"
                : growFormAction?.kind === "closeout_decision"
                  ? growFormAction.decision === "approve" ? "Approve closeout request" : "Decline closeout request"
              : "Request more time"}
        onClose={closeGrowForm}
        dismissible={busyId === null && !goalPaymentRetryLocked}
        size="large"
        footer={growFormAction ? (
          <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                fullWidth
                variant="secondary"
                disabled={busyId !== null || goalPaymentRetryLocked}
                leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />}
                onPress={() => {
                  if (growFormStep > 1) {
                    setGoalPaymentPin("");
                    goalPaymentPinRef.current = "";
                    setGoalPaymentTotp("");
                    setGrowFormStep(1);
                  }
                  else closeGrowForm();
                }}
              >{growFormStep > 1 ? "Back" : "Close"}</Button>
            </View>
            <View style={{ flex: 2 }}>
              <Button
                fullWidth
                loading={busyId !== null && growFormStep === 2}
                disabled={busyId !== null || !growFormReady()}
                trailing={growFormStep === 1 ? <Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} /> : undefined}
                onPress={submitGrowForm}
              >{growFormStep === 1
                ? "Review"
                : growFormAction.kind === "merry_approval"
                  ? "Approve rotation"
                  : growFormAction.kind === "participant_approval"
                    ? "Approve amount"
                    : growFormAction.kind === "contribution"
                      ? goalPaymentRetryLocked ? "Retry same payment" : "Pay from my wallet"
                      : growFormAction.kind === "extension"
                        ? "Send extension request"
                        : growFormAction.kind === "closeout"
                          ? growFormAction.requestType === "completion" ? "Send completion request" : "Send end request"
                          : growFormAction.kind === "closeout_decision"
                            ? growFormAction.decision === "approve" ? "Approve closeout" : "Decline closeout"
                            : "Continue"}</Button>
            </View>
          </View>
        ) : null}
      >
        {growFormAction ? (
          <View style={{ gap: theme.spacing.md }}>
            <View style={{ gap: theme.spacing.xs }}>
              <NKText variant="caption" tone="muted">{`Step ${growFormStep} of 2`}</NKText>
              <NKText variant="label" tone="muted">{growFormStep === 1 ? "Details" : "Review"}</NKText>
              <AnimatedProgressBar value={growFormStep} max={2} accessibilityLabel={`Grow action, step ${growFormStep} of 2`} />
            </View>
            {error ? <InlineAlert message={error} tone="danger" /> : null}
            {growFormStep === 1 ? (
              <View style={{ gap: theme.spacing.md }}>
                {growFormAction.kind === "merry_approval" ? (
                  <TextField
                    label="Amount per member each round (KES)"
                    value={assignmentAmounts[growFormAction.program.program_id] ?? ""}
                    onChangeText={(value) => setAssignmentAmounts((current) => ({ ...current, [growFormAction.program.program_id]: value }))}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                  />
                ) : null}
                {growFormAction.kind === "participant_approval" ? (
                  <TextField
                    label={`Assign amount to ${adminPeople.find((member) => member.membership_id === growFormAction.participant.membership_id)?.display_name ?? "member"} (KES)`}
                    value={assignmentAmounts[growFormAction.participant.participation_id] ?? ""}
                    onChangeText={(value) => setAssignmentAmounts((current) => ({ ...current, [growFormAction.participant.participation_id]: value }))}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                  />
                ) : null}
                {growFormAction.kind === "contribution" ? (
                  <TextField
                    label="Contribution amount (KES)"
                    value={paymentAmounts[growFormAction.program.program_id] ?? ""}
                    onChangeText={(value) => setPaymentAmounts((current) => ({ ...current, [growFormAction.program.program_id]: value }))}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                  />
                ) : null}
                {growFormAction.kind === "extension" && growFormAction.program.cycle_id ? (
                  <>
                    <TextField
                      label="New deadline (YYYY-MM-DD)"
                      value={extensionDates[growFormAction.program.cycle_id] ?? ""}
                      onChangeText={(value) => setExtensionDates((current) => ({ ...current, [growFormAction.program.cycle_id!]: value }))}
                      placeholder="2027-01-31"
                    />
                    <TextField
                      label="Why is an extension needed?"
                      value={extensionReasons[growFormAction.program.cycle_id] ?? ""}
                      onChangeText={(value) => setExtensionReasons((current) => ({ ...current, [growFormAction.program.cycle_id!]: value }))}
                      maxLength={500}
                      multiline
                      placeholder="Briefly explain the change in circumstances"
                    />
                  </>
                ) : null}
                {growFormAction.kind === "closeout" && growFormAction.program.cycle_id ? (
                  <TextField
                    label="Why should this goal close?"
                    value={closeoutReasons[growFormAction.program.cycle_id] ?? ""}
                    onChangeText={(value) => setCloseoutReasons((current) => ({ ...current, [growFormAction.program.cycle_id!]: value }))}
                    maxLength={500}
                    multiline
                    placeholder="Explain the decision so the Admin can review it"
                  />
                ) : null}
                {growFormAction.kind === "closeout_decision" ? (
                  <>
                    <NKText variant="body">{growFormAction.program.closeout_request_type === "completion" ? "Approve this goal completion request?" : "Approve this request to end the goal?"}</NKText>
                    <NKText variant="body" tone="muted">{growFormAction.program.closeout_reason}</NKText>
                    <NKText variant="caption" tone="muted">Approving may create a payout or refunds. Those releases require their own approvals.</NKText>
                  </>
                ) : null}
              </View>
            ) : (
              <View style={{ gap: theme.spacing.sm }}>
                {growFormAction.kind === "merry_approval" ? (
                  <>
                    <NKText variant="body" tone="muted">Confirm the roster and equal amount. The system randomly assigns the recipient order.</NKText>
                    {(selectedRoundMembers[growFormAction.program.program_id] ?? []).map((membershipId) => (
                      <NKText key={membershipId} variant="body">{adminPeople.find((member) => member.membership_id === membershipId)?.display_name ?? "Member"}</NKText>
                    ))}
                    <NKText variant="label">{`Each member: ${formatGrowKes(parseGrowKesMinor(assignmentAmounts[growFormAction.program.program_id] ?? "") ?? "0")}`}</NKText>
                  </>
                ) : null}
                {growFormAction.kind === "participant_approval" ? (
                  <>
                    <NKText variant="body">{`Approve ${adminPeople.find((member) => member.membership_id === growFormAction.participant.membership_id)?.display_name ?? "this member"} for ${formatGrowKes(parseGrowKesMinor(assignmentAmounts[growFormAction.participant.participation_id] ?? "") ?? "0")} per cycle?`}</NKText>
                    {growFormAction.program.funding_mode === "matched_per_participant" && matchedTargetPreview ? (
                      <NKText variant="body">{`Target will increase from ${formatGrowKes(growFormAction.program.target_minor)} to ${formatGrowKes(matchedTargetPreview)} when you approve this amount.`}</NKText>
                    ) : null}
                    {growFormAction.program.funding_mode === "matched_per_participant" && !matchedTargetPreview ? (
                      <InlineAlert message="This assignment would exceed the supported target limit. Reduce the amount before approval." tone="danger" />
                    ) : null}
                  </>
                ) : null}
                {growFormAction.kind === "contribution" ? (
                  <>
                    <NKText variant="body">{`Pay ${formatGrowKes(parseGrowKesMinor(paymentAmounts[growFormAction.program.program_id] ?? "") ?? "0")} from your wallet toward ${growFormAction.program.title}?`}</NKText>
                    {growFormAction.program.program_type === "personal_goal" || growFormAction.program.program_type === "organization_goal" ? (
                      <>
                        <PasswordField label="Wallet PIN" value={goalPaymentPin} onChangeText={(value) => {
                          const normalized = value.replace(/[^0-9]/g, "").slice(0, 6);
                          goalPaymentPinRef.current = normalized;
                          setGoalPaymentPin(normalized);
                        }} keyboardType="number-pad" maxLength={6} autoComplete="off" editable={busyId === null} />
                        <TOTPInput label="Authenticator code" value={goalPaymentTotp} onChange={(value) => setGoalPaymentTotp(value.replace(/[^0-9]/g, "").slice(0, 6))} length={6} disabled={busyId !== null} />
                        {goalPaymentRetryLocked ? <InlineAlert tone="warning" message="The payment result is unknown. The amount and request key are locked; enter fresh credentials to retry safely." /> : null}
                      </>
                    ) : null}
                  </>
                ) : null}
                {growFormAction.kind === "extension" && growFormAction.program.cycle_id ? (
                  <>
                    <NKText variant="body">{`Request a new deadline of ${extensionDates[growFormAction.program.cycle_id]}.`}</NKText>
                    <NKText variant="body" tone="muted">{extensionReasons[growFormAction.program.cycle_id]}</NKText>
                  </>
                ) : null}
                {growFormAction.kind === "closeout" ? (
                  <>
                    <NKText variant="body">
                      {growFormAction.requestType === "completion"
                        ? `Request Admin approval to complete ${growFormAction.program.title}.`
                        : `Request Admin approval to end ${growFormAction.program.title}.`}
                    </NKText>
                    <NKText variant="body" tone="muted">{closeoutReasons[growFormAction.program.cycle_id ?? ""]}</NKText>
                    <NKText variant="caption" tone="muted">Any payout or refunds use the separate release approval workflow.</NKText>
                  </>
                ) : null}
                {growFormAction.kind === "closeout_decision" ? (
                  <NKText variant="body">
                    {growFormAction.decision === "approve"
                      ? "Confirm approval. Any resulting payout or refund still requires separate release approvals."
                      : "Confirm that this closeout request should be declined."}
                  </NKText>
                ) : null}
              </View>
            )}
          </View>
        ) : null}
      </BottomSheet>
      <BottomSheet
        visible={releaseApprovalDraft !== null}
        title={releaseApprovalDraft?.release.release_type === "refund" ? "Review payer refund" : "Review escrow payout"}
        onClose={() => {
          if (busyId !== null) return;
          setReleaseApprovalDraft(null);
          setError(null);
        }}
        dismissible={busyId === null}
        size="auto"
        footer={releaseApprovalDraft ? (
          <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                fullWidth
                variant="secondary"
                disabled={busyId !== null}
                leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />}
                onPress={() => {
                  if (releaseApprovalDraft.step === 2) {
                    setReleaseApprovalDraft((current) => current ? { ...current, step: 1 } : current);
                  } else {
                    setReleaseApprovalDraft(null);
                    setError(null);
                  }
                }}
              >{releaseApprovalDraft.step === 2 ? "Back" : "Cancel"}</Button>
            </View>
            <View style={{ flex: 2 }}>
              <Button
                fullWidth
                loading={busyId === releaseApprovalDraft.release.release_id}
                disabled={busyId !== null}
                trailing={releaseApprovalDraft.step === 1 ? <Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} /> : undefined}
                onPress={() => {
                  if (releaseApprovalDraft.step === 1) {
                    setReleaseApprovalDraft((current) => current ? { ...current, step: 2 } : current);
                  } else {
                    void approveRelease(
                      releaseApprovalDraft.release.release_id,
                      releaseApprovalDraft.release.release_type,
                      releaseApprovalDraft.approvalSide,
                    );
                  }
                }}
              >{releaseApprovalDraft.step === 1
                ? "Continue"
                : releaseApprovalDraft.release.state === "held_for_review"
                  ? "Retry payout"
                  : releaseApprovalRetryLocked
                    ? "Retry approval"
                  : releaseApprovalDraft.release.release_type === "refund"
                    ? "Confirm refund approval"
                    : "Confirm approval"}</Button>
            </View>
          </View>
        ) : null}
      >
        {releaseApprovalDraft ? (
          <View style={{ gap: theme.spacing.md }}>
            <View style={{ gap: theme.spacing.xs }}>
              <NKText variant="caption" tone="muted">
                {`Step ${releaseApprovalDraft.step} of 2 · ${releaseApprovalDraft.step === 1 ? "Review release" : "Confirm approval"}`}
              </NKText>
              <AnimatedProgressBar
                value={releaseApprovalDraft.step}
                max={2}
                accessibilityLabel={`Release approval, step ${releaseApprovalDraft.step} of 2`}
              />
            </View>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {releaseApprovalDraft.step === 1 ? (
              <View style={{ gap: theme.spacing.sm }}>
                <NKText variant="subtitle">
                  {`${releaseApprovalDraft.release.title} · ${formatGrowKes(releaseApprovalDraft.release.amount_minor)}`}
                </NKText>
                <NKText variant="body" tone="muted">
                  {releaseApprovalDraft.release.release_type === "payout"
                    ? releaseApprovalDraft.release.program_type === "merry_go_round"
                      ? "Merry-go-round payout from the Group escrow to the scheduled recipient."
                      : "Payout from restricted contribution escrow to the approved beneficiary."
                    : "Refund of collected contribution funds to the original payer wallets."}
                </NKText>
                <NKText variant="body">
                  {`Branch custodian · ${releaseApprovalDraft.release.branch_approved ? "Approved" : "Waiting"}`}
                </NKText>
                <NKText variant="body">
                  {`${releaseApprovalDraft.release.program_type === "merry_go_round" ? "Group Leader" : "Goal owner"} · ${releaseApprovalDraft.release.owner_approved ? "Approved" : "Waiting"}`}
                </NKText>
                {releaseApprovalDraft.release.state === "held_for_review" ? (
                  <InlineAlert
                    tone="warning"
                    message="The recipient wallet needs review. Funds remain in Group escrow. Only the same two recorded approvers can retry after the destination issue is resolved."
                  />
                ) : releaseApprovalDraft.release.release_type === "payout" ? (
                  <InlineAlert
                    tone="info"
                    message="This records your scoped approval. The payout posts only after both required approvals and release checks pass. If the MGR recipient wallet is unavailable, funds remain held for review."
                  />
                ) : (
                  <InlineAlert
                    tone="info"
                    message="This records your scoped approval. Refunds post only after both the Branch custodian and owning organization Admin approve."
                  />
                )}
              </View>
            ) : (
              <View style={{ gap: theme.spacing.sm }}>
                <NKText variant="subtitle">
                  {releaseApprovalDraft.release.state === "held_for_review"
                    ? "Retry the reviewed payout?"
                    : releaseApprovalDraft.release.release_type === "refund"
                      ? "Confirm refund approval?"
                      : "Confirm release approval?"}
                </NKText>
                <NKText variant="body" tone="muted">
                  {releaseApprovalDraft.release.state === "held_for_review"
                    ? "The original approval history and participant obligations stay in place. This retry keeps the scheduled recipient and posts only if the wallet and ledger checks now pass."
                    : `You are recording the ${releaseApprovalDraft.approvalSide === "branch_custodian" ? "Branch custodian" : releaseApprovalDraft.release.program_type === "merry_go_round" ? "Group Leader" : "goal owner"} approval for ${releaseApprovalDraft.release.title}. The server rechecks your current scope and the release state before any funds move.`}
                </NKText>
              </View>
            )}
          </View>
        ) : null}
      </BottomSheet>
      <BottomSheet
        visible={programToDecline !== null}
        title={programToDecline?.program_type === "merry_go_round"
          ? "Decline Group rotation proposal"
          : "Decline contribution proposal"}
        onClose={() => {
          setProgramToDecline(null);
          setDeclineReason("");
          setError(null);
        }}
        dismissible={busyId === null}
        size="auto"
        footer={programToDecline ? (
          <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                fullWidth
                variant="secondary"
                disabled={busyId !== null}
                onPress={() => {
                  setProgramToDecline(null);
                  setDeclineReason("");
                  setError(null);
                }}>Cancel</Button>
            </View>
            <View style={{ flex: 2 }}>
              <Button
                fullWidth
                loading={busyId === `decline:${programToDecline.program_id}`}
                disabled={busyId !== null || declineReason.trim().length < 10 || declineReason.trim().length > 500}
                onPress={() => void declineProgramProposal(programToDecline)}>Confirm decline</Button>
            </View>
          </View>
        ) : null}
      >
        <View style={{ gap: theme.spacing.md }}>
          {error ? <InlineAlert message={error} tone="danger" /> : null}
          {programToDecline ? <NKText variant="body" tone="muted">
            {programToDecline.program_type === "merry_go_round"
              ? "Give the Group Executive a clear reason they can use to revise and resubmit this rotation proposal."
              : "Give the member a clear reason they can use to revise and resubmit this proposal."}
          </NKText> : null}
          <TextField
            label="Reason for declining"
            value={declineReason}
            onChangeText={setDeclineReason}
            maxLength={500}
            multiline
            placeholder="Explain what needs to change"
          />
        </View>
      </BottomSheet>
      <Dialog
        visible={refundConfirmation !== null}
        title="Request member refunds?"
        message="The cycle will stop accepting contributions. Each payer’s funds return only after Branch and goal-owner approval."
        variant="destructive"
        confirmLabel="Request refunds"
        cancelLabel="Keep cycle open"
        onClose={() => setRefundConfirmation(null)}
        onConfirm={confirmSelectedRefundRequest}
      />
    </View>
  );
}
