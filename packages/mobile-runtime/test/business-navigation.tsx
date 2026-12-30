import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";
import type { ComponentType } from "react";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { setStringAsync } from "expo-clipboard";
import { randomUUID } from "expo-crypto";
import { AppState, Platform } from "react-native";
import { businessPair, createMemorySessionStorage } from "@undugu/auth";
import type {
  BusinessSessionResponse,
  FinanceOverviewResponse,
  FinanceReconciliationItem,
  ContributionObligationView,
  CboSubscriptionPolicyView,
  DebitLimitPolicyView,
  ParticipationPage,
  NotificationInboxResponse,
  KycView,
  ProgramView,
  WorkspaceView,
} from "@undugu/contracts";
import {
  MobileAppearanceProvider,
  MobileSessionProvider,
  createMobileServices,
} from "../src";

import { parseProviderStatementFile, pickProviderStatementFile } from "../src/provider-statement-file";
import { pickKycDocument, pickPrivateDocument } from "../src/private-document";

jest.mock("../src/private-document", () => ({
  ...jest.requireActual("../src/private-document"),
  pickKycDocument: jest.fn(),
  pickPrivateDocument: jest.fn(),
}));

jest.mock("../src/provider-statement-file", () => ({
  ...jest.requireActual("../src/provider-statement-file"),
  pickProviderStatementFile: jest.fn(),
}));

const providerStatementsPath = "/api/v1/admin/finance/provider-statements";
const providerCasesPath = "/api/v1/admin/finance/provider-statement-cases";
const providerCaseFinding = "00000000-0000-4000-8000-000000000724";
const statementId = "00000000-0000-4000-8000-000000000128";
const statementInput = {
  provider_key: "mpesa_daraja_stk",
  statement_reference: "greek-fixture-stk",
  window_start: "2026-11-27T00:00:00Z",
  window_end: "2026-11-28T00:00:00Z",
  records: [{
    line_number: 1,
    record_kind: "deposit",
    provider_reference: "SYNTHETIC9835",
    direction: "credit",
    amount_minor: "123450",
    currency: "KES",
    occurred_at: "2026-11-27T12:00:00Z",
  }],
};
const statementBatch = {
  batch_id: statementId,
  provider_key: statementInput.provider_key,
  statement_reference: statementInput.statement_reference,
  window_start: statementInput.window_start,
  window_end: statementInput.window_end,
  imported_at: "2026-11-29T00:00:00Z",
  line_count: 1,
  source_sha256: "f".repeat(64),
};

jest.mock("expo-local-authentication", () => ({
  hasHardwareAsync: jest.fn(async () => true),
  isEnrolledAsync: jest.fn(async () => true),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));
type Routes = Record<
  | "home"
  | "finance"
  | "community"
  | "grow"
  | "settings"
  | "notifications"
  | "account"
  | "wallet-pin"
  | "security"
  | "workspace-switcher",
  ComponentType
> & {
  "kyc-review"?: ComponentType;
  audit?: ComponentType;
  "invite-member"?: ComponentType;
  approvals?: ComponentType;
};

/** Real routes, session restoration and transport; only native modules/router are replaced. */
export function businessNavigation(
  audience: "client" | "admin",
  routes: Routes,
  replace: jest.Mock,
  setRouteParams?: (params: Record<string, string>) => void,
) {
  const secureStoreItems = new Map<string, string>();
  let secureStoreDeleteFailure = false;
  let goalPaymentIntentOnNextPost: Record<string, unknown> | null = null;
  let goalPaymentIntentOnNextRead: Record<string, unknown> | null = null;
  const secureStoreMock = SecureStore as unknown as {
    getItemAsync: { mockImplementation: (implementation: (key: string) => Promise<string | null>) => void };
    setItemAsync: { mockImplementation: (implementation: (key: string, value: string) => Promise<void>) => void };
    deleteItemAsync: { mockImplementation: (implementation: (key: string) => Promise<void>) => void };
  };
  let seedSubscriptionApproval = false;
  let failSubscriptionPaymentReadAfterRequest = false;
  let seedGroupPenalty = false;
  let seedActivationFee = false;
  let seedActivationRecoveries = false;
  let seedLoanGuaranteeOffers = false;
  let seedBorrowerApplications = false;
  let seedBranchEligibility = false;
  let seedReconciliationCase = false;
  let seedKycPdf = false;
  let seedKraPinReview = false;
  let ownKycRevision = 0;
  let ownKycDocuments: KycView["documents"] = [];
  let sharePurchaseFixture = false;
  let appStateDescriptor: PropertyDescriptor | undefined;
  let appStateSubscription: jest.SpyInstance | undefined;
  beforeEach(() => {
    appStateDescriptor = Object.getOwnPropertyDescriptor(AppState, "currentState");
    Object.defineProperty(AppState, "currentState", { configurable: true, value: "active" });
    appStateSubscription = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation(() => ({ remove: jest.fn() }));
    jest.mocked(randomUUID).mockReset().mockReturnValue("10000000-0000-4000-8000-000000000001");
    secureStoreItems.clear();
    secureStoreDeleteFailure = false;
    goalPaymentIntentOnNextPost = null;
    goalPaymentIntentOnNextRead = null;
    secureStoreMock.getItemAsync.mockImplementation(async (key) => {
      expect(key).toMatch(/^[A-Za-z0-9._-]+$/);
      if (goalPaymentIntentOnNextRead) {
        secureStoreItems.set(key, JSON.stringify(goalPaymentIntentOnNextRead));
        goalPaymentIntentOnNextRead = null;
      }
      return secureStoreItems.get(key) ?? null;
    });
    secureStoreMock.setItemAsync.mockImplementation(async (key, value) => {
      expect(key).toMatch(/^[A-Za-z0-9._-]+$/);
      secureStoreItems.set(key, value);
    });
    secureStoreMock.deleteItemAsync.mockImplementation(async (key) => {
      expect(key).toMatch(/^[A-Za-z0-9._-]+$/);
      if (secureStoreDeleteFailure) throw new Error("Synthetic secure-store deletion failure.");
      secureStoreItems.delete(key);
    });
    seedSubscriptionApproval = false;
    failSubscriptionPaymentReadAfterRequest = false;
    seedGroupPenalty = false;
    seedActivationFee = false;
    seedActivationRecoveries = false;
    seedLoanGuaranteeOffers = false;
    seedBorrowerApplications = false;
    seedBranchEligibility = false;
    seedReconciliationCase = false;
    seedKycPdf = false;
    seedKraPinReview = false;
    ownKycRevision = 0;
    ownKycDocuments = [];
    sharePurchaseFixture = false;
    replace.mockClear();
    jest.mocked(pickProviderStatementFile).mockReset();
    jest.mocked(pickKycDocument).mockReset();
    setRouteParams?.({});
  });
  afterEach(() => {
    appStateSubscription?.mockRestore();
    appStateSubscription = undefined;
    if (appStateDescriptor) Object.defineProperty(AppState, "currentState", appStateDescriptor);
    else Reflect.deleteProperty(AppState, "currentState");
    appStateDescriptor = undefined;
  });
  async function withNoopAppStateSubscription(action: () => Promise<void>) {
    expect(AppState.currentState).toBe("active");
    await action();
  }
  async function mount(
    destination: keyof Routes = "home",
    providerAudience: "client" | "admin" = audience,
    signedOut = false,
    adminRoleOverride = "foundation_admin",
    clientExecutiveOffice: "chairperson" | null = null,
    financePolicyPermission = false,
    financeUnavailable = false,
    clientContributionSeed: ContributionObligationView[] = [],
    growInvitationSeed: ParticipationPage["items"] = [],
    growProgramSeed: ProgramView[] = [],
    growOrganizationInvitationSeed: ParticipationPage["items"] = [],
    contributionManagePermission = false,
    adminCommunityOrganizationsSeed: WorkspaceView["organizations"] | null = null,
    paginateAdminCommunity = false,
    clientFinanceRequestsLoading = false,
    clientGrowRoundOverdue = true,
    includeSecondPendingKycCase = false,
  ) {
    const platformAdmin =
      providerAudience === "admin" && adminRoleOverride === "platform_admin";
    let statementImported = false;
    let groupPenaltyPaid = false;
    let activationPaymentKey: string | null = null;
    let activationPaid = false;
    let guaranteeRecorded = false;
    let guaranteeWithdrawn = false;
    let eligibilityPolicy: Record<string, unknown> | null = null;
    let caseStatus = "open";
    let caseVersion = 0;
    let comparisonReadCount = 0;
    let subscriptionPaymentRequested = false;
    let subscriptionPaymentReviewed = false;
    let adminKycQueueFailure = false;
    let adminKycReadFailureSubjectId: string | null = null;
    let currentKycQueueOrganizationId: string | null = null;
    const ownKycSnapshot = (): KycView => ({
      status: "not_submitted",
      revision: ownKycRevision,
      documents: ownKycDocuments,
      organization_id: null,
      document_set_type: null,
      can_submit: ownKycDocuments.length > 0,
      combined_sides_confirmed: false,
      has_national_id_number: false,
      has_passport_number: false,
      kra_pin_status: "not_provided",
      has_kra_pin_certificate: ownKycDocuments.some(
        (document) => document.document_type === "kra_pin_certificate",
      ),
    });
    const subscriptionPaymentId = "00000000-0000-4000-8000-000000000718";
    const subscriptionObligationId = "00000000-0000-4000-8000-000000000723";
    const business: BusinessSessionResponse = {
      access_token: "B".repeat(43),
      token_type: "Bearer",
      refresh_token: `uvr1_${"R".repeat(43)}`,
      refresh_expires_at: "2099-01-02T00:00:00Z",
      refresh_absolute_expires_at: "2099-02-01T00:00:00Z",
      family_id: "00000000-0000-4000-8000-000000000007",
      session_id: "00000000-0000-4000-8000-000000000001",
      user_id: "00000000-0000-4000-8000-000000000002",
      audience: providerAudience,
      purpose: "business",
      expires_at: "2099-01-01T00:00:00Z",
      role: providerAudience === "client" ? "member" : adminRoleOverride,
      organization_id: platformAdmin ? null : "00000000-0000-4000-8000-000000000003",
      organization_name: platformAdmin ? null : "Owned organization",
      membership_id:
        providerAudience === "client"
          ? "00000000-0000-4000-8000-000000000004"
          : null,
      assignment_id:
        providerAudience === "admin" && !platformAdmin
          ? "00000000-0000-4000-8000-000000000004"
          : null,
      platform_grant_id: platformAdmin
        ? "00000000-0000-4000-8000-000000000005"
        : null,
      capabilities:
        providerAudience === "admin"
          ? [
              "organizations.read",
              "kyc.review",
              "audit.read",
              "invitations.create",
              ...(contributionManagePermission || adminRoleOverride === "branch_admin" || adminRoleOverride === "cbo_admin" || adminRoleOverride === "group_leader"
                ? ["finance.contribution.manage"]
                : []),
              ...(financePolicyPermission ? ["finance.policy.manage"] : []),
              ...(platformAdmin ? ["finance.provider_statement.manage"] : []),
              ...(adminRoleOverride === "foundation_admin" ? ["finance.subscription_policy.manage"] : []),
              ...(adminRoleOverride === "cbo_admin" ? ["finance.contribution.read", "finance.subscription_payment.request"] : []),
              ...(adminRoleOverride === "branch_admin" ? ["finance.subscription_payment.approve"] : []),
              ...(seedBranchEligibility ? ["finance.eligibility.manage"] : []),
              ...(adminRoleOverride === "group_leader" ? ["finance.contribution.read"] : []),
              ...(adminRoleOverride !== "platform_admin" ? ["memberships.manage"] : []),
            ]
          : ["organizations.read"],
      receipt_id: "00000000-0000-4000-8000-000000000006",
    };
    const businessSessionView = {
      session_id: business.session_id,
      user_id: business.user_id,
      audience: business.audience,
      purpose: business.purpose,
      expires_at: business.expires_at,
      role: business.role,
      organization_id: business.organization_id,
      organization_name: business.organization_name,
      membership_id: business.membership_id,
      assignment_id: business.assignment_id,
      platform_grant_id: business.platform_grant_id,
      capabilities: business.capabilities,
    };
    const workspace: WorkspaceView = {
      session: businessSessionView,
      profile: {
        first_name: "Grace",
        middle_name: null,
        last_name: "Kamau",
        phone: "+254700000000",
        revision: 1,
        email: "grace@example.test",
        email_verified: true,
      },
      kyc: {
        status: "skipped",
        revision: 1,
        organization_id: business.organization_id,
        documents: [],
      },
      organizations: platformAdmin ? [] : [
        {
          id: business.organization_id!,
          kind:
            adminRoleOverride === "cbo_admin"
              ? "cbo"
              : adminRoleOverride === "group_leader"
                ? "group"
                : adminRoleOverride === "branch_admin"
                  ? "branch"
                  : "foundation",
          name: "Owned organization",
          parent_id: null,
          state: "active",
          version: 1,
          contact_name: null,
          contact_email: null,
          contact_phone: null,
          contact_public: false,
        },
        {
          id: "00000000-0000-4000-8000-000000000020",
          kind: "group",
          name: "QA Group",
          parent_id: business.organization_id!,
          state: "active",
          version: 1,
          contact_name: null,
          contact_email: null,
          contact_phone: null,
          contact_public: false,
        },
      ],
    };
    let profileOverride = workspace.profile;
    const profilePhotoRevisions: number[] = [];
    let profilePhotoVersion = 0;
    const requests: string[] = [];
    const fixedDepositTerms = {
      policy_version: 1, currency: "KES", principal_minor: "100000", term_days: 90,
      annual_rate_basis_points: 200, interest_minor: "493", maturity_amount_minor: "100493",
      early_withdrawal_allowed: false, maturity_destination: "source_wallet",
      terms_digest: "e".repeat(64),
    };
    const fixedDepositReceipt = {
      ...fixedDepositTerms,
      deposit_id: "00000000-0000-4000-8000-000000000732", state: "funded",
      funded_at: "2026-11-29T12:40:00Z", matures_at: "2027-02-27T12:40:00Z",
      matured_at: null, funding_journal_id: "00000000-0000-4000-8000-000000000733",
      maturity_journal_id: null,
    };
    let fixedDepositPosted = false;
    let fixedDepositMatured = false;
    let fixedDepositRolloverState: "available" | "authorized" | "revoked" | "wallet" | "rolled_over" = "available";
    let fixedDepositRolloverAuthorizeAttempts = 0;
    let fixedDepositRolloverReadFailures = 0;
    let settleRolloverToWalletOnRead = false;
    let failFirstRolloverAuthorization = true;
    let fixedDepositRolloverConflictNextAuthorize = false;
    const fixedDepositRolloverKeys: string[] = [];
    let holdNextClientTotpProof = false;
    let releaseClientTotpProof: (() => void) | null = null;
    const fixedDepositRolloverOfferDigest = "f".repeat(64);
    const fixedDepositRolloverTerms = {
      policy_version: 1, currency: "KES", principal_minor: "100493", term_days: 90,
      annual_rate_basis_points: 200, interest_minor: "495", maturity_amount_minor: "100988",
      early_withdrawal_allowed: false, maturity_destination: "source_wallet",
      terms_digest: "d".repeat(64),
    };
    function fixedDepositRolloverView() {
      const resolved = fixedDepositRolloverState === "revoked" || fixedDepositRolloverState === "wallet"
        || fixedDepositRolloverState === "rolled_over";
      return {
        deposit_id: fixedDepositReceipt.deposit_id,
        state: fixedDepositRolloverState,
        authorization_expires_at: fixedDepositReceipt.matures_at,
        offer_digest: fixedDepositRolloverOfferDigest,
        next_terms: fixedDepositRolloverTerms,
        authorized_at: fixedDepositRolloverState === "available" ? null : "2026-12-01T12:00:00Z",
        resolved_at: resolved ? "2026-12-02T12:00:00Z" : null,
        renewed_deposit_id: fixedDepositRolloverState === "rolled_over" ? "00000000-0000-4000-8000-000000000734" : null,
        reason: null,
      };
    }
    function fixedDepositHistoryView() {
      return {
        ...fixedDepositReceipt,
        state: fixedDepositMatured ? "matured" : "funded",
        matured_at: fixedDepositMatured ? "2027-02-27T12:40:01Z" : null,
        maturity_journal_id: fixedDepositMatured ? "00000000-0000-4000-8000-000000000735" : null,
      };
    }
    const shareBranchId = "00000000-0000-4000-8000-000000000695";
    let sharePurchaseCount = 0;
    const sharePurchaseKeys: string[] = [];
    const savingsKeys: string[] = [];
    type SavingsReceipt = {
      journal_batch_id: string;
      amount_minor: string;
      posted_at: string;
      movement: "funding" | "withdrawal";
    };
    let postedPersonalSavings: SavingsReceipt | null = null;
    let returnedPersonalSavings: SavingsReceipt | null = null;

    const queryStrings: string[] = [];
    const recipientLookupRequests: Array<{
      audience: string | null;
      source_wallet_id: string;
      identifier: string;
    }> = [];
    let clientContributionItems = providerAudience === "client" ? clientContributionSeed : [];
    const adminContributionItems = providerAudience === "admin" ? clientContributionSeed : [];
    let growInvitations = growInvitationSeed;
    let growOrganizationInvitations = growOrganizationInvitationSeed;
    let growOrganizationParticipations: ParticipationPage["items"] = [];
    const growPrograms = growProgramSeed;
    const growProgramProposals: Record<string, unknown>[] = [];
    const growPaymentRequests: Array<{ body: Record<string, unknown>; key: string; cycle_id: string }> = [];
    const growPaymentEvents: string[] = [];
    const acceptedGrowPaymentKeys = new Set<string>();
    let growPaymentResponseStatuses: number[] = [];
    let remoteRevoked = false;
    let logoutFailure = false;
    let financeUnavailableNow = financeUnavailable;
    let unverifiedWithdrawalAt: "quote" | "request" | null = null;
    let denyWalletDebit = false;
    let subscriptionPolicy: CboSubscriptionPolicyView | null = null;
    let subscriptionPolicyDraftFailures = 0;
    const subscriptionPolicyDraftKeys: string[] = [];
    let debitPolicy: DebitLimitPolicyView | null = null;
    const subscriptionDefault: CboSubscriptionPolicyView = {
      policy_id: "00000000-0000-4000-8000-000000000500",
      foundation_organization_id: null,
      previous_policy_id: null,
      version: 1,
      scope: "global",
      state: "published",
      currency: "KES",
      amount_minor: "300000",
      period_months: 4,
      reminder_after_days: null,
      escalation_after_days: null,
      rationale: "Global baseline",
      created_at: "2026-11-01T00:00:00Z",
      published_at: "2026-11-01T00:00:00Z",
      effective_at: "2026-11-01T00:00:00Z",
    };
    let adminGrowReleaseHeldForReview = false;
    let financeTimeoutAfterAcceptance: "deposit" | "branch_transfer" | "client_request" | "contribution_request" | "grow_release" | null = null;
    const depositRequestKeys: string[] = [];
    const acceptedDeposits = new Map<string, Record<string, unknown>>();
    const financeMutationKeys: string[] = [];
    const growReleaseApprovalKeys: string[] = [];
    const acceptedGrowReleaseApprovals = new Map<string, { record_id: string | undefined; state: string }>();
    const acceptedClientFinanceRequests = new Map<string, Record<string, unknown>>();
    let clientTransferPosted = false;
    const acceptedBranchTransfers = new Map<string, Record<string, unknown>>();
    const subjectId = "00000000-0000-4000-8000-000000000010";
    const assetId = "00000000-0000-4000-8000-000000000011";
    const secondSubjectId = "00000000-0000-4000-8000-000000000012";
    let kycStatus = "pending_verification";
    let kycRevision = 2;
    const groupId = "00000000-0000-4000-8000-000000000020";
    const auditEventId = "00000000-0000-4000-8000-000000000040";
    let inbox: NotificationInboxResponse = {
      audience: providerAudience,
      unread_count: 3,
      items: [
        {
          id: "00000000-0000-4000-8000-000000000050",
          notice_kind: "mfa.verified",
          category: "security",
          title: "Authenticator enabled",
          message: "Your authenticator was enabled.",
          severity: "normal",
          created_at: "2026-11-02T00:00:00Z",
          read_at: null,
        },
        {
          id: "00000000-0000-4000-8000-000000000051",
          notice_kind: "wallet_pin.changed",
          category: "security",
          title: "Wallet PIN updated",
          message: "Your Wallet PIN was changed.",
          severity: "normal",
          created_at: "2026-11-01T00:00:00Z",
          read_at: null,
        },
        {
          id: "00000000-0000-4000-8000-000000000052",
          notice_kind: "community.membership.reactivated",
          category: "organization",
          title: "Membership restored",
          message: "Your membership is active again.",
          severity: "normal",
          created_at: "2026-10-30T00:00:00Z",
          read_at: null,
        },
      ],
    };
    const financeNextCursor = "00000000-0000-4000-8000-000000000092";
    const shareTestBalance = sharePurchaseFixture ? "110000" : "20000";
    const financeOverview: FinanceOverviewResponse = {
      wallet: {
        wallet_id: "00000000-0000-4000-8000-000000000090",
        account_number: "A1B2-C3D4-E5F6-G7H8",
        owner_kind: providerAudience === "client" ? "personal" : adminRoleOverride === "branch_admin" ? "branch" : "cbo",
        organization_id: providerAudience === "client" ? null : business.organization_id,
        organization_name: providerAudience === "client" ? null : business.organization_name,
        currency: "KES",
        posted_minor: String(Number(shareTestBalance) + 300),
        held_minor: "300",
        available_minor: shareTestBalance,
        version: 4,
      },
      metrics: { period_days: 30, inflow_minor: "2300", outflow_minor: "1200" },
      items: [
        {
          entry_id: "00000000-0000-4000-8000-000000000091",
          posted_at: "2026-11-02T00:00:00Z",
          direction: "credit",
          amount_minor: "2300",
          operation: "internal_transfer.settled",
        },
      ],
      next_cursor: financeNextCursor,
    };
    const payoutRequestedCycleIds = new Set<string>();
    const createdInvitation = {
      id: "00000000-0000-4000-8000-000000000030",
      audience: "client",
      target_role: "member",
      recipient_email: "member@example.test",
      organization_id: groupId,
      revision: 1,
      state: "pending",
      expires_at: "2026-11-14T00:00:00Z",
      delivery: {
        id: "00000000-0000-4000-8000-000000000031",
        state: "queued",
        attempts: 0,
        valid_until: "2026-11-14T00:00:00Z",
        completed_at: null,
        last_error_code: null,
      },
    };
    let invitations: typeof createdInvitation[] = [];
    let staffRevoked = false;
    let staffRoleChanged: { organization_id: string; role: string } | null = null;
    let membershipState: "active" | "suspended" | "revoked" = "active";
    let membershipVersion = 1;
    let membershipApproved = false;
    const approvalOrganizationIds: string[] = [];
    let executiveOffice: "chairperson" | null = null;
    let createdFinanceRequest: Record<string, unknown> | null = null;
    let adminFinanceRequest: Record<string, unknown> | null = null;
    const adminReconciliation: FinanceReconciliationItem = {
      request: {
        request_id: "00000000-0000-4000-8000-000000000098",
        operation: "withdrawal",
        source_wallet_id: "00000000-0000-4000-8000-000000000099",
        destination_wallet_id: null,
        source_organization_id: business.organization_id,
        amount_minor: "25000",
        platform_fee_minor: "500",
        total_debit_minor: "25500",
        state: "needs_reconciliation",
        required_approvals: 1,
        completed_approvals: 1,
        approval_policy_version: 1,
        justification: "Provider timeout",
        journal_batch_id: null,
        created_at: "2026-11-02T00:00:00Z",
        expires_at: "2026-11-03T00:00:00Z",
        settled_at: null,
      },
      provider_state: "needs_reconciliation",
      provider_code: "provider_ambiguous",
      latest_query_state: null,
      latest_query_at: null,
      query_pending: false,
    };
    const withdrawalQuote = {
      quote_id: "00000000-0000-4000-8000-000000000096",
      operation: "withdrawal",
      currency: "KES",
      source_wallet_id: "00000000-0000-4000-8000-000000000095",
      destination_wallet_id: null,
      recipient_preview: "••••••5612",
      amount_minor: "25000",
      platform_fee_minor: "500",
      provider_charge_minor: "0",
      total_debit_minor: "25500",
      fee_policy_version: 1,
      approval_policy_version: 1,
      required_source_approvals: 1,
      snapshot_digest: "d".repeat(64),
      state: "issued",
      created_at: "2026-11-02T00:00:00Z",
      expires_at: "2026-11-02T00:05:00Z",
    };
    const appointmentId = "00000000-0000-4000-8000-000000000080";
    const services = createMobileServices(providerAudience, {
      baseUrl: "https://api.example",
      storage: createMemorySessionStorage(
        signedOut
          ? null
          : businessPair(
              business,
              { audience: providerAudience, user_id: business.user_id },
              Date.now(),
            ),
      ),
      fetchImpl: async (input, init) => {
        const url = new URL(String(input));
        const path = url.pathname;
        requests.push(path);
        queryStrings.push(url.search);
        if (path === "/api/v1/invitations/resolve") {
          expect(JSON.parse(String(init?.body))).toEqual({ proof: "A".repeat(43), email: "staff@example.test", audience: "admin" });
          return Response.json({ id: "00000000-0000-4000-8000-000000000601", audience: "admin", target_role: "branch_admin", masked_email: "s***@example.test", scope_name: "Second workspace", expires_at: "2026-12-15T00:00:00Z", revision: 1 });
        }
        if (path === "/api/v1/admin/invitations/additional-assignment/accept") {
          expect(requests.at(-2)).toBe("/api/v1/security/admin/totp/prove");
          expect(JSON.parse(String(init?.body))).toEqual({ proof: "A".repeat(43), expected_revision: 1 });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          expect(new Headers(init?.headers).get("Authorization")).toBeTruthy();
          return Response.json({ id: "00000000-0000-4000-8000-000000000601", assignment_id: "00000000-0000-4000-8000-000000000602", organization_id: "00000000-0000-4000-8000-000000000603", role: "branch_admin", state: "accepted", revision: 2 });
        }
        const avatarPath = `/api/v1/${providerAudience}/profile/avatar`;
        if (path === avatarPath && profileOverride) {
          expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"B".repeat(43)}`);
          const revision = profilePhotoVersion;
          if (init?.method === "GET") return Response.json({ version: revision });
          if (init?.method === "PUT") {
            expect(init.body).toBeInstanceOf(ArrayBuffer);
            const body = String.fromCharCode(...new Uint8Array(init.body as ArrayBuffer));
            expect(body).toContain(`name="expected_revision"\r\n\r\n${revision}\r\n`);
            profilePhotoRevisions.push(revision);
            const avatar = { id: "00000000-0000-4000-8000-000000000781", version: revision + 1, media_type: "image/png" as const, byte_length: 8, width: 32, height: 32, updated_at: "2026-12-01T00:00:00Z" };
            profilePhotoVersion = avatar.version;
            profileOverride = { ...profileOverride, avatar };
            return Response.json(avatar);
          }
          expect(init?.method).toBe("DELETE");
          expect(url.searchParams.get("expected_revision")).toBe(String(revision));
          profilePhotoRevisions.push(revision);
          profilePhotoVersion = revision + 1;
          profileOverride = { ...profileOverride, avatar: null };
          return Response.json({ version: revision + 1 });
        }
        if (profileOverride?.avatar && path === `${avatarPath}/${profileOverride.avatar.id}`) {
          expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"B".repeat(43)}`);
          return new Response(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), { headers: { "Content-Type": "image/png" } });
        }
        if (path === `/api/v1/kyc/${providerAudience}`)
          return Response.json(ownKycSnapshot());
        if (
          path.startsWith(`/api/v1/kyc/${providerAudience}/documents/`) &&
          init?.method === "PUT"
        ) {
          expect(url.searchParams.get("expected_revision")).toBe(String(ownKycRevision));
          const documentType = path.split("/").at(-1) as KycView["documents"][number]["document_type"];
          ownKycDocuments = [
            ...ownKycDocuments.filter((document) => document.document_type !== documentType),
            {
              id: "00000000-0000-4000-8000-000000000011",
              document_type: documentType,
              media_type: "image/png",
              byte_length: 8,
              created_at: "2026-12-23T00:00:00Z",
              page_count: null,
            },
          ];
          ownKycRevision += 1;
          return Response.json(ownKycSnapshot());
        }
        if (path === "/api/v1/auth/session") return Response.json(businessSessionView);
        if (path === "/api/v1/auth/logout") {
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({ audience: providerAudience });
          if (logoutFailure)
            return Response.json({ error: { code: "temporarily_unavailable", message: "Sign out is temporarily unavailable." } }, { status: 503 });
          return new Response(null, { status: 204 });
        }
        if (path === "/api/v1/auth/sessions")
          return Response.json({
            items: [
              {
                session_id: business.session_id,
                audience: providerAudience,
                purpose: "business",
                current: true,
                created_at: "2026-11-01T00:00:00Z",
                expires_at: business.expires_at,
                family_id: business.family_id,
                last_refreshed_at: null,
                refresh_expires_at: business.refresh_expires_at,
                refresh_absolute_expires_at:
                  business.refresh_absolute_expires_at,
                device_id: "current-device",
                device_label: "This phone",
                device_platform: "android",
                revoked_at: null,
                status: "active",
              },
              {
                session_id: "00000000-0000-4000-8000-000000000008",
                audience: providerAudience,
                purpose: "business",
                current: false,
                created_at: "2026-10-31T00:00:00Z",
                expires_at: business.expires_at,
                family_id: "00000000-0000-4000-8000-000000000009",
                last_refreshed_at: null,
                refresh_expires_at: business.refresh_expires_at,
                refresh_absolute_expires_at:
                  business.refresh_absolute_expires_at,
                device_id: "remote-device",
                device_label: "Tablet",
                device_platform: "android",
                revoked_at: remoteRevoked ? "2026-11-02T00:00:00Z" : null,
                status: remoteRevoked ? "revoked" : "active",
              },
            ],
            next_cursor: null,
          });
        if (
          path.endsWith(
            "/auth/sessions/00000000-0000-4000-8000-000000000008/revoke",
          )
        ) {
          expect(init?.method).toBe("POST");
          expect(init?.body).toBe(
            JSON.stringify({ audience: providerAudience }),
          );
          remoteRevoked = true;
          return new Response(null, { status: 204 });
        }
        const requestedKycSubjectId = path.match(
          /^\/api\/v1\/admin\/kyc\/([0-9a-f-]{36})$/i,
        )?.[1];
        if (requestedKycSubjectId === adminKycReadFailureSubjectId)
          return Response.json(
            { error: { code: "temporarily_unavailable", message: "Synthetic KYC case unavailable." } },
            { status: 503 },
          );
        if (requestedKycSubjectId && [subjectId, secondSubjectId].includes(requestedKycSubjectId))
          return Response.json({
            status: kycStatus,
            revision: kycRevision,
            organization_id: currentKycQueueOrganizationId ?? business.organization_id,
            ...(seedKraPinReview ? {
              kra_pin: "A123456789B", kra_pin_status: "pending_verification", has_kra_pin_certificate: true,
            } : {}),
            documents: [
              {
                id: assetId,
                document_type: "passport",
                media_type: seedKycPdf ? "application/pdf" : "image/png",
                page_count: seedKycPdf ? 2 : null,
                byte_length: 4,
                created_at: "2026-11-01T00:00:00Z",
              },
            ],
          });
        if (path === "/api/v1/admin/kyc/pending") {
          const requestedOrganizationId = url.searchParams.get("organization_id");
          expect(requestedOrganizationId).toBeTruthy();
          expect(
            requestedOrganizationId === business.organization_id ||
              adminCommunityOrganizationsSeed?.some(
                (organization) => organization.id === requestedOrganizationId,
              ),
          ).toBe(true);
          expect(url.searchParams.get("limit")).toBe("50");
          currentKycQueueOrganizationId = requestedOrganizationId;
          if (adminKycQueueFailure)
            return Response.json(
              { error: { code: "temporarily_unavailable", message: "Synthetic queue unavailable." } },
              { status: 503 },
            );
          const cases = [
            {
              subject_id: subjectId,
              organization_id: requestedOrganizationId,
              status: "pending_verification",
              revision: 2,
              document_count: 1,
              updated_at: "2026-11-01T00:00:00Z",
            },
            ...(includeSecondPendingKycCase
              ? [{
                  subject_id: secondSubjectId,
                  organization_id: requestedOrganizationId,
                  status: "pending_verification",
                  revision: 2,
                  document_count: 1,
                  updated_at: "2026-11-01T00:00:00Z",
                }]
              : []),
          ];
          return Response.json({
            cases,
          });
        }
        if (path === "/api/v1/admin/audit") {
          expect(url.searchParams.get("organization_id")).toBe(
            business.organization_id,
          );
          expect(url.searchParams.get("limit")).toBe("50");
          return Response.json({
            organization_id: business.organization_id,
            events: [
              {
                id: auditEventId,
                actor_type: "user",
                actor_id: business.user_id,
                action: "kyc.reviewed",
                resource_type: "kyc_case",
                resource_id: subjectId,
                scope_id: business.organization_id,
                request_id: "00000000-0000-4000-8000-000000000041",
                outcome: "success",
                details: { state: "verified", version: 3 },
                occurred_at: "2026-11-02T00:00:00Z",
              },
            ],
          });
        }
        if (path === `/api/v1/${providerAudience}/notifications` && init?.method === "GET")
          return Response.json(inbox);
        if (path === `/api/v1/${providerAudience}/identity-links/pending`)
          return Response.json({ items: [] });
        if (path === `/api/v1/${providerAudience}/identity-links/linked`)
          return Response.json({ items: [] });
        if (path.endsWith("/notifications/read-all")) {
          const updatedCount = inbox.items.filter((item) => item.read_at === null).length;
          inbox = {
            ...inbox,
            unread_count: 0,
            items: inbox.items.map((item) => ({
              ...item,
              read_at: item.read_at ?? "2026-11-03T00:00:00Z",
            })),
          };
          return Response.json({ updated_count: updatedCount });
        }
        if (path.includes("/notifications/") && path.endsWith("/read")) {
          const notificationId = path.split("/").at(-2);
          const readAt = "2026-11-03T00:00:00Z";
          inbox = {
            ...inbox,
            unread_count: inbox.items.filter((item) =>
              item.id === notificationId ? false : item.read_at === null,
            ).length,
            items: inbox.items.map((item) =>
              item.id === notificationId ? { ...item, read_at: readAt } : item,
            ),
          };
          return Response.json({ id: notificationId, read_at: readAt });
        }
        if (path.includes("/notifications/") && path.endsWith("/archive")) {
          const notificationId = path.split("/").at(-2);
          inbox = {
            ...inbox,
            items: inbox.items.filter((item) => item.id !== notificationId),
          };
          return Response.json({
            id: notificationId,
            archived_at: "2026-11-03T00:00:00Z",
          });
        }
        if (path === `/api/v1/admin/kyc/${subjectId}/kra-pin-review`) {
          expect(seedKraPinReview).toBe(true);
          expect(JSON.parse(String(init?.body))).toEqual({ decision: "verified", expected_revision: 2, reason_code: "kra_pin_checker_active", manual_check_completed: true });
          return Response.json({ status: kycStatus, revision: 3, organization_id: business.organization_id, documents: [], kra_pin_status: "verified", has_kra_pin_certificate: true });
        }
        if (path === `/api/v1/admin/kyc/${subjectId}/review`) {
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({
            decision: "verified",
            expected_revision: 2,
            reason_code: "documents_match",
          });
          kycStatus = "verified";
          kycRevision = 3;
          return Response.json({
            status: kycStatus,
            revision: kycRevision,
            organization_id: business.organization_id,
            documents: [
              {
                id: assetId,
                document_type: "passport",
                media_type: "image/png",
                byte_length: 4,
                created_at: "2026-11-01T00:00:00Z",
              },
            ],
          });
        }
        if (path === `/api/v1/kyc/admin/documents/${assetId}` && seedKycPdf)
          return new Response("%PDF-1.7", { headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" } });
        if (path === `/api/v1/kyc/admin/documents/${assetId}`)
          return new Response(new Uint8Array([137, 80, 78, 71]), {
            headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
          });
        if (path === "/api/v1/admin/invitations" && init?.method === "GET") {
          expect(new URL(String(input)).searchParams.get("organization_id")).toBe(
            groupId,
          );
          return Response.json({ invitations });
        }
        if (path === "/api/v1/admin/invitations" && init?.method === "POST") {
          expect(new Headers(init.headers).get("Idempotency-Key")).toBe(
            "10000000-0000-4000-8000-000000000001",
          );
          expect(JSON.parse(String(init.body))).toEqual({
            recipient_email: "member@example.test",
            target_role: "member",
            organization_id: groupId,
            expires_in_hours: 72,
          });
          invitations = [createdInvitation];
          return Response.json(createdInvitation, { status: 201 });
        }
        if (
          path === `/api/v1/admin/invitations/${createdInvitation.id}/resend` &&
          init?.method === "POST"
        ) {
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(
            /^[0-9a-f-]{36}$/i,
          );
          invitations = invitations.map((invitation) => ({
            ...invitation,
            revision: invitation.revision + 1,
          }));
          return Response.json(invitations[0]);
        }
        if (
          path === `/api/v1/admin/invitations/${createdInvitation.id}/revoke` &&
          init?.method === "POST"
        ) {
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(
            /^[0-9a-f-]{36}$/i,
          );
          invitations = invitations.map((invitation) => ({
            ...invitation,
            state: "revoked",
          }));
          return Response.json(invitations[0]);
        }
        if (path === "/api/v1/admin/organizations" && init?.method === "POST") {
          const body = JSON.parse(String(init.body));
          if (body.kind === "foundation") {
            expect(body).toMatchObject({ kind: "foundation", parent_id: null });
            expect(["Central Foundation", "Second Foundation"]).toContain(body.name);
            expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
            return Response.json({
              id: "00000000-0000-4000-8000-000000000062",
              kind: "foundation",
              name: body.name,
              parent_id: null,
              state: "active",
              version: 1,
              contact_name: null,
              contact_email: null,
              contact_phone: null,
              contact_public: false,
            }, { status: 201 });
          }
          expect(body).toEqual({
            kind: "branch",
            name: "North Branch",
            parent_id: business.organization_id,
          });
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          return Response.json({
            id: "00000000-0000-4000-8000-000000000060",
            kind: "branch",
            name: "North Branch",
            parent_id: business.organization_id,
            state: "active",
            version: 1,
            contact_name: null,
            contact_email: null,
            contact_phone: null,
            contact_public: false,
          }, { status: 201 });
        }
        if (
          path === `/api/v1/admin/organizations/${business.organization_id}` &&
          adminRoleOverride === "group_leader" &&
          init?.method === "PATCH"
        ) {
          expect(JSON.parse(String(init.body))).toEqual({
            expected_version: 1,
            name: "Updated Leader Group",
            contact_name: null,
            contact_email: null,
            contact_phone: null,
            contact_public: false,
          });
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          return Response.json({
            id: business.organization_id,
            kind: "group",
            name: "Updated Leader Group",
            parent_id: groupId,
            state: "active",
            version: 2,
            contact_name: null,
            contact_email: null,
            contact_phone: null,
            contact_public: false,
          });
        }
        if (
          path === `/api/v1/admin/organizations/${groupId}` &&
          init?.method === "PATCH"
        ) {
          expect(JSON.parse(String(init.body))).toEqual({
            expected_version: 1,
            name: "Updated QA Group",
            contact_name: null,
            contact_email: null,
            contact_phone: null,
          contact_public: true,
          });
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          return Response.json({
            id: groupId,
            kind: "group",
            name: "Updated QA Group",
            parent_id: business.organization_id,
            state: "active",
            version: 2,
            contact_name: null,
            contact_email: null,
            contact_phone: null,
            contact_public: true,
          });
        }
        if (
          path === "/api/v1/admin/organizations/00000000-0000-4000-8000-000000000201" &&
          init?.method === "PATCH"
        ) {
          expect(JSON.parse(String(init.body))).toEqual({
            expected_version: 1,
            name: "Updated Central Foundation",
            contact_name: null,
            contact_email: null,
            contact_phone: null,
            contact_public: false,
          });
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          return Response.json({
            id: "00000000-0000-4000-8000-000000000201",
            kind: "foundation",
            name: "Updated Central Foundation",
            parent_id: null,
            state: "active",
            version: 2,
            contact_name: null,
            contact_email: null,
            contact_phone: null,
            contact_public: false,
          });
        }
        if (path === `/api/v1/${providerAudience}/profile` && init?.method === "PUT") {
          const body = JSON.parse(String(init.body)) as {
            first_name: string;
            middle_name: string | null;
            last_name: string;
            phone: string;
            expected_revision: number;
          };
          if (!profileOverride || body.expected_revision !== profileOverride.revision)
            return Response.json({ error: { code: "profile_revision_conflict" } }, { status: 409 });
          profileOverride = {
            ...profileOverride,
            first_name: body.first_name,
            middle_name: body.middle_name,
            last_name: body.last_name,
            phone: body.phone,
            revision: profileOverride.revision + 1,
          };
          return Response.json(profileOverride);
        }
        if (
          path === "/api/v1/client/home" ||
          path === "/api/v1/admin/workspace"
        )
          return Response.json({ ...workspace, profile: profileOverride });
        if (path === `/api/v1/${providerAudience}/finance` && financeUnavailableNow)
          return Response.json({ detail: "temporarily unavailable" }, { status: 503 });
        if (path === `/api/v1/${providerAudience}/finance`) {
          const selectedOrganization = url.searchParams.get("organization_id");
          if (adminRoleOverride === "branch_admin" && selectedOrganization && selectedOrganization !== business.organization_id) {
            return Response.json({ ...financeOverview, wallet: {
              ...financeOverview.wallet,
              wallet_id: "00000000-0000-4000-8000-000000000145",
              owner_kind: "group",
              organization_id: selectedOrganization,
              organization_name: "Descendant Group",
            } });
          }
          if (url.searchParams.get("cursor") === financeNextCursor)
            return Response.json({
              ...financeOverview,
              items: [
                financeOverview.items[0]!,
                {
                  entry_id: "00000000-0000-4000-8000-000000000093",
                  posted_at: "2026-11-03T00:00:00Z",
                  direction: "debit",
                  amount_minor: "500",
                  operation: "mpesa deposit settled",
                },
              ],
              next_cursor: null,
            });
          return Response.json(financeOverview);
        }
        if (path === "/api/v1/client/grow/contribution-programs") {
          if (init?.method === "POST") {
            expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
            const body = JSON.parse(String(init.body)) as Record<string, unknown>;
            growProgramProposals.push(body);
            expect(body).toMatchObject({
              scope_organization_id: business.organization_id,
              due_at: "2026-12-31T20:59:59.000Z",
            });
            if (body.program_type === "merry_go_round") expect(body).toMatchObject({ target_minor: "5000", title: "Monthly group rotation", description: "Take turns supporting each member", funding_mode: "rotation", recurrence: "monthly" });
            else if (body.program_type === "organization_goal") expect(body).toMatchObject({ target_minor: "25000", title: "Community roof", description: "Repair the shared roof", recurrence: null });
            else expect(body).toMatchObject({ target_minor: "10000", title: "School fees", description: "Term fees", program_type: "personal_goal", recurrence: "monthly" });
            if (body.program_type !== "merry_go_round")
              expect(["fixed_total", "matched_per_participant"]).toContain(body.funding_mode);
            return Response.json({
              program_id: "00000000-0000-4000-8000-000000000180",
              scope_organization_id: business.organization_id,
              program_type: "personal_goal",
              funding_mode: "fixed_total",
              title: "School fees",
              target_minor: "10000",
              collected_minor: "0",
              due_at: "2026-12-31T20:59:59.000Z",
              state: "proposed",
              version: 1,
              cycle_id: null,
              participation_id: null,
            }, { status: 201 });
          }
          return Response.json({ items: growPrograms });
        }
        if (/^\/api\/v1\/client\/grow\/merry-go-rounds\/[0-9a-f-]+$/.test(path)) {
          const programId = path.split("/").at(-1);
          const program = growPrograms.find((item) => item.program_id === programId);
          return Response.json({ program_id: programId, title: "Group rotation", recurrence: "monthly", program_state: "active", program_version: 3, participation_state: "approved", cycle_number: 1, cycle_state: "active", round_number: 1, round_state: "collecting", recipient_membership_id: "00000000-0000-4000-8000-000000000070", assigned_minor: "5000", paid_minor: "1000", remaining_minor: "4000", target_minor: "10000", collected_minor: "6000", due_at: program?.due_at ?? "2026-11-20T00:00:00Z", is_overdue: clientGrowRoundOverdue });
        }
        if (/^\/api\/v1\/client\/grow\/merry-go-rounds\/[0-9a-f-]+\/cycles$/.test(path)) {
          const pageNumber = new URL(String(input)).searchParams.has("before_cycle_number") ? 1 : 2;
          return Response.json({
            program_id: path.split("/").at(-2),
            items: [{
              cycle: {
                cycle_id: `00000000-0000-4000-8000-00000000029${pageNumber}`,
                cycle_number: pageNumber,
                cycle_state: "completed",
                round_number: pageNumber,
                round_state: "completed",
                recipient_membership_id: pageNumber === 2 ? "00000000-0000-4000-8000-000000000071" : "00000000-0000-4000-8000-000000000070",
                target_minor: "10000",
                collected_minor: "10000",
                due_at: "2026-11-20T00:00:00Z",
                ended_at: "2026-11-21T00:00:00Z",
                payout_state: "posted",
                payout_amount_minor: "10000",
                payout_posted_at: "2026-11-21T00:00:00Z",
              },
              participant: {
                membership_id: "00000000-0000-4000-8000-000000000004",
                position: 1,
                cycle_participation_state: "enrolled",
                assigned_minor: "5000",
                paid_minor: "5000",
                refunded_minor: "0",
                remaining_minor: "0",
                is_recipient: pageNumber === 1,
                is_overdue: false,
              },
            }],
            has_more: pageNumber === 2,
            next_before_cycle_number: pageNumber === 2 ? 2 : null,
          });
        }
        if (/^\/api\/v1\/client\/grow\/contribution-programs\/[0-9a-f-]+\/cycles$/.test(path)) {
          const pageNumber = new URL(String(input)).searchParams.has("before_cycle_number") ? 1 : 2;
          return Response.json({
            program_id: path.split("/").at(-2),
            items: [{
              cycle: {
                cycle_id: `00000000-0000-4000-8000-00000000029${pageNumber}`,
                cycle_number: pageNumber,
                cycle_state: pageNumber === 2 ? "expired" : "completed",
                target_minor: "5000",
                collected_minor: pageNumber === 2 ? "3000" : "5000",
                due_at: "2026-11-20T00:00:00Z",
                ended_at: pageNumber === 2 ? null : "2026-11-21T00:00:00Z",
              },
              participant: {
                membership_id: business.membership_id,
                cycle_participation_state: "enrolled",
                assigned_minor: "5000",
                paid_minor: pageNumber === 2 ? "3000" : "5000",
                refunded_minor: pageNumber === 2 ? "1000" : "0",
                remaining_minor: pageNumber === 2 ? "3000" : "0",
                is_overdue: pageNumber === 2,
              },
            }],
            has_more: pageNumber === 2,
            next_before_cycle_number: pageNumber === 2 ? 2 : null,
          });
        }
        if (/^\/api\/v1\/client\/grow\/contribution-programs\/[0-9a-f-]+\/payments$/.test(path)) {
          const pageNumber = url.searchParams.has("before_payment_id") ? 1 : 2;
          return Response.json({
            program_id: path.split("/").at(-2),
            items: [{
              payment_id: `00000000-0000-4000-8000-00000000030${pageNumber}`,
              cycle_number: pageNumber,
              amount_minor: pageNumber === 2 ? "3000" : "5000",
              refunded_minor: pageNumber === 2 ? "1000" : "0",
              net_paid_minor: pageNumber === 2 ? "2000" : "5000",
              created_at: pageNumber === 2 ? "2026-11-20T12:30:00Z" : "2026-11-19T12:30:00Z",
            }],
            has_more: pageNumber === 2,
            next_before_payment_id: pageNumber === 2 ? "00000000-0000-4000-8000-000000000302" : null,
          });
        }
        if (/^\/api\/v1\/client\/grow\/contribution-cycles\/[0-9a-f-]+\/opt-out$/.test(path) && init?.method === "POST")
          return Response.json({ program_id: growPrograms[0]?.program_id, cycle_id: growPrograms[0]?.cycle_id, state: "enrolled" });
        if (/^\/api\/v1\/client\/grow\/contribution-cycles\/[0-9a-f-]+\/payments$/.test(path) && init?.method === "POST") {
          const key = new Headers(init.headers).get("Idempotency-Key") ?? "";
          const body = JSON.parse(String(init.body)) as Record<string, unknown>;
          const cycleId = path.split("/").at(-2)!;
          expect(key).toMatch(/^[0-9a-f-]{36}$/i);
          growPaymentRequests.push({ body, key, cycle_id: cycleId });
          growPaymentEvents.push("payment");
          const status = growPaymentResponseStatuses.shift();
          if (status === 401) {
            return Response.json(
              { error: { code: "wallet_pin_invalid", message: "The Wallet PIN was rejected." } },
              { status },
            );
          }
          if (status === 503) {
            acceptedGrowPaymentKeys.add(key);
            return Response.json(
              { error: { code: "temporarily_unavailable", message: "The payment result is unknown." } },
              { status },
            );
          }
          acceptedGrowPaymentKeys.add(key);
          if (goalPaymentIntentOnNextPost) {
            const storageKey = [...secureStoreItems.keys()].find((candidate) => candidate.includes("goal-payment.v1"));
            if (storageKey) secureStoreItems.set(storageKey, JSON.stringify(goalPaymentIntentOnNextPost));
            goalPaymentIntentOnNextPost = null;
          }
          return Response.json({ cycle_id: cycleId, state: "posted", collected_minor: "1000", target_minor: "10000" });
        }
        if (/^\/api\/v1\/client\/grow\/contribution-cycles\/[0-9a-f-]+\/closeout$/.test(path) && init?.method === "POST") {
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          const body = JSON.parse(String(init.body)) as { request_type: "completion" | "end"; expected_cycle_version: number; reason: string };
          const cycleId = path.split("/").at(-2);
          const index = growPrograms.findIndex((program) => program.cycle_id === cycleId);
          const program = growPrograms[index];
          if (!program || !cycleId) return Response.json({ error: { code: "not_found" } }, { status: 404 });
          const closeoutId = "00000000-0000-4000-8000-000000000401";
          expect(body.expected_cycle_version).toBe(program.cycle_version);
          growPrograms[index] = {
            ...program,
            cycle_version: body.expected_cycle_version + 1,
            cycle_state: body.request_type === "completion" ? "completion_requested" : "end_requested",
            closeout_request_id: closeoutId,
            closeout_request_type: body.request_type,
            closeout_state: "pending",
            closeout_reason: body.reason,
            can_request_completion: false,
            can_request_end: false,
          };
          return Response.json({
            closeout_id: closeoutId,
            cycle_id: cycleId,
            request_type: body.request_type,
            state: "pending",
            cycle_state: growPrograms[index]?.cycle_state,
            cycle_version: body.expected_cycle_version + 1,
            reason: body.reason,
          }, { status: 201 });
        }
        if (path === "/api/v1/client/grow/contribution-invitations")
          return Response.json({ items: growInvitations });
        if (path === "/api/v1/admin/grow/contribution-organization-invitations" && init?.method !== "POST")
          return Response.json({ items: growOrganizationInvitations });
        if (path === "/api/v1/admin/grow/contribution-organization-invitations/00000000-0000-4000-8000-000000000252/respond" && init?.method === "POST") {
          const body = JSON.parse(String(init.body)) as { decision: "accept" | "decline" };
          const invitation = growOrganizationInvitations[0];
          if (!invitation) return Response.json({ error: { code: "not_found" } }, { status: 404 });
          growOrganizationInvitations = [];
          return Response.json({ ...invitation, state: body.decision === "accept" ? "accepted" : "declined" });
        }
        if (/^\/api\/v1\/client\/grow\/contribution-programs\/[0-9a-f-]+\/participation\/respond$/.test(path) && init?.method === "POST") {
          const body = JSON.parse(String(init.body)) as { decision: "accept" | "decline" };
          const invitation = growInvitations[0];
          if (!invitation) return Response.json({ error: { code: "not_found" } }, { status: 404 });
          growInvitations = [];
          return Response.json({ ...invitation, state: body.decision === "accept" ? "accepted" : "declined" });
        }
        if (path === "/api/v1/admin/grow/contribution-releases")
          return Response.json({
            organization_id: business.organization_id,
            approval_side: adminRoleOverride === "branch_admin" ? "branch_custodian" : "owner_admin",
            items: adminRoleOverride === "branch_admin"
              ? [{
                  release_id: "00000000-0000-4000-8000-000000000183",
                  release_type: "payout",
                  program_id: "00000000-0000-4000-8000-000000000181",
                  program_type: "organization_goal",
                  cycle_id: "00000000-0000-4000-8000-000000000182",
                  title: "Community roof",
                  amount_minor: "100000",
                  currency: "KES",
                  state: "pending_approval",
                  branch_approved: false,
                  owner_approved: false,
                  created_at: "2026-11-15T20:00:00Z",
                }, {
                  release_id: "00000000-0000-4000-8000-000000000384",
                  release_type: "payout",
                  program_id: "00000000-0000-4000-8000-000000000385",
                  program_type: "merry_go_round",
                  cycle_id: "00000000-0000-4000-8000-000000000386",
                  title: "Monthly group rotation",
                  amount_minor: "10000",
                  currency: "KES",
                  state: "pending_approval",
                  branch_approved: false,
                  owner_approved: true,
                  created_at: "2026-11-16T20:00:00Z",
                }]
              : adminRoleOverride === "group_leader"
                ? [{
                    release_id: "00000000-0000-4000-8000-000000000383",
                    release_type: "payout",
                    program_id: "00000000-0000-4000-8000-000000000381",
                    program_type: "merry_go_round",
                    cycle_id: "00000000-0000-4000-8000-000000000382",
                    title: "Group rotation",
                    amount_minor: "10000",
                    currency: "KES",
                    state: adminGrowReleaseHeldForReview ? "held_for_review" : "pending_approval",
                    branch_approved: true,
                    owner_approved: false,
                    created_at: "2026-11-21T20:00:00Z",
                  }]
                : [],
          });
        if (
          /^\/api\/v1\/admin\/grow\/contribution-payouts\/[0-9a-f-]+\/approve\/(branch_custodian|owner_admin)$/.test(path) &&
          init?.method === "POST"
        ) {
          const idempotencyKey = new Headers(init.headers).get("Idempotency-Key") ?? "";
          growReleaseApprovalKeys.push(idempotencyKey);
          const result = { record_id: path.split("/").at(-3), state: "posted" };
          acceptedGrowReleaseApprovals.set(idempotencyKey, result);
          if (financeTimeoutAfterAcceptance === "grow_release") {
            financeTimeoutAfterAcceptance = null;
            return Response.json(
              { error: { code: "temporarily_unavailable", message: "The release approval result is unknown." } },
              { status: 503 },
            );
          }
          return Response.json(acceptedGrowReleaseApprovals.get(idempotencyKey) ?? result);
        }
        if (path === "/api/v1/admin/grow/branch-escrow-cycles") {
          expect(url.searchParams.get("organization_id")).toBe(business.organization_id);
          expect(url.searchParams.get("limit")).toBe("20");
          return Response.json({
            organization_id: business.organization_id,
            items: adminRoleOverride === "branch_admin" ? [{
              cycle_id: "00000000-0000-4000-8000-000000000184",
              program_id: "00000000-0000-4000-8000-000000000185",
              program_type: "organization_goal",
              title: "School fees cycle",
              scope_organization_id: "00000000-0000-4000-8000-000000000186",
              scope_organization_name: "Central CBO",
              cycle_number: 2,
              cycle_state: "active",
              target_minor: "100000",
              collected_minor: "25000",
            }] : [],
            has_more: false,
            next_before_cycle_id: null,
          });
        }
        if (/^\/api\/v1\/admin\/grow\/contribution-cycles\/[0-9a-f-]+\/reconcile$/.test(path) && init?.method === "POST") {
          expect(url.searchParams.get("organization_id")).toBe(business.organization_id);
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          return Response.json({
            cycle_id: path.split("/").at(-2),
            program_id: "00000000-0000-4000-8000-000000000185",
            title: "School fees cycle",
            currency: "KES",
            cycle_state: "active",
            collected_minor: "25000",
            ledger_balance_minor: "25000",
            status: "balanced",
            checked_at: "2026-11-21T20:00:00Z",
          });
        }
        if (/^\/api\/v1\/admin\/grow\/contribution-programs\/[0-9a-f-]+\/participants$/.test(path)) {
          if (path.includes("00000000-0000-4000-8000-000000000281")) return Response.json({ items: [
            { program_id: "00000000-0000-4000-8000-000000000281", participation_id: "00000000-0000-4000-8000-000000000282", membership_id: "00000000-0000-4000-8000-000000000070", title: "Group rotation", state: "requested", program_version: 1, participation_version: 1 },
            { program_id: "00000000-0000-4000-8000-000000000281", participation_id: "00000000-0000-4000-8000-000000000283", membership_id: "00000000-0000-4000-8000-000000000071", title: "Group rotation", state: "accepted", program_version: 1, participation_version: 1 },
          ] });
          if (path.includes("00000000-0000-4000-8000-000000000406")) return Response.json({ items: [
            { program_id: "00000000-0000-4000-8000-000000000406", participation_id: "00000000-0000-4000-8000-000000000407", membership_id: "00000000-0000-4000-8000-000000000070", title: "Matched roof goal", state: "accepted", program_version: 2, participation_version: 1 },
          ] });
          return Response.json({ items: growOrganizationParticipations });
        }
        if (/^\/api\/v1\/admin\/grow\/contribution-programs\/[0-9a-f-]+\/organizations\/[0-9a-f-]+\/invite$/.test(path) && init?.method === "POST") {
          const [, , , , , , programId, , groupId] = path.split("/");
          const participation = { program_id: programId!, participation_id: "00000000-0000-4000-8000-000000000253", target_organization_id: groupId!, title: "Community roof", state: "invited", program_version: 1, participation_version: 1 };
          growOrganizationParticipations = [...growOrganizationParticipations, participation];
          return Response.json(participation, { status: 201 });
        }
        if (/^\/api\/v1\/admin\/grow\/merry-go-rounds\/[0-9a-f-]+$/.test(path))
          return Response.json({ program_id: path.split("/").at(-1), title: "Group rotation", recurrence: "monthly", program_state: "active", program_version: 2, cycle_number: 1, cycle_state: "active", round_number: 1, round_state: "collecting", target_minor: "10000", collected_minor: "6000", due_at: "2026-11-20T00:00:00Z", participants: [{ membership_id: "00000000-0000-4000-8000-000000000070", position: 1, participation_state: "active", assigned_minor: "5000", paid_minor: "1000", remaining_minor: "4000", is_overdue: true }] });
        if (/^\/api\/v1\/admin\/grow\/merry-go-rounds\/[0-9a-f-]+\/cycles$/.test(path)) {
          const pageNumber = new URL(String(input)).searchParams.has("before_cycle_number") ? 1 : 2;
          return Response.json({
            program_id: path.split("/").at(-2),
            items: [{
              cycle: {
                cycle_id: `00000000-0000-4000-8000-00000000029${pageNumber}`,
                cycle_number: pageNumber,
                cycle_state: "completed",
                round_number: pageNumber,
                round_state: "completed",
                recipient_membership_id: pageNumber === 2 ? "00000000-0000-4000-8000-000000000071" : "00000000-0000-4000-8000-000000000070",
                target_minor: "10000",
                collected_minor: "10000",
                due_at: "2026-11-20T00:00:00Z",
                ended_at: "2026-11-21T00:00:00Z",
                payout_state: "posted",
                payout_amount_minor: "10000",
                payout_posted_at: "2026-11-21T00:00:00Z",
              },
              participants: [
                { membership_id: "00000000-0000-4000-8000-000000000070", position: 1, cycle_participation_state: "enrolled", assigned_minor: "5000", paid_minor: "5000", refunded_minor: "0", remaining_minor: "0", is_recipient: pageNumber === 1, is_overdue: false },
                { membership_id: "00000000-0000-4000-8000-000000000071", position: 2, cycle_participation_state: "enrolled", assigned_minor: "5000", paid_minor: "5000", refunded_minor: "0", remaining_minor: "0", is_recipient: pageNumber === 2, is_overdue: false },
              ],
            }],
            has_more: pageNumber === 2,
            next_before_cycle_number: pageNumber === 2 ? 2 : null,
          });
        }
        if (/^\/api\/v1\/admin\/grow\/contribution-programs\/[0-9a-f-]+\/cycles\/2\/participants$/.test(path))
          return Response.json({
            program_id: path.split("/")[6],
            cycle_number: 2,
            items: [{
              membership_id: "00000000-0000-4000-8000-000000000071",
              cycle_participation_state: "enrolled",
              assigned_minor: "5000",
              paid_minor: "0",
              refunded_minor: "0",
              remaining_minor: "5000",
              is_overdue: true,
            }],
            has_more: false,
            next_before_participation_id: null,
          });
        if (/^\/api\/v1\/admin\/grow\/contribution-programs\/[0-9a-f-]+\/cycles$/.test(path)) {
          const pageNumber = new URL(String(input)).searchParams.has("before_cycle_number") ? 1 : 2;
          return Response.json({
            program_id: path.split("/").at(-2),
            items: [{
              cycle: {
                cycle_id: `00000000-0000-4000-8000-00000000029${pageNumber}`,
                cycle_number: pageNumber,
                cycle_state: pageNumber === 2 ? "expired" : "completed",
                target_minor: "5000",
                collected_minor: pageNumber === 2 ? "3000" : "5000",
                due_at: "2026-11-20T00:00:00Z",
                ended_at: pageNumber === 2 ? null : "2026-11-21T00:00:00Z",
              },
              participants: [{
                membership_id: "00000000-0000-4000-8000-000000000070",
                cycle_participation_state: "enrolled",
                assigned_minor: "5000",
                paid_minor: pageNumber === 2 ? "3000" : "5000",
                refunded_minor: pageNumber === 2 ? "1000" : "0",
                remaining_minor: pageNumber === 2 ? "3000" : "0",
                is_overdue: pageNumber === 2,
              }],
              participants_has_more: pageNumber === 2,
              next_before_participation_id: pageNumber === 2
                ? "00000000-0000-4000-8000-000000000021"
                : null,
            }],
            has_more: pageNumber === 2,
            next_before_cycle_number: pageNumber === 2 ? 2 : null,
          });
        }
        if (/^\/api\/v1\/admin\/grow\/contribution-programs\/[0-9a-f-]+\/payments$/.test(path)) {
          const pageNumber = url.searchParams.has("before_payment_id") ? 1 : 2;
          return Response.json({
            program_id: path.split("/").at(-2),
            items: [{
              payment_id: `00000000-0000-4000-8000-00000000030${pageNumber}`,
              cycle_number: pageNumber,
              membership_id: "00000000-0000-4000-8000-000000000070",
              amount_minor: pageNumber === 2 ? "3000" : "5000",
              refunded_minor: pageNumber === 2 ? "1000" : "0",
              net_paid_minor: pageNumber === 2 ? "2000" : "5000",
              created_at: pageNumber === 2 ? "2026-11-20T12:30:00Z" : "2026-11-19T12:30:00Z",
            }],
            has_more: pageNumber === 2,
            next_before_payment_id: pageNumber === 2 ? "00000000-0000-4000-8000-000000000302" : null,
          });
        }
        if (/^\/api\/v1\/admin\/grow\/contribution-programs\/[0-9a-f-]+\/decline$/.test(path) && init?.method === "POST") {
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          const body = JSON.parse(String(init.body)) as { expected_version: number; reason: string };
          const programId = path.split("/").at(-2);
          const index = growPrograms.findIndex((program) => program.program_id === programId);
          if (index < 0) return Response.json({ error: { code: "not_found" } }, { status: 404 });
          expect(body.expected_version).toBe(growPrograms[index]?.version);
          const updated: ProgramView = {
            ...growPrograms[index]!,
            state: "declined",
            version: body.expected_version + 1,
            decline_reason: body.reason,
          };
          growPrograms[index] = updated;
          return Response.json(updated);
        }
        if (path === "/api/v1/admin/grow/merry-go-rounds/00000000-0000-4000-8000-000000000281/approve" && init?.method === "POST") {
          expect(JSON.parse(String(init.body))).toEqual({ expected_program_version: 1, participant_membership_ids: ["00000000-0000-4000-8000-000000000070", "00000000-0000-4000-8000-000000000071"], per_member_minor: "5000" });
          return Response.json({ program_id: "00000000-0000-4000-8000-000000000281", cycle_id: "00000000-0000-4000-8000-000000000284", round_id: "00000000-0000-4000-8000-000000000285", round_number: 1, recipient_membership_id: "00000000-0000-4000-8000-000000000070", per_member_minor: "5000", cycle_target_minor: "10000", due_at: "2026-12-31T20:59:59Z", state: "active", scope_organization_id: business.organization_id, participant_membership_ids: ["00000000-0000-4000-8000-000000000070", "00000000-0000-4000-8000-000000000071"] });
        }
        if (/^\/api\/v1\/admin\/grow\/contribution-cycles\/[0-9a-f-]+\/schedule$/.test(path) && init?.method === "POST")
          return Response.json({ program_id: growPrograms[0]?.program_id, cycle_id: growPrograms[0]?.cycle_id, state: "scheduled" });
        if (/^\/api\/v1\/admin\/grow\/contribution-closeouts\/[0-9a-f-]+\/decision$/.test(path) && init?.method === "POST") {
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          const body = JSON.parse(String(init.body)) as { decision: "approve" | "decline"; expected_cycle_version: number };
          const closeoutId = path.split("/").at(-2);
          const index = growPrograms.findIndex((program) => program.closeout_request_id === closeoutId);
          const program = growPrograms[index];
          if (!program?.cycle_id || !closeoutId) return Response.json({ error: { code: "not_found" } }, { status: 404 });
          expect(body.expected_cycle_version).toBe(program.cycle_version);
          growPrograms[index] = {
            ...program,
            state: body.decision === "approve" ? "cancelled" : "active",
            cycle_state: body.decision === "approve" ? "cancelled" : "active",
            cycle_version: body.expected_cycle_version + 1,
            closeout_state: body.decision === "approve" ? "approved" : "declined",
          };
          return Response.json({
            closeout_id: closeoutId,
            cycle_id: program.cycle_id,
            request_type: program.closeout_request_type ?? "end",
            state: body.decision === "approve" ? "approved" : "declined",
            cycle_state: growPrograms[index]?.cycle_state,
            cycle_version: body.expected_cycle_version + 1,
            reason: program.closeout_reason ?? "Closeout reason",
            resolution_type: body.decision === "approve" ? "cancelled" : null,
            resolution_id: null,
          });
        }
        if (/^\/api\/v1\/admin\/grow\/contribution-cycles\/[0-9a-f-]+\/payout$/.test(path) && init?.method === "POST") {
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          const cycleId = path.split("/").at(-2);
          if (cycleId) payoutRequestedCycleIds.add(cycleId);
          return Response.json({ record_id: "00000000-0000-4000-8000-000000000383", state: "pending_approval" });
        }
        if (/^\/api\/v1\/admin\/grow\/contribution-cycles\/[0-9a-f-]+\/refunds$/.test(path) && init?.method === "POST") {
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          return Response.json([]);
        }
        if (path === "/api/v1/admin/grow/contribution-programs" && growPrograms.length > 0)
          return Response.json({ items: growPrograms.map((program) =>
            program.cycle_id && payoutRequestedCycleIds.has(program.cycle_id)
              ? { ...program, cycle_state: "release_pending" }
              : program,
          ) });
        if (path === "/api/v1/admin/grow/contribution-programs")
          return Response.json({ items: [{
            program_id: "00000000-0000-4000-8000-000000000181",
            scope_organization_id: business.organization_id,
            program_type: "organization_goal",
            funding_mode: "fixed_total",
            title: "Community roof",
            target_minor: "100000",
            collected_minor: "0",
            due_at: "2026-12-31T20:59:59Z",
            state: "proposed",
            version: 1,
            cycle_id: null,
            participation_id: null,
          }] });
        if (path === "/api/v1/admin/grow/contribution-programs/00000000-0000-4000-8000-000000000181/approve" && init?.method === "POST") {
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          return Response.json({
            program_id: "00000000-0000-4000-8000-000000000181",
            scope_organization_id: business.organization_id,
            program_type: "organization_goal",
            funding_mode: "fixed_total",
            title: "Community roof",
            target_minor: "100000",
            due_at: "2026-12-31T20:59:59Z",
            state: "active",
            collected_minor: "0",
            version: 2,
            cycle_id: "00000000-0000-4000-8000-000000000182",
            participation_id: null,
          });
        }
        if (path === "/api/v1/admin/grow/contribution-programs" && providerAudience === "admin")
          return Response.json({ items: [] });
        if (path === "/api/v1/client/finance/transfer-destinations")
          return Response.json({ items: [
            {
              wallet_id: "00000000-0000-4000-8000-000000000095",
              account_number: "QA01-GROU-PWAL-LET1",
              organization_id: groupId,
              organization_kind: "group",
              organization_name: "QA Group",
              can_initiate: clientExecutiveOffice !== null,
            },
          ] });
        if (path === "/api/v1/client/finance/recipients")
          return Response.json({
            items: [
              {
                member_id: "00000000-0000-4000-8000-000000000096",
                display_name: "Athena Member",
                group_id: groupId,
              },
              {
                member_id: "00000000-0000-4000-8000-000000000098",
                display_name: "Zeus Member",
                group_id: null,
              },
            ],
            next_cursor: null,
          });
        if (path === "/api/v1/finance/recipients/lookup" && init?.method === "POST") {
          const body = JSON.parse(String(init.body)) as {
            source_wallet_id: string;
            identifier: string;
          };
          expect(init.cache).toBe("no-store");
          recipientLookupRequests.push({
            audience: url.searchParams.get("audience"),
            source_wallet_id: body.source_wallet_id,
            identifier: body.identifier,
          });
          expect(body.source_wallet_id).toBe("00000000-0000-4000-8000-000000000090");
          return Response.json({
            items: body.identifier === "missing_member"
              ? []
              : providerAudience === "client"
              ? [{
                  wallet_id: "00000000-0000-4000-8000-000000000096",
                  member_id: "00000000-0000-4000-8000-000000000096",
                  account_number: "ATHN-MEMB-0000-0096",
                  currency: "KES",
                  display_name: "Athena Member",
                  username: "athena_member",
                  owner_kind: "personal",
                  group_id: groupId,
                  organization_id: groupId,
                  organization_name: "Athena Group",
                }]
              : [{
                  wallet_id: "00000000-0000-4000-8000-000000000145",
                  member_id: null,
                  account_number: "ATHN-CBO0-0000-0145",
                  currency: "KES",
                  display_name: "Athena CBO",
                  username: null,
                  owner_kind: "cbo",
                  group_id: null,
                  organization_id: business.organization_id,
                  organization_name: "Athena CBO",
                }],
          });
        }
        if (/^\/api\/v1\/client\/finance\/contributions\/[0-9a-f-]+\/(join|invitation)$/.test(path) && init?.method === "POST") {
          const obligationId = path.split("/")[6];
          const joining = path.endsWith("/join");
          const answer = joining ? true : JSON.parse(String(init.body)).accept;
          const state = joining || answer ? "requested" : "declined";
          clientContributionItems = clientContributionItems.map((item) => item.obligation_id === obligationId ? { ...item, subscription_state: state, can_pay: false } : item);
          return Response.json({ subscription_id: "00000000-0000-4000-8000-000000000160", obligation_id: obligationId, state, assigned_amount_minor: null, member_paid_minor: "0", member_remaining_minor: null }, { status: joining ? 201 : 200 });
        }
        if (/^\/api\/v1\/client\/finance\/contributions\/[0-9a-f-]+\/payments$/.test(path))
          return Response.json({ items: [], has_more: false, next_before_payment_id: null });
        if (path === "/api/v1/client/finance/contributions")
          return Response.json({ items: clientContributionItems });
        if (path === "/api/v1/admin/finance/branch-transfer-destinations")
          return Response.json({
            organizations: [{ wallet_id: "00000000-0000-4000-8000-000000000145", organization_id: groupId, organization_kind: "cbo", organization_name: "Athena CBO" }],
            members: [{ member_id: "00000000-0000-4000-8000-000000000146", display_name: "Artemis Member", group_id: groupId }],
            next_member_cursor: null,
          });
        if (path === "/api/v1/admin/finance/branch-transfers" && init?.method === "POST") {
          expect(JSON.parse(String(init.body))).toMatchObject({
            source_wallet_id: "00000000-0000-4000-8000-000000000090",
            destination_wallet_id: "00000000-0000-4000-8000-000000000145",
            amount_minor: "10000",
          });
          const idempotencyKey = new Headers(init.headers).get("Idempotency-Key");
          expect(idempotencyKey).toMatch(/^[0-9a-f-]{36}$/i);
          if (!idempotencyKey) throw new Error("Missing Branch transfer idempotency key.");
          financeMutationKeys.push(idempotencyKey);
          let accepted = acceptedBranchTransfers.get(idempotencyKey);
          if (!accepted) {
            accepted = { request_id: "00000000-0000-4000-8000-000000000147", state: "posted" };
            acceptedBranchTransfers.set(idempotencyKey, accepted);
            if (financeTimeoutAfterAcceptance === "branch_transfer") {
              financeTimeoutAfterAcceptance = null;
              throw new TypeError("The connection was interrupted after acceptance.");
            }
          }
          return Response.json(accepted, { status: 201 });
        }
        if (path === "/api/v1/admin/finance/contributions/obligations" && init?.method === "POST") {
          const body = JSON.parse(String(init.body));
          expect(body).toMatchObject({
            organization_id: business.organization_id,
            title: "Monthly contribution",
            target_minor: "10000",
          });
          expect(body.due_at).toMatch(/^\d{4}-\d{2}-\d{2}T20:59:59\.000Z$/);
          expect(Date.parse(body.due_at)).toBeGreaterThan(Date.now());
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          return Response.json({
            obligation_id: "00000000-0000-4000-8000-000000000140",
            organization_id: business.organization_id,
            organization_kind: "group",
            title: "Monthly contribution",
            description: null,
            currency: "KES",
            target_minor: "10000",
            paid_minor: "0",
            remaining_minor: "10000",
            due_at: body.due_at,
            state: "open",
            version: 1,
            created_at: "2026-11-13T10:00:00Z",
          }, { status: 201 });
        }
        if (/^\/api\/v1\/admin\/finance\/contributions\/[0-9a-f-]+\/subscriptions$/.test(path)) {
          if (init?.method === "POST") {
            expect(JSON.parse(String(init.body))).toEqual({ membership_id: "00000000-0000-4000-8000-000000000070" });
            return Response.json({ subscription_id: "00000000-0000-4000-8000-000000000150", obligation_id: "00000000-0000-4000-8000-000000000140", state: "invited", assigned_amount_minor: null, member_paid_minor: "0", member_remaining_minor: null }, { status: 201 });
          }
          return Response.json({ items: [{ subscription_id: "00000000-0000-4000-8000-000000000150", obligation_id: "00000000-0000-4000-8000-000000000140", state: "requested", assigned_amount_minor: "5000", member_paid_minor: "0", member_remaining_minor: "5000", member_id: "00000000-0000-4000-8000-000000000071", display_name: "Nia Member" }] });
        }
        if (path === "/api/v1/admin/finance/contribution-subscriptions/00000000-0000-4000-8000-000000000150/decision" && init?.method === "POST") {
          expect(JSON.parse(String(init.body))).toEqual({ action: "approve", assigned_amount_minor: "5000" });
          return Response.json({ subscription_id: "00000000-0000-4000-8000-000000000150", obligation_id: "00000000-0000-4000-8000-000000000140", state: "active", assigned_amount_minor: "5000", member_paid_minor: "0", member_remaining_minor: "5000" });
        }
        if (/^\/api\/v1\/admin\/finance\/contributions\/[0-9a-f-]+\/payments$/.test(path))
          return Response.json({ items: [{ payment_id: "00000000-0000-4000-8000-000000000170", amount_minor: "5000", created_at: "2026-11-18T10:00:00Z", payer_display_name: "Nia Member" }], has_more: false, next_before_payment_id: null });
        if (path === "/api/v1/admin/finance/contributions")
          return Response.json({ items: adminContributionItems });
        if (path === "/api/v1/client/finance/deposits" && init?.method === "POST") {
          expect(JSON.parse(String(init.body))).toEqual({
            amount_minor: "10000",
            payer_phone: "+254712345678",
          });
          const idempotencyKey = new Headers(init.headers).get("Idempotency-Key");
          expect(idempotencyKey).toMatch(/^[0-9a-f-]{36}$/i);
          if (!idempotencyKey) throw new Error("Missing deposit idempotency key.");
          depositRequestKeys.push(idempotencyKey);
          let accepted = acceptedDeposits.get(idempotencyKey);
          if (!accepted) {
            accepted = {
              deposit_id: "00000000-0000-4000-8000-000000000110",
              wallet_id: "00000000-0000-4000-8000-000000000090",
              amount_minor: "10000",
              currency: "KES",
              state: "processing",
              provider_receipt_id: null,
              created_at: "2026-11-17T10:00:00Z",
              settled_at: null,
            };
            acceptedDeposits.set(idempotencyKey, accepted);
            if (financeTimeoutAfterAcceptance === "deposit") {
              financeTimeoutAfterAcceptance = null;
              throw new TypeError("The connection was interrupted after acceptance.");
            }
          }
          return Response.json(accepted, { status: 202 });
        }
        if (/^\/api\/v1\/client\/finance\/deposits\/[0-9a-f-]+$/i.test(path)) {
          const depositId = path.split("/").at(-1);
          const current = [...acceptedDeposits.values()].find(
            (deposit) => deposit.deposit_id === depositId,
          );
          return current
            ? Response.json(current)
            : Response.json({ error: { code: "finance_deposit_unavailable" } }, { status: 404 });
        }
        if (path === "/api/v1/client/finance/requests" && (!init?.method || init.method === "GET")) {
          if (clientFinanceRequestsLoading) return await new Promise<Response>(() => undefined);
          return Response.json({ items: createdFinanceRequest ? [createdFinanceRequest] : [], next_cursor: null });
        }
        if (path === "/api/v1/client/finance/quotes" && init?.method === "POST") {
          const body = JSON.parse(String(init.body));
          if (body.operation === "internal_transfer") {
            if (body.destination_wallet_id === "00000000-0000-4000-8000-000000000095") {
              expect(body).toMatchObject({
                source_wallet_id: "00000000-0000-4000-8000-000000000090",
                destination_wallet_id: "00000000-0000-4000-8000-000000000095",
                amount_minor: "1000",
              });
              return Response.json({
                ...withdrawalQuote,
                operation: "internal_transfer",
                source_wallet_id: "00000000-0000-4000-8000-000000000090",
                destination_wallet_id: "00000000-0000-4000-8000-000000000095",
                amount_minor: "1000",
                platform_fee_minor: "0",
                provider_charge_minor: "0",
                total_debit_minor: "1000",
              }, { status: 201 });
            }
            expect(body).toMatchObject({
              source_wallet_id: "00000000-0000-4000-8000-000000000090",
              amount_minor: "1000",
            });
            if (Array.isArray(body.allocations)) {
              expect(body.allocations).toEqual(
                body.allocations[0]?.basis_points !== undefined
                  ? [
                      { destination_member_id: "00000000-0000-4000-8000-000000000096", basis_points: 5000 },
                      { destination_member_id: "00000000-0000-4000-8000-000000000098", basis_points: 5000 },
                    ]
                  : [
                      { destination_member_id: "00000000-0000-4000-8000-000000000096", amount_minor: 500 },
                      { destination_member_id: "00000000-0000-4000-8000-000000000098", amount_minor: 500 },
                    ],
              );
            } else {
              expect(body).toMatchObject(body.destination_wallet_id
                ? { destination_wallet_id: "00000000-0000-4000-8000-000000000096" }
                : { destination_member_id: "00000000-0000-4000-8000-000000000096" });
            }
            return Response.json({
              ...withdrawalQuote,
              operation: "internal_transfer",
              destination_wallet_id: "00000000-0000-4000-8000-000000000096",
              destination_account_number: "ATHN-MEMB-0000-0096",
              amount_minor: "1000",
              platform_fee_minor: "0",
              provider_charge_minor: "0",
              total_debit_minor: "1000",
              allocations: [
                { destination_wallet_id: "00000000-0000-4000-8000-000000000096", account_number: "ATHN-MEMB-0000-0096", amount_minor: "500" },
                { destination_wallet_id: "00000000-0000-4000-8000-000000000098", account_number: "ZEUS-MEMB-0000-0098", amount_minor: "500" },
              ],
            }, { status: 201 });
          }
          expect(body).toMatchObject({
            operation: "withdrawal",
            source_wallet_id: "00000000-0000-4000-8000-000000000095",
            recipient_phone: "+254712345612",
          });
          if (unverifiedWithdrawalAt === "quote")
            return Response.json({ error: { code: "finance_withdrawal_destination_unverified" } }, { status: 409 });
          return Response.json(withdrawalQuote, { status: 201 });
        }
        if (path === `/api/v1/client/finance/quotes/${withdrawalQuote.quote_id}/validate`)
          return Response.json({ valid: true, reason: "current" });
        if (path === "/api/v1/client/finance/requests" && init?.method === "POST") {
          const requestBody = JSON.parse(String(init.body)) as Record<string, unknown>;
          const contributionPayment = typeof requestBody.contribution_obligation_id === "string";
          const postedTransfer = clientTransferPosted && !contributionPayment;
          const internalTransfer = contributionPayment || postedTransfer;
          if (!internalTransfer && unverifiedWithdrawalAt === "request")
            return Response.json({ error: { code: "finance_withdrawal_destination_unverified" } }, { status: 409 });
          if (!internalTransfer && denyWalletDebit)
            return Response.json({ error: { code: "finance_debit_daily_limit_exceeded" } }, { status: 409 });
          if (contributionPayment) {
            expect(requestBody).toEqual({
              quote_id: withdrawalQuote.quote_id,
              contribution_obligation_id: "00000000-0000-4000-8000-000000000140",
              wallet_pin: "123456",
              justification: "School contribution",
            });
          } else {
            expect(requestBody).toEqual({
              quote_id: withdrawalQuote.quote_id,
              wallet_pin: "123456",
              justification: null,
            });
          }
          const idempotencyKey = new Headers(init.headers).get("Idempotency-Key");
          expect(idempotencyKey).toMatch(/^[0-9a-f-]{36}$/i);
          if (!idempotencyKey) throw new Error("Missing Client finance request idempotency key.");
          financeMutationKeys.push(idempotencyKey);
          let accepted = acceptedClientFinanceRequests.get(idempotencyKey);
          if (!accepted) {
            accepted = {
              request_id: "00000000-0000-4000-8000-000000000097",
              operation: internalTransfer ? "internal_transfer" : "withdrawal",
              source_wallet_id: internalTransfer ? "00000000-0000-4000-8000-000000000090" : "00000000-0000-4000-8000-000000000095",
              destination_wallet_id: contributionPayment ? "00000000-0000-4000-8000-000000000095" : postedTransfer ? "00000000-0000-4000-8000-000000000096" : null,
              source_organization_id: business.organization_id,
              amount_minor: internalTransfer ? "1000" : "25000",
              platform_fee_minor: internalTransfer ? "0" : "500",
              total_debit_minor: internalTransfer ? "1000" : "25500",
              state: internalTransfer ? "posted" : "pending_approval",
              required_approvals: internalTransfer ? 0 : 1,
              completed_approvals: 0,
              approval_policy_version: 1,
              justification: contributionPayment ? "School contribution" : null,
              journal_batch_id: internalTransfer ? "00000000-0000-4000-8000-000000000022" : null,
              created_at: "2026-11-02T00:00:00Z",
              expires_at: "2026-11-02T01:00:00Z",
              settled_at: internalTransfer ? "2026-11-02T00:01:00Z" : null,
            };
            acceptedClientFinanceRequests.set(idempotencyKey, accepted);
            createdFinanceRequest = accepted;
            if (financeTimeoutAfterAcceptance === "client_request" || (contributionPayment && financeTimeoutAfterAcceptance === "contribution_request")) {
              financeTimeoutAfterAcceptance = null;
              throw new TypeError("The connection was interrupted after acceptance.");
            }
          }
          return Response.json(accepted, { status: 201 });
        }
        if (path === "/api/v1/admin/finance/requests" && (!init?.method || init.method === "GET")) {
          adminFinanceRequest = adminFinanceRequest ?? {
            request_id: "00000000-0000-4000-8000-000000000098",
            operation: "withdrawal",
            source_wallet_id: "00000000-0000-4000-8000-000000000099",
            destination_wallet_id: null,
            source_organization_id: business.organization_id,
            amount_minor: "25000",
            platform_fee_minor: "500",
            total_debit_minor: "25500",
            state: "pending_approval",
            required_approvals: 1,
            completed_approvals: 0,
            approval_policy_version: 1,
            justification: "Approved in meeting",
            journal_batch_id: null,
            created_at: "2026-11-02T00:00:00Z",
            expires_at: "2026-11-02T01:00:00Z",
            settled_at: null,
            revision: 1,
          };
          return Response.json({
            items: adminFinanceRequest ? [{ ...adminFinanceRequest, emergency_priority: false }] : [],
            next_cursor: null,
          });
        }
        if (path === "/api/v1/admin/finance/reconciliation" && (!init?.method || init.method === "GET"))
          return Response.json({ items: [adminReconciliation] });
        if (path === `/api/v1/admin/finance/reconciliation/${adminReconciliation.request.request_id}/status-query` && init?.method === "POST") {
          expect(JSON.parse(String(init.body))).toEqual({ organization_id: business.organization_id });
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          return Response.json({
            query_id: "00000000-0000-4000-8000-000000000120",
            request_id: adminReconciliation.request.request_id,
            state: "queued",
            created_at: "2026-11-12T10:00:00Z",
          }, { status: 202 });
        }
        if (path === "/api/v1/admin/finance/requests/00000000-0000-4000-8000-000000000098/decision" && init?.method === "POST") {
          adminFinanceRequest = { ...adminFinanceRequest!, state: "approved", completed_approvals: 1 };
          return Response.json({ request: adminFinanceRequest, completed_approvals: 1 });
        }
        if (/^\/api\/v1\/security\/(client|admin)\/totp\/prove$/.test(path) && init?.method === "POST") {
          if (path === "/api/v1/security/client/totp/prove") {
            const body = JSON.parse(String(init?.body)) as { code: string };
            growPaymentEvents.push(`proof:${body.code}`);
            if (holdNextClientTotpProof) {
              holdNextClientTotpProof = false;
              await new Promise<void>((resolve) => { releaseClientTotpProof = resolve; });
            }
          }
          return Response.json({ verified: true });
        }
        const branchEligibilityPath = `/api/v1/admin/finance/branches/${business.organization_id}/eligibility-policies`;
        if (path === branchEligibilityPath) {
          expect(adminRoleOverride).toBe("branch_admin");
          return Response.json({ items: eligibilityPolicy ? [eligibilityPolicy] : [] });
        }
        if (path === branchEligibilityPath + "/drafts") {
          expect(adminRoleOverride).toBe("branch_admin");
          const body = JSON.parse(String(init?.body));
          expect(body).toMatchObject({
            expected_version: 0, kyc_required: true, activation_fee_required: false,
            grace_period_seconds: 604800,
          });
          expect(body.notice_effective_at).toMatch(/T00:00:00\.000Z$/);
          expect(new Headers(init?.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          eligibilityPolicy = {
            policy_id: "00000000-0000-4000-8000-000000000723",
            branch_organization_id: business.organization_id,
            version: 1,
            state: "draft",
            kyc_required: body.kyc_required,
            activation_fee_required: body.activation_fee_required,
            grace_period_seconds: body.grace_period_seconds,
            notice_effective_at: body.notice_effective_at,
            created_at: "2026-11-29T00:00:00Z",
            published_at: null,
            effective_at: null,
          };
          return Response.json(eligibilityPolicy, { status: 201 });
        }
        if (path === branchEligibilityPath + "/00000000-0000-4000-8000-000000000723/publish") {
          expect(adminRoleOverride).toBe("branch_admin");
          expect(JSON.parse(String(init?.body))).toEqual({ expected_version: 1 });
          const date = new Date(String(eligibilityPolicy?.notice_effective_at));
          eligibilityPolicy = { ...eligibilityPolicy, state: "published", published_at: "2026-11-29T00:00:00Z",
            effective_at: new Date(date.getTime() + 7 * 86_400_000).toISOString() };
          return Response.json(eligibilityPolicy);
        }
        if (path === "/api/v1/client/grow/contribution-cycles/00000000-0000-4000-8000-000000000767/withdrawals") {
          expect(providerAudience).toBe("client");
          const cycleId = "00000000-0000-4000-8000-000000000767";
          if (init?.method === "POST") {
            expect(JSON.parse(String(init.body))).toEqual({ amount_minor: "200", wallet_pin: "123456" });
            expect(new Headers(init.headers).get("Idempotency-Key")).toBeTruthy();
            return Response.json({ cycle_id: cycleId, withdrawal_id: "00000000-0000-4000-8000-000000000768",
              amount_minor: "200", balance_minor: "2800", calendar_year: 2026, state: "posted" }, { status: 201 });
          }
          return Response.json({ cycle_id: cycleId, balance_minor: "3000", calendar_year: 2026,
            remaining_ordinary_withdrawals: 2 });
        }
        if (path === "/api/v1/client/finance/share-capital") {
          expect(providerAudience).toBe("client");
          return Response.json({ branch_organization_id: shareBranchId, unit_price_minor: "50000",
            total_capital_minor: String(50_000 * sharePurchaseCount + 125),
            owned_share_units: sharePurchaseCount, residual_minor: "125" });
        }
        if (path === "/api/v1/client/finance/share-capital/purchases") {
          expect(providerAudience).toBe("client");
          expect(JSON.parse(String(init?.body))).toEqual({ units: 1, wallet_pin: "123456" });
          const key = new Headers(init?.headers).get("Idempotency-Key");
          expect(key).toBeTruthy();
          if (!sharePurchaseKeys.includes(key ?? "")) sharePurchaseCount += 1;
          sharePurchaseKeys.push(key ?? "");
          if (sharePurchaseKeys.length === 1) return Response.json({}, { status: 503 });
          return Response.json({ branch_organization_id: shareBranchId, unit_price_minor: "50000",
            total_capital_minor: String(50_000 * sharePurchaseCount + 125), owned_share_units: sharePurchaseCount,
            residual_minor: "125", purchase_id: "00000000-0000-4000-8000-000000000696", purchased_units: 1,
            amount_minor: "50000", created_at: "2026-12-01T12:00:00Z" }, { status: 201 });
        }
        if (path === "/api/v1/client/finance/fixed-deposits") {
          expect(providerAudience).toBe("client");
          return Response.json({
            items: fixedDepositPosted ? [fixedDepositHistoryView()] : [], next_before: null,
          });
        }
        if (path === "/api/v1/client/finance/fixed-deposits/quotes") {
          expect(providerAudience).toBe("client");
          expect(JSON.parse(String(init?.body))).toEqual({ principal_minor: 100_000 });
          return Response.json(fixedDepositTerms);
        }
        if (path === "/api/v1/client/finance/fixed-deposits/funding") {
          expect(providerAudience).toBe("client");
          expect(JSON.parse(String(init?.body))).toEqual({
            principal_minor: 100_000, terms_digest: fixedDepositTerms.terms_digest, wallet_pin: "123456",
          });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toBeTruthy();
          fixedDepositPosted = true;
          return Response.json(fixedDepositReceipt, { status: 201 });
        }
        if (path === `/api/v1/client/finance/fixed-deposits/${fixedDepositReceipt.deposit_id}/rollover`) {
          expect(providerAudience).toBe("client");
          if (fixedDepositRolloverReadFailures > 0) {
            fixedDepositRolloverReadFailures -= 1;
            return Response.json({ error: { code: "finance_fixed_deposit_sandbox_unavailable" } }, { status: 503 });
          }
          if (settleRolloverToWalletOnRead && fixedDepositRolloverState === "authorized") {
            fixedDepositRolloverState = "wallet";
            fixedDepositMatured = true;
            settleRolloverToWalletOnRead = false;
          }
          return Response.json(fixedDepositRolloverView());
        }
        if (path === `/api/v1/client/finance/fixed-deposits/${fixedDepositReceipt.deposit_id}/rollover/authorize`) {
          expect(providerAudience).toBe("client");
          expect(JSON.parse(String(init?.body))).toEqual({
            wallet_pin: "123456", offer_digest: fixedDepositRolloverOfferDigest, accept_terms: true,
          });
          const key = new Headers(init?.headers).get("Idempotency-Key");
          expect(key).toBeTruthy();
          fixedDepositRolloverKeys.push(key ?? "");
          if (fixedDepositRolloverConflictNextAuthorize) {
            fixedDepositRolloverConflictNextAuthorize = false;
            return Response.json({ error: { code: "finance_fixed_deposit_terms_changed" } }, { status: 409 });
          }
          fixedDepositRolloverAuthorizeAttempts += 1;
          if (failFirstRolloverAuthorization && fixedDepositRolloverAuthorizeAttempts === 1)
            throw new TypeError("Synthetic interrupted response.");
          fixedDepositRolloverState = "authorized";
          return Response.json(fixedDepositRolloverView());
        }
        if (path === `/api/v1/client/finance/fixed-deposits/${fixedDepositReceipt.deposit_id}/rollover/revoke`) {
          expect(providerAudience).toBe("client");
          expect(JSON.parse(String(init?.body))).toEqual({
            wallet_pin: "123456", offer_digest: fixedDepositRolloverOfferDigest,
          });
          const key = new Headers(init?.headers).get("Idempotency-Key");
          expect(key).toBeTruthy();
          fixedDepositRolloverKeys.push(key ?? "");
          fixedDepositRolloverState = "revoked";
          return Response.json(fixedDepositRolloverView());
        }
        if (path === "/api/v1/client/finance/personal-savings") {
          expect(providerAudience).toBe("client");
          return Response.json({
            state: postedPersonalSavings ? "active" : "not_opened",
            currency: "KES",
            principal_minor: returnedPersonalSavings ? "15000" : postedPersonalSavings ? "25000" : "0",
            items: [returnedPersonalSavings, postedPersonalSavings].filter(Boolean),
            next_before: null,
          });
        }
        if (path === "/api/v1/client/finance/personal-savings/funding") {
          expect(providerAudience).toBe("client");
          expect(JSON.parse(String(init?.body))).toEqual({ amount_minor: 25_000, wallet_pin: "123456" });
          const key = new Headers(init?.headers).get("Idempotency-Key");
          expect(key).toBeTruthy();
          savingsKeys.push(key ?? "");
          if (!postedPersonalSavings) {
            postedPersonalSavings = {
              journal_batch_id: "00000000-0000-4000-8000-000000000730",
              amount_minor: "25000",
              posted_at: "2026-11-29T12:32:00Z",
              movement: "funding",
            };
            return Response.json({}, { status: 503 });
          }
          return Response.json({
            ...postedPersonalSavings, principal_minor: "25000", currency: "KES",
          }, { status: 201 });
        }
        if (path === "/api/v1/client/finance/personal-savings/withdrawals") {
          expect(providerAudience).toBe("client");
          expect(JSON.parse(String(init?.body))).toEqual({ amount_minor: 10_000, wallet_pin: "123456" });
          returnedPersonalSavings = {
            journal_batch_id: "00000000-0000-4000-8000-000000000731",
            amount_minor: "10000",
            posted_at: "2026-11-29T12:35:00Z",
            movement: "withdrawal",
          };
          return Response.json({
            ...returnedPersonalSavings, principal_minor: "15000", currency: "KES",
          }, { status: 201 });
        }
        if (path === "/api/v1/client/grow/investment-opportunities") {
          expect(providerAudience).toBe("client");
          return Response.json({ items: [], next_after: null, member_financial_blockers: [], investment_actions_enabled: false });
        }
        if (path === "/api/v1/client/finance/loan-applications") {
          expect(providerAudience).toBe("client");
          return Response.json({ items: seedBorrowerApplications ? [{
            application_id: "00000000-0000-4000-8000-000000000729",
            cbo_organization_id: "00000000-0000-4000-8000-000000000006",
            product_code: "sandbox.member.loan",
            product_policy_version: 1,
            requested_principal_minor: "90000",
            state: "draft",
            terms_digest: "d".repeat(64),
            created_at: "2026-11-29T12:26:00Z",
          }] : [] });
        }
        if (path === "/api/v1/client/finance/loan-applications/00000000-0000-4000-8000-000000000729/collateral-preview") {
          expect(providerAudience).toBe("client");
          return Response.json({
            application_id: "00000000-0000-4000-8000-000000000729",
            currency: "KES",
            share_capital_minor: "102500",
            whole_share_units: 2,
            residual_minor: "2500",
            share_factor_basis_points: 5_000,
            share_collateral_estimate_minor: "50000",
            savings_principal_estimate_minor: "20000",
            fixed_deposit_principal_estimate_minor: "100000",
          });
        }
        if (path === "/api/v1/client/finance/loan-guarantee-offers/00000000-0000-4000-8000-000000000728/withdrawal") {
          expect(providerAudience).toBe("client");
          const receipt = {
            offer_id: "00000000-0000-4000-8000-000000000728",
            withdrawn_at: "2026-11-29T12:20:00Z",
          };
          if (init?.method === "POST") {
            expect(guaranteeRecorded).toBe(true);
            expect(init.body).toBeUndefined();
            expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
            guaranteeWithdrawn = true;
            return Response.json(receipt, { status: 201 });
          }
          return Response.json({
            can_withdraw: guaranteeRecorded && !guaranteeWithdrawn,
            withdrawal: guaranteeWithdrawn ? receipt : null,
          });
        }
        if (path === "/api/v1/client/finance/loan-guarantee-offers/00000000-0000-4000-8000-000000000728/decision") {
          expect(providerAudience).toBe("client");
          if (init?.method === "POST") {
            expect(JSON.parse(String(init.body))).toEqual({ decision: "accepted", disclosure_digest: "a".repeat(64) });
            expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
            guaranteeRecorded = true;
          }
          const result = {
            offer_id: "00000000-0000-4000-8000-000000000728",
            decision: "accepted",
            disclosure_digest: "a".repeat(64),
            decided_at: "2026-11-29T12:00:00Z",
          };
          return init?.method === "POST" ? Response.json(result, { status: 201 })
            : Response.json({ decision: guaranteeRecorded ? result : null, terms: {
              terms_digest: "d".repeat(64),
              loan_principal_minor: "50000",
              interest_enabled: true,
              interest_rate_basis_points: 300,
              tenor_days: 90,
              repayment_frequency: "monthly",
            } });
        }
        if (path === "/api/v1/client/finance/loan-guarantee-offers") {
          expect(providerAudience).toBe("client");
          return Response.json({
            items: seedLoanGuaranteeOffers ? [{
              offer_id: "00000000-0000-4000-8000-000000000728",
              application_id: "00000000-0000-4000-8000-000000000729",
              status: "offered",
              maximum_liability_minor: "20000",
              currency: "KES",
              terms_digest: "d".repeat(64),
              disclosure_version: 1,
              disclosure_digest: "a".repeat(64),
              risk_disclosure: "The offer expires after seven days and reserves no assets.",
              expires_at: "2099-12-06T12:00:00Z",
            }] : [], next_before: null,
          });
        }
        const activationPath = "/api/v1/client/finance/activation-fee";
        if (path === activationPath + "/recoveries") {
          expect(providerAudience).toBe("client");
          const returned = "00000000-0000-4000-8000-000000000725";
          if (!seedActivationRecoveries) return Response.json({ items: [], next_before: null });
          if (url.searchParams.get("before") === returned) {
            return Response.json({ items: [{
              recovery_id: "00000000-0000-4000-8000-000000000726",
              state: "under_review",
              amount_minor: "10000",
              recorded_at: "2026-11-28T12:00:00Z",
              journal_batch_id: null,
            }], next_before: null });
          }
          return Response.json({ items: [{
            recovery_id: returned,
            state: "refunded",
            amount_minor: "17500",
            recorded_at: "2026-11-29T12:00:00Z",
            journal_batch_id: "00000000-0000-4000-8000-000000000727",
          }], next_before: returned });
        }

        const activationStatus = {
          branch_organization_id: "00000000-0000-4000-8000-000000000721",
          required: seedActivationFee,
          payment_available: seedActivationFee,
          effective_at: seedActivationFee ? "2026-11-25T00:00:00Z" : null,
          fee_minor: "60000",
          funded_minor: seedActivationFee ? (activationPaid ? "30000" : "12500") : "0",
          remaining_minor: seedActivationFee ? (activationPaid ? "30000" : "47500") : "60000",
          satisfied: false,
          version: seedActivationFee ? (activationPaid ? 3 : 2) : null,
        };
        if (path === activationPath) {
          expect(providerAudience).toBe("client");
          return Response.json(activationStatus);
        }
        if (path === activationPath + "/payments") {
          expect(providerAudience).toBe("client");
          expect(JSON.parse(String(init?.body))).toEqual({
            amount_minor: "17500",
            wallet_pin: "123456",
            review: { membership_id: business.membership_id, expected_version: 2 },
          });
          const key = new Headers(init?.headers).get("Idempotency-Key");
          expect(key).toMatch(/^[0-9a-f-]{36}$/i);
          if (activationPaymentKey === null) {
            activationPaymentKey = key;
            activationPaid = true;
            throw new TypeError("Synthetic interrupted response");
          }
          expect(key).toBe(activationPaymentKey);
          return Response.json({
            ...activationStatus,
            payment_id: "00000000-0000-4000-8000-000000000722",
          }, { status: 201 });
        }
        const groupPenaltyId = "00000000-0000-4000-8000-000000000719";
        const penaltyRoute = "/api/v1/client/finance/group-penalties";
        const groupPenalty = {
          assessment_id: groupPenaltyId,
          group_id: business.organization_id,
          member_id: business.user_id,
          amount_minor: "10000",
          outstanding_at_due_minor: "75000",
          due_at: "2026-11-28T00:00:00Z",
          assessed_at: "2026-11-29T00:00:00Z",
          journal_batch_id: groupPenaltyPaid ? "00000000-0000-4000-8000-000000000720" : null,
          paid_at: groupPenaltyPaid ? "2026-11-29T12:00:00Z" : null,
        };
        if (path === penaltyRoute) {
          expect(providerAudience).toBe("client");
          return Response.json({ items: seedGroupPenalty ? [groupPenalty] : [], next_before: null });
        }
        if (path === `/api/v1/admin/finance/groups/${business.organization_id}/penalties`) {
          expect(adminRoleOverride).toBe("group_leader");
          return Response.json({ items: seedGroupPenalty ? [groupPenalty] : [], next_before: null });
        }
        if (path === `${penaltyRoute}/${groupPenaltyId}/pay`) {
          expect(providerAudience).toBe("client");
          expect(JSON.parse(String(init?.body))).toEqual({ wallet_pin: "123456" });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          groupPenaltyPaid = true;
          return Response.json({
            ...groupPenalty,
            journal_batch_id: "00000000-0000-4000-8000-000000000720",
            paid_at: "2026-11-29T12:00:00Z",
          }, { status: 201 });
        }
        if (path === providerCasesPath || path === `${providerCasesPath}/${providerCaseFinding}/actions`) {
          expect(platformAdmin).toBe(true);
          if (init?.method === "POST") {
            const command = JSON.parse(String(init.body));
            expect(command).toEqual(caseVersion === 0
              ? { action: "claim", expected_version: 0 }
              : { action: "escalate", expected_version: 1 });
            expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
            caseStatus = caseVersion === 0 ? "investigating" : "escalated";
            caseVersion += 1;
          }
          const caseItem = {
            batch_id: statementId,
            finding: {
              finding_id: providerCaseFinding,
              outcome: "missing_internal_intent",
              receipt_suffix: "9835",
              source_line_number: 1,
              expected_minor: null, expected_currency: null, expected_direction: null,
              observed_minor: "123450", observed_currency: "KES", observed_direction: "credit",
              intent_id: null, journal_batch_id: null, evaluated_at: "2026-11-29T12:00:00Z",
            },
            state: caseStatus,
            owner_id: caseVersion > 0 ? business.user_id : null,
            is_owned_by_you: caseVersion > 0,
            version: caseVersion,
            updated_at: caseVersion > 0 ? "2026-11-29T12:10:00Z" : null,
            severity: "medium",
            recommended_action: "trace_internal_intent",
          };
          return Response.json(init?.method === "POST" ? caseItem : {
            items: seedReconciliationCase && (!url.searchParams.has("state") || url.searchParams.get("state") === caseStatus)
              ? [caseItem] : [],
            next_before: null,
          });
        }
        if (path === providerStatementsPath) {
          expect(platformAdmin).toBe(true);
          if (init?.method === "POST") {
            expect(JSON.parse(String(init.body))).toEqual(statementInput);
            expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
            statementImported = true;
            return Response.json({ ...statementBatch, job_status: "pending" }, { status: 201 });
          }
          return Response.json({
            items: statementImported ? [{ ...statementBatch, job_status: "pending" }] : [],
            next_before: null,
          });
        }
        if (path === `${providerStatementsPath}/${statementId}/findings`) {
          expect(platformAdmin && statementImported).toBe(true);
          comparisonReadCount += 1;
          const compared = comparisonReadCount > 1;
          return Response.json({
            batch: { ...statementBatch, job_status: compared ? "completed" : "pending" },
            run_id: compared ? "00000000-0000-4000-8000-000000000129" : null,
            items: compared ? [{
              finding_id: "00000000-0000-4000-8000-000000000130",
              outcome: "missing_internal_intent",
              receipt_suffix: "9835",
              source_line_number: 1,
              expected_minor: null,
              observed_minor: "123450",
              expected_currency: null,
              observed_currency: "KES",
              expected_direction: null,
              observed_direction: "credit",
              intent_id: null,
              journal_batch_id: null,
              evaluated_at: "2026-11-29T00:01:00Z",
            }] : [],
            next_before: null,
          });
        }
        const subscriptionPayment = {
          payment_id: subscriptionPaymentId,
          cbo_organization_id: business.organization_id,
          obligation_id: subscriptionObligationId,
          amount_minor: "175000",
          state: "pending",
          is_own_request: adminRoleOverride === "cbo_admin",
          created_at: "2026-11-29T06:00:00Z",
          expires_at: "2026-11-29T07:00:00Z",
          settled_at: null,
        };
        const paymentPath = `/api/v1/admin/finance/cbos/${business.organization_id}/subscription-obligations/${subscriptionObligationId}/payments`;
        if (path === paymentPath) {
          expect(adminRoleOverride).toBe("cbo_admin");
          if (init?.method === "POST") {
            expect(JSON.parse(String(init.body))).toEqual({ amount_minor: "175000", wallet_pin: "123456" });
            expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
            subscriptionPaymentRequested = true;
            return Response.json(subscriptionPayment, { status: 201 });
          }
          if (failSubscriptionPaymentReadAfterRequest && subscriptionPaymentRequested) {
            return Response.json({ error: { code: "local_test_unavailable", message: "Synthetic read failure." } }, { status: 503 });
          }
          return Response.json({
            amount_due_minor: "300000",
            held_minor: "0",
            pending_minor: subscriptionPaymentRequested ? "175000" : "0",
            receipt: null,
            items: subscriptionPaymentRequested ? [subscriptionPayment] : [],
            next_before: null,
          });
        }
        if (path === "/api/v1/admin/finance/cbo-subscription-approvals") {
          expect(adminRoleOverride).toBe("branch_admin");
          return Response.json({
            items: seedSubscriptionApproval && !subscriptionPaymentReviewed ? [{
              payment: subscriptionPayment,
              cbo_name: "Athens CBO",
              period_number: 23,
              due_at: "2026-11-29T00:00:00Z",
            }] : [],
            next_after: null,
          });
        }
        if (path === `/api/v1/admin/finance/cbos/${business.organization_id}/subscription-payments/${subscriptionPaymentId}/decision`) {
          expect(adminRoleOverride).toBe("branch_admin");
          expect(JSON.parse(String(init?.body))).toEqual({ approve: true });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          subscriptionPaymentReviewed = true;
          return Response.json({ ...subscriptionPayment, state: "held" });
        }
        const schedulePath = `/api/v1/admin/finance/cbos/${business.organization_id}/subscription-obligations`;
        if (path === schedulePath) {
          expect(adminRoleOverride).toBe("cbo_admin");
          expect(url.searchParams.get("limit")).toBe("20");
          const before = url.searchParams.get("before_period_number");
          expect(before === null || before === "4").toBe(true);
          const makeObligation = (period: number) => ({
            obligation_id: `00000000-0000-4000-8000-${String(700 + period).padStart(12, "0")}`,
            period_number: period,
            policy_id: subscriptionDefault.policy_id,
            policy_version: 1,
            currency: "KES",
            amount_minor: "300000",
            period_months: 4,
            period_start_at: "2026-08-01T00:00:00Z",
            due_at: "2026-12-01T00:00:00Z",
            created_at: "2026-12-01T00:00:00Z",
          });
          return Response.json({
            cbo_organization_id: business.organization_id,
            anchor_at: "2019-01-01T00:00:00Z",
            next_period_start_at: "2026-12-01T00:00:00Z",
            next_due_at: "2027-04-01T00:00:00Z",
            items: before === null
              ? Array.from({ length: 20 }, (_, index) => makeObligation(23 - index))
              : [3, 2, 1].map(makeObligation),
            next_before_period_number: before === null ? 4 : null,
          });
        }
        const subscriptionPoliciesPath = `/api/v1/admin/finance/foundations/${business.organization_id}/cbo-subscription-policies`;
        if (path === subscriptionPoliciesPath) {
          expect(adminRoleOverride).toBe("foundation_admin");
          return Response.json({
            effective_policy: subscriptionDefault,
            items: subscriptionPolicy ? [subscriptionPolicy, subscriptionDefault] : [subscriptionDefault],
          });
        }
        if (path === `${subscriptionPoliciesPath}/drafts` && init?.method === "POST") {
          const idempotencyKey = new Headers(init.headers).get("Idempotency-Key");
          expect(idempotencyKey).toMatch(/^[0-9a-f-]{36}$/i);
          subscriptionPolicyDraftKeys.push(idempotencyKey ?? "");
          const body = JSON.parse(String(init.body));
          expect(body).toMatchObject({
            expected_version: 0,
            amount_minor: 300000,
            period_months: 4,
            reminder_after_days: 7,
            escalation_after_days: 15,
            rationale: "Update the notice timing",
          });
          if (subscriptionPolicyDraftFailures > 0) {
            subscriptionPolicyDraftFailures -= 1;
            return Response.json({ detail: "temporarily unavailable" }, { status: 503 });
          }
          subscriptionPolicy = {
            ...subscriptionDefault,
            policy_id: "00000000-0000-4000-8000-000000000501",
            foundation_organization_id: business.organization_id,
            previous_policy_id: subscriptionDefault.policy_id,
            scope: "foundation",
            state: "draft",
            published_at: null,
            effective_at: body.effective_at,
            reminder_after_days: body.reminder_after_days,
            escalation_after_days: body.escalation_after_days,
            rationale: body.rationale,
          };
          return Response.json(subscriptionPolicy, { status: 201 });
        }
        if (subscriptionPolicy && path === `${subscriptionPoliciesPath}/${subscriptionPolicy.policy_id}/publish` && init?.method === "POST") {
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          expect(JSON.parse(String(init.body))).toEqual({ expected_version: 1 });
          subscriptionPolicy = { ...subscriptionPolicy, state: "published", published_at: "2026-11-29T13:00:00Z" };
          return Response.json(subscriptionPolicy);
        }
        const debitPoliciesPath = "/api/v1/admin/finance/debit-limit-policies";
        if (path === debitPoliciesPath) {
          expect(business.capabilities).toContain("finance.policy.manage");
          return Response.json({
            active_policy: debitPolicy?.state === "published" ? debitPolicy : null,
            items: debitPolicy ? [debitPolicy] : [],
          });
        }
        if (path === `${debitPoliciesPath}/drafts` && init?.method === "POST") {
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          const terms = JSON.parse(String(init.body));
          expect(terms).toEqual({
            expected_version: 0,
            time_zone: "Africa/Nairobi",
            member: { transaction_minor: "450050", daily_minor: "1000000", monthly_minor: "3000000" },
            organization: { transaction_minor: "2500000", daily_minor: "5000000", monthly_minor: "10000000" },
          });
          debitPolicy = {
            policy_id: "00000000-0000-4000-8000-000000000510",
            version: 1,
            state: "draft",
            published_at: null,
            time_zone: terms.time_zone,
            member: terms.member,
            organization: terms.organization,
          };
          return Response.json(debitPolicy, { status: 201 });
        }
        if (debitPolicy && path === `${debitPoliciesPath}/${debitPolicy.policy_id}/publish` && init?.method === "POST") {
          expect(JSON.parse(String(init.body))).toEqual({ expected_version: 1 });
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          debitPolicy = { ...debitPolicy, state: "published", published_at: "2026-11-29T13:00:00Z" };
          return Response.json(debitPolicy);
        }
        if (path === "/api/v1/admin/finance/policies" && init?.method === "GET")
          return Response.json({
            items: [
              {
                policy_id: "00000000-0000-4000-8000-000000000080",
                policy_type: "fee",
                version: 1,
                state: "published",
                effective_at: "2026-11-01T00:00:00Z",
                threshold_minor: "20000",
                rate_basis_points: 200,
                tiers: [],
              },
              {
                policy_id: "00000000-0000-4000-8000-000000000081",
                policy_type: "approval",
                version: 1,
                state: "published",
                effective_at: "2026-11-01T00:00:00Z",
                tiers: [{ minimum_amount_minor: "0", additional_approvals: 0 }],
              },
            ],
          });
        if (path === "/api/v1/client/community")
          return Response.json({
            cbo: { id: groupId, kind: "cbo", name: "Test CBO", parent_id: null },
            group: adminRoleOverride === "group_leader" ? { id: business.organization_id, kind: "group", name: "Test Group", parent_id: groupId } : null,
            membership_state: "active",
            cbo_executive_office: clientExecutiveOffice,
            group_executive_office: adminRoleOverride === "group_leader" ? clientExecutiveOffice : null,
            member_directory_state: adminRoleOverride === "group_leader" ? "available" : "not_in_group",
            members: [],
            next_cursor: null,
          });
        if (path === "/api/v1/admin/community") {
          const assignedOrganizations = (
            adminCommunityOrganizationsSeed ?? workspace.organizations
          ).filter(
            (organization) =>
              url.searchParams.get("kind") === null ||
              organization.kind === url.searchParams.get("kind"),
          );
          const hasCursor = url.searchParams.has("cursor");
          const organizations = paginateAdminCommunity
            ? hasCursor
              ? assignedOrganizations.slice(1)
              : assignedOrganizations.slice(0, 1)
            : assignedOrganizations;
          return Response.json({
            role: adminRoleOverride as "platform_admin" | "foundation_admin" | "branch_admin" | "cbo_admin" | "group_leader",
            scope: platformAdmin ? null : {
              id: business.organization_id,
              kind: adminRoleOverride === "cbo_admin"
                ? "cbo"
                : adminRoleOverride === "group_leader"
                  ? "group"
                  : adminRoleOverride === "branch_admin"
                    ? "branch"
                    : "foundation",
              name: "Test Foundation",
              parent_id: null,
              state: "active",
              version: 1,
              contact_name: null,
              contact_email: null,
              contact_phone: null,
              contact_public: false,
            },
            organizations,
            next_cursor:
              paginateAdminCommunity && !hasCursor && assignedOrganizations.length > 1
                ? "00000000-0000-4000-8000-000000000098"
                : null,
          });
        }
        if (path === "/api/v1/admin/community/approvals") {
          const requestedOrganizationId = url.searchParams.get("organization_id");
          if (adminCommunityOrganizationsSeed) {
            expect(
              adminCommunityOrganizationsSeed.some(
                (organization) => organization.id === requestedOrganizationId,
              ),
            ).toBe(true);
          } else {
            expect(requestedOrganizationId).toBe(business.organization_id);
          }
          if (requestedOrganizationId) approvalOrganizationIds.push(requestedOrganizationId);
          const requestedOrganization = adminCommunityOrganizationsSeed?.find(
            (organization) => organization.id === requestedOrganizationId,
          );
          const groupScope = requestedOrganization?.kind === "group" || adminRoleOverride === "group_leader";
          return Response.json({
            organization_id: requestedOrganizationId,
            memberships: membershipApproved || groupScope ? [] : [
              {
                membership_id: "00000000-0000-4000-8000-000000000070",
                display_name: "Persephone Member",
                organization_id: requestedOrganizationId,
                organization_name: requestedOrganization?.name ?? "Owned organization",
                decision_type: "cbo_admission",
                state: "pending",
                version: 1,
                starts_at: "2026-11-01T00:00:00Z",
              },
            ],
            placement_requests: groupScope ? [
              {
                request_id: "00000000-0000-4000-8000-000000000073",
                membership_id: "00000000-0000-4000-8000-000000000070",
                display_name: "Persephone Member",
                organization_id: requestedOrganizationId,
                organization_name: requestedOrganization?.name ?? "Owned organization",
                state: "pending",
                version: 1,
                created_at: "2026-11-01T00:00:00Z",
                source_group_id: "00000000-0000-4000-8000-000000000021",
                source_group_name: "Source Group",
              },
            ] : [],
            next_cursor: null,
            next_placement_request_cursor: null,
          });
        }
        if (path === "/api/v1/admin/community/approvals/00000000-0000-4000-8000-000000000070/decision") {
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({ decision: "approve", expected_version: 1 });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toBeTruthy();
          membershipApproved = true;
          return Response.json({ membership_id: "00000000-0000-4000-8000-000000000070", state: "active", version: 2 });
        }
        if (path === "/api/v1/admin/community/staff") {
          expect(url.searchParams.get("organization_id")).toBe(business.organization_id);
          expect(url.searchParams.get("limit")).toBe("50");
          return Response.json({
            organization_id: business.organization_id,
            assignments: [
              {
                assignment_id: "00000000-0000-4000-8000-000000000060",
                user_id: "00000000-0000-4000-8000-000000000061",
                display_name: "Ruth Staff",
                email: "ruth@example.test",
                organization_id: staffRoleChanged?.organization_id ?? business.organization_id,
                organization_name: staffRoleChanged ? "Test Foundation" : "Owned organization",
                role: staffRoleChanged?.role ?? (adminRoleOverride === "cbo_admin" ? "group_leader" : "branch_admin"),
                state: staffRevoked ? "revoked" : "active",
                version: staffRevoked || staffRoleChanged ? 2 : 1,
                starts_at: "2026-11-01T00:00:00Z",
                expires_at: null,
              },
            ],
            next_cursor: null,
          });
        }
        if (path === "/api/v1/admin/community/staff/00000000-0000-4000-8000-000000000060/revoke") {
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({ expected_version: 1 });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toBeTruthy();
          staffRevoked = true;
          return Response.json({
            assignment_id: "00000000-0000-4000-8000-000000000060",
            user_id: "00000000-0000-4000-8000-000000000061",
            organization_id: business.organization_id,
            role: "branch_admin",
            state: "revoked",
            version: 2,
          });
        }
        if (path === "/api/v1/admin/community/staff/00000000-0000-4000-8000-000000000060/role-change") {
          expect(init?.method).toBe("POST");
          const body = JSON.parse(String(init?.body)) as { expected_version: number; organization_id: string; role: string };
          expect(body).toEqual({
            expected_version: 1,
            organization_id: business.organization_id,
            role: "foundation_admin",
          });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          staffRoleChanged = { organization_id: body.organization_id, role: body.role };
          return Response.json({
            assignment_id: "00000000-0000-4000-8000-000000000060",
            user_id: "00000000-0000-4000-8000-000000000061",
            organization_id: body.organization_id,
            role: body.role,
            state: "active",
            version: 2,
          });
        }
        if (path === "/api/v1/admin/community/people") {
          expect(url.searchParams.get("organization_id")).toBe(business.organization_id);
          expect(url.searchParams.get("limit")).toBe("50");
          return Response.json({
            organization_id: business.organization_id,
            memberships: [
              {
                membership_id: "00000000-0000-4000-8000-000000000070",
                display_name: "Nia Member",
                cbo_id: business.organization_id,
                cbo_name: adminRoleOverride === "cbo_admin" ? "Current CBO" : "Owned organization",
                group_id: adminRoleOverride === "cbo_admin" ? "00000000-0000-4000-8000-000000000021" : null,
                organization_name: adminRoleOverride === "cbo_admin" ? "Current Group" : "Owned organization",
                state: membershipState,
                version: membershipVersion,
                starts_at: "2026-11-01T00:00:00Z",
                expires_at: null,
                executive_appointment_id: executiveOffice ? appointmentId : null,
                executive_office: executiveOffice,
                executive_version: executiveOffice ? 1 : null,
              },
              ...(adminRoleOverride === "group_leader" ? [{
                membership_id: "00000000-0000-4000-8000-000000000071",
                display_name: "Zeus Member",
                cbo_id: business.organization_id,
                cbo_name: "Owned CBO",
                group_id: business.organization_id,
                organization_name: "Owned organization",
                state: "active",
                version: 1,
                starts_at: "2026-11-01T00:00:00Z",
                expires_at: null,
                executive_appointment_id: null,
                executive_office: null,
                executive_version: null,
              }] : []),
            ],
            next_cursor: null,
          });
        }
        if (path === "/api/v1/admin/community/people/00000000-0000-4000-8000-000000000070/end") {
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({ expected_version: membershipVersion });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toBeTruthy();
          membershipState = "revoked";
          membershipVersion += 1;
          return Response.json({
            membership_id: "00000000-0000-4000-8000-000000000070",
            state: "revoked",
            version: membershipVersion,
          });
        }
        if (
          path === "/api/v1/admin/community/people/00000000-0000-4000-8000-000000000070/suspend" ||
          path === "/api/v1/admin/community/people/00000000-0000-4000-8000-000000000070/reactivate"
        ) {
          const suspending = path.endsWith("/suspend");
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({ expected_version: membershipVersion });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toBeTruthy();
          membershipState = suspending ? "suspended" : "active";
          membershipVersion += 1;
          return Response.json({
            membership_id: "00000000-0000-4000-8000-000000000070",
            state: membershipState,
            version: membershipVersion,
          });
        }
        if (path === "/api/v1/admin/community/people/00000000-0000-4000-8000-000000000070/group-transfers") {
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({
            destination_group_id: "00000000-0000-4000-8000-000000000020",
            expected_version: 1,
          });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          return Response.json({
            request_id: "00000000-0000-4000-8000-000000000074",
            membership_id: "00000000-0000-4000-8000-000000000070",
            state: "pending",
            version: 1,
            source_group_id: "00000000-0000-4000-8000-000000000021",
            destination_group_id: "00000000-0000-4000-8000-000000000020",
          }, { status: 201 });
        }
        if (path === `/api/v1/admin/community/organizations/${business.organization_id}/executives/00000000-0000-4000-8000-000000000070`) {
          expect(init?.method).toBe("PUT");
          expect(JSON.parse(String(init?.body))).toEqual({
            office: "chairperson",
            expected_version: null,
          });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toBeTruthy();
          executiveOffice = "chairperson";
          return Response.json({
            appointment_id: appointmentId,
            membership_id: "00000000-0000-4000-8000-000000000070",
            organization_id: business.organization_id,
            office: "chairperson",
            state: "active",
            version: 1,
          });
        }
        if (path === `/api/v1/admin/community/executives/${appointmentId}/demote`) {
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({ expected_version: 1 });
          executiveOffice = null;
          return Response.json({
            appointment_id: appointmentId,
            membership_id: "00000000-0000-4000-8000-000000000070",
            organization_id: business.organization_id,
            office: "chairperson",
            state: "revoked",
            version: 2,
          });
        }
        throw new Error(`Unexpected dashboard request: ${path}`);
      },
    });
    function content(name: keyof Routes) {
      const Route = routes[name];
      if (!Route) throw new Error(`Missing test route: ${name}`);
      return (
        <MobileAppearanceProvider>
          <MobileSessionProvider
            audience={providerAudience}
            services={services}
          >
            <Route />
          </MobileSessionProvider>
        </MobileAppearanceProvider>
      );
    }
    const screen = await render(content(destination));
    return {
      profilePhotoRevisions,
      screen,
      requests,
      savingsKeys,
      sharePurchaseKeys,
      subscriptionPolicyDraftKeys,
      setSubscriptionPolicyDraftFailures: (count: number) => {
        subscriptionPolicyDraftFailures = count;
      },
      queryStrings,
      recipientLookupRequests,
      growProgramProposals,
      growPaymentRequests,
      growPaymentEvents,
      acceptedGrowPaymentCount: () => acceptedGrowPaymentKeys.size,
      readGrowPaymentIntent: () => [...secureStoreItems.entries()].find(([key]) => key.includes("goal-payment.v1"))?.[1] ?? null,
      setSecureStoreDeleteFailure: (failure: boolean) => {
        secureStoreDeleteFailure = failure;
      },
      setIdempotencyKey: (key: string) => {
        jest.mocked(randomUUID).mockImplementation(() => key);
      },
      setGoalPaymentIntentOnNextPost: (intent: Record<string, unknown>) => {
        goalPaymentIntentOnNextPost = intent;
      },
      setGoalPaymentIntentOnNextRead: (intent: Record<string, unknown>) => {
        goalPaymentIntentOnNextRead = intent;
      },
      depositRequestKeys,
      fixedDepositRolloverKeys,
      fixedDepositRolloverReadCount: () => requests.filter((path) => path.endsWith("/rollover")).length,
      seedFixedDeposit: () => { fixedDepositPosted = true; },
      settleRolloverToWalletOnNextRead: () => { settleRolloverToWalletOnRead = true; },
      skipFirstRolloverAuthorizationFailure: () => { failFirstRolloverAuthorization = false; },
      failNextFixedDepositRolloverRead: () => { fixedDepositRolloverReadFailures += 1; },
      conflictNextRolloverAuthorizationAndFailRead: () => {
        fixedDepositRolloverConflictNextAuthorize = true;
        fixedDepositRolloverReadFailures += 1;
      },
      holdNextClientTotpProof: () => { holdNextClientTotpProof = true; },
      releaseClientTotpProof: () => { releaseClientTotpProof?.(); releaseClientTotpProof = null; },
      acceptedDepositCount: () => acceptedDeposits.size,
      financeMutationKeys,
      growReleaseApprovalKeys,
      acceptedFinanceMutationCount: () => acceptedClientFinanceRequests.size + acceptedBranchTransfers.size,
      approvalOrganizationIds,
      setLogoutFailure: (failure: boolean) => {
        logoutFailure = failure;
      },
      setAdminKycQueueFailure: (failure: boolean) => {
        adminKycQueueFailure = failure;
      },
      setAdminKycReadFailure: (subject: string | null) => {
        adminKycReadFailureSubjectId = subject;
      },
      setFinanceUnavailable: (unavailable: boolean) => {
        financeUnavailableNow = unavailable;
      },
      setAdminGrowReleaseHeldForReview: (held: boolean) => {
        adminGrowReleaseHeldForReview = held;
      },
      denyWalletDebit: () => { denyWalletDebit = true; },
      setUnverifiedWithdrawalAt: (stage: "quote" | "request" | null) => {
        unverifiedWithdrawalAt = stage;
      },
      setFinanceTimeoutAfterAcceptance: (operation: "deposit" | "branch_transfer" | "client_request" | "contribution_request" | "grow_release") => {
        financeTimeoutAfterAcceptance = operation;
      },
      setGrowPaymentTimeoutAfterAcceptance: () => {
        growPaymentResponseStatuses = [503];
      },
      setGrowPaymentResponseStatuses: (statuses: number[]) => {
        growPaymentResponseStatuses = [...statuses];
      },
      setClientTransferPosted: (posted: boolean) => {
        clientTransferPosted = posted;
      },
      settleAcceptedDeposit: () => {
        for (const [key, deposit] of acceptedDeposits) {
          acceptedDeposits.set(key, {
            ...deposit,
            state: "settled",
            provider_receipt_id: "TEST-RECEIPT-1",
            settled_at: "2026-11-17T10:01:00Z",
          });
        }
      },
      navigate: async (
        name: keyof Routes,
        params: Record<string, string> = {},
      ) => {
        setRouteParams?.(params);
        await act(async () => {
          screen.rerender(content(name));
        });
      },
      remount: async () => {
        screen.unmount();
        return await render(content(destination));
      },
    };
  }

  it("navigates all five tabs with the correct selected destination and opens notifications", async () => {
    const { screen, navigate, requests } = await mount();
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Home" })).toBeTruthy(),
    );
    expect(
      screen.getAllByRole("tab").map((tab) => tab.props.accessibilityLabel),
    ).toEqual(
      audience === "client"
        ? ["Home", "Finance", "Grow", "Community", "Settings"]
        : ["Home", "People", "Action", "Finance", "Settings"],
    );
    const tabRoutes =
      audience === "client"
        ? ([
            ["finance", "Finance", "/finance"],
            ["community", "Community", "/community"],
            ["grow", "Grow", "/grow"],
            ["settings", "Settings", "/settings"],
            ["home", "Home", "/member"],
          ] as const)
        : ([
            ["community", "People", "/community"],
            ["finance", "Finance", "/finance"],
            ["settings", "Settings", "/settings"],
            ["home", "Home", "/workspace"],
          ] as const);
    for (const [tab, label, path] of tabRoutes) {
      await fireEvent.press(screen.getByRole("tab", { name: label }));
      expect(replace).toHaveBeenLastCalledWith(path);
      await navigate(tab);
      await waitFor(() =>
        expect(
          screen
            .getAllByRole("tab", { name: label })
            .some((tab) => tab.props.accessibilityState?.selected === true),
        ).toBe(true),
      );
      if (tab === "community") {
        await waitFor(() =>
          expect(
            screen.getByText(
              audience === "client" ? "My membership" : "Branches",
            ),
          ).toBeTruthy(),
        );
      }
    }
    await fireEvent.press(
      screen.getByRole("button", { name: "Open notifications" }),
    );
    expect(replace).toHaveBeenLastCalledWith("/notifications");
    await navigate("notifications");
    await waitFor(() =>
          expect(screen.getByText("3 unread notifications")).toBeTruthy(),
    );
    expect(requests).toContain(`/api/v1/${audience}/notifications`);
    const foundationSubscriptionPath = "/api/v1/admin/finance/foundations/00000000-0000-4000-8000-000000000003/cbo-subscription-policies";
    if (audience === "admin") expect(requests).toContain(foundationSubscriptionPath);
    expect(
      screen.getByRole("tab", { name: "Settings" }).props
        .accessibilityState.selected,
    ).toBe(true);
    expect(
      requests.every((path) =>
        [
          "/api/v1/auth/session",
          audience === "client"
            ? "/api/v1/client/home"
            : "/api/v1/admin/workspace",
          `/api/v1/${audience}/finance`,
          ...(audience === "admin" ? [foundationSubscriptionPath] : []),
          ...(audience === "client"
            ? ["/api/v1/client/grow/contribution-programs", "/api/v1/client/grow/contribution-invitations", "/api/v1/client/finance/contributions"]
            : ["/api/v1/admin/grow/contribution-programs"]),
          ...(audience === "client"
            ? [
                "/api/v1/client/finance/transfer-destinations",
                "/api/v1/client/finance/recipients",
                "/api/v1/client/finance/requests",
                "/api/v1/client/finance/group-penalties",
                "/api/v1/client/finance/activation-fee",
                "/api/v1/client/finance/activation-fee/recoveries",
                "/api/v1/client/finance/loan-guarantee-offers",
              ]
            : []),
          `/api/v1/${audience}/community`,
          ...(audience === "admin" ? ["/api/v1/admin/community/people"] : []),
          `/api/v1/${audience}/identity-links/pending`,
          `/api/v1/${audience}/identity-links/linked`,
          `/api/v1/${audience}/notifications`,
        ].includes(path),
      ),
    ).toBe(true);
  }, 15000);

  it("shows the compact role, workspace, notifications and profile header", async () => {
    const { screen } = await mount();
    await waitFor(() => expect(screen.getByTestId("business-workspace-name")).toHaveTextContent("Owned organization"));
    expect(screen.getByLabelText("Undugu Vero logo")).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: "Open workspace switcher",
        value: { text: /^(Foundation|Branch|CBO|Group) · Owned organization$/ },
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Open profile" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Open notifications" }),
    ).toBeEnabled();
    expect(screen.getByText("GK")).toBeTruthy();
    if (audience === "admin") {
      await fireEvent.press(screen.getByRole("tab", { name: "Action" }));
      expect(screen.getByText("Quick actions")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Invite staff" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Grow programs" })).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Grow programs" }));
      expect(replace).toHaveBeenLastCalledWith("/grow");
    }
  }, 15000);

  it("shows the synthetic staging balance notice only in Settings", async () => {
    const previous = process.env.EXPO_PUBLIC_UVSE_PRESENTATION;
    process.env.EXPO_PUBLIC_UVSE_PRESENTATION = "1";
    try {
      const { screen, navigate } = await mount("home");
      await waitFor(() => expect(screen.getByRole("tab", { name: "Settings" })).toBeTruthy());
      expect(screen.queryByText("Staging demo · Synthetic balances")).toBeNull();
      await navigate("settings");
      await waitFor(() => expect(screen.getByText("Staging demo · Synthetic balances")).toBeTruthy());
    } finally {
      if (previous === undefined) delete process.env.EXPO_PUBLIC_UVSE_PRESENTATION;
      else process.env.EXPO_PUBLIC_UVSE_PRESENTATION = previous;
    }
  });

  it("uses the same treatment for secondary navigation tabs", async () => {
    const { screen } = await mount();
    expect(screen.queryByTestId(/navigation-feature-/)).toBeNull();
    for (const label of ["Finance", "Settings", audience === "client" ? "Grow" : "Action"]) {
      expect(within(screen.getByRole("tab", { name: label })).getByTestId("nativekit-icon-666666")).toBeTruthy();
    }
  });

  it("applies wallet amount privacy to Home activity rows and details", async () => {
    const { screen } = await mount("home", audience, false, audience === "admin" ? "cbo_admin" : "foundation_admin");
    const visibleRow = /^Internal transfer, \+ KES 23\.00, Completed/;
    await waitFor(() => expect(screen.getByRole("button", { name: visibleRow })).toBeTruthy());

    await fireEvent.press(screen.getByRole("button", { name: "Hide wallet amounts" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: visibleRow })).toBeNull());
    const hiddenRow = screen.getByRole("button", { name: /^Internal transfer, amount hidden, Completed/i });
    await fireEvent.press(hiddenRow);

    expect(screen.getByText("Transaction reference")).toBeTruthy();
    expect(screen.getByText("Recorded timestamp")).toBeTruthy();
    expect(screen.getByText("Activity: internal_transfer.settled")).toBeTruthy();
    expect(screen.getByText("2026-11-02T00:00:00Z")).toBeTruthy();
    expect(screen.getByText("00000000-0000-4000-8000-000000000091")).toBeTruthy();
    expect(screen.getByText("Amount hidden")).toBeTruthy();
    expect(screen.queryByText(/KES 23\.00/)).toBeNull();
  });

  if (audience === "client") {
    it("shares the API wallet, clipboard action and amount visibility between Home and Finance", async () => {
      const { screen, navigate } = await mount();
      await waitFor(() => expect(screen.getByLabelText("KES 200.00 available")).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Copy account number" }));
      expect(setStringAsync).toHaveBeenCalledWith("A1B2-C3D4-E5F6-G7H8");
      expect(screen.getByText("Account number copied")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Hide wallet amounts" }));
      expect(screen.getAllByLabelText("Amount hidden")).toHaveLength(4);

      await navigate("finance");
      await waitFor(() => expect(screen.getAllByLabelText("Amount hidden")).toHaveLength(4));
      await fireEvent.press(screen.getByRole("button", { name: "Show wallet amounts" }));
      expect(screen.getByLabelText("KES 200.00 available")).toBeTruthy();
    }, 15000);

    it("does not update reversal state repeatedly while Client finance requests are loading", async () => {
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      try {
        const { screen, requests } = await mount(
          "finance",
          "client",
          false,
          "foundation_admin",
          null,
          false,
          false,
          [],
          [],
          [],
          [],
          false,
          null,
          false,
          true,
        );
        await waitFor(() =>
          expect(requests).toContain("/api/v1/client/finance/requests"),
        );
        await waitFor(() => expect(screen.getByRole("tab", { name: "Home" })).toBeTruthy());
        expect(
          consoleError.mock.calls.flat().map(String).join(" "),
        ).not.toContain("Maximum update depth exceeded");
      } finally {
        consoleError.mockRestore();
      }
    });

    it("shows API-backed personal finance on Home and routes Send and Withdraw to Finance", async () => {
      const { screen, navigate } = await mount();
      await waitFor(() =>
        expect(screen.getByLabelText("KES 200.00 available")).toBeTruthy(),
      );
      expect(screen.getAllByText("Money in")).toHaveLength(1);
      expect(screen.getByText("Money out")).toBeTruthy();
      expect(screen.queryByText("Posted")).toBeNull();
      expect(screen.queryByText("Reserved")).toBeNull();
      expect(screen.getByText("Internal transfer")).toBeTruthy();
      expect(screen.getByRole("button", { name: /^Internal transfer, \+ KES 23\.00,/ })).toBeTruthy();
      expect(screen.getByRole("button", { name: /^Send\./ })).toBeEnabled();
      expect(screen.getByRole("button", { name: /Withdraw/ })).toBeEnabled();
      expect(screen.getByRole("button", { name: /My goals/ })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Contribute" })).toBeEnabled();
      expect(screen.queryByText("School fees savings")).toBeNull();
      expect(screen.queryByText("12,450")).toBeNull();
      expect(screen.queryByRole("button", { name: /Top up/ })).toBeNull();

      await fireEvent.press(screen.getByRole("button", { name: /^Send\./ }));
      expect(replace).toHaveBeenLastCalledWith({
        pathname: "/finance",
        params: { financeAction: "transfer" },
      });
      await navigate("finance", { financeAction: "transfer" });
      await waitFor(() =>
        expect(screen.getByText("Step 1 of 4 · Choose source wallet")).toBeTruthy(),
      );
      await navigate("home");
      await waitFor(() => expect(screen.getByLabelText("Quick access")).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: /My goals/ }));
      expect(replace).toHaveBeenLastCalledWith("/grow");
      await fireEvent.press(screen.getByRole("button", { name: "Contribute" }));
      expect(replace).toHaveBeenLastCalledWith({ pathname: "/grow", params: { growCategory: "contributions" } });
      await navigate("grow", { growCategory: "contributions" });
      await waitFor(() => expect(screen.getByText("Community contributions")).toBeTruthy());
    });

    it("does not invent a zero balance when the Client finance summary is unavailable", async () => {
      const { screen } = await mount("home", "client", false, "foundation_admin", null, false, true);
      await waitFor(() =>
        expect(screen.getByText("Finance summary unavailable")).toBeTruthy(),
      );
      expect(screen.queryByLabelText("KES 0.00 available")).toBeNull();
    });

    it("keeps contribution programs out of Finance and exposes them in Grow", async () => {
      const finance = await mount("finance");
      await waitFor(() => expect(finance.screen.getByText("Available balance")).toBeTruthy());
      expect(finance.screen.queryByText("Contribution obligations")).toBeNull();
      expect(finance.screen.queryByText("Create contribution obligation")).toBeNull();

      const grow = await mount("grow");
      await waitFor(() => expect(grow.screen.getByText("Your personal goals")).toBeTruthy());
      expect(grow.screen.getByRole("tab", { name: "Contributions" })).toBeTruthy();
      expect(grow.requests).toContain("/api/v1/client/grow/contribution-programs");
      expect(grow.screen.getByText("No community goals are active yet.")).toBeTruthy();
      expect(grow.screen.getByRole("button", { name: "Start a personal goal" })).toBeTruthy();
      expect(grow.screen.queryByText("Step 1 of 3")).toBeNull();
    });

    it("matches the five Client Grow tabs and opens the read-only investment catalogue", async () => {
      const { screen } = await mount("grow");
      await waitFor(() => expect(screen.getByText("Your personal goals")).toBeTruthy());

      expect(screen.getByRole("tab", { name: "Programs" })).toBeTruthy();
      expect(screen.getByRole("tab", { name: /Goals/ })).toBeTruthy();
      expect(screen.getByRole("tab", { name: "Rotations" })).toBeTruthy();
      expect(screen.getByRole("tab", { name: "Contributions" })).toBeTruthy();
      expect(screen.getByRole("tab", { name: "Investments" })).toBeTruthy();
      expect(screen.queryByRole("tab", { name: /Invitations/ })).toBeNull();

      await fireEvent.press(screen.getByRole("button", { name: "Open Grow actions" }));
      await fireEvent.press(screen.getByRole("button", { name: "Browse Investments" }));
      expect(screen.getByText("Investment catalogue")).toBeTruthy();
      expect(screen.getByText(/investment transactions are unavailable/i)).toBeTruthy();
      expect(await screen.findByText("No published opportunities")).toBeTruthy();
      expect(screen.getByRole("tab", { name: "Investments" }).props.accessibilityState.selected).toBe(true);

      await fireEvent.press(screen.getByRole("tab", { name: "Programs" }));
      expect(screen.getByRole("tab", { name: "Programs" }).props.accessibilityState.selected).toBe(true);
      expect(screen.getByText("No community programs are active yet.")).toBeTruthy();

      await fireEvent.press(screen.getByRole("tab", { name: "Contributions" }));
      expect(screen.getByText("Community contributions")).toBeTruthy();
      expect(screen.getByText("There are no community contribution requests in your active CBO or Group workspace.")).toBeTruthy();

      await fireEvent.press(screen.getByRole("button", { name: "Open Grow actions" }));
      await fireEvent.press(screen.getByRole("button", { name: "New goal" }));
      expect(screen.getByText("Create a personal goal")).toBeTruthy();
      expect(screen.getByText("Step 1 of 3")).toBeTruthy();
    });

    it("lets a Client request to join a contribution and read private payment history", async () => {
      const obligation: ContributionObligationView = {
        obligation_id: "00000000-0000-4000-8000-000000000140",
        organization_id: "00000000-0000-4000-8000-000000000020",
        organization_kind: "group",
        title: "School contribution",
        description: "Books and learning supplies",
        currency: "KES",
        target_minor: "10000",
        paid_minor: "0",
        remaining_minor: "10000",
        due_at: "2026-11-30T20:59:59Z",
        enrollment_required: true,
        subscription_state: "not_subscribed",
        assigned_minor: null,
        member_paid_minor: "0",
        member_remaining_minor: null,
        can_pay: false,
        state: "open",
        version: 1,
        created_at: "2026-11-18T10:00:00Z",
      };
      const { screen, requests } = await mount(
        "grow", "client", false, "foundation_admin", null, false, false, [obligation],
      );
      await waitFor(() => expect(screen.getByText("Your personal goals")).toBeTruthy());
      await fireEvent.press(screen.getByRole("tab", { name: "Contributions" }));
      expect(screen.getByText("School contribution")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Show my payment history" }));
      await waitFor(() => expect(screen.getByText("No payments yet.")).toBeTruthy());
      expect(requests).toContain("/api/v1/client/finance/contributions/00000000-0000-4000-8000-000000000140/payments");

      await fireEvent.press(screen.getByRole("button", { name: "Request to join" }));
      await waitFor(() => expect(screen.getByText("Your request to join was sent to the contribution Admin.")).toBeTruthy());
      expect(requests).toContain("/api/v1/client/finance/contributions/00000000-0000-4000-8000-000000000140/join");
      expect(screen.getByText("Your request to join is waiting for Admin review.")).toBeTruthy();
    });

    it("lets a regular Client quote an approved contribution payment to their organization wallet", async () => {
      const obligation: ContributionObligationView = {
        obligation_id: "00000000-0000-4000-8000-000000000140",
        organization_id: "00000000-0000-4000-8000-000000000020",
        organization_kind: "group",
        title: "School contribution",
        description: null,
        currency: "KES",
        target_minor: "10000",
        paid_minor: "0",
        remaining_minor: "10000",
        due_at: "2026-11-30T20:59:59Z",
        enrollment_required: true,
        subscription_state: "active",
        assigned_minor: "1000",
        member_paid_minor: "0",
        member_remaining_minor: "1000",
        can_pay: true,
        state: "open",
        version: 1,
        created_at: "2026-11-18T10:00:00Z",
      };
      const { screen, requests } = await mount(
        "grow", "client", false, "foundation_admin", null, false, false, [obligation],
      );
      await waitFor(() => expect(screen.getByText("Your personal goals")).toBeTruthy());
      await fireEvent.press(screen.getByRole("tab", { name: "Contributions" }));
      await fireEvent.press(screen.getByRole("button", { name: /Pay contribution/ }));
      await fireEvent.press(screen.getByRole("button", { name: "Get quote" }));
      await waitFor(() => expect(screen.getByText("Review contribution payment")).toBeTruthy());
      expect(requests).toContain("/api/v1/client/finance/transfer-destinations");
      expect(requests).toContain("/api/v1/client/finance/quotes");
      expect(screen.queryByText("The contribution wallet is unavailable for your current membership.")).toBeNull();
    });

    it("retries an accepted contribution payment with the same request key and fresh authenticator proof", async () => {
      const obligation: ContributionObligationView = {
        obligation_id: "00000000-0000-4000-8000-000000000140",
        organization_id: "00000000-0000-4000-8000-000000000020",
        organization_kind: "group",
        title: "School contribution",
        description: null,
        currency: "KES",
        target_minor: "10000",
        paid_minor: "0",
        remaining_minor: "10000",
        due_at: "2026-11-30T20:59:59Z",
        enrollment_required: true,
        subscription_state: "active",
        assigned_minor: "1000",
        member_paid_minor: "0",
        member_remaining_minor: "1000",
        can_pay: true,
        state: "open",
        version: 1,
        created_at: "2026-11-18T10:00:00Z",
      };
      const { screen, requests, financeMutationKeys, acceptedFinanceMutationCount, setFinanceTimeoutAfterAcceptance } = await mount(
        "grow", "client", false, "foundation_admin", "chairperson", false, false, [obligation],
      );
      await waitFor(() => expect(screen.getByText("Your personal goals")).toBeTruthy());
      await fireEvent.press(screen.getByRole("tab", { name: "Contributions" }));
      await fireEvent.press(screen.getByRole("button", { name: /Pay contribution/ }));
      expect(screen.getByLabelText("Amount (KES)").props.value).toBe("10.00");
      await fireEvent.press(screen.getByRole("button", { name: "Get quote" }));
      await waitFor(() => expect(screen.getByText("Review contribution payment")).toBeTruthy());
      await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
      setFinanceTimeoutAfterAcceptance("contribution_request");
      await fireEvent.press(screen.getByRole("button", { name: "Confirm payment" }));
      await waitFor(() => expect(screen.getByText(/could not confirm whether this payment was accepted/i)).toBeTruthy());
      expect(screen.getByLabelText("Authenticator code").props.value).toBe("");
      expect(screen.getByRole("button", { name: "Retry same payment" })).toBeDisabled();
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
      await fireEvent.press(screen.getByRole("button", { name: "Retry same payment" }));
      await waitFor(() => expect(screen.getByText("Your contribution payment was posted.")).toBeTruthy());
      expect(financeMutationKeys).toHaveLength(2);
      expect(financeMutationKeys[1]).toBe(financeMutationKeys[0]);
      expect(acceptedFinanceMutationCount()).toBe(1);
      expect(requests).toContain("/api/v1/security/client/totp/prove");
    });

    it("submits a guided personal goal from Grow for scoped Admin review", async () => {
      const { screen, requests, growProgramProposals } = await mount("grow");
      await waitFor(() => expect(screen.getByText("Your personal goals")).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Start a personal goal" }));
      expect(screen.getByText("Create a personal goal")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Organization goal" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Merry-go-round" })).toBeNull();
      await fireEvent.changeText(screen.getByLabelText("Goal name"), "School fees");
      await fireEvent.changeText(screen.getByLabelText("What are you saving toward?"), "Term fees");
      await fireEvent.press(screen.getByRole("button", { name: "Next" }));
      await fireEvent.changeText(screen.getByLabelText("Target amount (KES)"), "100.00");
      expect(screen.getByRole("button", { name: "Review" })).toBeDisabled();
      expect(screen.getByLabelText("Deadline (YYYY-MM-DD)")).toHaveProp("placeholder", "YYYY-MM-DD");
      await fireEvent.changeText(screen.getByLabelText("Deadline (YYYY-MM-DD)"), "2026-12-31");
      await fireEvent.press(screen.getByRole("button", { name: "Monthly" }));
      await fireEvent.press(screen.getByRole("button", { name: "Review" }));
      expect(screen.getByText("Target: KES 100.00")).toBeTruthy();
      expect(screen.getByText("Repeats: monthly")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Submit goal" }));
      await waitFor(() => expect(screen.getByText("Your goal was submitted for Admin review.")).toBeTruthy());
      expect(requests).toContain("/api/v1/client/grow/contribution-programs");
      expect(growProgramProposals[0]).toMatchObject({ funding_mode: "fixed_total" });
    });

    it("uses the server allowance and posts a reviewed personal-goal withdrawal", async () => {
      const goal: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000766",
        scope_organization_id: "00000000-0000-4000-8000-000000000004",
        program_type: "personal_goal", funding_mode: "fixed_total", title: "Lab personal goal",
        target_minor: "12000", collected_minor: "3000", due_at: "2026-12-31T00:00:00Z", state: "active", version: 1,
        cycle_id: "00000000-0000-4000-8000-000000000767", cycle_state: "active", cycle_version: 1,
        can_request_end: true,
      };
      const { screen, requests } = await mount("grow", "client", false, "foundation_admin", null, false, false, [], [], [goal]);
      await fireEvent.press(await screen.findByText("Lab personal goal"));
      await fireEvent.press(await screen.findByRole("button", { name: "Withdraw from goal" }));
      expect(await screen.findByText("Remaining withdrawals in 2026 · 2")).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText("Goal withdrawal amount"), "31");
      expect(screen.getByRole("button", { name: "Review withdrawal" })).toBeDisabled();
      await fireEvent.changeText(screen.getByLabelText("Goal withdrawal amount"), "2");
      await fireEvent.press(screen.getByRole("button", { name: "Review withdrawal" }));
      expect(screen.getByText("To your personal wallet · KES 2.00")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Confirm goal withdrawal" })).toBeDisabled();
      await fireEvent.changeText(screen.getByLabelText("Goal withdrawal Wallet PIN"), "123456");
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "987654");
      await fireEvent.press(screen.getByRole("button", { name: "Confirm goal withdrawal" }));
      expect(await screen.findByText("Goal withdrawal posted")).toBeTruthy();
      expect(screen.getByText("Goal balance · KES 28.00")).toBeTruthy();
      expect(requests).toContain("/api/v1/security/client/totp/prove");
    });

    it("lets a Client choose matched-per-participant funding and reviews the base target", async () => {
      if (audience !== "client") return;
      const { screen, growProgramProposals } = await mount("grow");
      await waitFor(() => expect(screen.getByText("Your personal goals")).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Start a personal goal" }));
      await fireEvent.changeText(screen.getByLabelText("Goal name"), "School fees");
      await fireEvent.changeText(screen.getByLabelText("What are you saving toward?"), "Term fees");
      await fireEvent.press(screen.getByRole("button", { name: "Next" }));
      await fireEvent.press(screen.getByRole("button", { name: "Matched per participant" }));
      expect(screen.getByText(/Each Admin-approved participant adds their assigned amount to the target/)).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText("Target amount (KES)"), "100.00");
      await fireEvent.changeText(screen.getByLabelText("Deadline (YYYY-MM-DD)"), "2026-12-31");
      await fireEvent.press(screen.getByRole("button", { name: "Monthly" }));
      await fireEvent.press(screen.getByRole("button", { name: "Review" }));
      expect(screen.getByText("Base target: KES 100.00")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Submit goal" }));
      await waitFor(() => expect(screen.getByText("Your goal was submitted for Admin review.")).toBeTruthy());
      expect(growProgramProposals[0]).toMatchObject({
        program_type: "personal_goal",
        funding_mode: "matched_per_participant",
        target_minor: "10000",
      });
    });

    it("lets a CBO Executive propose an organization goal in the active CBO scope", async () => {
      const { screen, requests, growProgramProposals } = await mount("grow", "client", false, "cbo_admin", "chairperson");
      await waitFor(() => expect(screen.getByText("Your personal goals")).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Start a goal" }));
      expect(screen.getByRole("button", { name: "Organization goal" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Merry-go-round" })).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Organization goal" }));
      expect(screen.getByText("Propose an organization goal")).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText("Goal name"), "Community roof");
      await fireEvent.changeText(screen.getByLabelText("What are you saving toward?"), "Repair the shared roof");
      await fireEvent.press(screen.getByRole("button", { name: "Next" }));
      await fireEvent.changeText(screen.getByLabelText("Target amount (KES)"), "250.00");
      await fireEvent.changeText(screen.getByLabelText("Deadline (YYYY-MM-DD)"), "2026-12-31");
      await fireEvent.press(screen.getByRole("button", { name: "Review" }));
      expect(screen.getByText("Organization goal · Community roof")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Submit goal" }));
      await waitFor(() => expect(screen.getByText("Your goal was submitted for Admin review.")).toBeTruthy());
      expect(requests).toContain("/api/v1/client/grow/contribution-programs");
      expect(growProgramProposals[0]).toMatchObject({ funding_mode: "fixed_total" });
    });

    it("lets an appointed Group Executive propose a recurring merry-go-round", async () => {
      const { screen, requests } = await mount("grow", "client", false, "group_leader", "chairperson");
      await waitFor(() => expect(screen.getByText("Your personal goals")).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Start a goal" }));
      expect(screen.getByRole("button", { name: "Organization goal" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Merry-go-round" })).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Merry-go-round" }));
      await fireEvent.changeText(screen.getByLabelText("Rotation name"), "Monthly group rotation");
      await fireEvent.changeText(screen.getByLabelText("What are you saving toward?"), "Take turns supporting each member");
      await fireEvent.press(screen.getByRole("button", { name: "Next" }));
      await fireEvent.changeText(screen.getByLabelText("Proposed amount per member (KES)"), "50.00");
      await fireEvent.changeText(screen.getByLabelText("Deadline (YYYY-MM-DD)"), "2026-12-31");
      await fireEvent.press(screen.getByRole("button", { name: "Review" }));
      expect(screen.getByText("Proposed amount per member: KES 50.00")).toBeTruthy();
      expect(screen.getByText("The Group Leader confirms the roster and equal contribution. The system randomly assigns the recipient order.")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Submit goal" }));
      await waitFor(() => expect(screen.getByText("Your goal was submitted for Admin review.")).toBeTruthy());
      expect(requests).toContain("/api/v1/client/grow/contribution-programs");
    });

    it.each(["personal_goal", "organization_goal"] as const)(
      "requires PIN and recent authenticator proof before paying a %s",
      async (programType) => {
        if (audience !== "client") return;
        const program: ProgramView = {
          program_id: "00000000-0000-4000-8000-000000000281",
          scope_organization_id: "00000000-0000-4000-8000-000000000003",
          program_type: programType,
          funding_mode: "fixed_total",
          title: programType === "personal_goal" ? "School fees" : "Community roof",
          target_minor: "10000",
          collected_minor: "0",
          due_at: "2026-12-31T20:59:59Z",
          state: "active",
          version: 2,
          cycle_id: "00000000-0000-4000-8000-000000000282",
          cycle_state: "active",
          participation_id: "00000000-0000-4000-8000-000000000283",
          participation_state: "approved",
          cycle_participation_state: "enrolled",
        };
        const { screen, requests, growPaymentRequests, growPaymentEvents } = await mount(
          "grow",
          "client",
          false,
          programType === "organization_goal" ? "cbo_admin" : "foundation_admin",
          programType === "organization_goal" ? "chairperson" : null,
          false,
          false,
          [],
          [],
          [program],
        );
        if (programType === "organization_goal") {
          await fireEvent.press(screen.getByRole("tab", { name: "Programs" }));
        }
        await waitFor(() => expect(screen.getByText(program.title)).toBeTruthy());
        await fireEvent.press(screen.getByRole("button", { name: "Contribute from my wallet" }));
        await fireEvent.changeText(screen.getByLabelText("Contribution amount (KES)"), "10.00");
        await fireEvent.press(screen.getByRole("button", { name: "Review" }));
        expect(screen.getByText(`Pay KES 10.00 from your wallet toward ${program.title}?`)).toBeTruthy();
        expect(screen.getByRole("button", { name: "Pay from my wallet" })).toBeDisabled();
        await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
        await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
        await fireEvent.press(screen.getByRole("button", { name: "Pay from my wallet" }));
        await waitFor(() => expect(screen.getByText("Your contribution payment was posted.")).toBeTruthy());

        expect(requests).toContain("/api/v1/security/client/totp/prove");
        expect(growPaymentEvents).toEqual(["proof:654321", "payment"]);
        expect(growPaymentRequests).toHaveLength(1);
        expect(growPaymentRequests[0]?.body).toEqual({
          participation_id: program.participation_id,
          amount_minor: "1000",
          wallet_pin: "123456",
        });
        expect(JSON.stringify(growPaymentRequests[0])).not.toContain("654321");
      },
    );

    it("retries an ambiguous goal payment with a fresh PIN and proof but the same idempotency key", async () => {
      if (audience !== "client") return;
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000281",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "personal_goal",
        funding_mode: "fixed_total",
        title: "School fees",
        target_minor: "10000",
        collected_minor: "0",
        due_at: "2026-12-31T20:59:59Z",
        state: "active",
        version: 2,
        cycle_id: "00000000-0000-4000-8000-000000000282",
        cycle_state: "active",
        participation_id: "00000000-0000-4000-8000-000000000283",
        participation_state: "approved",
        cycle_participation_state: "enrolled",
      };
      const app = await mount(
        "grow", "client", false, "foundation_admin", null, false, false, [], [], [program],
      );
      let screen = app.screen;
      await fireEvent.press(await screen.findByRole("button", { name: "Contribute from my wallet" }));
      await fireEvent.changeText(screen.getByLabelText("Contribution amount (KES)"), "10.00");
      await fireEvent.press(screen.getByRole("button", { name: "Review" }));
      await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "111111");
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
      app.setGrowPaymentResponseStatuses([503, 401]);
      await fireEvent.press(screen.getByRole("button", { name: "Pay from my wallet" }));
      await waitFor(() => expect(screen.getByText(/could not confirm whether this payment was accepted/i)).toBeTruthy());
      expect(screen.getByLabelText("Wallet PIN").props.value).toBe("");
      expect(screen.getByLabelText("Authenticator code").props.value).toBe("");
      expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();
      const pendingRecord = JSON.parse(app.readGrowPaymentIntent() ?? "null") as Record<string, unknown>;
      expect(pendingRecord).toMatchObject({
        version: 1,
        status: "pending",
        user_id: "00000000-0000-4000-8000-000000000002",
        membership_id: "00000000-0000-4000-8000-000000000004",
        active_organization_id: "00000000-0000-4000-8000-000000000003",
        session_organization_id: "00000000-0000-4000-8000-000000000003",
        program_scope_organization_id: program.scope_organization_id,
        program_id: program.program_id,
        program_type: "personal_goal",
        cycle_id: program.cycle_id,
        participation_id: program.participation_id,
        amount_minor: "1000",
      });
      expect(JSON.stringify(pendingRecord)).not.toContain("111111");
      expect(JSON.stringify(pendingRecord)).not.toContain("123456");

      await app.navigate("home");
      await app.navigate("grow");
      screen = app.screen;
      await fireEvent.press(await screen.findByRole("button", { name: "Review and retry the same payment" }));
      expect(screen.getByText(`Pay KES 10.00 from your wallet toward ${program.title}?`)).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "222222");
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
      await fireEvent.press(screen.getByRole("button", { name: "Retry same payment" }));
      await waitFor(() => expect(screen.getByText(/original payment is still unresolved/i)).toBeTruthy());
      expect(screen.getByLabelText("Wallet PIN").props.value).toBe("");
      expect(screen.getByLabelText("Authenticator code").props.value).toBe("");
      expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();

      await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "333333");
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "765432");
      app.setSecureStoreDeleteFailure(true);
      await fireEvent.press(screen.getByRole("button", { name: "Retry same payment" }));
      await waitFor(() => expect(screen.getByText(/payment accepted\. the saved confirmation needs cleanup/i)).toBeTruthy());

      expect(app.growPaymentRequests).toHaveLength(3);
      expect(app.growPaymentRequests.map((request) => request.key)).toEqual([
        pendingRecord.key,
        pendingRecord.key,
        pendingRecord.key,
      ]);
      expect(app.growPaymentRequests.map((request) => request.cycle_id)).toEqual([
        program.cycle_id,
        program.cycle_id,
        program.cycle_id,
      ]);
      expect(app.growPaymentRequests.map((request) => request.body)).toEqual([
        { participation_id: program.participation_id, amount_minor: "1000", wallet_pin: "111111" },
        { participation_id: program.participation_id, amount_minor: "1000", wallet_pin: "222222" },
        { participation_id: program.participation_id, amount_minor: "1000", wallet_pin: "333333" },
      ]);
      expect(app.growPaymentEvents).toEqual([
        "proof:123456", "payment", "proof:654321", "payment", "proof:765432", "payment",
      ]);
      expect(app.acceptedGrowPaymentCount()).toBe(1);
      expect(JSON.stringify(app.growPaymentRequests)).not.toContain("123456");
      expect(JSON.stringify(app.growPaymentRequests)).not.toContain("654321");
      expect(JSON.stringify(app.growPaymentRequests)).not.toContain("765432");
      expect(JSON.parse(app.readGrowPaymentIntent() ?? "null")).toMatchObject({ status: "confirmed", key: pendingRecord.key });
      app.setSecureStoreDeleteFailure(false);
      await fireEvent.press(screen.getByRole("button", { name: "Clear saved confirmation" }));
      await waitFor(() => expect(app.readGrowPaymentIntent()).toBeNull());
      expect(app.growPaymentRequests).toHaveLength(3);

      app.setIdempotencyKey("10000000-0000-4000-8000-000000000002");
      await fireEvent.press(screen.getByRole("button", { name: "Contribute from my wallet" }));
      await fireEvent.changeText(screen.getByLabelText("Contribution amount (KES)"), "10.00");
      await fireEvent.press(screen.getByRole("button", { name: "Review" }));
      await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "444444");
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "876543");
      app.setGoalPaymentIntentOnNextPost({
        ...pendingRecord,
        key: "10000000-0000-4000-8000-000000000003",
        amount_minor: "2000",
      });
      await fireEvent.press(screen.getByRole("button", { name: "Pay from my wallet" }));
      await waitFor(() => expect(screen.getByText("Your contribution payment was posted.")).toBeTruthy());
      expect(app.growPaymentRequests).toHaveLength(4);
      expect(app.growPaymentRequests[3]?.key).not.toBe(pendingRecord.key);
      expect(app.growPaymentRequests[3]?.body.amount_minor).toBe("1000");
      expect(app.acceptedGrowPaymentCount()).toBe(2);
      expect(JSON.parse(app.readGrowPaymentIntent() ?? "null")).toMatchObject({
        status: "pending",
        key: "10000000-0000-4000-8000-000000000003",
        amount_minor: "2000",
      });
      expect(screen.getByRole("button", { name: "Review and retry the same payment" })).toBeTruthy();
    });

    it("retires a confirmed goal key after cleanup before another same-amount payment", async () => {
      if (audience !== "client") return;
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000281",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "personal_goal",
        funding_mode: "fixed_total",
        title: "School fees",
        target_minor: "10000",
        collected_minor: "0",
        due_at: "2026-12-31T20:59:59Z",
        state: "active",
        version: 2,
        cycle_id: "00000000-0000-4000-8000-000000000282",
        cycle_state: "active",
        participation_id: "00000000-0000-4000-8000-000000000283",
        participation_state: "approved",
        cycle_participation_state: "enrolled",
      };
      const app = await mount(
        "grow", "client", false, "foundation_admin", null, false, false, [], [], [program],
      );
      const screen = app.screen;
      await screen.findByRole("button", { name: "Contribute from my wallet" });
      const acceptedKey = "10000000-0000-4000-8000-000000000009";
      app.setGoalPaymentIntentOnNextRead({
        version: 1,
        status: "confirmed",
        key: acceptedKey,
        user_id: "00000000-0000-4000-8000-000000000002",
        membership_id: "00000000-0000-4000-8000-000000000004",
        active_organization_id: "00000000-0000-4000-8000-000000000003",
        session_organization_id: "00000000-0000-4000-8000-000000000003",
        program_scope_organization_id: program.scope_organization_id,
        program_id: program.program_id,
        program_type: "personal_goal",
        cycle_id: program.cycle_id,
        participation_id: program.participation_id,
        amount_minor: "1000",
      });
      await fireEvent.press(screen.getByRole("button", { name: "Contribute from my wallet" }));
      await fireEvent.changeText(screen.getByLabelText("Contribution amount (KES)"), "10.00");
      await fireEvent.press(screen.getByRole("button", { name: "Review" }));
      await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "111111");
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
      await fireEvent.press(screen.getByRole("button", { name: "Pay from my wallet" }));
      await screen.findByRole("button", { name: "Clear saved confirmation" });
      expect(app.growPaymentRequests).toHaveLength(0);
      expect(JSON.parse(app.readGrowPaymentIntent() ?? "null")).toMatchObject({
        status: "confirmed",
        key: acceptedKey,
      });

      await fireEvent.press(screen.getByRole("button", { name: "Clear saved confirmation" }));
      await waitFor(() => expect(app.readGrowPaymentIntent()).toBeNull());
      app.setIdempotencyKey("10000000-0000-4000-8000-000000000002");
      await fireEvent.press(screen.getByRole("button", { name: "Contribute from my wallet" }));
      await fireEvent.changeText(screen.getByLabelText("Contribution amount (KES)"), "10.00");
      await fireEvent.press(screen.getByRole("button", { name: "Review" }));
      await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "222222");
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
      await fireEvent.press(screen.getByRole("button", { name: "Pay from my wallet" }));
      await waitFor(() => expect(screen.getByText("Your contribution payment was posted.")).toBeTruthy());
      expect(app.growPaymentRequests).toHaveLength(1);
      expect(app.growPaymentRequests[0]?.key).toBe("10000000-0000-4000-8000-000000000002");
      expect(app.growPaymentRequests[0]?.key).not.toBe(acceptedKey);
    });

    it("keeps overdue rotation status and history visible without offering payment", async () => {
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000281",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "merry_go_round",
        funding_mode: "rotation",
        recurrence: "monthly",
        title: "Group rotation",
        target_minor: "10000",
        collected_minor: "6000",
        due_at: "2026-11-20T00:00:00Z",
        state: "active",
        version: 2,
        cycle_id: "00000000-0000-4000-8000-000000000282",
        cycle_number: 1,
        cycle_state: "active",
        cycle_participation_state: "enrolled",
        participation_id: "00000000-0000-4000-8000-000000000283",
        participation_state: "approved",
      };
      const { screen, requests } = await mount(
        "grow",
        "client",
        false,
        "foundation_admin",
        null,
        false,
        false,
        [],
        [],
        [program],
      );
      await fireEvent.press(screen.getByRole("tab", { name: "Rotations" }));
      await waitFor(() => expect(screen.getByText("Your rotation contribution is past due.")).toBeTruthy());
      expect(screen.getByText(/remaining KES 40.00/)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Pay current rotation contribution" })).toBeNull();
      expect(screen.queryByLabelText("Wallet PIN")).toBeNull();
      expect(screen.getByRole("button", { name: "View cycle history" })).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "View cycle history" }));
      await waitFor(() => expect(screen.getByText("Cycle 2 · completed")).toBeTruthy());
      expect(requests).not.toContain(`/api/v1/client/grow/contribution-cycles/${program.cycle_id}/payments`);
    });

    it("reviews the exact in-window MGR balance and rejects an excessive amount before review", async () => {
      const cycleDueAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000281",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "merry_go_round",
        funding_mode: "rotation",
        recurrence: "monthly",
        title: "Group rotation",
        target_minor: "10000",
        collected_minor: "6000",
        due_at: cycleDueAt,
        state: "active",
        version: 2,
        cycle_id: "00000000-0000-4000-8000-000000000282",
        cycle_number: 1,
        cycle_state: "active",
        cycle_participation_state: "enrolled",
        participation_id: "00000000-0000-4000-8000-000000000283",
        participation_state: "approved",
      };
      const { screen, requests } = await mount(
        "grow", "client", false, "foundation_admin", null, false, false, [], [], [program], [], false, null, false, false, false,
      );
      await fireEvent.press(screen.getByRole("tab", { name: "Rotations" }));
      await waitFor(() => expect(screen.getByRole("button", { name: "Pay current rotation contribution" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Pay current rotation contribution" }));
      expect(screen.getByLabelText("Contribution amount (KES)")).toHaveProp("value", "40.00");
      await fireEvent.press(screen.getByRole("button", { name: "Review" }));
      expect(screen.getByText("Pay KES 40.00 from your wallet toward Group rotation?")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Back" }));
      await fireEvent.changeText(screen.getByLabelText("Contribution amount (KES)"), "4000.00");
      await fireEvent.press(screen.getByRole("button", { name: "Review" }));
      expect(screen.getByText("Enter up to KES 40.00 for this round.")).toBeTruthy();
      expect(screen.queryByText("Pay KES 4,000.00 from your wallet toward Group rotation?")).toBeNull();
      expect(screen.getByLabelText("Contribution amount (KES)").props.value).toBe("4000.00");
      expect(requests).not.toContain(`/api/v1/client/grow/contribution-cycles/${program.cycle_id}/payments`);
    });

    it("shows Client merry-go-round statements and loads older cycles", async () => {
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000281",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "merry_go_round",
        funding_mode: "rotation",
        recurrence: "monthly",
        title: "Group rotation",
        target_minor: "10000",
        collected_minor: "6000",
        due_at: "2026-11-20T00:00:00Z",
        state: "active",
        version: 2,
        cycle_id: "00000000-0000-4000-8000-000000000282",
        participation_id: "00000000-0000-4000-8000-000000000283",
        participation_state: "approved",
      };
      const { screen, requests, queryStrings } = await mount(
        "grow",
        "client",
        false,
        "foundation_admin",
        null,
        false,
        false,
        [],
        [],
        [program],
      );
      await fireEvent.press(screen.getByRole("tab", { name: "Rotations" }));
      await waitFor(() => expect(screen.getByRole("button", { name: "View cycle history" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "View cycle history" }));
      await waitFor(() => expect(screen.getByText("Cycle 2 · completed")).toBeTruthy());
      expect(screen.getByText(/You paid KES 50\.00 · refunded KES 0\.00 · remaining KES 0\.00/)).toBeTruthy();
      expect(screen.getByText("Payout posted · KES 100.00")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Load more cycles" }));
      await waitFor(() => expect(screen.getByText("Cycle 1 · completed")).toBeTruthy());
      expect(screen.getByText("Your payout turn")).toBeTruthy();
      expect(requests).toContain("/api/v1/client/grow/merry-go-rounds/00000000-0000-4000-8000-000000000281/cycles");
      expect(queryStrings.some((query) => query.includes("before_cycle_number=2"))).toBe(true);
    });

    it("shows Client contribution and payment histories with pagination", async () => {
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000291",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "personal_goal",
        funding_mode: "fixed_total",
        title: "School fees savings",
        target_minor: "5000",
        collected_minor: "3000",
        due_at: "2026-11-20T00:00:00Z",
        state: "active",
        version: 2,
        cycle_id: "00000000-0000-4000-8000-000000000292",
        cycle_state: "expired",
        participation_id: "00000000-0000-4000-8000-000000000293",
        participation_state: "approved",
        cycle_assigned_minor: "5000",
      };
      const { screen, requests, queryStrings } = await mount(
        "grow",
        "client",
        false,
        "foundation_admin",
        null,
        false,
        false,
        [],
        [],
        [program],
      );
      await waitFor(() => expect(screen.getByRole("button", { name: "View contribution history" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "View contribution history" }));
      await waitFor(() => expect(screen.getByText("Cycle 2 · expired")).toBeTruthy());
      expect(screen.getByText(/You paid KES 30\.00 · refunded KES 10\.00 · remaining KES 30\.00/)).toBeTruthy();
      expect(screen.getByText("Your contribution is past due.")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Load more cycles" }));
      await waitFor(() => expect(screen.getByText("Cycle 1 · completed")).toBeTruthy());
      expect(requests).toContain("/api/v1/client/grow/contribution-programs/00000000-0000-4000-8000-000000000291/cycles");
      expect(queryStrings.some((query) => query.includes("before_cycle_number=2"))).toBe(true);
      await fireEvent.press(screen.getByRole("button", { name: "View payment history" }));
      await waitFor(() => expect(screen.getByText("Cycle 2 · 2026-11-20")).toBeTruthy());
      expect(screen.getByText(/You paid KES 20\.00 · refunded KES 10\.00 · gross KES 30\.00/)).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Load more payments" }));
      await waitFor(() => expect(screen.getByText("Cycle 1 · 2026-11-19")).toBeTruthy());
      expect(requests).toContain("/api/v1/client/grow/contribution-programs/00000000-0000-4000-8000-000000000291/payments");
      expect(queryStrings.some((query) => query.includes("before_payment_id=00000000-0000-4000-8000-000000000302"))).toBe(true);
    });

    it("lets a Client accept or decline a Grow invitation before amount assignment", async () => {
      const invitation = {
        program_id: "00000000-0000-4000-8000-000000000250",
        participation_id: "00000000-0000-4000-8000-000000000251",
        title: "Group school fees",
        state: "invited",
        program_version: 2,
        participation_version: 1,
      };
      const { screen, requests } = await mount("grow", "client", false, "foundation_admin", null, false, false, [], [invitation]);
      await waitFor(() => expect(screen.getByRole("tab", { name: "Programs" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("tab", { name: "Programs" }));
      expect(screen.getByText("Contribution invitations")).toBeTruthy();
      expect(screen.getByText("Group school fees")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Accept" }));
      await waitFor(() => expect(screen.getByText("Invitation accepted. An Admin will assign your amount.")).toBeTruthy());
      expect(requests).toContain("/api/v1/client/grow/contribution-programs/00000000-0000-4000-8000-000000000250/participation/respond");
    });

    it("lets an enrolled Client opt out before a recurring cycle starts", async () => {
      const cycleId = "00000000-0000-4000-8000-000000000260";
      const cycleStartsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const cycleDueAt = new Date(Date.now() + 37 * 24 * 60 * 60 * 1000).toISOString();
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000261",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "personal_goal",
        funding_mode: "fixed_total",
        recurrence: "monthly",
        title: "Monthly school fees",
        target_minor: "50000",
        collected_minor: "0",
        due_at: cycleDueAt,
        state: "active",
        version: 2,
        cycle_id: cycleId,
        cycle_state: "scheduled",
        cycle_number: 2,
        cycle_starts_at: cycleStartsAt,
        cycle_participation_state: "enrolled",
        cycle_assigned_minor: "50000",
      };
      const { screen, requests } = await mount("grow", "client", false, "foundation_admin", null, false, false, [], [], [program]);
      await waitFor(() => expect(screen.getByText(`Cycle 2 starts ${cycleStartsAt.slice(0, 10)}. You can opt out before then.`)).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Opt out of this cycle" }));
      await waitFor(() => expect(screen.getByText("You will not be included in this contribution cycle.")).toBeTruthy());
      expect(requests).toContain(`/api/v1/client/grow/contribution-cycles/${cycleId}/opt-out`);
    });

    it("lets a Client request contribution closeout through a reviewed bottom sheet", async () => {
      if (audience !== "client") return;
      const cycleId = "00000000-0000-4000-8000-000000000402";
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000403",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "personal_goal",
        funding_mode: "fixed_total",
        title: "School fees goal",
        target_minor: "10000",
        collected_minor: "4000",
        due_at: "2026-12-31T20:59:59Z",
        state: "active",
        version: 2,
        cycle_id: cycleId,
        cycle_version: 4,
        cycle_state: "active",
        can_request_end: true,
      };
      const { screen, requests } = await mount(
        "grow", "client", false, "foundation_admin", null, false, false, [], [], [program],
      );
      await waitFor(() => expect(screen.getByText("School fees goal")).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Request to end" }));
      expect(screen.getByText("Request to end goal")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Review" })).toBeDisabled();
      await fireEvent.changeText(
        screen.getByLabelText("Why should this goal close?"),
        "The group decided to close this goal before its target was reached.",
      );
      await fireEvent.press(screen.getByRole("button", { name: "Review" }));
      expect(screen.getByText("Request Admin approval to end School fees goal.")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Send end request" }));
      await waitFor(() =>
        expect(screen.getByText("Your request to end the goal was sent to the Admin for review.")).toBeTruthy(),
      );
      expect(requests).toContain(`/api/v1/client/grow/contribution-cycles/${cycleId}/closeout`);
    });

    it("shows the Admin reason on a declined contribution proposal", async () => {
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000194",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "personal_goal",
        funding_mode: "fixed_total",
        title: "Revised savings plan",
        target_minor: "10000",
        collected_minor: "0",
        due_at: "2026-12-31T20:59:59Z",
        state: "declined",
        version: 4,
        decline_reason: "Please add a realistic due date before resubmitting.",
      };
      const { screen } = await mount(
        "grow",
        "client",
        false,
        "foundation_admin",
        null,
        false,
        false,
        [],
        [],
        [program],
      );
      await waitFor(() =>
        expect(
          screen.getByText("Admin's reason: Please add a realistic due date before resubmitting."),
        ).toBeTruthy(),
      );
    });
  }

  if (audience === "admin") {
    it("reviews an additional Admin assignment and requires a fresh TOTP before accepting", async () => {
      const { screen, requests } = await mount("settings");
      await waitFor(() => expect(screen.getByRole("button", { name: "Accept a workspace invitation" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Accept a workspace invitation" }));
      await fireEvent.changeText(screen.getByLabelText("Invitation code or link"), "A".repeat(43));
      await fireEvent.changeText(screen.getByLabelText("Invited account email"), "staff@example.test");
      await fireEvent.press(screen.getByRole("button", { name: "Review workspace invitation" }));
      await waitFor(() => expect(screen.getByText("Second workspace")).toBeTruthy());
      expect(screen.getByRole("button", { name: "Accept workspace assignment" })).toBeDisabled();
      expect(requests).not.toContain("/api/v1/admin/invitations/additional-assignment/accept");
      await fireEvent.changeText(screen.getByLabelText("Authenticator code for workspace assignment"), "123456");
      await fireEvent.press(screen.getByRole("button", { name: "Accept workspace assignment" }));
      await waitFor(() => expect(screen.getByText("Assignment accepted. Switch workspace to use it.")).toBeTruthy());
      expect(requests.filter((path) => path === "/api/v1/admin/invitations/additional-assignment/accept")).toHaveLength(1);
    }, 15000);

    it("labels an MGR escrow approval for the Group Leader", async () => {
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000381",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "merry_go_round",
        funding_mode: "rotation",
        recurrence: "monthly",
        title: "Group rotation",
        target_minor: "10000",
        collected_minor: "10000",
        due_at: "2026-11-20T00:00:00Z",
        state: "active",
        version: 2,
        cycle_id: "00000000-0000-4000-8000-000000000382",
        cycle_state: "release_pending",
      };
      const { screen } = await mount(
        "grow",
        "admin",
        false,
        "group_leader",
        null,
        false,
        false,
        [],
        [],
        [program],
      );
      await waitFor(() => expect(screen.getByRole("tab", { name: "Escrow" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("tab", { name: "Escrow" }));

      expect(screen.getByText("Rotation payout · KES 100.00 · pending approval")).toBeTruthy();
      expect(screen.getByText("Branch approved · Group Leader waiting")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Approve Group Leader release" })).toBeTruthy();
    });

    it("requires a two-step review before submitting an MGR release approval", async () => {
      if (audience !== "admin") return;
      const releaseId = "00000000-0000-4000-8000-000000000383";
      const approvalPath = `/api/v1/admin/grow/contribution-payouts/${releaseId}/approve/owner_admin`;
      const { screen, requests } = await mount("grow", "admin", false, "group_leader");
      await waitFor(() => expect(screen.getByRole("tab", { name: "Escrow" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("tab", { name: "Escrow" }));

      await fireEvent.press(screen.getByRole("button", { name: "Approve Group Leader release" }));

      expect(screen.getByText("Step 1 of 2 · Review release")).toBeTruthy();
      expect(screen.getByText("Group rotation · KES 100.00")).toBeTruthy();
      expect(requests).not.toContain(approvalPath);
      await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
      expect(screen.getByText("Step 2 of 2 · Confirm approval")).toBeTruthy();
      expect(requests).not.toContain(approvalPath);
      await fireEvent.press(screen.getByRole("button", { name: "Confirm approval" }));
      await waitFor(() => expect(requests).toContain(approvalPath));
    });

    it("retries an MGR approval with the same idempotency key after an unknown result", async () => {
      if (audience !== "admin") return;
      const { screen, growReleaseApprovalKeys, setFinanceTimeoutAfterAcceptance } = await mount(
        "grow",
        "admin",
        false,
        "group_leader",
      );
      setFinanceTimeoutAfterAcceptance("grow_release");
      await waitFor(() => expect(screen.getByRole("tab", { name: "Escrow" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("tab", { name: "Escrow" }));
      await fireEvent.press(screen.getByRole("button", { name: "Approve Group Leader release" }));
      await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
      await fireEvent.press(screen.getByRole("button", { name: "Confirm approval" }));

      await waitFor(() =>
        expect(screen.getByText("We couldn't confirm whether the release approval was accepted. Retry this exact approval to avoid a duplicate.")).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Retry approval" }));

      await waitFor(() => expect(screen.getByText("The payout was posted from group escrow.")).toBeTruthy());
      expect(growReleaseApprovalKeys).toHaveLength(2);
      expect(growReleaseApprovalKeys[1]).toBe(growReleaseApprovalKeys[0]);
    });

    it("holds an unavailable MGR recipient payout for review before allowing a manual retry", async () => {
      if (audience !== "admin") return;
      const releaseId = "00000000-0000-4000-8000-000000000383";
      const approvalPath = `/api/v1/admin/grow/contribution-payouts/${releaseId}/approve/owner_admin`;
      const { screen, requests, navigate, setAdminGrowReleaseHeldForReview } = await mount(
        "grow",
        "admin",
        false,
        "group_leader",
      );
      setAdminGrowReleaseHeldForReview(true);
      await navigate("home");
      await navigate("grow");
      await waitFor(() => expect(screen.getByRole("tab", { name: "Escrow" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("tab", { name: "Escrow" }));

      expect(screen.getByText("Rotation payout · KES 100.00 · held for review")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Review and retry payout" }));
      expect(screen.getByText(/Funds remain in Group escrow/)).toBeTruthy();
      expect(requests).not.toContain(approvalPath);

      await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
      expect(screen.getByText("Retry the reviewed payout?")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Retry payout" }));

      await waitFor(() => expect(requests).toContain(approvalPath));
      expect(screen.getByText("The payout was posted from group escrow.")).toBeTruthy();
    });

    it("labels an MGR release for its recipient and hides it after release is requested", async () => {
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000381",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "merry_go_round",
        funding_mode: "rotation",
        recurrence: "monthly",
        title: "Group rotation",
        target_minor: "10000",
        collected_minor: "10000",
        due_at: "2026-11-20T00:00:00Z",
        state: "active",
        version: 2,
        cycle_id: "00000000-0000-4000-8000-000000000382",
        cycle_state: "active",
      };
      const { screen, requests } = await mount(
        "grow",
        "admin",
        false,
        "group_leader",
        null,
        false,
        false,
        [],
        [],
        [program],
      );
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Request rotation payout" }),
        ).toBeTruthy(),
      );
      expect(screen.queryByRole("button", { name: "Request goal payout" })).toBeNull();
      await fireEvent.press(
        screen.getByRole("button", { name: "Request rotation payout" }),
      );
      await waitFor(() =>
        expect(
          screen.queryByRole("button", { name: "Request rotation payout" }),
        ).toBeNull(),
      );
      expect(
        screen.getByText(
          "Rotation payout sent to the Branch custodian and Group Leader approval queue.",
        ),
      ).toBeTruthy();
      expect(requests).toContain(
        "/api/v1/admin/grow/contribution-cycles/00000000-0000-4000-8000-000000000382/payout",
      );
    });

    it("shows Group Leader cycle history with participant balances", async () => {
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000281",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "merry_go_round",
        funding_mode: "rotation",
        recurrence: "monthly",
        title: "Group rotation",
        target_minor: "10000",
        collected_minor: "6000",
        due_at: "2026-11-20T00:00:00Z",
        state: "active",
        version: 2,
        cycle_id: "00000000-0000-4000-8000-000000000282",
      };
      const { screen, requests } = await mount(
        "grow",
        "admin",
        false,
        "group_leader",
        null,
        false,
        false,
        [],
        [],
        [program],
      );
      await waitFor(() => expect(screen.getByRole("button", { name: "View cycle history" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "View cycle history" }));
      await waitFor(() => expect(screen.getByText("Cycle 2 · completed")).toBeTruthy());
      expect(
        screen.getAllByText(
          /paid KES 50\.00 · refunded KES 0\.00 · remaining KES 0\.00/,
        ),
      ).toHaveLength(2);
      expect(screen.getByText("Payout posted · KES 100.00")).toBeTruthy();
      expect(requests).toContain("/api/v1/admin/grow/merry-go-rounds/00000000-0000-4000-8000-000000000281/cycles");
    });

    it("shows Group Admin contribution statements and paginates payment history", async () => {
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000294",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "organization_goal",
        funding_mode: "fixed_total",
        title: "Group school fees",
        target_minor: "5000",
        collected_minor: "3000",
        due_at: "2026-11-20T00:00:00Z",
        state: "active",
        version: 2,
        cycle_id: "00000000-0000-4000-8000-000000000295",
      };
      const { screen, requests, queryStrings } = await mount(
        "grow",
        "admin",
        false,
        "group_leader",
        null,
        false,
        false,
        [],
        [],
        [program],
      );
      await waitFor(() => expect(screen.getByRole("button", { name: "View contribution history" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "View contribution history" }));
      await waitFor(() => expect(screen.getByText("Cycle 2 · expired")).toBeTruthy());
      expect(screen.getByText(/paid KES 30\.00 · refunded KES 10\.00 · remaining KES 30\.00/)).toBeTruthy();
      expect(screen.getByText(/past due/)).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Load more participants" }));
      await waitFor(() => expect(screen.getByText(/paid KES 0\.00 · refunded KES 0\.00 · remaining KES 50\.00/)).toBeTruthy());
      expect(requests).toContain("/api/v1/admin/grow/contribution-programs/00000000-0000-4000-8000-000000000294/cycles/2/participants");
      expect(queryStrings.some((query) => query.includes("before_participation_id=00000000-0000-4000-8000-000000000021"))).toBe(true);
      await fireEvent.press(screen.getByRole("button", { name: "Load more cycles" }));
      await waitFor(() => expect(screen.getByText("Cycle 1 · completed")).toBeTruthy());
      expect(requests).toContain("/api/v1/admin/grow/contribution-programs/00000000-0000-4000-8000-000000000294/cycles");
      expect(queryStrings.some((query) => query.includes("before_cycle_number=2"))).toBe(true);
      await fireEvent.press(screen.getByRole("button", { name: "View payment history" }));
      await waitFor(() => expect(screen.getByText("Nia Member · Cycle 2 · 2026-11-20")).toBeTruthy());
      expect(screen.getByText(/paid KES 20\.00 · refunded KES 10\.00 · gross KES 30\.00/)).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Load more payments" }));
      await waitFor(() => expect(screen.getByText("Nia Member · Cycle 1 · 2026-11-19")).toBeTruthy());
      expect(requests).toContain("/api/v1/admin/grow/contribution-programs/00000000-0000-4000-8000-000000000294/payments");
      expect(queryStrings.some((query) => query.includes("before_payment_id=00000000-0000-4000-8000-000000000302"))).toBe(true);
    });

    it("shows which MGR participants still owe an overdue contribution", async () => {
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000281",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "merry_go_round",
        funding_mode: "rotation",
        recurrence: "monthly",
        title: "Group rotation",
        target_minor: "10000",
        collected_minor: "6000",
        due_at: "2026-11-20T00:00:00Z",
        state: "active",
        version: 2,
        cycle_id: "00000000-0000-4000-8000-000000000282",
      };
      const { screen } = await mount(
        "grow",
        "admin",
        false,
        "group_leader",
        null,
        false,
        false,
        [],
        [],
        [program],
      );
      await waitFor(() => expect(screen.getByText(/past due/i)).toBeTruthy());
      expect(screen.getByText(/remaining KES 40.00/i)).toBeTruthy();
    });

    it("lets a CBO Admin invite a direct child Group to an organization goal", async () => {
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000181",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "organization_goal",
        funding_mode: "fixed_total",
        title: "Community roof",
        target_minor: "100000",
        collected_minor: "0",
        due_at: "2026-12-31T20:59:59Z",
        state: "active",
        version: 2,
        cycle_id: "00000000-0000-4000-8000-000000000182",
      };
      const { screen, requests } = await mount("grow", "admin", false, "cbo_admin", null, false, false, [], [], [program]);
      await waitFor(() => expect(screen.getByText("Child Group participation")).toBeTruthy());
      expect(screen.getByRole("tab", { name: /^Programs/ })).toBeTruthy();
      expect(screen.getByRole("tab", { name: /^Participation/ })).toBeTruthy();
      expect(screen.getByRole("tab", { name: "Escrow" })).toBeTruthy();
      expect(screen.queryByRole("tab", { name: "Invitations" })).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Load Group participation" }));
      await waitFor(() => expect(screen.getByRole("button", { name: "Invite" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Invite" }));
      await waitFor(() => expect(screen.getByText("Group invitation sent. Its Group Leader must accept before members can join.")).toBeTruthy());
      expect(requests).toContain("/api/v1/admin/grow/contribution-programs/00000000-0000-4000-8000-000000000181/organizations/00000000-0000-4000-8000-000000000020/invite");
    });

    it("lets a Group Leader accept a CBO goal invitation from Participation", async () => {
      const invitation = {
        program_id: "00000000-0000-4000-8000-000000000250",
        participation_id: "00000000-0000-4000-8000-000000000252",
        target_organization_id: "00000000-0000-4000-8000-000000000003",
        title: "Ithaca community project",
        state: "invited",
        program_version: 2,
        participation_version: 1,
      };
      const { screen, requests } = await mount("grow", "admin", false, "group_leader", null, false, false, [], [], [], [invitation]);
      await waitFor(() => expect(screen.getByRole("tab", { name: /^Participation/ })).toBeTruthy());
      await fireEvent.press(screen.getByRole("tab", { name: /^Participation/ }));
      expect(screen.getByText("Ithaca community project")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Accept Group invite" }));
      await waitFor(() => expect(screen.getByText("Group invitation accepted.")).toBeTruthy());
      expect(requests).toContain("/api/v1/admin/grow/contribution-organization-invitations/00000000-0000-4000-8000-000000000252/respond");
    });

    it("lets a Group Leader approve a merry-go-round roster and equal round amount", async () => {
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000281",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "merry_go_round",
        funding_mode: "rotation",
        recurrence: "monthly",
        title: "Group rotation",
        target_minor: "10000",
        collected_minor: "0",
        due_at: "2026-12-31T20:59:59Z",
        state: "proposed",
        version: 1,
      };
      const { screen, requests } = await mount("grow", "admin", false, "group_leader", null, false, false, [], [], [program]);
      await waitFor(() => expect(screen.getByText("Review rotation roster")).toBeTruthy());
      expect(screen.getByText(/The system randomly assigns the recipient order after approval/)).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Load member requests" }));
      await waitFor(() => expect(screen.getByRole("button", { name: "Selected · Proposal starter · Nia Member · requested" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "＋ Zeus Member · accepted" }));
      await fireEvent.press(screen.getByRole("button", { name: "Set round amount" }));
      await fireEvent.changeText(screen.getByLabelText("Amount per member each round (KES)"), "50.00");
      await fireEvent.press(screen.getByRole("button", { name: "Review" }));
      expect(screen.getByText("Confirm the roster and equal amount. The system randomly assigns the recipient order.")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Approve rotation" }));
      await waitFor(() => expect(screen.getByText("Rotation approved. The system randomly assigned the recipient order.")).toBeTruthy());
      expect(requests).toContain("/api/v1/admin/grow/merry-go-rounds/00000000-0000-4000-8000-000000000281");
      expect(requests).toContain("/api/v1/admin/grow/contribution-programs/00000000-0000-4000-8000-000000000281/participants");
      expect(requests).toContain("/api/v1/admin/grow/merry-go-rounds/00000000-0000-4000-8000-000000000281/approve");
    });

    it("requires explicit confirmation before requesting payer refunds", async () => {
      const cycleId = "00000000-0000-4000-8000-000000000291";
      const program: ProgramView = {
        program_id: "00000000-0000-4000-8000-000000000292",
        scope_organization_id: "00000000-0000-4000-8000-000000000003",
        program_type: "organization_goal",
        funding_mode: "fixed_total",
        title: "Community roof",
        target_minor: "10000",
        collected_minor: "5000",
        due_at: "2026-12-31T20:59:59Z",
        state: "active",
        version: 2,
        cycle_id: cycleId,
        cycle_state: "active",
      };
      const { screen, requests } = await mount(
        "grow",
        "admin",
        false,
        "group_leader",
        null,
        false,
        false,
        [],
        [],
        [program],
      );
      const refundPath = `/api/v1/admin/grow/contribution-cycles/${cycleId}/refunds`;
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Request payer refunds" }),
        ).toBeTruthy(),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Request payer refunds" }),
      );
      expect(screen.getByText("Request member refunds?")).toBeTruthy();
      expect(
        screen.getByText(/funds return only after Branch and goal-owner approval/),
      ).toBeTruthy();
      expect(requests).not.toContain(refundPath);
      await fireEvent.press(
        screen.getByRole("button", { name: "Keep cycle open" }),
      );
      expect(requests).not.toContain(refundPath);

      await fireEvent.press(
        screen.getByRole("button", { name: "Request payer refunds" }),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Request refunds" }));
      await waitFor(() => expect(requests).toContain(refundPath));
      expect(
        screen.getByText(
          "Payer refunds were sent to the Branch and goal-owner approval queue.",
        ),
      ).toBeTruthy();
    });

    it("shows a scoped wallet summary and approval shortcut for CBO Admin", async () => {
      const { screen, navigate, queryStrings } = await mount("home", "admin", false, "cbo_admin");
      await waitFor(() => expect(screen.getByLabelText("KES 200.00 available")).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Copy account number" }));
      expect(setStringAsync).toHaveBeenCalledWith("A1B2-C3D4-E5F6-G7H8");
      expect(screen.getByText("Account number copied")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Hide wallet amounts" }));
      expect(screen.getAllByLabelText("Amount hidden")).toHaveLength(4);
      await navigate("finance");
      await waitFor(() => expect(screen.getAllByLabelText("Amount hidden")).toHaveLength(4));
      expect(screen.getByRole("button", { name: /^Approvals\./ })).toBeEnabled();
      expect(screen.queryByRole("button", { name: /^Deposit\./ })).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Show wallet amounts" }));
      expect(screen.getByLabelText("KES 200.00 available")).toBeTruthy();
      await navigate("home");
      expect(await screen.findByText("1 request needs your review.")).toBeTruthy();
      expect(
        screen.getByRole("button", { name: "Review 1 pending finance request" }),
      ).toBeEnabled();
      expect(queryStrings).toContain(
        "?organization_id=00000000-0000-4000-8000-000000000003&limit=3",
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Review 1 pending finance request" }),
      );
      expect(replace).toHaveBeenLastCalledWith({
        pathname: "/finance",
        params: { financeAction: "approvals" },
      });
    });

    it("opens the scoped approvals inbox from the Admin approvals route", async () => {
      if (audience !== "admin") return;
      const { screen, requests, queryStrings } = await mount(
        "approvals",
        "admin",
        false,
        "cbo_admin",
      );
      await waitFor(() =>
        expect(
          screen.getByText("Requests needing review"),
        ).toBeTruthy(),
      );
      expect(screen.getByText("Withdrawal")).toBeTruthy();
      expect(screen.getByText("KES 250.00")).toBeTruthy();
      expect(screen.getByText("pending approval")).toBeTruthy();
      expect(screen.getByText("Source wallet")).toBeTruthy();
      expect(screen.getByText("Total source debit")).toBeTruthy();
      expect(screen.getByText("KES 255.00")).toBeTruthy();
      expect(requests).toContain("/api/v1/admin/finance/requests");
      expect(queryStrings).toContain(
        "?organization_id=00000000-0000-4000-8000-000000000003&limit=50",
      );
    });

    it("keeps roles without finance approval access out of the Admin approvals inbox", async () => {
      if (audience !== "admin") return;
      const { screen, requests } = await mount(
        "approvals",
        "admin",
        false,
        "foundation_admin",
      );
      await waitFor(() =>
        expect(
          screen.getByText(
            "Finance approvals are available to Group Leaders and CBO Admins in their assigned scopes.",
          ),
        ).toBeTruthy(),
      );
      expect(screen.queryByText("Source wallet approvals")).toBeNull();
      expect(requests).not.toContain("/api/v1/admin/finance/requests");
    });

    it("does not request a wallet for an Admin role without a CBO or Group wallet scope", async () => {
      const { screen, requests } = await mount("home", "admin", false, "foundation_admin");
      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Home" })).toBeTruthy(),
      );
      expect(requests).not.toContain("/api/v1/admin/finance");
      expect(
        screen.queryByRole("button", { name: /Finance approvals/ }),
      ).toBeNull();
      expect(screen.getByText("You're making an impact, Grace.")).toBeTruthy();
      expect(screen.getByText("Workspace overview")).toBeTruthy();
      expect(screen.getByText("2")).toBeTruthy();
      expect(screen.getByText("organizations")).toBeTruthy();
      expect(screen.getByText("In your authorized scope")).toBeTruthy();
      expect(screen.getByRole("button", { name: /People and groups/ })).toBeEnabled();
      expect(screen.getByRole("button", { name: /Invite staff/ })).toBeEnabled();
      expect(screen.getByRole("button", { name: /KYC review/ })).toBeEnabled();
      expect(screen.queryByText("1,248")).toBeNull();
      expect(screen.queryByText("2.4M")).toBeNull();

      await fireEvent.press(screen.getByRole("button", { name: /Invite staff/ }));
      expect(replace).toHaveBeenLastCalledWith("/invite-member");
      await fireEvent.press(screen.getByRole("button", { name: /KYC review/ }));
      expect(replace).toHaveBeenLastCalledWith("/kyc-review");
      await fireEvent.press(screen.getByRole("button", { name: /People and groups/ }));
      expect(replace).toHaveBeenLastCalledWith("/community");
    });
  }

  it("shows finance policy controls only to a platform-granted Admin session", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount(
      "finance",
      "admin",
      false,
      "foundation_admin",
      null,
      true,
    );
    await waitFor(() =>
      expect(screen.getByText("Finance policy management")).toBeTruthy(),
    );
    expect(requests).toContain("/api/v1/admin/finance/policies");

    const ordinaryAdmin = await mount("finance", "admin");
    await waitFor(() =>
      expect(ordinaryAdmin.screen.getAllByText("Funds across your scope").length).toBeGreaterThan(0),
    );
    expect(
      ordinaryAdmin.screen.queryByText("Finance policy management"),
    ).toBeNull();
    expect(ordinaryAdmin.requests).not.toContain("/api/v1/admin/finance/policies");
  });

  it("shows the selected CBO subscription schedule and keeps earlier pages in view", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("finance", "admin", false, "cbo_admin");
    await waitFor(() => expect(screen.getByText(/Period 23 · KES 3,000.00/)).toBeTruthy());
    expect(screen.getByText(/Next scheduled due date/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Load earlier periods" }));
    await waitFor(() => expect(screen.getByText(/Period 1 · KES 3,000.00/)).toBeTruthy());
    expect(screen.getByText(/Period 23 · KES 3,000.00/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Load earlier periods" })).toBeNull();
    expect(requests.filter((path) => path.endsWith("/subscription-obligations"))).toHaveLength(2);

    const branch = await mount("finance", "admin", false, "branch_admin");
    expect(branch.screen.queryByText("CBO subscription schedule")).toBeNull();
    expect(branch.requests.some((path) => path.endsWith("/subscription-obligations"))).toBe(false);
  });

  it("drafts and separately publishes a scoped Branch eligibility policy with seven days of grace", async () => {
    if (audience !== "admin") return;
    seedBranchEligibility = true;
    const { screen, requests } = await mount("finance", "admin", false, "branch_admin");
    await waitFor(() => expect(screen.getByText("No Branch eligibility policy is in effect.")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Draft eligibility policy" }));
    await fireEvent(screen.getByRole("switch", { name: "Require verified KYC" }), "valueChange", true);
    await fireEvent.press(screen.getByRole("button", { name: "Review eligibility draft" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Save eligibility draft" }));
    await waitFor(() => expect(screen.getByText("Version 1 · Draft")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Review publication" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Publish eligibility policy" }));
    await waitFor(() => expect(screen.getByText("Version 1 · Scheduled")).toBeTruthy());
    expect(requests.filter((path) => path === "/api/v1/security/admin/totp/prove")).toHaveLength(2);
    const cbo = await mount("finance", "admin", false, "cbo_admin");
    expect(cbo.screen.queryByText("Branch eligibility policy")).toBeNull();
    expect(cbo.requests.some((path) => path.includes("/eligibility-policies"))).toBe(false);
  });

  it("shows member share capital and approves a whole-share purchase with PIN and MFA", async () => {
    sharePurchaseFixture = true;
    const { screen, requests, sharePurchaseKeys } = await mount("finance", audience);
    if (audience === "admin") {
      expect(screen.queryByRole("button", { name: "View share capital" })).toBeNull();
      expect(requests.some((path) => path.includes("/share-capital"))).toBe(false);
      return;
    }
    await fireEvent.press(await screen.findByRole("button", { name: "View share capital" }));
    expect(await screen.findByText("Share price · KES 500.00")).toBeTruthy();
    expect(screen.getByText("Residual · KES 1.25")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Whole shares to purchase"), "3");
    expect(screen.getByRole("button", { name: "Review purchase" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Whole shares to purchase"), "1");
    jest.mocked(randomUUID).mockReturnValueOnce("10000000-0000-4000-8000-000000000695");
    await fireEvent.press(screen.getByRole("button", { name: "Review purchase" }));
    expect(screen.getByText("Total debit · KES 500.00")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Purchase shares" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Share purchase Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "987654");
    await fireEvent.press(screen.getByRole("button", { name: "Purchase shares" }));
    expect(await screen.findByText("The purchase outcome is uncertain. Retry this same purchase to recover the receipt.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Purchase shares" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Share purchase Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "987655");
    await fireEvent.press(screen.getByRole("button", { name: "Purchase shares" }));
    expect(await screen.findByText("Share purchase posted")).toBeTruthy();
    expect(screen.getByText("Total capital · KES 501.25")).toBeTruthy();
    expect(sharePurchaseKeys).toHaveLength(2);
    expect(sharePurchaseKeys[1]).toBe(sharePurchaseKeys[0]);
    await fireEvent.press(screen.getByRole("button", { name: "Back to share capital" }));
    await fireEvent.changeText(screen.getByLabelText("Whole shares to purchase"), "1");
    jest.mocked(randomUUID).mockReturnValueOnce("10000000-0000-4000-8000-000000000696");
    await fireEvent.press(screen.getByRole("button", { name: "Review purchase" }));
    await fireEvent.changeText(screen.getByLabelText("Share purchase Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "987656");
    await fireEvent.press(screen.getByRole("button", { name: "Purchase shares" }));
    expect(await screen.findByText("Total capital · KES 1,001.25")).toBeTruthy();
    expect(sharePurchaseKeys).toHaveLength(3);
    expect(sharePurchaseKeys[2]).not.toBe(sharePurchaseKeys[0]);
  });

  it("shows exact fixed-deposit maturity terms before PIN and MFA funding", async () => {
    if (audience !== "client") return;
    const {
      screen,
      fixedDepositRolloverKeys,
      fixedDepositRolloverReadCount,
      failNextFixedDepositRolloverRead,
    } = await mount("finance", "client");
    await fireEvent.press(await screen.findByRole("button", { name: "View fixed deposits" }));
    await fireEvent.changeText(await screen.findByLabelText("Fixed deposit amount"), "1000");
    await fireEvent.press(screen.getByRole("button", { name: "Review deposit terms" }));
    expect(await screen.findByText("90 days at 2% annual simple interest")).toBeTruthy();
    expect(screen.getByText("Interest at maturity · KES 4.93")).toBeTruthy();
    expect(screen.getByText("Maturity payout · KES 1,004.93")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fund fixed deposit" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Fixed deposit Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "987654");
    await fireEvent.press(screen.getByRole("button", { name: "Fund fixed deposit" }));
    expect(await screen.findByText("Fixed deposit funded")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Back to fixed deposits" }));
    expect(await screen.findByText("KES 1,000.00 · Locked until maturity")).toBeTruthy();
    expect(fixedDepositRolloverReadCount()).toBe(0);
    jest.mocked(randomUUID).mockReturnValueOnce("10000000-0000-4000-8000-000000000697");
    await fireEvent.press(screen.getByRole("button", { name: "Manage rollover" }));
    expect(await screen.findByText("Rollover available")).toBeTruthy();
    expect(screen.getByText("New principal · KES 1,004.93")).toBeTruthy();
    expect(screen.getByText("Projected interest · KES 4.95")).toBeTruthy();
    expect(screen.getByText("Projected maturity amount · KES 1,009.88")).toBeTruthy();
    expect(fixedDepositRolloverReadCount()).toBe(1);
    await fireEvent.press(screen.getByRole("button", { name: "Review rollover terms" }));
    expect(screen.getByRole("button", { name: "Authorize rollover" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("checkbox", { name: "I accept these exact rollover terms." }));
    await fireEvent.changeText(screen.getByLabelText("Fixed deposit Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "987654");
    await fireEvent.press(screen.getByRole("button", { name: "Authorize rollover" }));
    expect(await screen.findByText(/outcome is uncertain/)).toBeTruthy();
    failNextFixedDepositRolloverRead();
    await fireEvent.press(screen.getByRole("button", { name: "Check rollover status" }));
    expect(await screen.findByText("Fixed deposits are unavailable in this environment.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Check rollover status" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Back to rollover status" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Check rollover status" }));
    expect(await screen.findByText(/No matching change was recorded/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Fixed deposit Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "987655");
    await fireEvent.press(screen.getByRole("button", { name: "Authorize rollover" }));
    expect(await screen.findByText("Rollover authorized · awaiting settlement")).toBeTruthy();
    expect(fixedDepositRolloverKeys).toHaveLength(2);
    expect(fixedDepositRolloverKeys[0]).toBe("10000000-0000-4000-8000-000000000697");
    expect(fixedDepositRolloverKeys[1]).toBe(fixedDepositRolloverKeys[0]);

    jest.mocked(randomUUID).mockReturnValueOnce("10000000-0000-4000-8000-000000000698");
    await fireEvent.press(screen.getByRole("button", { name: "Review revocation" }));
    expect(screen.getByText(/Revocation is irreversible for this term/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Revoke rollover" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("checkbox", { name: "I understand this rollover instruction cannot be restored for this term." }));
    await fireEvent.changeText(screen.getByLabelText("Fixed deposit Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "987656");
    await fireEvent.press(screen.getByRole("button", { name: "Revoke rollover" }));
    expect(await screen.findByText("Rollover instruction revoked")).toBeTruthy();
    expect(fixedDepositRolloverKeys).toHaveLength(3);
    expect(fixedDepositRolloverKeys[2]).toBe("10000000-0000-4000-8000-000000000698");
  });

  it("does not post a fixed-deposit rollover after its membership-bound screen unmounts during TOTP", async () => {
    if (audience !== "client") return;
    const {
      screen,
      navigate,
      requests,
      seedFixedDeposit,
      holdNextClientTotpProof,
      releaseClientTotpProof,
    } = await mount("home", "client");
    seedFixedDeposit();
    await navigate("finance");
    await fireEvent.press(await screen.findByRole("button", { name: "View fixed deposits" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Manage rollover" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Review rollover terms" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "I accept these exact rollover terms." }));
    await fireEvent.changeText(screen.getByLabelText("Fixed deposit Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "987654");
    holdNextClientTotpProof();
    await fireEvent.press(screen.getByRole("button", { name: "Authorize rollover" }));
    await waitFor(() => expect(requests).toContain("/api/v1/security/client/totp/prove"));
    await navigate("home");
    await act(async () => {
      releaseClientTotpProof();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    expect(requests.filter((path) => path.endsWith("/rollover/authorize"))).toHaveLength(0);
  });

  it("shows the current wallet settlement when an accepted rollover settles before reconciliation", async () => {
    if (audience !== "client") return;
    const { screen, navigate, seedFixedDeposit, settleRolloverToWalletOnNextRead, skipFirstRolloverAuthorizationFailure } =
      await mount("home", "client");
    seedFixedDeposit();
    settleRolloverToWalletOnNextRead();
    skipFirstRolloverAuthorizationFailure();
    await navigate("finance");
    await fireEvent.press(await screen.findByRole("button", { name: "View fixed deposits" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Manage rollover" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Review rollover terms" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "I accept these exact rollover terms." }));
    await fireEvent.changeText(screen.getByLabelText("Fixed deposit Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "987654");
    await fireEvent.press(screen.getByRole("button", { name: "Authorize rollover" }));
    expect(await screen.findByText("Maturity proceeds settled to your original wallet")).toBeTruthy();
    expect(screen.queryByText("Rollover authorized · awaiting settlement")).toBeNull();
  });

  it("clears stale rollover terms when a conflict is followed by a failed refresh", async () => {
    if (audience !== "client") return;
    const { screen, navigate, seedFixedDeposit, conflictNextRolloverAuthorizationAndFailRead } =
      await mount("home", "client");
    seedFixedDeposit();
    await navigate("finance");
    await fireEvent.press(await screen.findByRole("button", { name: "View fixed deposits" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Manage rollover" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Review rollover terms" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "I accept these exact rollover terms." }));
    await fireEvent.changeText(screen.getByLabelText("Fixed deposit Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "987654");
    conflictNextRolloverAuthorizationAndFailRead();
    await fireEvent.press(screen.getByRole("button", { name: "Authorize rollover" }));
    expect(await screen.findAllByText("Fixed deposits are unavailable in this environment.")).not.toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Review rollover terms" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Retry rollover status" }));
    expect(await screen.findByRole("button", { name: "Review rollover terms" })).toBeTruthy();
  });

  it("recovers the same personal savings funding receipt if the first response is lost", async () => {
    if (audience !== "client") return;
    const { screen, savingsKeys } = await mount("finance", "client");
    await fireEvent.press(await screen.findByRole("button", { name: "View personal savings" }));
    await fireEvent.changeText(await screen.findByLabelText("Savings amount"), "250");
    await fireEvent.press(screen.getByRole("button", { name: "Review savings funding" }));

    async function confirm() {
      await fireEvent.changeText(screen.getByLabelText("Savings funding Wallet PIN"), "123456");
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
      await fireEvent.press(screen.getByRole("button", { name: "Confirm savings funding" }));
    }

    await confirm();
    expect(await screen.findByText(/Funding outcome is uncertain/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Check savings statement" }));
    expect(await screen.findByText("KES 250.00 · Wallet funding")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Review savings funding" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Resume funding review" }));
    await confirm();
    expect(await screen.findByText("Savings funding posted")).toBeTruthy();
    expect(savingsKeys).toHaveLength(2);
    expect(savingsKeys[0]).toBe(savingsKeys[1]);
    await fireEvent.press(screen.getByRole("button", { name: "Back to savings" }));
    expect(await screen.findByText("Savings principal · KES 250.00")).toBeTruthy();
    expect(screen.getByText("KES 250.00 · Wallet funding")).toBeTruthy();
    await fireEvent.changeText(await screen.findByLabelText("Savings amount"), "251");
    expect(screen.getByRole("button", { name: "Review savings withdrawal" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Savings amount"), "100");
    await fireEvent.press(screen.getByRole("button", { name: "Review savings withdrawal" }));
    expect(screen.getByText("Return KES 100.00 from savings to your personal wallet.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Savings withdrawal Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "765432");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm savings withdrawal" }));
    expect(await screen.findByText("Savings withdrawal posted")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Back to savings" }));
    expect(await screen.findByText("Savings principal · KES 150.00")).toBeTruthy();
    expect(screen.getByText("KES 100.00 · Returned to your wallet")).toBeTruthy();
  });

  it("keeps lending applications out of the first Client release", async () => {
    if (audience !== "client") return;
    seedBorrowerApplications = true;
    const { screen, requests } = await mount("finance", "client");
    const applicationsRoute = "/api/v1/client/finance/loan-applications";
    await waitFor(() => expect(screen.getByText("My wallet")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "View loan applications" })).toBeNull();
    expect(requests).not.toContain(applicationsRoute);
  });

  it("keeps loan guarantee invitations out of the first Client release", async () => {
    if (audience !== "client") return;
    seedLoanGuaranteeOffers = true;
    const { screen, requests } = await mount("finance", "client");
    await waitFor(() => expect(screen.getByText("My wallet")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Review guarantee offer" })).toBeNull();
    expect(requests).not.toContain("/api/v1/client/finance/loan-guarantee-offers");
  });

  it("shows prior activation refunds when the current Branch fee is off and keeps earlier reviews", async () => {
    if (audience !== "client") return;
    seedActivationRecoveries = true;
    const { screen, requests } = await mount("finance", "client");
    await waitFor(() => expect(screen.getByText("KES 175.00 · Refunded to your wallet")).toBeTruthy());
    expect(screen.queryByLabelText("Activation installment amount")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "View activation refund receipt" }));
    expect(screen.getByText(/Journal reference.*000000000727/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Close refund receipt" }));
    await fireEvent.press(screen.getByRole("button", { name: "Load earlier recoveries" }));
    await waitFor(() => expect(screen.getByText("KES 100.00 · Refund needs review")).toBeTruthy());
    expect(screen.getByText("KES 175.00 · Refunded to your wallet")).toBeTruthy();
    expect(requests.filter((path) => path.endsWith("/activation-fee/recoveries"))).toHaveLength(2);
  });

  it("reviews an activation installment and retries a lost receipt with the same scoped key", async () => {
    if (audience !== "client") return;
    seedActivationFee = true;
    const { screen, requests } = await mount("finance", "client");
    await waitFor(() => expect(screen.getByText("KES 475.00 remaining")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Activation installment amount"), "480");
    expect(screen.getByRole("button", { name: "Review activation payment" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Activation installment amount"), "175");
    await fireEvent.press(screen.getByRole("button", { name: "Review activation payment" }));

    async function submit() {
      await fireEvent.changeText(screen.getByLabelText("Activation payment Wallet PIN"), "123456");
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
      await fireEvent.press(screen.getByRole("button", { name: "Pay activation installment" }));
    }

    await submit();
    await waitFor(() => expect(screen.getByText(/Payment outcome is uncertain/)).toBeTruthy());
    await submit();
    await waitFor(() => expect(screen.getByText("Activation installment paid")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Close receipt" }));
    await waitFor(() => expect(screen.getByText("KES 300.00 remaining")).toBeTruthy());
    expect(requests.filter((path) => path === "/api/v1/client/finance/activation-fee/payments")).toHaveLength(2);
  });

  it("charges a Group penalty after wallet PIN and step-up and displays its exact receipt", async () => {
    if (audience !== "client") return;
    seedGroupPenalty = true;
    const { screen, requests } = await mount("finance", "client");
    await waitFor(() => expect(screen.getByText("KES 100.00 · Assessed")).toBeTruthy());
    expect(screen.getByText("Outstanding at the deadline · KES 750.00")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Review penalty payment" }));
    expect(screen.getByRole("button", { name: "Pay penalty" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Pay penalty" }));
    await waitFor(() => expect(screen.getByText("Penalty paid")).toBeTruthy());
    expect(screen.getByText(/Journal reference/)).toBeTruthy();
    expect(requests).toContain("/api/v1/security/client/totp/prove");
  });

  it("shows assessments to the selected Group Leader without a Member payment action", async () => {
    if (audience !== "admin") return;
    seedGroupPenalty = true;
    const { screen, requests } = await mount("finance", "admin", false, "group_leader");
    await waitFor(() => expect(screen.getByText("KES 100.00 · Assessed")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Review penalty payment" })).toBeNull();
    expect(requests).toContain("/api/v1/admin/finance/groups/00000000-0000-4000-8000-000000000003/penalties");
    const cbo = await mount("finance", "admin", false, "cbo_admin");
    expect(cbo.screen.queryByText("Group penalties")).toBeNull();
    expect(cbo.requests.some((path) => path.endsWith("/penalties"))).toBe(false);
  });

  it("requests a partial subscription payment using wallet PIN and step-up", async () => {
    if (audience !== "admin") return;
    await withNoopAppStateSubscription(async () => {
      const { screen, requests } = await mount("finance", "admin", false, "cbo_admin");
      await waitFor(() => expect(screen.getByRole("button", { name: "Payments for period 23" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Payments for period 23" }));
      await waitFor(() => expect(screen.getByLabelText("Amount in KES")).toBeTruthy());
      await fireEvent.changeText(screen.getByLabelText("Amount in KES"), "3000.01");
      expect(screen.getByRole("button", { name: "Review payment" })).toBeDisabled();
      await fireEvent.changeText(screen.getByLabelText("Amount in KES"), "1750");
      await fireEvent.press(screen.getByRole("button", { name: "Review payment" }));
      expect(screen.getByRole("button", { name: "Request payment" })).toBeDisabled();
      await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
      await fireEvent.press(screen.getByRole("button", { name: "Request payment" }));
      await waitFor(() => expect(screen.getByText(/Awaiting Branch approval/)).toBeTruthy());
      expect(screen.getByText(/Remaining to request · KES 1,250.00/)).toBeTruthy();
      expect(requests).toContain("/api/v1/security/admin/totp/prove");
      expect(requests).not.toContain("/api/v1/admin/finance/cbo-subscription-approvals");
    });
  });

  it("keeps a reviewed subscription payment bound to its selected period", async () => {
    if (audience !== "admin") return;
    failSubscriptionPaymentReadAfterRequest = true;
    const { screen, requests } = await mount("finance", "admin", false, "cbo_admin");
    const selectedObligationId = "00000000-0000-4000-8000-000000000723";
    await waitFor(() => expect(screen.getByRole("button", { name: "Payments for period 23" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Payments for period 23" }));
    await waitFor(() => expect(screen.getByLabelText("Amount in KES")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Payments for period 22" })).toBeNull();
    expect(screen.getByText("Period 23 · KES 3,000.00")).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("Amount in KES"), "1750");
    await fireEvent.press(screen.getByRole("button", { name: "Review payment" }));
    expect(screen.queryByRole("button", { name: "Payments for period 22" })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Request payment" }));
    await waitFor(() => expect(screen.getByText("Subscription payments could not be loaded.")).toBeTruthy());
    expect(screen.getByText("Payment sent for Branch approval.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Payments for period 22" })).toBeNull();
    expect(requests).toContain(
      `/api/v1/admin/finance/cbos/00000000-0000-4000-8000-000000000003/subscription-obligations/${selectedObligationId}/payments`,
    );
  });

  it("lets a Branch reviewer hold a scoped CBO payment after fresh step-up", async () => {
    if (audience !== "admin") return;
    await withNoopAppStateSubscription(async () => {
      seedSubscriptionApproval = true;
      const { screen, requests } = await mount("finance", "admin", false, "branch_admin");
      await waitFor(() => expect(screen.getByText("Athens CBO · Period 23")).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Review approval" }));
      expect(screen.getByRole("button", { name: "Approve payment" })).toBeDisabled();
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
      await fireEvent.press(screen.getByRole("button", { name: "Approve payment" }));
      await waitFor(() => expect(screen.getByText("Approved and held")).toBeTruthy());
      await waitFor(() => expect(screen.getByText("No subscription payments to review")).toBeTruthy());
      expect(requests).toContain("/api/v1/security/admin/totp/prove");
    });
  });

  it("claims and escalates a masked provider discrepancy with separate authenticator proofs", async () => {
    if (audience !== "admin") return;
    seedReconciliationCase = true;
    const { screen, requests } = await mount("finance", "admin", false, "platform_admin", null, true);
    await waitFor(() => expect(screen.getByText("Missing internal payment")).toBeTruthy());
    expect(screen.getByText("Receipt ending 9835")).toBeTruthy();
    expect(screen.queryByText(/SANDBOX9835/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "View source comparison" }));
    await waitFor(() => expect(requests).toContain(`${providerStatementsPath}/${statementId}/findings`));
    await fireEvent.press(screen.getByRole("button", { name: "Close comparison" }));
    await fireEvent.press(screen.getByRole("button", { name: "Claim case" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm case action" }));
    await waitFor(() => expect(screen.getByText("Investigating · Assigned to you")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Escalate case" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm case action" }));
    await waitFor(() => expect(screen.getByText("Escalated · Assigned to you")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Claim case" })).toBeNull();
    expect(requests.filter((path) => path === "/api/v1/security/admin/totp/prove")).toHaveLength(2);

    const cbo = await mount("finance", "admin", false, "cbo_admin");
    expect(cbo.screen.queryByText("Provider exceptions")).toBeNull();
    expect(cbo.requests).not.toContain(providerCasesPath);
  });

  it("imports a normalized statement after step-up and displays its masked comparison", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("finance", "admin", false, "platform_admin");
    await waitFor(() => expect(screen.getByText("No imported statements")).toBeTruthy());
    expect(screen.getAllByText("Platform workspace").length).toBeGreaterThan(0);
    jest.mocked(pickProviderStatementFile).mockResolvedValueOnce(
      parseProviderStatementFile(JSON.stringify(statementInput)),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Import normalized JSON" }));
    await waitFor(() => expect(screen.getByText("Review statement import")).toBeTruthy());
    expect(screen.getByText("M-Pesa deposits · 1 line")).toBeTruthy();
    expect(screen.queryByText("SYNTHETIC9835")).toBeNull();
    expect(screen.getByRole("button", { name: "Import statement" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Import statement" }));
    await waitFor(() => expect(screen.getByText("Statement comparison")).toBeTruthy());
    await waitFor(() => expect(screen.getAllByText("Queued").length).toBeGreaterThan(0));
    expect(screen.queryByText("No discrepancies found in this comparison.")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Refresh comparison" }));
    await waitFor(() => expect(screen.getByText("Missing internal payment")).toBeTruthy());
    expect(screen.getByText(/Receipt ending in 9835/)).toBeTruthy();
    expect(screen.getByText(/KES 1234.50/)).toBeTruthy();
    expect(screen.queryByText("SYNTHETIC9835")).toBeNull();
    expect(requests).toContain("/api/v1/security/admin/totp/prove");

    const cbo = await mount("finance", "admin", false, "cbo_admin");
    await waitFor(() => expect(cbo.screen.getByText(/Period 23/)).toBeTruthy());
    expect(cbo.screen.queryByText("Provider statement reconciliation")).toBeNull();
    expect(cbo.requests).not.toContain(providerStatementsPath);
  });

  it("validates and publishes wallet debit limits through Platform Finance", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("finance", "admin", false, "platform_admin", null, true);
    await waitFor(() => expect(screen.getByText("No wallet debit policy is published.")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Configure wallet debit limits" }));
    const member = "Member wallets · Per transaction (KES)";
    expect(screen.getByLabelText(member).props.value).toBe("5000.00");
    expect(screen.getByLabelText("Organization wallets · Monthly (KES)").props.value).toBe("100000.00");
    await fireEvent.changeText(screen.getByLabelText(member), "11000.00");
    await fireEvent.press(screen.getByRole("button", { name: "Review debit limit draft" }));
    expect(screen.getByText(/daily limit must cover one transaction/)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText(member), "4500.50");
    await fireEvent.press(screen.getByRole("button", { name: "Review debit limit draft" }));
    expect(screen.getByRole("button", { name: "Save debit limit draft" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Save debit limit draft" }));
    await waitFor(() => expect(screen.getByText("Wallet debit limit draft saved.")).toBeTruthy());
    expect(screen.getByText("No wallet debit policy is published.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Review debit limit publication" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Publish debit limits" }));
    await waitFor(() => expect(screen.getByText("Active policy · version 1")).toBeTruthy());
    expect(requests.filter((path) => path === "/api/v1/security/admin/totp/prove")).toHaveLength(2);
  });

  it("versions and publishes CBO subscription notice settings in the selected Foundation", async () => {
    if (audience !== "admin") return;
    await withNoopAppStateSubscription(async () => {
      const { screen, requests } = await mount("finance", "admin");
      await waitFor(() => expect(screen.getByText(/Current policy · KES 3,000.00 every 4 months/)).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Configure subscription policy" }));
      expect(screen.getByLabelText("Reminder days after due").props.value).toBe("7");
      expect(screen.getByLabelText("Escalation days after due").props.value).toBe("14");
      await fireEvent.changeText(screen.getByLabelText("Reason for policy change"), "Update the notice timing");
      await fireEvent.changeText(screen.getByLabelText("Escalation days after due"), "6");
      await fireEvent.press(screen.getByRole("button", { name: "Review draft" }));
      expect(screen.getByText(/set the reminder before escalation/)).toBeTruthy();

      await fireEvent.changeText(screen.getByLabelText("Escalation days after due"), "15");
      await fireEvent.press(screen.getByRole("button", { name: "Review draft" }));
      expect(screen.getByRole("button", { name: "Save subscription draft" })).toBeDisabled();
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
      await fireEvent.press(screen.getByRole("button", { name: "Save subscription draft" }));
      await waitFor(() => expect(screen.getByText("Subscription policy draft saved.")).toBeTruthy());
      await waitFor(() => expect(screen.getByText(/Version 1 · draft/)).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Review publication" }));
      expect(screen.getByText("Configured reminder at day 7 · escalation at day 15")).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
      await fireEvent.press(screen.getByRole("button", { name: "Publish subscription policy" }));
      await waitFor(() => expect(screen.getByText("Subscription policy published.")).toBeTruthy());
      await waitFor(() => expect(screen.getByText(/Version 1 · published/)).toBeTruthy());
      expect(requests.filter((path) => path === "/api/v1/security/admin/totp/prove")).toHaveLength(2);

      const branch = await mount("finance", "admin", false, "branch_admin");
      expect(branch.screen.queryByText("CBO subscription policy")).toBeNull();
      expect(branch.requests.some((path) => path.endsWith("/cbo-subscription-policies"))).toBe(false);
    });
  });

  it("locks a policy confirmation during an uncertain draft and retries the same action key", async () => {
    if (audience !== "admin") return;
    const { screen, subscriptionPolicyDraftKeys, setSubscriptionPolicyDraftFailures } = await mount("finance", "admin");
    setSubscriptionPolicyDraftFailures(1);
    await waitFor(() => expect(screen.getByRole("button", { name: "Configure subscription policy" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Configure subscription policy" }));
    await fireEvent.changeText(screen.getByLabelText("Reason for policy change"), "Update the notice timing");
    await fireEvent.changeText(screen.getByLabelText("Escalation days after due"), "15");
    await fireEvent.press(screen.getByRole("button", { name: "Review draft" }));

    expect(screen.getByRole("button", { name: "Save subscription draft" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Review draft" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel draft" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Configure subscription policy" })).toBeNull();
    expect(screen.queryByLabelText("Reason for policy change")).toBeNull();
    expect(screen.queryByLabelText("Billing period (months)")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Save subscription draft" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Retry policy change" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Review draft" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel draft" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Configure subscription policy" })).toBeNull();
    expect(screen.queryByLabelText("Reason for policy change")).toBeNull();
    expect(screen.queryByLabelText("Billing period (months)")).toBeNull();
    expect(screen.getByRole("button", { name: "Back to policy" })).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Retry policy change" }));
    await waitFor(() => expect(screen.getByText("Subscription policy draft saved.")).toBeTruthy());
    expect(subscriptionPolicyDraftKeys).toHaveLength(2);
    expect(subscriptionPolicyDraftKeys[0]).toMatch(/^[0-9a-f-]{36}$/i);
    expect(subscriptionPolicyDraftKeys[1]).toBe(subscriptionPolicyDraftKeys[0]);
  });

  it("creates scoped Branch organizations and saves real organization changes", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("community");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Branches" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Add branch" }));
    await fireEvent.changeText(screen.getByPlaceholderText("branch name"), "North Branch");
    await fireEvent.press(screen.getByRole("button", { name: "Save organization" }));
    await waitFor(() => expect(requests).toContain("/api/v1/admin/organizations"));
    await waitFor(() => expect(screen.getByText("branch created.")).toBeTruthy());

    await fireEvent.press(screen.getByRole("tab", { name: "Groups" }));
    await fireEvent.press(screen.getByRole("button", { name: /QA Group/ }));
    await fireEvent.changeText(screen.getByPlaceholderText("Organization name"), "Updated QA Group");
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    const contactVisibility = screen.getByRole("switch", {
      name: "Show contact details to members",
    });
    expect(contactVisibility.props.accessibilityState.checked).toBe(false);
    await fireEvent.press(contactVisibility);
    expect(
      screen.getByRole("switch", { name: "Show contact details to members" }).props
        .accessibilityState.checked,
    ).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.getByText("Organization details saved.")).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/organizations/00000000-0000-4000-8000-000000000020");
  });

  it("lets a Group Leader edit the assigned Group without archive controls", async () => {
    if (audience !== "admin") return;
    const assignedGroup: WorkspaceView["organizations"][number] = {
      id: "00000000-0000-4000-8000-000000000003",
      kind: "group",
      name: "Leader Group",
      parent_id: null,
      state: "active",
      version: 1,
      contact_name: null,
      contact_email: null,
      contact_phone: null,
      contact_public: false,
    };
    const { screen, requests } = await mount(
      "community",
      "admin",
      false,
      "group_leader",
      null,
      false,
      false,
      [],
      [],
      [],
      [],
      false,
      [assignedGroup],
    );
    await waitFor(() => expect(screen.getByRole("tab", { name: "Group" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Group" }));
    await fireEvent.press(screen.getByRole("button", { name: /Leader Group/ }));
    await fireEvent.changeText(
      screen.getByPlaceholderText("Organization name"),
      "Updated Leader Group",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    expect(screen.queryByRole("button", { name: "Archive organization" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.getByText("Organization details saved.")).toBeTruthy());
    expect(requests).toContain(
      "/api/v1/admin/organizations/00000000-0000-4000-8000-000000000003",
    );
  });

  it("lets a Platform Admin create the first Foundation", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount(
      "community",
      "admin",
      false,
      "platform_admin",
    );
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Branches" })).toBeTruthy(),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Add foundation" }),
    );
    await fireEvent.changeText(
      screen.getByPlaceholderText("foundation name"),
      "Central Foundation",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Save organization" }));
    await waitFor(() =>
      expect(screen.getByText("foundation created.")).toBeTruthy(),
    );
    expect(requests).toContain("/api/v1/admin/organizations");
  });

  it("lists, creates, and edits Foundation roots for Platform Admins", async () => {
    if (audience !== "admin") return;
    const organizations: WorkspaceView["organizations"] = [
      {
        id: "00000000-0000-4000-8000-000000000201",
        kind: "foundation",
        name: "Central Foundation",
        parent_id: null,
        state: "active",
        version: 1,
        contact_name: null,
        contact_email: null,
        contact_phone: null,
        contact_public: false,
      },
    ];
    const { screen, requests } = await mount(
      "community",
      "admin",
      false,
      "platform_admin",
      null,
      false,
      false,
      [],
      [],
      [],
      [],
      false,
      organizations,
    );
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Foundations" })).toBeTruthy(),
    );
    await fireEvent.press(screen.getByRole("tab", { name: "Foundations" }));
    expect(screen.getByText("Central Foundation")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Add foundation" }));
    await fireEvent.changeText(
      screen.getByPlaceholderText("foundation name"),
      "Second Foundation",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Save organization" }));
    await waitFor(() => expect(screen.getByText("foundation created.")).toBeTruthy());

    await fireEvent.press(screen.getByText("Central Foundation"));
    await fireEvent.changeText(
      screen.getByPlaceholderText("Organization name"),
      "Updated Central Foundation",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(screen.getByText("Organization details saved.")).toBeTruthy(),
    );
    expect(requests).toContain(
      "/api/v1/admin/organizations/00000000-0000-4000-8000-000000000201",
    );
  });

  it("lists and revokes authorized staff assignments from Admin Community", async () => {
    if (audience !== "admin") return;
    const { screen } = await mount("community");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Staff" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Staff" }));
    await waitFor(() => expect(screen.getByText("Ruth Staff")).toBeTruthy());
    expect(screen.getByText("ruth@example.test")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Revoke assignment" }));
    await waitFor(() => expect(screen.getByText("revoked", { exact: false })).toBeTruthy());
  });

  it("changes an authorized staff assignment role and workspace from a bottom sheet", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("community");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Staff" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Staff" }));
    await waitFor(() => expect(screen.getByText("Ruth Staff")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Change role or workspace" }));
    await waitFor(() => expect(screen.getByText("The workspace determines the assigned Admin role.", { exact: false })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Workspace and role: Select a workspace and role/ }));
    await fireEvent.press(screen.getByRole("radio", { name: "Test Foundation · foundation admin" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save assignment" }));
    await waitFor(() => expect(screen.getByText("foundation admin · active")).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/community/staff/00000000-0000-4000-8000-000000000060/role-change");
  });

  it("lets a CBO Admin review and revoke Group Leader assignments", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount(
      "community",
      "admin",
      false,
      "cbo_admin",
    );
    await waitFor(() => expect(screen.getByRole("tab", { name: "Staff" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Staff" }));
    await waitFor(() => expect(screen.getByText("Ruth Staff")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Revoke assignment" }));
    await waitFor(() => expect(screen.getByText("revoked", { exact: false })).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/community/staff");
  });

  it("loads recursive assigned organizations for Admin invitation scopes", async () => {
    if (audience !== "admin") return;
    const descendants: WorkspaceView["organizations"] = [
      {
        id: "00000000-0000-4000-8000-000000000030",
        kind: "cbo",
        name: "Central CBO",
        parent_id: "00000000-0000-4000-8000-000000000003",
        state: "active",
        version: 1,
        contact_name: null,
        contact_email: null,
        contact_phone: null,
        contact_public: false,
      },
      {
        id: "00000000-0000-4000-8000-000000000031",
        kind: "group",
        name: "Central Group",
        parent_id: "00000000-0000-4000-8000-000000000030",
        state: "active",
        version: 1,
        contact_name: null,
        contact_email: null,
        contact_phone: null,
        contact_public: false,
      },
    ];
    const { screen, requests, queryStrings } = await mount(
      "invite-member",
      "admin",
      false,
      "foundation_admin",
      null,
      false,
      false,
      [],
      [],
      [],
      [],
      false,
      descendants,
      true,
    );
    await waitFor(() => expect(screen.getByText("Central CBO")).toBeTruthy());
    expect(screen.getByText("Central Group")).toBeTruthy();
    expect(requests).toContain("/api/v1/admin/community");
    expect(queryStrings).toContain("?cursor=00000000-0000-4000-8000-000000000098&limit=100");
  });

  it("shows scoped people and ends a membership only from an authorized admin role", async () => {
    if (audience !== "admin") return;
    const { screen, queryStrings } = await mount("community");
    await waitFor(() =>
      expect(screen.getAllByRole("tab", { name: "People" }).length).toBeGreaterThan(0),
    );
    const peopleTab = screen
      .getAllByRole("tab", { name: "People" })
      .find((tab) => tab.props.accessibilityState?.selected === false);
    expect(peopleTab).toBeTruthy();
    await fireEvent.press(peopleTab!);
    await waitFor(() => expect(screen.getByText("Nia Member")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Search people"), " Nia ");
    await fireEvent.press(screen.getByRole("button", { name: "Search" }));
    await waitFor(() =>
      expect(queryStrings).toContain(
        "?organization_id=00000000-0000-4000-8000-000000000003&limit=50&search=Nia",
      ),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open details for Nia Member" }));
    expect(screen.getByText("Membership ID")).toBeTruthy();
    expect(screen.getByText("00000000-0000-4000-8000-000000000070")).toBeTruthy();
    expect(screen.getByText("CBO")).toBeTruthy();
    expect(screen.getAllByText("Owned organization").length).toBeGreaterThan(0);
    expect(screen.getByText("No Group placement")).toBeTruthy();
    expect(screen.queryByText("Organization")).toBeNull();
    expect(screen.getByText("Available updates")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "End membership" }));
    await fireEvent.press(screen.getByRole("button", { name: "Confirm end membership" }));
    await waitFor(() => expect(screen.getByText("revoked")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Close bottom sheet" }));
    expect(screen.queryByText("Membership ID")).toBeNull();
  });

  it("shows canonical CBO and Group names for a grouped People member", async () => {
    if (audience !== "admin") return;
    const { screen } = await mount(
      "community",
      "admin",
      false,
      "cbo_admin",
    );
    await waitFor(() =>
      expect(screen.getAllByRole("tab", { name: "Members" }).length).toBeGreaterThan(0),
    );
    const membersTab = screen
      .getAllByRole("tab", { name: "Members" })
      .find((tab) => tab.props.accessibilityState?.selected === false);
    if (membersTab) await fireEvent.press(membersTab);
    await waitFor(() => expect(screen.getByText("Nia Member")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Open details for Nia Member" }));

    expect(screen.getByText("Current CBO")).toBeTruthy();
    expect(screen.getByText("Current Group")).toBeTruthy();
    expect(screen.queryByText("00000000-0000-4000-8000-000000000021")).toBeNull();
  });

  it("suspends and reactivates a member while preserving access guidance", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("community");
    await waitFor(() =>
      expect(screen.getAllByRole("tab", { name: "People" }).length).toBeGreaterThan(0),
    );
    const peopleTab = screen
      .getAllByRole("tab", { name: "People" })
      .find((tab) => tab.props.accessibilityState?.selected === false);
    expect(peopleTab).toBeTruthy();
    await fireEvent.press(peopleTab!);
    await waitFor(() => expect(screen.getByText("Nia Member")).toBeTruthy());

    await fireEvent.press(screen.getByRole("button", { name: "Open details for Nia Member" }));
    await fireEvent.press(screen.getByRole("button", { name: "Suspend membership" }));
    expect(
      screen.getByText(/Financial obligations and schedules stay in place/),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Confirm suspension" }));
    await waitFor(() => expect(screen.getByText("suspended")).toBeTruthy());
    expect(requests).toContain(
      "/api/v1/admin/community/people/00000000-0000-4000-8000-000000000070/suspend",
    );

    await fireEvent.press(screen.getByRole("button", { name: "Reactivate membership" }));
    await fireEvent.press(screen.getByRole("button", { name: "Confirm reactivation" }));
    await waitFor(() => expect(screen.getByText("active")).toBeTruthy());
    expect(screen.getByText(/must sign in again to regain access/)).toBeTruthy();
    expect(requests).toContain(
      "/api/v1/admin/community/people/00000000-0000-4000-8000-000000000070/reactivate",
    );
  });

  it("requests a same-CBO Group transfer from Admin People with destination Leader review", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("community", "admin", false, "cbo_admin");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Members" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Members" }));
    await waitFor(() => expect(screen.getByText("Nia Member")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Open details for Nia Member" }));
    await fireEvent.press(screen.getByRole("button", { name: "Transfer to another Group" }));
    const destination = screen.getByRole("button", {
      name: "Destination Group: Select a Group in this CBO",
    });
    await fireEvent.press(destination);
    await fireEvent.press(screen.getByRole("radio", { name: "QA Group" }));
    await fireEvent.press(screen.getByRole("button", { name: "Request transfer" }));
    await waitFor(() =>
      expect(screen.getByText(/Transfer request sent to QA Group for Group Leader review/)).toBeTruthy(),
    );
    expect(requests).toContain(
      "/api/v1/admin/community/people/00000000-0000-4000-8000-000000000070/group-transfers",
    );
    await fireEvent.press(screen.getByRole("tab", { name: "QA Group" }));
    expect(screen.queryByText(/Transfer request sent to QA Group for Group Leader review/)).toBeNull();
  });

  it("does not offer a CBO Group transfer to a Group Leader", async () => {
    if (audience !== "admin") return;
    const { screen } = await mount("community", "admin", false, "group_leader");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Members" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Members" }));
    await waitFor(() => expect(screen.getByText("Zeus Member")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Transfer to another Group" })).toBeNull();
  });

  it("shows Group Leaders the source and destination for a transfer review", async () => {
    if (audience !== "admin") return;
    const { screen } = await mount("community", "admin", false, "group_leader");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Requests" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Requests" }));
    await waitFor(() => expect(screen.getByText("Persephone Member")).toBeTruthy());
    expect(screen.getByText("Group transfer · Source Group → Owned organization")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Approve" }));
    expect(screen.getByText(/Confirm this transfer\. The member will move from the source Group/)).toBeTruthy();
  });

  it("approves a pending CBO admission through the saved role scoped queue", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("community", "admin", false, "cbo_admin");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Approvals" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Approvals" }));
    await waitFor(() => expect(screen.getByText("Persephone Member")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Approve" }));
    await fireEvent.press(screen.getByRole("button", { name: "Confirm approval" }));
    await waitFor(() => expect(screen.getByText("Membership approved and saved.")).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/community/approvals");
    expect(requests).toContain("/api/v1/admin/community/approvals/00000000-0000-4000-8000-000000000070/decision");
  });

  it.each([
    { role: "foundation_admin", label: "Foundation Admin" },
    { role: "branch_admin", label: "Branch Admin" },
  ] as const)("lets a $label review descendant CBO admissions only", async ({ role }) => {
    if (audience !== "admin") return;
    const descendants: WorkspaceView["organizations"] = [
      {
        id: "00000000-0000-4000-8000-000000000030",
        kind: "cbo",
        name: "Central CBO",
        parent_id: "00000000-0000-4000-8000-000000000003",
        state: "active",
        version: 1,
        contact_name: null,
        contact_email: null,
        contact_phone: null,
        contact_public: false,
      },
      {
        id: "00000000-0000-4000-8000-000000000031",
        kind: "group",
        name: "Central Group",
        parent_id: "00000000-0000-4000-8000-000000000030",
        state: "active",
        version: 1,
        contact_name: null,
        contact_email: null,
        contact_phone: null,
        contact_public: false,
      },
    ];
    const { screen, approvalOrganizationIds } = await mount(
      "community",
      "admin",
      false,
      role,
      null,
      false,
      false,
      [],
      [],
      [],
      [],
      false,
      descendants,
    );
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Approvals" })).toBeTruthy(),
    );
    await fireEvent.press(screen.getByRole("tab", { name: "Approvals" }));
    await waitFor(() => expect(screen.getByText("Persephone Member")).toBeTruthy());
    expect(approvalOrganizationIds).toContain("00000000-0000-4000-8000-000000000030");
    expect(
      screen.queryByRole("button", { name: "Central Group · group" }),
    ).toBeNull();
    expect(approvalOrganizationIds).not.toContain(
      "00000000-0000-4000-8000-000000000031",
    );
  });

  it("lets a CBO Admin assign and demote a member executive office", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("community", "admin", false, "cbo_admin");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Members" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Members" }));
    await waitFor(() => expect(screen.getByText("Nia Member")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Open details for Nia Member" }));
    await fireEvent.press(screen.getByRole("button", { name: "Appoint Chairperson" }));
    await fireEvent.press(screen.getByRole("button", { name: "Confirm appointment" }));
    await waitFor(() => expect(screen.getByText("Chairperson appointment saved.")).toBeTruthy());
    expect(screen.getAllByText("Executive · Chairperson").length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole("button", { name: "Demote to ordinary member" }));
    await fireEvent.press(screen.getByRole("button", { name: "Confirm demotion" }));
    await waitFor(() => expect(screen.getByText("Executive office removed. The member remains an ordinary member.")).toBeTruthy());
    expect(requests).toContain(
      "/api/v1/admin/community/organizations/00000000-0000-4000-8000-000000000003/executives/00000000-0000-4000-8000-000000000070",
    );
  });

  it("shows a Client member's own executive office without changing the member audience", async () => {
    if (audience !== "client") return;
    const { screen } = await mount("community", "client", false, "foundation_admin", "chairperson");
    await waitFor(() => expect(screen.getByText("Community based organization")).toBeTruthy());
    expect(screen.getByText("Executive · Chairperson")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Appoint|Demote to ordinary member/ })).toBeNull();
  });

  it("loads and marks organization updates from the Client Community tab", async () => {
    if (audience !== "client") return;
    const { screen, requests } = await mount("community");
    await waitFor(() => expect(screen.getByText("My membership")).toBeTruthy());

    await fireEvent.press(screen.getByRole("button", { name: "Community updates" }));
    await waitFor(() => expect(screen.getByText("Membership restored")).toBeTruthy());
    expect(screen.getByText("Your membership is active again.")).toBeTruthy();
    expect(requests).toContain("/api/v1/client/notifications");

    await fireEvent.press(screen.getByRole("button", { name: "Mark update as read" }));
    await waitFor(() => expect(screen.getByText("Read")).toBeTruthy());
    expect(requests).toContain("/api/v1/client/notifications/00000000-0000-4000-8000-000000000052/read");
  });

  it("opens Group Leaders on the role-specific Members tab", async () => {
    if (audience !== "admin") return;
    const { screen } = await mount("community", "admin", false, "group_leader");
    await waitFor(() =>
      expect(
        screen.getByRole("tab", { name: "Members" }).props.accessibilityState.selected,
      ).toBe(true),
    );
    expect(screen.queryByRole("tab", { name: "Branches" })).toBeNull();
    await waitFor(() => expect(screen.getByText("Nia Member")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Open details for Nia Member" }));
    expect(screen.queryByRole("button", { name: "End membership" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Suspend membership" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reactivate membership" })).toBeNull();
  });

  if (audience === "client") it("keeps V8 finance requests separate from posted activity in the search rail", async () => {
    const { screen } = await mount("finance");
    await waitFor(() => expect(screen.getByLabelText("KES 200.00 available")).toBeTruthy());
    const requests = screen.getByRole("button", { name: "Requests" });
    expect(screen.getByTestId("client-posted-activity")).toBeTruthy();
    await fireEvent.press(requests);
    expect(screen.queryByTestId("client-posted-activity")).toBeNull();
    expect(screen.getByRole("header", { name: "Finance requests" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "All" }));
    expect(screen.getByTestId("client-posted-activity")).toBeTruthy();
  });

  it("shows the API-backed Finance overview, search controls and transaction details", async () => {
    const { screen, requests, queryStrings } = await mount("finance");
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Finance" })).toBeTruthy(),
    );
    await waitFor(() => expect(screen.getByLabelText("KES 200.00 available")).toBeTruthy());
    expect(screen.queryByText("Contribution obligations")).toBeNull();
    expect(screen.getAllByText("Money in").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Money out").length).toBeGreaterThan(0);
    if (audience === "client") {
      await fireEvent.press(screen.getByRole("tab", { name: "Insights" }));
      expect(screen.getByText(/Past 30 days/)).toBeTruthy();
      await fireEvent.press(screen.getByRole("tab", { name: "Activity" }));
    }
    expect(screen.getByLabelText("Search transactions")).toBeTruthy();
    if (audience === "client") {
      expect(screen.getAllByText(/^(Activity & insights|Transactions|Welfare funds)$/)
        .map((item) => item.props.children)).toEqual(["Activity & insights", "Transactions", "Welfare funds"]);
    }
    expect(screen.getByText("Internal transfer")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Mon, 2 Nov 2026" })).toBeTruthy();
    expect(screen.getByText("Completed")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Search transactions"), "transfer");
    if (audience === "admin") await fireEvent.press(screen.getByRole("button", { name: "Apply search" }));
    await waitFor(() =>
      expect(
        queryStrings.some((query) => {
          const params = new URLSearchParams(query);
          return params.get("search") === "transfer" && params.get("limit") === "50";
        }),
      ).toBe(true),
      { timeout: 1000 },
    );
    await fireEvent.press(screen.getByRole("button", { name: "Money in" }));
    await waitFor(() =>
      expect(
        queryStrings.some((query) => {
          const params = new URLSearchParams(query);
          return (
            params.get("search") === "transfer" &&
            params.get("direction") === "credit" &&
            params.get("limit") === "50"
          );
        }),
      ).toBe(true),
    );
    await fireEvent.press(screen.getByRole("button", { name: /^Internal transfer, \+ KES 23\.00, Completed/ }));
    expect(screen.getByText("Transaction reference")).toBeTruthy();
    expect(screen.getByText("00000000-0000-4000-8000-000000000091")).toBeTruthy();
    expect(screen.getByText("Activity: internal_transfer.settled")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    if (audience === "client") {
      expect(
        screen.getByRole("button", {
          name: "Send. Transfer to your CBO or Group, or request organization approval.",
        }),
      ).toBeEnabled();
      expect(
        screen.queryByRole("button", { name: /^Request\./ }),
      ).toBeNull();
      expect(
        screen.getByRole("button", {
          name: "Withdraw. Send money to an M-Pesa number after fee, number and security checks.",
        }),
      ).toBeEnabled();
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Deposit. Top up your personal wallet with a secure M-Pesa prompt.",
        }),
      );
      expect(screen.getByText("Step 1 of 3 · Deposit details")).toBeTruthy();
      expect(screen.getByText("Top up personal wallet")).toBeTruthy();
      expect(screen.getByLabelText("Amount (KES)")).toBeTruthy();
      expect(screen.getByLabelText("M-Pesa number")).toBeTruthy();
      expect(screen.getByLabelText("Confirm M-Pesa number")).toBeTruthy();
      expect(requests).not.toContain("/api/v1/client/finance/deposits");
      expect(
        screen.getByRole("button", { name: "Review deposit" }),
      ).toBeDisabled();
    } else {
      expect(
        screen.queryByRole("button", { name: /^(Deposit|Withdraw)\./ }),
      ).toBeNull();
    }
    expect(requests).toContain(`/api/v1/${audience}/finance`);
  });

  it("hides the previous organization balance when a new finance scope fails to load", async () => {
    if (audience !== "admin") return;
    const organizations: WorkspaceView["organizations"] = [
      {
        id: "00000000-0000-4000-8000-000000000101",
        kind: "cbo",
        name: "North CBO",
        parent_id: null,
        state: "active",
        version: 1,
        contact_name: null,
        contact_email: null,
        contact_phone: null,
        contact_public: false,
      },
      {
        id: "00000000-0000-4000-8000-000000000102",
        kind: "group",
        name: "South Group",
        parent_id: "00000000-0000-4000-8000-000000000101",
        state: "active",
        version: 1,
        contact_name: null,
        contact_email: null,
        contact_phone: null,
        contact_public: false,
      },
    ];
    const { screen, setFinanceUnavailable } = await mount(
      "finance",
      "admin",
      false,
      "foundation_admin",
      null,
      false,
      false,
      [],
      [],
      [],
      [],
      false,
      organizations,
    );
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "View wallet" })).toHaveLength(1),
    );
    await waitFor(() => expect(screen.getByLabelText("KES 200.00 available")).toBeTruthy());

    setFinanceUnavailable(true);
    await fireEvent.press(screen.getByRole("button", { name: "View wallet" }));
    await waitFor(() =>
      expect(screen.getByText("Request failed (503).")).toBeTruthy(),
    );
    expect(screen.queryByLabelText("KES 200.00 available")).toBeNull();
    expect(screen.queryByTestId("admin-posted-activity")).toBeNull();
  });

  it("hides posted activity amounts in the list and its detail sheet", async () => {
    const { screen } = await mount("finance");
    const visibleAmount = /^Internal transfer, \+ KES 23\.00, Completed/;
    await waitFor(() => expect(screen.getByRole("button", { name: visibleAmount })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Hide wallet amounts" }));
    expect(screen.queryByRole("button", { name: visibleAmount })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /^Internal transfer, amount hidden, Completed/i }));
    expect(screen.getByText("Transaction reference")).toBeTruthy();
    expect(screen.queryByText(/KES 23\.00/)).toBeNull();
  });

  it("loads another finance activity page with its cursor and keeps existing entries once", async () => {
    const { screen, queryStrings } = await mount("finance");
    await waitFor(() =>
      expect(screen.getByText("Internal transfer")).toBeTruthy(),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Load more activity" }),
    );
    await waitFor(() =>
      expect(screen.getByText("mpesa deposit settled")).toBeTruthy(),
    );
    expect(screen.getAllByText("Internal transfer")).toHaveLength(1);
    expect(
      queryStrings.some((query) => {
        const params = new URLSearchParams(query);
        return (
          params.get("cursor") === "00000000-0000-4000-8000-000000000092" &&
          params.get("limit") === "50"
        );
      }),
    ).toBe(true);
    expect(
      screen.queryByRole("button", { name: "Load more activity" }),
    ).toBeNull();
  });

  it("requires an explicit deposit review before requesting an M-Pesa prompt", async () => {
    if (audience !== "client") return;
    const { screen, requests } = await mount("finance");
    await waitFor(() => expect(screen.getByText("My wallet")).toBeTruthy());
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Deposit. Top up your personal wallet with a secure M-Pesa prompt.",
      }),
    );
    expect(screen.getByTestId("bottom-sheet-full")).toBeTruthy();
    expect(screen.getByTestId("client-deposit-details")).toBeTruthy();
    expect(screen.getByLabelText("Amount (KES)")).toBeTruthy();
    expect(screen.getByLabelText("M-Pesa number")).toBeTruthy();
    expect(screen.getByLabelText("Confirm M-Pesa number")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Review deposit" }),
    ).toBeTruthy();
    expect(screen.getByText("Step 1 of 3 · Deposit details")).toBeTruthy();
    expect(
      screen.getByText("Wallet updates after M-Pesa confirms payment."),
    ).toBeTruthy();
    expect(
      screen.queryByText(
        "Review the amount and phone number before requesting an M-Pesa prompt. Your wallet changes only after M-Pesa confirms payment.",
      ),
    ).toBeNull();
    expect(requests).not.toContain("/api/v1/client/finance/deposits");

    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "100.00");
    await fireEvent.changeText(screen.getByLabelText("M-Pesa number"), "+254712345678");
    await fireEvent.changeText(screen.getByLabelText("Confirm M-Pesa number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Review deposit" }));
    expect(screen.getByText("Step 2 of 3 · Review details")).toBeTruthy();
    expect(requests).not.toContain("/api/v1/client/finance/deposits");

    await fireEvent.press(screen.getByRole("button", { name: "Request M-Pesa prompt" }));
    await waitFor(() =>
      expect(screen.getByText(/Approve the prompt if it appears on your phone/)).toBeTruthy(),
    );
    expect(requests).toContain("/api/v1/client/finance/deposits");
    expect(screen.getByText("Step 3 of 3 · M-Pesa confirmation")).toBeTruthy();
  });

  it("closes the deposit sheet after M-Pesa settlement is confirmed", async () => {
    if (audience !== "client") return;
    const { screen, settleAcceptedDeposit } = await mount("finance");
    await waitFor(() => expect(screen.getByText("My wallet")).toBeTruthy());
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Deposit. Top up your personal wallet with a secure M-Pesa prompt.",
      }),
    );
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "100.00");
    await fireEvent.changeText(screen.getByLabelText("M-Pesa number"), "+254712345678");
    await fireEvent.changeText(screen.getByLabelText("Confirm M-Pesa number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Review deposit" }));
    await fireEvent.press(screen.getByRole("button", { name: "Request M-Pesa prompt" }));
    await waitFor(() => expect(screen.getByText("Step 3 of 3 · M-Pesa confirmation")).toBeTruthy());

    settleAcceptedDeposit();
    await waitFor(
      () => expect(screen.queryByTestId("bottom-sheet-full")).toBeNull(),
      { timeout: 6_000 },
    );
  });

  it("reuses the deposit idempotency key after acceptance when the response is lost", async () => {
    if (audience !== "client") return;
    const { screen, depositRequestKeys, acceptedDepositCount, setFinanceTimeoutAfterAcceptance } = await mount(
      "finance", "client",
    );
    setFinanceTimeoutAfterAcceptance("deposit");
    await waitFor(() => expect(screen.getByText("My wallet")).toBeTruthy());
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Deposit. Top up your personal wallet with a secure M-Pesa prompt.",
      }),
    );
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "100.00");
    await fireEvent.changeText(screen.getByLabelText("M-Pesa number"), "+254712345678");
    await fireEvent.changeText(screen.getByLabelText("Confirm M-Pesa number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Review deposit" }));
    await fireEvent.press(screen.getByRole("button", { name: "Request M-Pesa prompt" }));
    await waitFor(() =>
      expect(
        screen.getByText(/we could not confirm this deposit/i),
      ).toBeTruthy(),
    );

    await fireEvent.press(screen.getByRole("button", { name: "Retry this deposit" }));
    await waitFor(() =>
      expect(screen.getByText(/Approve the prompt if it appears on your phone/)).toBeTruthy(),
    );
    expect(depositRequestKeys).toHaveLength(2);
    expect(depositRequestKeys[1]).toBe(depositRequestKeys[0]);
    expect(acceptedDepositCount()).toBe(1);
  });

  it("quotes and submits an explicitly confirmed client withdrawal", async () => {
    if (audience !== "client") return;
    const { screen, requests, financeMutationKeys, acceptedFinanceMutationCount, setFinanceTimeoutAfterAcceptance } = await mount("finance", "client", false, "foundation_admin", "chairperson");
    setFinanceTimeoutAfterAcceptance("client_request");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Withdraw\./ }));
    expect(screen.getByTestId("bottom-sheet-full")).toBeTruthy();
    expect(screen.getByText("Step 1 of 4 · Source wallet")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Organization wallets" }));
    await fireEvent.press(screen.getByRole("button", { name: /QA Group · Account QA01-GROU-PWAL-LET1 · executive wallet/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Step 2 of 4 · Withdrawal details")).toBeTruthy();
    expect(screen.getByText("Funds settle only after provider confirmation.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("M-Pesa phone number"), "+254712345612");
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "250.00");
    await fireEvent.press(screen.getByRole("button", { name: "Review withdrawal" }));
    await waitFor(() => expect(screen.getByText("Step 3 of 4 · Review fees")).toBeTruthy());
    expect(screen.getByText(/Payout KES 250.00/)).toBeTruthy();
    expect(screen.getByText(/Recipient ending in 5612/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Confirm M-Pesa phone number"), "+254712345612");
    await fireEvent.press(screen.getByRole("button", { name: "Continue to security" }));
    expect(screen.getByText("Step 4 of 4 · Secure confirmation")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Request withdrawal" }));
    await waitFor(() =>
      expect(screen.getByText(/couldn't confirm whether the withdrawal request was accepted/i)).toBeTruthy(),
    );
    expect(screen.getByLabelText("Authenticator code").props.value).toBe("");
    expect(screen.getByRole("button", { name: "Retry withdrawal" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Retry withdrawal" }));
    await waitFor(() => expect(screen.getByText("Withdrawal requested. Funds are reserved while an authorized approver reviews it.")).toBeTruthy());
    expect(screen.queryByTestId("bottom-sheet-full")).toBeNull();
    expect(financeMutationKeys).toHaveLength(2);
    expect(financeMutationKeys[1]).toBe(financeMutationKeys[0]);
    expect(acceptedFinanceMutationCount()).toBe(1);
    expect(requests).toContain("/api/v1/client/finance/quotes");
    expect(requests).toContain("/api/v1/client/finance/requests");
    expect(requests).toContain("/api/v1/security/client/totp/prove");
  });

  it("shows a confirmed daily-limit refusal without locking withdrawal edits", async () => {
    if (audience !== "client") return;
    const { screen, acceptedFinanceMutationCount, denyWalletDebit } =
      await mount("finance", "client", false, "foundation_admin", "chairperson");
    denyWalletDebit();
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Withdraw\./ }));
    await fireEvent.press(screen.getByRole("tab", { name: "Organization wallets" }));
    await fireEvent.press(screen.getByRole("button", { name: /QA Group · Account QA01-GROU-PWAL-LET1 · executive wallet/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.changeText(screen.getByLabelText("M-Pesa phone number"), "+254712345612");
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "250.00");
    await fireEvent.press(screen.getByRole("button", { name: "Review withdrawal" }));
    await waitFor(() => expect(screen.getByText("Step 3 of 4 · Review fees")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Confirm M-Pesa phone number"), "+254712345612");
    await fireEvent.press(screen.getByRole("button", { name: "Continue to security" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Request withdrawal" }));
    await waitFor(() => expect(screen.getByText(/remaining daily limit/)).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Retry withdrawal" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /Back/ }));
    expect(screen.getByText("Step 3 of 4 · Review fees")).toBeTruthy();
    expect(acceptedFinanceMutationCount()).toBe(0);
  });

  it("lets the member correct a destination rejected at review or submission", async () => {
    if (audience !== "client") return;
    const { screen, acceptedFinanceMutationCount, setUnverifiedWithdrawalAt } =
      await mount("finance", "client", false, "foundation_admin", "chairperson");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Withdraw\./ }));
    await fireEvent.press(screen.getByRole("tab", { name: "Organization wallets" }));
    await fireEvent.press(screen.getByRole("button", { name: /QA Group · Account QA01-GROU-PWAL-LET1 · executive wallet/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.changeText(screen.getByLabelText("M-Pesa phone number"), "+254712345612");
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "250.00");

    setUnverifiedWithdrawalAt("quote");
    await fireEvent.press(screen.getByRole("button", { name: "Review withdrawal" }));
    await waitFor(() =>
      expect(screen.getByText(/Enter an M-Pesa number verified for this wallet/)).toBeTruthy(),
    );
    expect(screen.getByText("Step 2 of 4 · Withdrawal details")).toBeTruthy();

    setUnverifiedWithdrawalAt("request");
    await fireEvent.press(screen.getByRole("button", { name: "Review withdrawal" }));
    await waitFor(() => expect(screen.getByText("Step 3 of 4 · Review fees")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Confirm M-Pesa phone number"), "+254712345612");
    await fireEvent.press(screen.getByRole("button", { name: "Continue to security" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Request withdrawal" }));

    await waitFor(() =>
      expect(screen.getByText(/This number is no longer verified for this wallet/)).toBeTruthy(),
    );
    expect(screen.getByText("Step 2 of 4 · Withdrawal details")).toBeTruthy();
    expect(screen.queryByLabelText("Wallet PIN")).toBeNull();
    expect(screen.getByLabelText("Amount (KES)").props.value).toBe("250.00");
    expect(acceptedFinanceMutationCount()).toBe(0);
  });

  it("composes an amount-based bulk member transfer with exact legs", async () => {
    if (audience !== "client") return;
    const { screen } = await mount("finance", "client");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Send\./ }));
    await fireEvent.press(screen.getByRole("button", { name: /Personal wallet · Account A1B2-C3D4-E5F6-G7H8/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.press(screen.getByRole("button", { name: "Split or bulk transfer" }));
    await fireEvent.press(screen.getByRole("button", { name: /Athena Member/ }));
    await fireEvent.press(screen.getByRole("button", { name: /Zeus Member/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "10.00");
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.changeText(screen.getByLabelText("Athena Member · KES amount"), "5.00");
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.changeText(screen.getByLabelText("Zeus Member · KES amount"), "5.00");
    await fireEvent.press(screen.getByRole("button", { name: "Review transfer" }));
    await waitFor(() => expect(screen.getByText(/Transfer KES 10.00/)).toBeTruthy());
    expect(screen.getByText("Destination 1 · Account ATHN-MEMB-0000-0096 · KES 5.00")).toBeTruthy();
    expect(screen.getByText("Destination 2 · Account ZEUS-MEMB-0000-0098 · KES 5.00")).toBeTruthy();
  });

  it.each([
    { kind: "email", identifier: "new.member@example.test", normalized: "new.member@example.test" },
    { kind: "username", identifier: "  athena_member  ", normalized: "athena_member" },
    { kind: "wallet account number", identifier: " ATHN-MEMB-0000-0096 ", normalized: "ATHN-MEMB-0000-0096" },
  ])("looks up a Client recipient by $kind and reviews the selected wallet account", async ({ identifier, normalized }) => {
    if (audience !== "client") return;
    const { screen, requests, recipientLookupRequests } = await mount("finance", "client");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Send\./ }));
    await fireEvent.press(screen.getByRole("button", { name: /Personal wallet · Account A1B2-C3D4-E5F6-G7H8/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    await fireEvent.changeText(screen.getByLabelText("Email, username, or account number"), identifier);
    await fireEvent.press(screen.getByRole("button", { name: "Find recipient" }));
    const result = await screen.findByRole("button", {
      name: /Athena Member · @athena_member · Account ATHN-MEMB-0000-0096/,
    });
    await fireEvent.press(result);
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "10.00");
    await fireEvent.press(screen.getByRole("button", { name: "Review transfer" }));

    await waitFor(() => expect(screen.getByText("Step 4 of 4 · Review and confirm")).toBeTruthy());
    expect(screen.getByText("Destination account · ATHN-MEMB-0000-0096")).toBeTruthy();
    expect(requests).toContain("/api/v1/finance/recipients/lookup");
    expect(recipientLookupRequests).toEqual([
      {
        audience: "client",
        source_wallet_id: "00000000-0000-4000-8000-000000000090",
        identifier: normalized,
      },
    ]);
  });

  it("clears a stale recipient lookup warning after choosing a listed member", async () => {
    if (audience !== "client") return;
    const { screen } = await mount("finance", "client");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Send\./ }));
    await fireEvent.press(
      screen.getByRole("button", { name: /Personal wallet · Account A1B2-C3D4-E5F6-G7H8/ }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    await fireEvent.changeText(
      screen.getByLabelText("Email, username, or account number"),
      "missing_member",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Find recipient" }));
    await waitFor(() =>
      expect(screen.getByText("No eligible recipient matched that identifier.")).toBeTruthy(),
    );

    await fireEvent.press(screen.getByRole("button", { name: /Athena Member/ }));
    expect(screen.queryByText("No eligible recipient matched that identifier.")).toBeNull();
  });

  it("does not show another wallet's available balance in Client transfer destinations", async () => {
    if (audience !== "client") return;
    const { screen } = await mount("finance", "client", false, "foundation_admin", "chairperson");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Send\./ }));
    await fireEvent.press(screen.getByRole("button", { name: /Personal wallet · Account A1B2-C3D4-E5F6-G7H8/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    expect(screen.getByText("Step 2 of 4 · Choose destinations")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Organization wallets" }));
    expect(
      screen.getByRole("button", { name: /QA Group · GROUP · Account QA01-GROU-PWAL-LET1/ }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /KES 100\.00 available/ })).toBeNull();
  });

  it("keeps overview wallet amounts hidden while a financial action sheet is open", async () => {
    if (audience !== "client") return;
    const { screen } = await mount("finance", "client", false, "foundation_admin", "chairperson");
    await waitFor(() => expect(screen.getByLabelText("KES 200.00 available")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Send\./ }));
    await waitFor(() => expect(screen.getByText("Step 1 of 4 · Choose source wallet")).toBeTruthy());

    for (const testID of ["finance-overview-available-balance", "finance-overview-held-balance"]) {
      expect(screen.getByTestId(testID, { includeHiddenElements: true }).props.accessibilityLabel).toBe("Amount hidden");
    }
    expect(screen.getAllByLabelText("Amount hidden", { includeHiddenElements: true })).toHaveLength(4);
  });

  it("uses wallet tabs and PersonCards for withdrawal source selection", async () => {
    if (audience !== "client") return;
    const { screen } = await mount("finance", "client", false, "foundation_admin", "chairperson");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Withdraw\./ }));
    await waitFor(() => expect(screen.getByText("Step 1 of 4 · Source wallet")).toBeTruthy());

    expect(screen.getByRole("tab", { name: "Member wallets" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Organization wallets" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Personal wallet.*A1B2-C3D4-E5F6-G7H8/ }).props.accessibilityState?.selected,
    ).toBe(true);
    await fireEvent.press(screen.getByRole("tab", { name: "Organization wallets" }));
    expect(screen.getByRole("button", { name: /QA Group.*QA01-GROU-PWAL-LET1/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /KES \d+\.\d{2} available/ })).toBeNull();
  });

  it("preselects the personal transfer wallet without showing wallet balances in the chooser", async () => {
    if (audience !== "client") return;
    const { screen } = await mount("finance", "client", false, "foundation_admin", "chairperson");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Send\./ }));

    await waitFor(() => expect(screen.getByText("Step 1 of 4 · Choose source wallet")).toBeTruthy());
    expect(
      screen.getByRole("button", {
        name: /Personal wallet · Account A1B2-C3D4-E5F6-G7H8/,
      }).props.accessibilityState.selected,
    ).toBe(true);
    expect(screen.queryByRole("button", { name: /KES \d+\.\d{2} available/ })).toBeNull();
  });

  it("separates transfer destinations into organization and member wallet tabs", async () => {
    if (audience !== "client") return;
    const { screen } = await mount("finance", "client", false, "foundation_admin", "chairperson");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Send\./ }));
    await waitFor(() => expect(screen.getByText("Step 1 of 4 · Choose source wallet")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Continue/ }));
    await waitFor(() => expect(screen.getByText("Step 2 of 4 · Choose destinations")).toBeTruthy());

    expect(screen.getByRole("tab", { name: "Member wallets" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Organization wallets" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Athena Member/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /QA Group · GROUP · Account/ })).toBeNull();

    await fireEvent.press(screen.getByRole("tab", { name: "Organization wallets" }));
    expect(screen.getByRole("button", { name: /QA Group · GROUP · Account/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Athena Member/ })).toBeNull();
  });

  it("keeps the internal transfer sheet in visible steps before creating a quote", async () => {
    if (audience !== "client") return;
    const { screen, requests } = await mount("finance", "client");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Send\./ }));

    expect(screen.getByTestId("bottom-sheet-full")).toBeTruthy();
    expect(screen.getByText("Step 1 of 4 · Choose source wallet")).toBeTruthy();
    expect(screen.queryByLabelText("Amount (KES)")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /Personal wallet · Account A1B2-C3D4-E5F6-G7H8/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    expect(screen.getByText("Step 2 of 4 · Choose destinations")).toBeTruthy();
    expect(
      screen.getByTestId("client-transfer-destination-options-scroll").props.style,
    ).toMatchObject({ maxHeight: 250 });
    await fireEvent.press(screen.getByRole("button", { name: /Athena Member/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    expect(screen.getByText("Step 3 of 4 · Transfer details")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Athena Member/ })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "10.00");
    await fireEvent.press(screen.getByRole("button", { name: "Review transfer" }));

    await waitFor(() => expect(screen.getByText("Step 4 of 4 · Review and confirm")).toBeTruthy());
    expect(screen.getByLabelText("Wallet PIN")).toBeTruthy();
    expect(requests).toContain("/api/v1/client/finance/quotes");
    expect(
      requests.filter((path) => path === "/api/v1/client/finance/requests"),
    ).toHaveLength(1);
  });

  it("closes the transfer sheet after the API accepts the transfer request", async () => {
    if (audience !== "client") return;
    const { screen, navigate, setClientTransferPosted } = await mount("finance", "client");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await navigate("finance", { financeAction: "transfer" });
    await waitFor(() => expect(screen.getByText("Step 1 of 4 · Choose source wallet")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Personal wallet/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(screen.getByText("Step 2 of 4 · Choose destinations")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Athena Member/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "10.00");
    await fireEvent.press(screen.getByRole("button", { name: "Review transfer" }));
    await waitFor(() => expect(screen.getByText("Step 4 of 4 · Review and confirm")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    setClientTransferPosted(true);
    await fireEvent.press(screen.getByRole("button", { name: /Send transfer|Request approval/ }));

    await waitFor(() => expect(screen.getByText("Transfer sent and posted.")).toBeTruthy());
    expect(screen.queryByTestId("bottom-sheet-full")).toBeNull();
    expect(screen.queryByText("Step 4 of 4 · Review and confirm")).toBeNull();
  });

  it("reuses a Client transfer idempotency key after acceptance and requires fresh authenticator proof", async () => {
    if (audience !== "client") return;
    const { screen, financeMutationKeys, acceptedFinanceMutationCount, setFinanceTimeoutAfterAcceptance } =
      await mount("finance", "client");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Send\./ }));
    await fireEvent.press(screen.getByRole("button", { name: /Personal wallet · Account A1B2-C3D4-E5F6-G7H8/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.press(screen.getByRole("button", { name: /Athena Member/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "10.00");
    await fireEvent.press(screen.getByRole("button", { name: "Review transfer" }));
    await waitFor(() => expect(screen.getByText("Step 4 of 4 · Review and confirm")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    setFinanceTimeoutAfterAcceptance("client_request");
    await fireEvent.press(screen.getByRole("button", { name: "Request approval" }));
    await waitFor(() =>
      expect(screen.getByText(/couldn't confirm whether the transfer request was accepted/i)).toBeTruthy(),
    );
    expect(screen.getByLabelText("Authenticator code").props.value).toBe("");
    expect(screen.getByRole("button", { name: "Retry transfer" })).toBeDisabled();
    expect(acceptedFinanceMutationCount()).toBe(1);

    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Retry transfer" }));
    await waitFor(() =>
      expect(screen.getByText("Request sent. The source organization approver must review it.")).toBeTruthy(),
    );
    expect(financeMutationKeys).toHaveLength(2);
    expect(financeMutationKeys[1]).toBe(financeMutationKeys[0]);
    expect(acceptedFinanceMutationCount()).toBe(1);
  });

  it("clears split destinations after changing the source wallet", async () => {
    if (audience !== "client") return;
    const { screen } = await mount("finance", "client", false, "foundation_admin", "chairperson");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Send\./ }));
    await fireEvent.press(screen.getByRole("button", { name: /Personal wallet · Account A1B2-C3D4-E5F6-G7H8/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.press(screen.getByRole("button", { name: "Split or bulk transfer" }));
    await fireEvent.press(screen.getByRole("button", { name: /Athena Member/ }));
    await fireEvent.press(screen.getByRole("button", { name: /Zeus Member/ }));

    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await fireEvent.press(screen.getByRole("tab", { name: "Organization wallets" }));
    await fireEvent.press(screen.getByRole("button", { name: /QA Group · Account QA01-GROU-PWAL-LET1 · executive wallet/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    expect(screen.getByText("Step 2 of 4 · Choose destinations")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Athena Member/ })).not.toHaveTextContent("included");
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("quotes a percentage-based bulk member transfer in basis points", async () => {
    if (audience !== "client") return;
    const { screen } = await mount("finance", "client");
    await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: /Send\./ }));
    await fireEvent.press(screen.getByRole("button", { name: /Personal wallet · Account A1B2-C3D4-E5F6-G7H8/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.press(screen.getByRole("button", { name: "Split or bulk transfer" }));
    await fireEvent.press(screen.getByRole("button", { name: /Athena Member/ }));
    await fireEvent.press(screen.getByRole("button", { name: /Zeus Member/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.press(screen.getByRole("button", { name: "Percentages" }));
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "10.00");
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.changeText(screen.getByLabelText("Athena Member · percent"), "50");
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.changeText(screen.getByLabelText("Zeus Member · percent"), "50");
    await fireEvent.press(screen.getByRole("button", { name: "Review transfer" }));
    await waitFor(() => expect(screen.getByText(/Transfer KES 10.00/)).toBeTruthy());
    expect(screen.getByText("Destination 1 · Account ATHN-MEMB-0000-0096 · KES 5.00")).toBeTruthy();
    expect(screen.getByText("Destination 2 · Account ZEUS-MEMB-0000-0098 · KES 5.00")).toBeTruthy();
  });

  it("shows scoped Admin withdrawal approvals and requires fresh authenticator proof", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("finance", "admin", false, "cbo_admin");
    await waitFor(() =>
      expect(screen.getAllByText("Funds across your scope").length).toBeGreaterThan(0),
    );
    await fireEvent.press(screen.getByRole("button", { name: /Approvals\./ }));
    await waitFor(() => expect(screen.getByText("Requests needing review")).toBeTruthy());
    expect(screen.getByText("Withdrawal")).toBeTruthy();
    expect(screen.getByText("KES 250.00")).toBeTruthy();
    expect(screen.getByText("pending approval")).toBeTruthy();
    expect(screen.getByText("Service fee")).toBeTruthy();
    expect(screen.getByText("KES 5.00")).toBeTruthy();
    expect(screen.getByText("Total source debit")).toBeTruthy();
    expect(screen.getByText("KES 255.00")).toBeTruthy();
    expect(screen.queryByText(/254712345612/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Review withdrawal for KES 250.00" }));
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("button", { name: "Approve this finance request" }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("button", { name: "Approve request" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Approve request" }));
    await waitFor(() => expect(screen.getByText("Request approved. Any withdrawal payout will be processed separately.")).toBeTruthy());
    expect(requests).toContain("/api/v1/security/admin/totp/prove");
    expect(requests).toContain("/api/v1/admin/finance/requests/00000000-0000-4000-8000-000000000098/decision");
  });

  it("reviews only scoped Grow proposals in the Admin workspace", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("grow", "admin", false, "cbo_admin");
    await waitFor(() => expect(screen.getByText("Scoped goal review")).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/grow/contribution-programs");
    expect(screen.queryByText("Create contribution obligation")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Approve and start cycle" }));
    await waitFor(() => expect(screen.getByText("The goal was approved and its first cycle is active.")).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/grow/contribution-programs/00000000-0000-4000-8000-000000000181/approve");
  });

  it("creates a contribution request through the Admin Grow stepper", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("grow", "admin", false, "group_leader");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Contributions" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Contributions" }));
    await fireEvent.press(screen.getByRole("button", { name: "Create contribution request" }));
    await fireEvent.changeText(screen.getByLabelText("Contribution title"), "Monthly contribution");
    await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    await fireEvent.changeText(screen.getByLabelText("Target amount (KES)"), "100.00");
    const dueDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await fireEvent.changeText(screen.getByLabelText("Due date (YYYY-MM-DD)"), dueDate);
    await fireEvent.press(screen.getByRole("button", { name: "Review" }));
    expect(screen.getByText("Target: KES 100.00")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Create request" }));
    await waitFor(() => expect(screen.getByText("The contribution request was created.")).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/finance/contributions/obligations");
  });

  it("assigns a contribution amount and reads scoped Admin payment history", async () => {
    if (audience !== "admin") return;
    const obligation: ContributionObligationView = {
      obligation_id: "00000000-0000-4000-8000-000000000140",
      organization_id: "00000000-0000-4000-8000-000000000003",
      organization_kind: "group",
      title: "Monthly contribution",
      description: null,
      currency: "KES",
      target_minor: "10000",
      paid_minor: "0",
      remaining_minor: "10000",
      due_at: "2026-11-30T20:59:59Z",
      state: "open",
      version: 1,
      created_at: "2026-11-18T10:00:00Z",
    };
    const { screen, requests } = await mount(
      "grow", "admin", false, "group_leader", null, false, false, [obligation],
    );
    await waitFor(() => expect(screen.getByRole("tab", { name: "Contributions" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Contributions" }));
    expect(screen.getByText("Monthly contribution")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Manage participants" }));
    await waitFor(() => expect(screen.getByText("Nia Member")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Assign & approve" }));
    expect(screen.getByLabelText("Assigned amount (KES)").props.value).toBe("50.00");
    await fireEvent.press(screen.getByRole("button", { name: "Review" }));
    expect(screen.getByText("Assign KES 50.00 and approve participation?")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Approve member" }));
    await waitFor(() => expect(screen.getByText("The member was approved with an assigned amount.")).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/finance/contribution-subscriptions/00000000-0000-4000-8000-000000000150/decision");

    await fireEvent.press(screen.getByRole("button", { name: "Review payment history" }));
    await waitFor(() => expect(requests).toContain("/api/v1/admin/finance/contributions/00000000-0000-4000-8000-000000000140/payments"));
    expect(screen.getAllByText("Nia Member").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/KES 50.00/).length).toBeGreaterThan(0);
  });

  it("previews the matched target increase before approving a participant assignment", async () => {
    if (audience !== "admin") return;
    const program: ProgramView = {
      program_id: "00000000-0000-4000-8000-000000000406",
      scope_organization_id: "00000000-0000-4000-8000-000000000003",
      program_type: "organization_goal",
      funding_mode: "matched_per_participant",
      title: "Matched roof goal",
      target_minor: "25000",
      collected_minor: "0",
      due_at: "2026-12-31T20:59:59Z",
      state: "active",
      version: 2,
      cycle_id: "00000000-0000-4000-8000-000000000408",
      cycle_state: "active",
    };
    const { screen, requests } = await mount(
      "grow", "admin", false, "cbo_admin", null, false, false, [], [], [program],
    );
    await waitFor(() => expect(screen.getByText("Matched roof goal")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Manage participation" }));
    await waitFor(() => expect(screen.getByText("Nia Member · accepted")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Set contribution amount" }));
    await fireEvent.changeText(screen.getByLabelText("Assign amount to Nia Member (KES)"), "50.00");
    await fireEvent.press(screen.getByRole("button", { name: "Review" }));
    expect(screen.getByText("Target will increase from KES 250.00 to KES 300.00 when you approve this amount.")).toBeTruthy();
    expect(requests).not.toContain("/api/v1/admin/grow/contribution-programs/00000000-0000-4000-8000-000000000406/participants/00000000-0000-4000-8000-000000000070/approve");
  });

  it("blocks a matched assignment that would exceed the supported cycle target", async () => {
    if (audience !== "admin") return;
    const program: ProgramView = {
      program_id: "00000000-0000-4000-8000-000000000406",
      scope_organization_id: "00000000-0000-4000-8000-000000000003",
      program_type: "organization_goal",
      funding_mode: "matched_per_participant",
      title: "Matched roof goal",
      target_minor: "9223372036854775700",
      collected_minor: "0",
      due_at: "2026-12-31T20:59:59Z",
      state: "active",
      version: 2,
      cycle_id: "00000000-0000-4000-8000-000000000408",
      cycle_state: "active",
    };
    const { screen } = await mount(
      "grow", "admin", false, "cbo_admin", null, false, false, [], [], [program],
    );
    await waitFor(() => expect(screen.getByText("Matched roof goal")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Manage participation" }));
    await waitFor(() => expect(screen.getByText("Nia Member · accepted")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Set contribution amount" }));
    await fireEvent.changeText(screen.getByLabelText("Assign amount to Nia Member (KES)"), "1.08");
    await fireEvent.press(screen.getByRole("button", { name: "Review" }));
    expect(screen.getByText("This assignment would exceed the supported target limit. Reduce the amount before approval.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Approve amount" })).toBeDisabled();
  });

  it("lets a scoped Admin review a pending contribution closeout", async () => {
    if (audience !== "admin") return;
    const closeoutId = "00000000-0000-4000-8000-000000000401";
    const program: ProgramView = {
      program_id: "00000000-0000-4000-8000-000000000404",
      scope_organization_id: "00000000-0000-4000-8000-000000000003",
      program_type: "personal_goal",
      funding_mode: "fixed_total",
      title: "School fees goal",
      target_minor: "10000",
      collected_minor: "4000",
      due_at: "2026-12-31T20:59:59Z",
      state: "active",
      version: 2,
      cycle_id: "00000000-0000-4000-8000-000000000405",
      cycle_version: 5,
      cycle_state: "end_requested",
      closeout_request_id: closeoutId,
      closeout_request_type: "end",
      closeout_state: "pending",
      closeout_reason: "The group decided to close before the target.",
    };
    const { screen, requests } = await mount(
      "grow", "admin", false, "cbo_admin", null, false, false, [], [], [program],
    );
    await waitFor(() => expect(screen.getByText("Request to end goal")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Review closeout" }));
    expect(screen.getByText("Approve closeout request")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Review" }));
    await fireEvent.press(screen.getByRole("button", { name: "Approve closeout" }));
    await waitFor(() =>
      expect(screen.getByText(/The closeout was approved/)).toBeTruthy(),
    );
    expect(requests).toContain(`/api/v1/admin/grow/contribution-closeouts/${closeoutId}/decision`);
  });

  it("lets a scoped Admin decline a Grow proposal with a required reason", async () => {
    if (audience !== "admin") return;
    const proposal: ProgramView = {
      program_id: "00000000-0000-4000-8000-000000000193",
      scope_organization_id: "00000000-0000-4000-8000-000000000003",
      program_type: "personal_goal",
      funding_mode: "fixed_total",
      title: "Revised savings plan",
      target_minor: "10000",
      collected_minor: "0",
      due_at: "2026-12-31T20:59:59Z",
      state: "proposed",
      version: 3,
    };
    const { screen, requests } = await mount(
      "grow",
      "admin",
      false,
      "cbo_admin",
      null,
      false,
      false,
      [],
      [],
      [proposal],
    );
    await waitFor(() => expect(screen.getByText("Revised savings plan")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Decline proposal" }));
    expect(screen.getByText("Decline contribution proposal")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Confirm decline" })).toBeDisabled();
    await fireEvent.changeText(
      screen.getByLabelText("Reason for declining"),
      "Please add a realistic due date before resubmitting.",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Confirm decline" }));
    await waitFor(() =>
      expect(screen.getByText("The proposal was declined, and the member can review your reason.")).toBeTruthy(),
    );
    expect(requests).toContain(
      "/api/v1/admin/grow/contribution-programs/00000000-0000-4000-8000-000000000193/decline",
    );
    expect(screen.queryByText(/^Admin's reason:/)).toBeNull();
  });

  it("lets a Group Leader decline a pending merry-go-round proposal with a reason", async () => {
    if (audience !== "admin") return;
    const proposal: ProgramView = {
      program_id: "00000000-0000-4000-8000-000000000405",
      scope_organization_id: "00000000-0000-4000-8000-000000000003",
      program_type: "merry_go_round",
      funding_mode: "rotation",
      recurrence: "monthly",
      title: "Ithaca rotation",
      target_minor: "10000",
      collected_minor: "0",
      due_at: "2026-12-31T20:59:59Z",
      state: "proposed",
      version: 1,
    };
    const { screen, requests } = await mount(
      "grow",
      "admin",
      false,
      "group_leader",
      null,
      false,
      false,
      [],
      [],
      [proposal],
    );

    await waitFor(() => expect(screen.getByText("Review rotation roster")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Decline rotation proposal" }));
    expect(screen.getByText("Decline Group rotation proposal")).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText("Reason for declining"),
      "Please confirm the proposed Group participants first.",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Confirm decline" }));

    await waitFor(() =>
      expect(screen.getByText("The rotation proposal was declined, and the Group Executive can review your reason.")).toBeTruthy(),
    );
    expect(requests).toContain(
      "/api/v1/admin/grow/contribution-programs/00000000-0000-4000-8000-000000000405/decline",
    );
  });

  it("keeps Foundation Admins out of unsupported contribution endpoints", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount(
      "grow",
      "admin",
      false,
      "foundation_admin",
      null,
      false,
      false,
      [],
      [],
      [],
      [],
      true,
    );
    await waitFor(() =>
      expect(screen.getByText("Grow is not available in this workspace")).toBeTruthy(),
    );
    expect(requests).not.toContain("/api/v1/admin/grow/contribution-releases");
    expect(requests).not.toContain("/api/v1/admin/grow/contribution-programs");
  });

  it("lets a scoped Admin confirm the next recurring cycle", async () => {
    if (audience !== "admin") return;
    const cycleId = "00000000-0000-4000-8000-000000000270";
    const program: ProgramView = {
      program_id: "00000000-0000-4000-8000-000000000271",
      scope_organization_id: "00000000-0000-4000-8000-000000000003",
      program_type: "organization_goal",
      funding_mode: "fixed_total",
      recurrence: "weekly",
      title: "Weekly community garden",
      target_minor: "80000",
      collected_minor: "0",
      due_at: "2026-11-30T20:59:59Z",
      state: "active",
      version: 3,
      cycle_id: cycleId,
      cycle_state: "enrolling",
      cycle_number: 2,
      cycle_starts_at: "2026-11-23T00:00:00Z",
    };
    const { screen, requests } = await mount("grow", "admin", false, "cbo_admin", null, false, false, [], [], [program]);
    await waitFor(() => expect(screen.getByText(/Review cycle 2 · target KES 800.00/)).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Confirm and schedule cycle" }));
    await waitFor(() => expect(screen.getByText("The next contribution cycle is scheduled. Members can opt out before it starts.")).toBeTruthy());
    expect(requests).toContain(`/api/v1/admin/grow/contribution-cycles/${cycleId}/schedule`);
  });

  it("labels goal and MGR Branch approvals without loading CBO goal administration", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("grow", "admin", false, "branch_admin");
    await waitFor(() => expect(screen.getByText("Branch release workspace")).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/grow/contribution-releases");
    expect(requests).toContain("/api/v1/admin/grow/branch-escrow-cycles");
    expect(requests).not.toContain("/api/v1/admin/grow/contribution-programs");
    expect(screen.getByText("Community roof")).toBeTruthy();
    expect(screen.getByText(/Goal payout · KES 1,000.00 · pending approval/)).toBeTruthy();
    expect(screen.getByText("Monthly group rotation")).toBeTruthy();
    expect(screen.getByText(/Rotation payout · KES 100.00 · pending approval/)).toBeTruthy();
    expect(screen.getByText("Branch waiting · Group Leader approved")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Approve Branch release" })).toHaveLength(2);
    expect(screen.getByText("Branch escrow cycle portfolio")).toBeTruthy();
    expect(screen.getByText("School fees cycle")).toBeTruthy();
    expect(screen.getByText(/Central CBO · Cycle 2 · active/)).toBeTruthy();
    expect(screen.getByText(/Collected KES 250.00 of KES 1,000.00/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Reconcile escrow" }));
    await waitFor(() => expect(screen.getByText("Escrow balanced at KES 250.00.")).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/grow/contribution-cycles/00000000-0000-4000-8000-000000000184/reconcile");
  });

  it("offers a Branch transfer from the assigned wallet and hides it while viewing a descendant", async () => {
    if (audience !== "admin") return;
    const { screen } = await mount("finance", "admin", false, "branch_admin");
    await waitFor(() => expect(screen.getByText("Owned organization · BRANCH")).toBeTruthy());
    const action = "Transfer. Transfer funds within your assigned Branch scope.";
    await waitFor(() => expect(screen.getByRole("button", { name: action })).toBeEnabled());
    await fireEvent.press(screen.getAllByRole("button", { name: "View wallet" })[0]!);
    await waitFor(() => expect(screen.getByRole("header", { name: "Descendant Group" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: action })).toBeNull();
    await fireEvent.press(screen.getAllByRole("button", { name: "View wallet" })[0]!);
    await waitFor(() => expect(screen.getByRole("button", { name: action })).toBeEnabled());
  });

  it("submits a Branch transfer without a client PIN or approval prompt", async () => {
    if (audience !== "admin") return;
    const { screen, requests, recipientLookupRequests } = await mount("finance", "admin", false, "branch_admin");
    await waitFor(() => expect(screen.getByText("Branch wallet transfer")).toBeTruthy());
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Transfer. Transfer funds within your assigned Branch scope.",
      }),
    );
    expect(screen.getByText("Step 1 of 3 · Choose destination")).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText("Email, username, or account number"),
      "ATHN-CBO0-0000-0145",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Find recipient" }));
    await fireEvent.press(
      await screen.findByRole("button", { name: /Athena CBO · Account ATHN-CBO0-0000-0145/ }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Step 2 of 3 · Transfer details")).toBeTruthy();
    expect(screen.getByText("Destination: Athena CBO · Account ATHN-CBO0-0000-0145")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "100.00");
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("Step 1 of 3 · Choose destination")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.press(screen.getByRole("button", { name: "Review transfer" }));
    expect(screen.getByText("Step 3 of 3 · Review transfer")).toBeTruthy();
    expect(requests).not.toContain("/api/v1/admin/finance/branch-transfers");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm transfer" }));
    await waitFor(() => expect(screen.getByText("Branch transfer posted. No approval was required.")).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/finance/branch-transfer-destinations");
    expect(requests).toContain("/api/v1/admin/finance/branch-transfers");
    expect(recipientLookupRequests).toEqual([
      {
        audience: "admin",
        source_wallet_id: "00000000-0000-4000-8000-000000000090",
        identifier: "ATHN-CBO0-0000-0145",
      },
    ]);
    expect(screen.queryByLabelText("Wallet PIN")).toBeNull();
  });

  it("does not show descendant wallet balances in Branch transfer destinations", async () => {
    if (audience !== "admin") return;
    const { screen } = await mount("finance", "admin", false, "branch_admin");
    await waitFor(() => expect(screen.getByText("Branch wallet transfer")).toBeTruthy());
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Transfer. Transfer funds within your assigned Branch scope.",
      }),
    );

    expect(screen.getByText("Step 1 of 3 · Choose destination")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: /Athena CBO/ })).toBeTruthy());
    expect(screen.queryByRole("button", { name: /KES 500\.00/ })).toBeNull();
  });

  it("separates Branch transfer destinations into organization and member tabs", async () => {
    if (audience !== "admin") return;
    const { screen } = await mount("finance", "admin", false, "branch_admin");
    await waitFor(() => expect(screen.getByText("Branch wallet transfer")).toBeTruthy());
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Transfer. Transfer funds within your assigned Branch scope.",
      }),
    );

    expect(screen.getByRole("tab", { name: "Organization wallets" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Member wallets" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Athena CBO/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Artemis Member/ })).toBeNull();

    await fireEvent.press(screen.getByRole("tab", { name: "Member wallets" }));
    expect(screen.getByRole("button", { name: /Artemis Member/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Athena CBO/ })).toBeNull();
  });

  it("reuses the Branch transfer idempotency key after acceptance when the response is lost", async () => {
    if (audience !== "admin") return;
    const { screen, financeMutationKeys, acceptedFinanceMutationCount, setFinanceTimeoutAfterAcceptance } =
      await mount("finance", "admin", false, "branch_admin");
    await waitFor(() => expect(screen.getByText("Branch wallet transfer")).toBeTruthy());
    setFinanceTimeoutAfterAcceptance("branch_transfer");
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Transfer. Transfer funds within your assigned Branch scope.",
      }),
    );
    await fireEvent.press(screen.getByRole("button", { name: /Athena CBO · CBO · Account/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "100.00");
    await fireEvent.press(screen.getByRole("button", { name: "Review transfer" }));
    await fireEvent.press(screen.getByRole("button", { name: "Confirm transfer" }));
    await waitFor(() =>
      expect(
        screen.getByText("We couldn't confirm whether the Branch transfer was accepted. Retry this exact request to avoid a duplicate."),
      ).toBeTruthy(),
    );
    expect(acceptedFinanceMutationCount()).toBe(1);
    expect(screen.getByRole("button", { name: "Retry transfer" })).toBeEnabled();

    await fireEvent.press(screen.getByRole("button", { name: "Retry transfer" }));
    await waitFor(() =>
      expect(screen.getByText("Branch transfer posted. No approval was required.")).toBeTruthy(),
    );
    expect(financeMutationKeys).toHaveLength(2);
    expect(financeMutationKeys[1]).toBe(financeMutationKeys[0]);
    expect(acceptedFinanceMutationCount()).toBe(1);
  });

  it("queues an audited scoped M-Pesa status query from Admin reconciliation", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("finance", "admin", false, "cbo_admin");
    await waitFor(() =>
      expect(screen.getAllByText("Funds across your scope").length).toBeGreaterThan(0),
    );
    await fireEvent.press(screen.getByRole("button", { name: /Approvals\./ }));
    await waitFor(() =>
      expect(screen.getByText("Provider status · needs reconciliation")).toBeTruthy(),
    );
    expect(screen.getByText("Withdrawal · KES 250.00")).toBeTruthy();
    expect(screen.queryByText(/254712345612/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Query M-Pesa status for withdrawal KES 250.00" }));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code for status query"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Query M-Pesa status" }));
    await waitFor(() =>
      expect(screen.getByText("M-Pesa status query queued. Reserved funds stay in place until a verified result arrives.")).toBeTruthy(),
    );
    expect(requests).toContain("/api/v1/security/admin/totp/prove");
    expect(requests).toContain("/api/v1/admin/finance/reconciliation");
    expect(requests).toContain("/api/v1/admin/finance/reconciliation/00000000-0000-4000-8000-000000000098/status-query");
  });

  it("connects grouped settings and security to real account and PIN destinations", async () => {
    const { screen, navigate } = await mount("settings");
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Settings" })).toBeTruthy(),
    );
    await waitFor(() => expect(screen.getByText("Grace Kamau")).toBeTruthy());
    expect(
      screen.getByRole("button", { name: "Open profile for Grace Kamau" }),
    ).toBeTruthy();
    expect(screen.getByText("Workspace")).toBeTruthy();
    expect(screen.getByText("Account & security")).toBeTruthy();
    expect(screen.getByText("Appearance")).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Personal information",
      }),
    );
    expect(replace).toHaveBeenLastCalledWith("/account");
    await navigate("account");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Manage identity documents" }),
      ).toBeTruthy(),
    );
    await navigate("settings");
    await fireEvent.press(
      screen.getByRole("button", { name: "Security & devices" }),
    );
    expect(replace).toHaveBeenLastCalledWith("/security");
    await navigate("security");
    await waitFor(() =>
      expect(screen.getByText("Security center")).toBeTruthy(),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Wallet PIN" }));
    expect(replace).toHaveBeenLastCalledWith("/wallet-pin");
    await navigate("wallet-pin");
    await waitFor(() =>
      expect(
        screen.getByLabelText("Authenticator code for PIN security"),
      ).toBeTruthy(),
    );
  });

  it("edits personal profile details in a bottom sheet and refreshes the profile card", async () => {
    const { screen } = await mount("account");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Edit personal information" }),
      ).toBeTruthy(),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Edit personal information" }),
    );
    expect(screen.getByTestId("bottom-sheet-large")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("First name"), "Nia");
    await fireEvent.changeText(screen.getByLabelText("Middle name (optional)"), "W");
    await fireEvent.changeText(screen.getByLabelText("Last name"), "Member");
    await fireEvent.changeText(screen.getByLabelText("Phone number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(screen.queryByTestId("bottom-sheet-large")).toBeNull(),
    );
    expect(screen.getByText("Nia W Member")).toBeTruthy();
  });

  it("keeps the inline Client KYC draft behind biometric reauthentication after the picker returns", async () => {
    if (audience !== "client") return;
    const listeners: Array<
      (state: import("react-native").AppStateStatus) => void
    > = [];
    const listener = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((type, callback) => {
        if (type === "change") listeners.push(callback);
        return { remove: jest.fn() };
      });
    jest.mocked(LocalAuthentication.authenticateAsync).mockResolvedValue({ success: true });
    const pickedDocument = {
      body: new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }),
      contentType: "image/png",
    } satisfies Awaited<ReturnType<typeof pickKycDocument>>;
    let resolvePicker: ((value: Awaited<ReturnType<typeof pickKycDocument>>) => void) | undefined;
    jest.mocked(pickKycDocument).mockImplementation(
      () => new Promise((resolve) => { resolvePicker = resolve; }),
    );
    try {
      const { screen, requests } = await mount("account", "client");
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Manage identity documents" })).toBeEnabled(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Manage identity documents" }));
      await waitFor(() => expect(screen.getByTestId("identity-document-card")).toBeTruthy());
      expect(screen.queryByTestId("bottom-sheet-large")).toBeNull();
      await fireEvent.changeText(screen.getByLabelText("National ID number"), "00123456");
      await fireEvent.press(screen.getByRole("button", { name: "Continue to Add identity evidence" }));
      await fireEvent.press(screen.getAllByRole("button", { name: "Camera" })[0]!);
      await waitFor(() => expect(pickKycDocument).toHaveBeenCalled());
      await act(async () => {
        listeners.forEach((onChange) => onChange("background"));
        listeners.forEach((onChange) => onChange("active"));
      });
      await waitFor(() => expect(screen.getByText("Session locked")).toBeTruthy());
      expect(screen.queryByTestId("bottom-sheet-large")).toBeNull();
      await act(async () => {
        resolvePicker?.(pickedDocument);
      });
      await waitFor(() =>
        expect(requests).toContain(
          "/api/v1/kyc/client/documents/national_id_front",
        ),
      );
      await waitFor(() => expect(screen.getByText("Session locked")).toBeTruthy());
      expect(screen.queryByTestId("bottom-sheet-large")).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Unlock with biometrics" }));
      await waitFor(() => expect(screen.queryByText("Session locked")).toBeNull());
      expect(screen.getByText("Step 2 of 4 · Add identity evidence")).toBeTruthy();
      await waitFor(() => expect(screen.getByText(/National ID front saved privately/)).toBeTruthy());

      await fireEvent.press(screen.getByRole("button", { name: "Back to previous KYC step" }));
      expect(screen.getByLabelText("National ID number").props.value).toBe("00123456");
      const workspaceReads = requests.filter((path) => path === "/api/v1/client/home").length;
      await fireEvent.press(screen.getByRole("button", { name: "Close KYC setup" }));
      await waitFor(() => expect(screen.queryByTestId("identity-document-card")).toBeNull());
      expect(requests.filter((path) => path === "/api/v1/client/home").length).toBeGreaterThan(workspaceReads);
    } finally {
      listener.mockRestore();
    }
  });

  it("adds, removes and adds a private profile photo again after reopening the account", async () => {
    jest.mocked(pickPrivateDocument).mockResolvedValue({
      body: Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]).buffer,
      contentType: "image/png",
    });
    const { screen, navigate, profilePhotoRevisions } = await mount("account");
    await waitFor(() => expect(screen.getByRole("button", { name: "Add profile photo" })).toBeEnabled());
    await fireEvent.press(screen.getByRole("button", { name: "Add profile photo" }));
    await waitFor(() => expect(screen.getByLabelText("Your profile photo")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Remove profile photo" }));
    await fireEvent.press(screen.getByRole("button", { name: "Confirm removal" }));
    await waitFor(() => expect(screen.queryByLabelText("Your profile photo")).toBeNull());
    await navigate("settings");
    await navigate("account");
    await waitFor(() => expect(screen.getByRole("button", { name: "Add profile photo" })).toBeEnabled());
    await fireEvent.press(screen.getByRole("button", { name: "Add profile photo" }));
    await waitFor(() => expect(screen.getByLabelText("Your profile photo")).toBeTruthy());
    expect(profilePhotoRevisions).toEqual([0, 1, 2]);
  });

  it("signs out only this app session from settings", async () => {
    const { screen, requests } = await mount("settings");
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Settings" })).toBeTruthy(),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(requests).toContain("/api/v1/auth/logout"));
    expect(requests).not.toContain("/api/v1/auth/logout-all");
  });

  it("keeps the session active when sign out fails", async () => {
    const { screen, setLogoutFailure } = await mount("settings");
    setLogoutFailure(true);
    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() =>
      expect(
        screen.getByText("Sign out is temporarily unavailable."),
      ).toBeTruthy(),
    );
    expect(screen.getByRole("tab", { name: "Settings" })).toBeTruthy();
  });

  it("locks on background and unlocks the existing business session with biometrics", async () => {
    const listeners: Array<
      (state: import("react-native").AppStateStatus) => void
    > = [];
    const listener = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((type, callback) => {
        if (type === "change") listeners.push(callback);
        return { remove: jest.fn() };
      });
    const authenticate = jest.mocked(LocalAuthentication.authenticateAsync);
    authenticate.mockResolvedValue({ success: true });
    try {
      const { screen } = await mount("home");
      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Home" })).toBeTruthy(),
      );
      await act(async () => {
        listeners.forEach((onChange) => onChange("background"));
      });
      await waitFor(() =>
        expect(screen.getByText("Session locked")).toBeTruthy(),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Unlock with biometrics" }),
      );
      await waitFor(() =>
        expect(screen.queryByText("Session locked")).toBeNull(),
      );
      expect(authenticate).toHaveBeenCalledWith(
        expect.objectContaining({
          promptMessage: "Unlock Undugu Vero",
          disableDeviceFallback: true,
        }),
      );
      expect(screen.getByRole("tab", { name: "Home" })).toBeTruthy();
    } finally {
      listener.mockRestore();
    }
  });

  it("uses the existing password-and-TOTP sign-in when device biometrics are unavailable", async () => {
    const listeners: Array<
      (state: import("react-native").AppStateStatus) => void
    > = [];
    const listener = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((type, callback) => {
        if (type === "change") listeners.push(callback);
        return { remove: jest.fn() };
      });
    jest.mocked(LocalAuthentication.hasHardwareAsync).mockResolvedValue(false);
    try {
      const { screen, requests } = await mount("home");
      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Home" })).toBeTruthy(),
      );
      await act(async () => {
        listeners.forEach((onChange) => onChange("background"));
      });
      await waitFor(() =>
        expect(
          screen.getByText(/Biometrics are unavailable/),
        ).toBeTruthy(),
      );
      expect(
        screen.queryByRole("button", { name: "Unlock with biometrics" }),
      ).toBeNull();
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Sign in with password and authenticator",
        }),
      );
      await waitFor(() =>
        expect(requests).toContain("/api/v1/auth/logout"),
      );
      await waitFor(() =>
        expect(screen.queryByText("Session locked")).toBeNull(),
      );
    } finally {
      jest.mocked(LocalAuthentication.hasHardwareAsync).mockResolvedValue(true);
      listener.mockRestore();
    }
  });

  it("locks after five minutes of inactivity and keeps the sign-in fallback after biometric cancellation", async () => {
    jest.useFakeTimers();
    const appStateSubscription = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation(() => ({ remove: jest.fn() }));
    let cleanup: (() => void) | undefined;
    try {
      const { screen } = await mount("home");
      cleanup = screen.unmount;
      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Home" })).toBeTruthy(),
      );
      await act(async () => {
        jest.advanceTimersByTime(4 * 60 * 1000);
      });
      await fireEvent(screen.getByRole("tab", { name: "Home" }), "touchStart");
      await act(async () => {
        jest.advanceTimersByTime(4 * 60 * 1000);
      });
      expect(screen.queryByText("Session locked")).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(60 * 1000);
      });
      await waitFor(() =>
        expect(screen.getByText("Session locked")).toBeTruthy(),
      );
      jest
        .mocked(LocalAuthentication.authenticateAsync)
        .mockResolvedValue({ success: false, error: "user_cancel" });
      await fireEvent.press(
        screen.getByRole("button", { name: "Unlock with biometrics" }),
      );
      await waitFor(() =>
        expect(
          screen.getByText(/Biometric unlock was canceled/),
        ).toBeTruthy(),
      );
      expect(
        screen.getByRole("button", {
          name: "Sign in with password and authenticator",
        }),
      ).toBeTruthy();
    } finally {
      cleanup?.();
      appStateSubscription.mockRestore();
      jest.useRealTimers();
    }
  });

  it("resets the idle timeout while a business text field receives input", async () => {
    jest.useFakeTimers();
    const appStateSubscription = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation(() => ({ remove: jest.fn() }));
    let cleanup: (() => void) | undefined;
    try {
      const { screen } = await mount("finance");
      cleanup = screen.unmount;
      await waitFor(() =>
        expect(screen.getByLabelText("Search transactions")).toBeTruthy(),
      );
      await act(async () => {
        jest.advanceTimersByTime(4 * 60 * 1000);
      });
      await fireEvent.changeText(
        screen.getByLabelText("Search transactions"),
        "transfer",
      );

      await act(async () => {
        jest.advanceTimersByTime(4 * 60 * 1000);
      });
      expect(screen.queryByText("Session locked")).toBeNull();

      await act(async () => {
        jest.advanceTimersByTime(60 * 1000);
      });
      await waitFor(() =>
        expect(screen.getByText("Session locked")).toBeTruthy(),
      );
    } finally {
      cleanup?.();
      appStateSubscription.mockRestore();
      jest.useRealTimers();
    }
  });

  it("resets the idle timeout while editing account text fields", async () => {
    jest.useFakeTimers();
    const appStateSubscription = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation(() => ({ remove: jest.fn() }));
    let cleanup: (() => void) | undefined;
    try {
      const { screen } = await mount("account");
      cleanup = screen.unmount;
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Edit personal information" }),
        ).toBeTruthy(),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Edit personal information" }),
      );
      await act(async () => {
        jest.advanceTimersByTime(4 * 60 * 1000);
      });
      await fireEvent.changeText(screen.getByLabelText("First name"), "N");

      await act(async () => {
        jest.advanceTimersByTime(4 * 60 * 1000);
      });
      expect(screen.queryByText("Session locked")).toBeNull();

      await act(async () => {
        jest.advanceTimersByTime(60 * 1000);
      });
      await waitFor(() =>
        expect(screen.getByText("Session locked")).toBeTruthy(),
      );
    } finally {
      cleanup?.();
      appStateSubscription.mockRestore();
      jest.useRealTimers();
    }
  });

  if (audience === "admin") {
    it("opens workspace switching from settings", async () => {
      const { screen } = await mount("settings");
      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Settings" })).toBeTruthy(),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Switch workspace" }),
      );
      expect(replace).toHaveBeenLastCalledWith("/workspace-switcher");
    });

    it("opens scoped KYC review from settings only for authorized admins", async () => {
      const { screen } = await mount("settings");
      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Settings" })).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "KYC review" }));
      expect(replace).toHaveBeenLastCalledWith("/kyc-review");
    });

    it("loads only scoped FastAPI audit events", async () => {
      const { screen } = await mount("settings");
      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Settings" })).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Audit trail" }));
      expect(replace).toHaveBeenLastCalledWith("/audit");
      const { screen: auditScreen, requests: auditRequests } = await mount("audit");
      await waitFor(() =>
        expect(auditScreen.getByText("kyc.reviewed")).toBeTruthy(),
      );
      expect(auditRequests).toContain("/api/v1/admin/audit");
      expect(auditScreen.getByText(/state: verified · version: 3/)).toBeTruthy();
    });

    it("reads and updates only the active audience notification inbox", async () => {
      const { screen, requests } = await mount("notifications");
      await waitFor(() =>
        expect(screen.getByText("3 unread notifications")).toBeTruthy(),
      );
      expect(screen.getByText("Your authenticator was enabled.")).toBeTruthy();
      expect(
        screen.getByRole("header", {
          name: "Authenticator enabled",
        }),
      ).toBeTruthy();
      expect(requests).toContain(`/api/v1/${audience}/notifications`);
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Mark Authenticator enabled as read",
        }),
      );
      await waitFor(() =>
        expect(screen.getByText("2 unread notifications")).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Mark all as read" }));
      await waitFor(() =>
        expect(screen.getByText("0 unread notifications")).toBeTruthy(),
      );
      expect(
        screen.queryByRole("button", {
          name: "Mark Authenticator enabled as read",
        }),
      ).toBeNull();
      expect(requests).toContain(`/api/v1/${audience}/notifications/read-all`);
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Archive Authenticator enabled",
        }),
      );
      await waitFor(() =>
        expect(screen.queryByText("Your authenticator was enabled.")).toBeNull(),
      );
      expect(requests).toContain(
        `/api/v1/${audience}/notifications/00000000-0000-4000-8000-000000000050/archive`,
      );
    });

    it("creates a Client invitation only through the authorized FastAPI scope", async () => {
      const { screen, navigate, requests } = await mount("settings");
      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Settings" })).toBeTruthy(),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Invitation management" }),
      );
      expect(replace).toHaveBeenLastCalledWith("/invite-member");
      await navigate("invite-member");
      await waitFor(() => expect(screen.getByRole("button", { name: "New invitation" })).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "QA Group" }));
      await fireEvent.press(screen.getByRole("button", { name: "New invitation" }));
      await fireEvent.changeText(
        screen.getByLabelText("Invitee email address"),
        "member@example.test",
      );
      await fireEvent.press(screen.getByRole("button", { name: "Next" }));
      await fireEvent.press(screen.getByRole("button", { name: "Create invitation" }));
      await waitFor(() =>
        expect(screen.getByText("member@example.test")).toBeTruthy(),
      );
      expect(requests).toContain("/api/v1/admin/invitations");
      expect(screen.queryByText(/invitation_proof|proof_token/i)).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Resend" }));
      await waitFor(() =>
        expect(screen.getByText("Invitation delivery queued.")).toBeTruthy(),
      );
      expect(requests).toContain(
        "/api/v1/admin/invitations/00000000-0000-4000-8000-000000000030/resend",
      );
      await fireEvent.press(screen.getByRole("button", { name: "Revoke" }));
      await waitFor(() => expect(screen.getByText(/member · revoked/)).toBeTruthy());
      expect(requests).toContain(
        "/api/v1/admin/invitations/00000000-0000-4000-8000-000000000030/revoke",
      );
    });

    it("does not load Admin invitations inside a Client session", async () => {
      const { screen, requests } = await mount("invite-member", "client");
      await waitFor(() =>
        expect(screen.getByText("Checking authorized session")).toBeTruthy(),
      );
      expect(requests).not.toContain("/api/v1/admin/invitations");
    });

    it("loads recursive review scopes a page at a time for an ancestor Branch Admin", () =>
      withNoopAppStateSubscription(async () => {
      const descendants: WorkspaceView["organizations"] = [
        {
          id: "00000000-0000-4000-8000-000000000030",
          kind: "cbo",
          name: "Ithaca CBO",
          parent_id: "00000000-0000-4000-8000-000000000003",
          state: "active",
          version: 1,
          contact_name: null,
          contact_email: null,
          contact_phone: null,
          contact_public: false,
        },
        {
          id: "00000000-0000-4000-8000-000000000031",
          kind: "group",
          name: "Ithaca Group",
          parent_id: "00000000-0000-4000-8000-000000000030",
          state: "active",
          version: 1,
          contact_name: null,
          contact_email: null,
          contact_phone: null,
          contact_public: false,
        },
      ];
      const { screen, requests, queryStrings } = await mount(
        "kyc-review",
        "admin",
        false,
        "branch_admin",
        null,
        false,
        false,
        [],
        [],
        [],
        [],
        false,
        descendants,
        true,
      );
      await waitFor(() =>
        expect(screen.getByRole("button", { name: /Test Foundation, branch/ })).toBeTruthy(),
      );
      await waitFor(() =>
        expect(
          screen.getByRole("button", {
            name: "Open pending review for 00000000-0000-4000-8000-000000000010",
          }),
        ).toBeTruthy(),
      );
      expect(screen.queryByRole("button", { name: /Ithaca Group, group/ })).toBeNull();
      expect(
        queryStrings.some((query) =>
          query.includes("organization_id=00000000-0000-4000-8000-000000000003"),
        ),
      ).toBe(true);
      expect(requests.filter((path) => path === "/api/v1/admin/community")).toHaveLength(1);

      await fireEvent.press(screen.getByRole("button", { name: "Load more review scopes" }));
      const nestedGroup = await screen.findByRole("button", { name: "Ithaca Group, group" });
      expect(requests.filter((path) => path === "/api/v1/admin/community")).toHaveLength(2);
      expect(
        queryStrings.some((query) => query.includes("cursor=00000000-0000-4000-8000-000000000098")),
      ).toBe(true);
      await fireEvent.press(nestedGroup);
      await waitFor(() =>
        expect(
          queryStrings.some((query) =>
            query.includes("organization_id=00000000-0000-4000-8000-000000000031"),
          ),
        ).toBe(true),
      );
      expect(
        screen.getByRole("button", {
          name: "Open pending review for 00000000-0000-4000-8000-000000000010",
        }),
      ).toBeTruthy();
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Open pending review for 00000000-0000-4000-8000-000000000010",
        }),
      );
      await waitFor(() => expect(screen.getByText(/Status: pending verification · revision 2/)).toBeTruthy());
      }));

    it("clears the previous private review when the next case read fails", () =>
      withNoopAppStateSubscription(async () => {
      seedKraPinReview = true;
      const secondSubjectId = "00000000-0000-4000-8000-000000000012";
      const { screen, setAdminKycReadFailure } = await mount(
        "kyc-review",
        "admin",
        false,
        "foundation_admin",
        null,
        false,
        false,
        [],
        [],
        [],
        [],
        false,
        null,
        false,
        false,
        true,
        true,
      );
      await waitFor(() =>
        expect(screen.getByRole("button", {
          name: "Open pending review for 00000000-0000-4000-8000-000000000010",
        })).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", {
        name: "Open pending review for 00000000-0000-4000-8000-000000000010",
      }));
      await waitFor(() => expect(screen.getByText(/Status: pending verification · revision 2/)).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Show submitted identifiers" }));
      await fireEvent.press(screen.getByRole("checkbox", {
        name: "I compared the PIN and certificate with the official checker",
      }));
      expect(screen.getByRole("button", { name: "Verify KRA PIN" })).toBeEnabled();

      setAdminKycReadFailure(secondSubjectId);
      await fireEvent.press(screen.getByRole("button", {
        name: `Open pending review for ${secondSubjectId}`,
      }));
      await waitFor(() => expect(screen.getByText("Synthetic KYC case unavailable.")).toBeTruthy());
      expect(screen.queryByText(/Status: pending verification/)).toBeNull();
      expect(screen.queryByRole("button", { name: "Verify KRA PIN" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Show submitted identifiers" })).toBeNull();
      }));

    it("does not show stale cases as empty when a newly selected organization queue fails", () =>
      withNoopAppStateSubscription(async () => {
      const descendants: WorkspaceView["organizations"] = [
        {
          id: "00000000-0000-4000-8000-000000000030",
          kind: "cbo",
          name: "Ithaca CBO",
          parent_id: "00000000-0000-4000-8000-000000000003",
          state: "active",
          version: 1,
          contact_name: null,
          contact_email: null,
          contact_phone: null,
          contact_public: false,
        },
      ];
      const { screen, setAdminKycQueueFailure } = await mount(
        "kyc-review",
        "admin",
        false,
        "branch_admin",
        null,
        false,
        false,
        [],
        [],
        [],
        [],
        false,
        descendants,
      );
      const firstCase = screen.getByRole("button", {
        name: "Open pending review for 00000000-0000-4000-8000-000000000010",
      });
      await fireEvent.press(firstCase);
      await waitFor(() => expect(screen.getByText(/Status: pending verification · revision 2/)).toBeTruthy());
      setAdminKycQueueFailure(true);
      await fireEvent.press(screen.getByRole("button", { name: "Ithaca CBO, cbo" }));
      await waitFor(() => expect(screen.getByText("Synthetic queue unavailable.")).toBeTruthy());
      expect(screen.queryByText(/Status: pending verification/)).toBeNull();
      expect(screen.queryByRole("button", {
        name: "Open pending review for 00000000-0000-4000-8000-000000000010",
      })).toBeNull();
      expect(screen.queryByText("No pending reviews")).toBeNull();
      setAdminKycQueueFailure(false);
      await fireEvent.press(screen.getByRole("button", { name: "Retry pending reviews" }));
      await waitFor(() =>
        expect(screen.getByRole("button", {
          name: "Open pending review for 00000000-0000-4000-8000-000000000010",
        })).toBeTruthy(),
      );
      }));

    it("uses the private Android renderer for each page of a reviewed PDF", async () => {
      seedKycPdf = true;
      const appStateSubscription = jest
        .spyOn(AppState, "addEventListener")
        .mockImplementation(() => ({ remove: jest.fn() }));
      const platform = jest.replaceProperty(Platform, "OS", "android");
      try {
        const { screen, requests } = await mount("kyc-review");
        const open = await screen.findByRole("button", { name: "Open pending review for 00000000-0000-4000-8000-000000000010" });
        await fireEvent.press(open);
        await fireEvent.press(await screen.findByRole("button", { name: "View passport" }));
        expect(await screen.findByText("Page 1 of 2")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
        expect(screen.getByLabelText("Private identity document").props.source.uri).toBe("data:image/png;base64,synthetic_page_0");
        await fireEvent.press(screen.getByRole("button", { name: "Next page" }));
        expect(await screen.findByText("Page 2 of 2")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
        expect(screen.getByLabelText("Private identity document").props.source.uri).toBe("data:image/png;base64,synthetic_page_1");
        expect(requests.filter((path) => path.includes("/kyc/admin/documents/"))).toHaveLength(2);
      } finally {
        platform.restore();
        appStateSubscription.mockRestore();
      }
    });

    it("requires a manual checker attestation before recording a KRA decision", async () => {
      seedKraPinReview = true;
      const appStateSubscription = jest
        .spyOn(AppState, "addEventListener")
        .mockImplementation(() => ({ remove: jest.fn() }));
      try {
        const { screen, requests } = await mount("kyc-review");
        const open = await screen.findByRole("button", { name: "Open pending review for 00000000-0000-4000-8000-000000000010" });
        await fireEvent.press(open);
        expect(await screen.findByRole("button", { name: "Verify KRA PIN" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Verify documents" })).toBeDisabled();
        expect(screen.queryByText("KRA PIN: A123456789B")).toBeNull();
        await fireEvent.press(screen.getByRole("button", { name: "Show submitted identifiers" }));
        expect(screen.getByText("KRA PIN: A123456789B")).toBeTruthy();
        await fireEvent.press(screen.getByRole("checkbox", { name: "I compared the PIN and certificate with the official checker" }));
        await fireEvent.press(screen.getByRole("button", { name: "Verify KRA PIN" }));
        await waitFor(() => expect(screen.getByText(/Status: pending verification · revision 3/)).toBeTruthy());
        expect(requests.filter((path) => path.endsWith("/kra-pin-review"))).toHaveLength(1);
        expect(screen.queryByText("KRA PIN: A123456789B")).toBeNull();
      } finally {
        appStateSubscription.mockRestore();
      }
    });

    it("loads a member case, previews its private document, and confirms a revisioned review", async () => {
      const listeners: Array<
        (state: import("react-native").AppStateStatus) => void
      > = [];
      const listener = jest
        .spyOn(AppState, "addEventListener")
        .mockImplementation((type, callback) => {
          if (type === "change") listeners.push(callback);
          return { remove: jest.fn() };
        });
      jest
        .mocked(LocalAuthentication.authenticateAsync)
        .mockResolvedValue({ success: true });
      const { screen, requests } = await mount("kyc-review");
      await waitFor(() =>
        expect(screen.getByRole("button", {
          name: "Open pending review for 00000000-0000-4000-8000-000000000010",
        })).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", {
        name: "Open pending review for 00000000-0000-4000-8000-000000000010",
      }));
      await waitFor(() =>
        expect(requests).toContain(
          "/api/v1/admin/kyc/00000000-0000-4000-8000-000000000010",
        ),
      );
      await waitFor(() =>
        expect(screen.getByText(/Status: pending verification · revision 2/)).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "View passport" }));
      await waitFor(() =>
        expect(screen.getByLabelText("Private identity document")).toBeTruthy(),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Hide private document" }),
      );
      expect(screen.queryByLabelText("Private identity document")).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "View passport" }));
      await waitFor(() =>
        expect(screen.getByLabelText("Private identity document")).toBeTruthy(),
      );
      await act(async () => {
        listeners.forEach((onChange) => onChange("background"));
      });
      expect(screen.queryByLabelText("Private identity document")).toBeNull();
      await fireEvent.press(
        screen.getByRole("button", { name: "Unlock with biometrics" }),
      );
      await waitFor(() =>
        expect(screen.queryByText("Session locked")).toBeNull(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Verify documents" }));
      await fireEvent.press(
        screen.getByRole("button", { name: "Confirm review decision" }),
      );
      await waitFor(() =>
        expect(screen.getByText(/Status: verified · revision 3/)).toBeTruthy(),
      );
      listener.mockRestore();
    });
  }

  it("shows real own sessions and revokes a remote device without revoking this phone", async () => {
    const { screen, navigate, requests } = await mount("settings");
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Settings" })).toBeTruthy(),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Security & devices" }),
    );
    expect(replace).toHaveBeenLastCalledWith("/security");
    await navigate("security");
    await waitFor(() => expect(screen.getByText("This device")).toBeTruthy());
    expect(screen.getByText("Tablet")).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: "Revoke session" }),
    );
    await waitFor(() => expect(screen.getByText(/revoked ·/)).toBeTruthy());
    expect(requests).toContain(
      "/api/v1/auth/sessions/00000000-0000-4000-8000-000000000008/revoke",
    );
    expect(screen.getByText("This device")).toBeTruthy();
  });

  it.each([
    "home",
    "finance",
    "community",
    "grow",
    "settings",
    "security",
    "notifications",
    "account",
    "wallet-pin",
  ] as const)(
    "rejects a signed-out %s deep link before protected reads",
    async (destination) => {
      const { screen, requests } = await mount(destination, audience, true);
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/welcome"));
      expect(screen.queryByRole("tab", { name: "Home" })).toBeNull();
      expect(requests).toEqual([]);
    },
  );

  it("rejects another audience's restored business session before reading its workspace", async () => {
    const { screen, requests } = await mount(
      "home",
      audience === "client" ? "admin" : "client",
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/welcome"));
    expect(screen.queryByRole("tab", { name: "Home" })).toBeNull();
    expect(requests.filter((path) => path !== "/api/v1/auth/session")).toEqual(
      [],
    );
  });
}
