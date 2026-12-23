import type {
  FixedDepositPage,
  FixedDepositRolloverView,
  FixedDepositTermsView,
  FixedDepositView,
  ShareCapitalPositionView,
  ShareCapitalPurchaseView,
  GoalWithdrawalAvailability,
  GoalWithdrawalView,
  PersonalSavingsMovementView,
  SavingsMovement,
  PersonalSavingsStatementView,
  LoanApplicationHistoryResponse,
  LoanCollateralPreview,
  LoanGuaranteeWithdrawalResponse,
  LoanGuaranteeWithdrawalView,
  LoanGuaranteeDecisionRequest,
  LoanGuaranteeDecisionResponse,
  LoanGuaranteeDecisionView,
  LoanGuaranteeOfferPage,
  ActivationFeeRecoveryPage,
  CaseState,
  ProviderStatementCaseCommand,
  ProviderStatementCasePage,
  ProviderStatementCaseView,
  EligibilityPolicyDraftRequest,
  EligibilityPolicyHistoryResponse,
  EligibilityPolicyView,
  ActivationFeePaymentResponse,
  ActivationFeeStatusResponse,
  CboSubscriptionObligationsResponse,
  GroupPenaltyPage,
  GroupPenaltyView,
  SubscriptionApprovalPage,
  SubscriptionPaymentPage,
  SubscriptionPaymentRequest,
  SubscriptionPaymentView,
  CboSubscriptionPolicyDraftRequest,
  CboSubscriptionPolicyHistoryResponse,
  CboSubscriptionPolicyMutationResponse,
  ProviderStatementBatchPage,
  ProviderStatementBatchView,
  ProviderStatementFindingsPage,
  ProviderStatementImport,
  DebitLimitPolicyDraft,
  DebitLimitPolicyHistory,
  DebitLimitPolicyView,
  DepositCreate,
  DepositView,
  ContributionObligationCreate,
  ContributionObligationPage,
  ContributionObligationPaymentPage,
  ContributionAdminObligationPaymentPage,
  ContributionObligationView,
  ContributionInviteCreate,
  ContributionInvitationDecision,
  ContributionSubscriptionAdminPage,
  ContributionSubscriptionDecision,
  ContributionSubscriptionView,
  FinanceOverviewResponse,
  FinanceApprovalPolicyDraftRequest,
  FinanceFeePolicyDraftRequest,
  FinanceDecisionRequest,
  FinanceDecisionView,
  FinancePolicyHistoryResponse,
  FinancePolicyPublishRequest,
  FinancePolicyVersionResponse,
  FinanceQuoteRequest,
  FinanceQuoteResponse,
  FinanceQuoteValidation,
  FinanceRequestCreate,
  FinanceRequestPage,
  FinanceRequestView,
  FinanceReconciliationPage,
  FinanceStatusQueryRequest,
  FinanceStatusQueryView,
  ReversalEligibilityView,
  ReversalView,
  FinanceTransferDestinations,
  FinanceRecipientPage,
  FinanceRecipientLookupResponse,
  BranchTransferDestinations,
  BranchFinanceTransferCreate,
  ProgramProposal,
  ProgramDeclineRequest,
  ProgramPage,
  ProgramView,
  ParticipationAssignment,
  ParticipationDecision,
  ParticipationPage,
  ParticipationSuggestion,
  ParticipationView,
  ExtensionRequestBody,
  ExtensionDecisionBody,
  ExtensionView,
  CloseoutDecisionBody,
  CloseoutRequestBody,
  CloseoutView,
  ScheduleCycleRequest,
  BranchEscrowCyclesPage,
  ReleaseQueuePage,
  ReconciliationView,
  ContributionPaymentRequest,
  CycleCommandView,
  ApprovalView,
  ContributionAdminHistoryPage,
  ContributionAdminParticipantsPage,
  ContributionAdminPaymentsPage,
  ContributionClientHistoryPage,
  ContributionClientPaymentsPage,
  MerryGoRoundAdminStatus,
  MerryGoRoundAdminHistoryPage,
  MerryGoRoundApproval,
  MerryGoRoundClientStatus,
  MerryGoRoundClientHistoryPage,
  MerryGoRoundLifecycleRequest,
  MerryGoRoundLifecycleView,
  MerryGoRoundView,
} from "@undugu/contracts";
import type { createApiClient, RequestCredential } from "./client";
import {
  BranchEligibilityHistorySchema,
  BranchEligibilityPolicySchema,
  ActivationFeePaymentSchema,
  ActivationFeeRecoveryPageSchema,
  LoanGuaranteeDecisionResponseSchema,
  LoanGuaranteeWithdrawalResponseSchema,
  LoanGuaranteeWithdrawalSchema,
  LoanGuaranteeDecisionSchema,
  LoanGuaranteeOfferPageSchema,
  LoanApplicationHistorySchema,
  LoanCollateralPreviewSchema,
  FixedDepositPageSchema,
  FixedDepositRolloverSchema,
  FixedDepositSchema,
  FixedDepositTermsSchema,
  ShareCapitalPositionSchema,
  ShareCapitalPurchaseSchema,
  GoalWithdrawalAvailabilitySchema,
  GoalWithdrawalSchema,
  PersonalSavingsMovementSchema,
  PersonalSavingsStatementSchema,
  ActivationFeeStatusSchema,
  CboSubscriptionObligationsSchema,
  GroupPenaltyPageSchema,
  GroupPenaltySchema,
  SubscriptionApprovalPageSchema,
  SubscriptionPaymentPageSchema,
  SubscriptionPaymentSchema,
  CboSubscriptionPolicyHistoryResponseSchema,
  CboSubscriptionPolicyViewSchema,
  ProviderStatementCasePageSchema,
  ProviderStatementCaseSchema,
  ProviderStatementBatchPageSchema,
  ProviderStatementBatchSchema,
  ProviderStatementFindingsSchema,
  ProviderStatementImportSchema,
  ProviderPayoutCostSchema,
  ProviderPayoutCostsSchema,
  type ProviderPayoutCost,
  DebitLimitPolicyHistorySchema,
  DebitLimitPolicyViewSchema,
  FinanceAdminRequestCursorSchema,
  FinanceAdminRequestPageSchema,
  FinanceDecisionViewSchema,
  FinanceDepositSchema,
  FinanceOverviewResponseSchema,
  FinanceQuoteResponseSchema,
  FinanceQuoteValidationSchema,
  FinanceRecipientLookupResponseSchema,
  FinanceRecipientPageSchema,
  FinanceRequestPageSchema,
  FinanceRequestViewSchema,
  FinanceTransferDestinationsSchema,
  type FinanceAdminRequestPage,
} from "./runtime-schemas";

type ApiClient = ReturnType<typeof createApiClient>;
const FIXED_DEPOSITS = "/api/v1/client/finance/fixed-deposits";
const SHARE_CAPITAL = "/api/v1/client/finance/share-capital";
const PERSONAL_SAVINGS = "/api/v1/client/finance/personal-savings";
const LOAN_APPLICATIONS = "/api/v1/client/finance/loan-applications";
const LOAN_GUARANTEE_OFFERS = "/api/v1/client/finance/loan-guarantee-offers";
const MEMBER_ACTIVATION_FEE = "/api/v1/client/finance/activation-fee";
const MEMBER_GROUP_PENALTIES = "/api/v1/client/finance/group-penalties";
const PROVIDER_STATEMENTS = "/api/v1/admin/finance/provider-statements";
const PROVIDER_STATEMENT_CASES = "/api/v1/admin/finance/provider-statement-cases";
const DEBIT_LIMIT_POLICIES = "/api/v1/admin/finance/debit-limit-policies";

function subscriptionFundingPath(cboId: string, scopedId: string, payment = false) {
  if (!isUuid(cboId) || !isUuid(scopedId)) throw new Error("Invalid CBO subscription record.");
  const subject = payment ? `subscription-payments/${scopedId}` : `subscription-obligations/${scopedId}/payments`;
  return `/api/v1/admin/finance/cbos/${cboId}/${subject}`;
}

function branchEligibilityPath(branchId: string) {
  if (!isUuid(branchId)) throw new Error("Invalid Branch.");
  return `/api/v1/admin/finance/branches/${branchId}/eligibility-policies`;
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function validatePage(cursor: string | undefined, limit: number) {
  if (cursor !== undefined && !isUuid(cursor))
    throw new Error("Invalid finance page cursor.");
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new Error("Invalid finance page size.");
}

function validateAdminFinanceRequestPage(cursor: string | undefined, limit: number) {
  if (
    cursor !== undefined &&
    !FinanceAdminRequestCursorSchema.safeParse(cursor).success
  )
    throw new Error("Invalid finance page cursor.");
  validatePage(undefined, Math.min(limit, 50));
  if (limit > 50) throw new Error("Invalid finance request page size.");
}

function validateMerryGoRoundHistoryPage(
  programId: string,
  beforeCycleNumber: number | undefined,
  limit: number,
) {
  if (!isUuid(programId)) throw new Error("Invalid merry-go-round program.");
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    (beforeCycleNumber !== undefined &&
      (!Number.isSafeInteger(beforeCycleNumber) || beforeCycleNumber < 1))
  )
    throw new Error("Invalid merry-go-round history page.");
}

function validateContributionHistoryPage(
  programId: string,
  beforeCycleNumber: number | undefined,
  limit: number,
) {
  if (!isUuid(programId)) throw new Error("Invalid contribution program.");
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    (beforeCycleNumber !== undefined &&
      (!Number.isSafeInteger(beforeCycleNumber) || beforeCycleNumber < 1))
  )
    throw new Error("Invalid contribution history page.");
}

function validateContributionPaymentPage(
  programId: string,
  beforePaymentId: string | undefined,
  limit: number,
) {
  if (
    !isUuid(programId) ||
    (beforePaymentId !== undefined && !isUuid(beforePaymentId)) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50
  )
    throw new Error("Invalid contribution payment page.");
}

function validateContributionObligationPaymentPage(
  obligationId: string,
  beforePaymentId: string | undefined,
  limit: number,
) {
  if (
    !isUuid(obligationId) ||
    (beforePaymentId !== undefined && !isUuid(beforePaymentId)) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    throw new Error("Invalid contribution obligation payment page.");
}

function validateIdempotencyKey(key: string) {
  if (key.length < 16 || key.length > 128)
    throw new Error("Invalid finance request key.");
}

function cboSubscriptionPolicyPath(foundationId: string) {
  if (!isUuid(foundationId)) throw new Error("Invalid Foundation.");
  return `/api/v1/admin/finance/foundations/${foundationId}/cbo-subscription-policies`;
}

export function createFinanceApi(
  protectedClient: ApiClient,
  bindProtectedClient: (credential: RequestCredential) => ApiClient = () => protectedClient,
) {
  function clientForCredential(credential?: RequestCredential) {
    if (!credential) return protectedClient;
    credential.assertCurrent();
    return bindProtectedClient(credential);
  }
  function merryGoRoundLifecycle(
    programId: string,
    action: "restart" | "stop",
    body: MerryGoRoundLifecycleRequest,
    idempotencyKey: string,
  ) {
    if (!isUuid(programId)) throw new Error("Invalid merry-go-round program.");
    if (!Number.isInteger(body.expected_program_version) || body.expected_program_version < 1)
      throw new Error("Refresh this merry-go-round before changing its state.");
    validateIdempotencyKey(idempotencyKey);
    return protectedClient.request<MerryGoRoundLifecycleView>(
      `/api/v1/admin/grow/merry-go-rounds/${programId}/${action}`,
      {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body,
        cache: "no-store",
      },
    );
  }

  return {
    readClientGrowPrograms(limit = 50) {
      validatePage(undefined, limit);
      return protectedClient.request<ProgramPage>(
        "/api/v1/client/grow/contribution-programs",
        { query: { limit }, cache: "no-store" },
      );
    },
    readClientMerryGoRound(programId: string) {
      if (!isUuid(programId)) throw new Error("Invalid merry-go-round program.");
      return protectedClient.request<MerryGoRoundClientStatus>(
        `/api/v1/client/grow/merry-go-rounds/${programId}`,
        { cache: "no-store" },
      );
    },
    readClientMerryGoRoundHistory(
      programId: string,
      beforeCycleNumber?: number,
      limit = 20,
    ) {
      validateMerryGoRoundHistoryPage(programId, beforeCycleNumber, limit);
      return protectedClient.request<MerryGoRoundClientHistoryPage>(
        `/api/v1/client/grow/merry-go-rounds/${programId}/cycles`,
        {
          query: {
            limit,
            ...(beforeCycleNumber === undefined
              ? {}
              : { before_cycle_number: beforeCycleNumber }),
          },
          cache: "no-store",
        },
      );
    },
    readClientGrowContributionHistory(
      programId: string,
      beforeCycleNumber?: number,
      limit = 20,
    ) {
      validateContributionHistoryPage(programId, beforeCycleNumber, limit);
      return protectedClient.request<ContributionClientHistoryPage>(
        `/api/v1/client/grow/contribution-programs/${programId}/cycles`,
        {
          query: {
            limit,
            ...(beforeCycleNumber === undefined
              ? {}
              : { before_cycle_number: beforeCycleNumber }),
          },
          cache: "no-store",
        },
      );
    },
    readClientGrowContributionPayments(
      programId: string,
      beforePaymentId?: string,
      limit = 20,
    ) {
      validateContributionPaymentPage(programId, beforePaymentId, limit);
      return protectedClient.request<ContributionClientPaymentsPage>(
        `/api/v1/client/grow/contribution-programs/${programId}/payments`,
        {
          query: {
            limit,
            ...(beforePaymentId === undefined
              ? {}
              : { before_payment_id: beforePaymentId }),
          },
          cache: "no-store",
        },
      );
    },
    readClientGrowInvitations(limit = 50) {
      validatePage(undefined, limit);
      return protectedClient.request<ParticipationPage>(
        "/api/v1/client/grow/contribution-invitations",
        { query: { limit }, cache: "no-store" },
      );
    },
    createClientGrowProgram(body: ProgramProposal, idempotencyKey: string) {
      if (!/^[1-9][0-9]{0,14}$/.test(body.target_minor))
        throw new Error("Enter a valid contribution target.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ProgramView>(
        "/api/v1/client/grow/contribution-programs",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    readAdminGrowPrograms(organizationId: string, limit = 50) {
      if (!isUuid(organizationId)) throw new Error("Invalid Grow organization.");
      validatePage(undefined, limit);
      return protectedClient.request<ProgramPage>(
        "/api/v1/admin/grow/contribution-programs",
        { query: { organization_id: organizationId, limit }, cache: "no-store" },
      );
    },
    readAdminGrowOrganizationInvitations(organizationId: string, limit = 50) {
      if (!isUuid(organizationId)) throw new Error("Invalid Grow organization.");
      validatePage(undefined, limit);
      return protectedClient.request<ParticipationPage>(
        "/api/v1/admin/grow/contribution-organization-invitations",
        { query: { organization_id: organizationId, limit }, cache: "no-store" },
      );
    },
    inviteAdminGrowOrganization(
      programId: string,
      organizationId: string,
      idempotencyKey: string,
    ) {
      if (!isUuid(programId) || !isUuid(organizationId))
        throw new Error("Invalid Grow program or organization.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ParticipationView>(
        `/api/v1/admin/grow/contribution-programs/${programId}/organizations/${organizationId}/invite`,
        { method: "POST", headers: { "Idempotency-Key": idempotencyKey }, cache: "no-store" },
      );
    },
    respondAdminGrowOrganizationInvitation(
      participationId: string,
      decision: ParticipationDecision,
      idempotencyKey: string,
    ) {
      if (!isUuid(participationId)) throw new Error("Invalid organization invitation.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ParticipationView>(
        `/api/v1/admin/grow/contribution-organization-invitations/${participationId}/respond`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: decision,
          cache: "no-store",
        },
      );
    },
    readAdminMerryGoRound(programId: string) {
      if (!isUuid(programId)) throw new Error("Invalid merry-go-round program.");
      return protectedClient.request<MerryGoRoundAdminStatus>(
        `/api/v1/admin/grow/merry-go-rounds/${programId}`,
        { cache: "no-store" },
      );
    },
    readAdminMerryGoRoundHistory(
      programId: string,
      beforeCycleNumber?: number,
      limit = 20,
    ) {
      validateMerryGoRoundHistoryPage(programId, beforeCycleNumber, limit);
      return protectedClient.request<MerryGoRoundAdminHistoryPage>(
        `/api/v1/admin/grow/merry-go-rounds/${programId}/cycles`,
        {
          query: {
            limit,
            ...(beforeCycleNumber === undefined
              ? {}
              : { before_cycle_number: beforeCycleNumber }),
          },
          cache: "no-store",
        },
      );
    },
    readAdminGrowContributionHistory(
      programId: string,
      beforeCycleNumber?: number,
      limit = 20,
    ) {
      validateContributionHistoryPage(programId, beforeCycleNumber, limit);
      return protectedClient.request<ContributionAdminHistoryPage>(
        `/api/v1/admin/grow/contribution-programs/${programId}/cycles`,
        {
          query: {
            limit,
            ...(beforeCycleNumber === undefined
              ? {}
              : { before_cycle_number: beforeCycleNumber }),
          },
          cache: "no-store",
        },
      );
    },
    readAdminGrowContributionPayments(
      programId: string,
      beforePaymentId?: string,
      limit = 20,
    ) {
      validateContributionPaymentPage(programId, beforePaymentId, limit);
      return protectedClient.request<ContributionAdminPaymentsPage>(
        `/api/v1/admin/grow/contribution-programs/${programId}/payments`,
        {
          query: {
            limit,
            ...(beforePaymentId === undefined
              ? {}
              : { before_payment_id: beforePaymentId }),
          },
          cache: "no-store",
        },
      );
    },
    readAdminGrowContributionCycleParticipants(
      programId: string,
      cycleNumber: number,
      beforeParticipationId?: string,
      limit = 20,
    ) {
      if (
        !isUuid(programId) ||
        !Number.isSafeInteger(cycleNumber) ||
        cycleNumber < 1 ||
        (beforeParticipationId !== undefined && !isUuid(beforeParticipationId)) ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 50
      )
        throw new Error("Invalid contribution participant page.");
      return protectedClient.request<ContributionAdminParticipantsPage>(
        `/api/v1/admin/grow/contribution-programs/${programId}/cycles/${cycleNumber}/participants`,
        {
          query: {
            limit,
            ...(beforeParticipationId === undefined
              ? {}
              : { before_participation_id: beforeParticipationId }),
          },
          cache: "no-store",
        },
      );
    },
    approveAdminMerryGoRound(
      programId: string,
      body: MerryGoRoundApproval,
      idempotencyKey: string,
    ) {
      if (!isUuid(programId) || body.participant_membership_ids.length < 2 || body.participant_membership_ids.length > 100 || body.participant_membership_ids.some((id) => !isUuid(id)) || new Set(body.participant_membership_ids).size !== body.participant_membership_ids.length)
        throw new Error("Choose at least two unique, valid merry-go-round members.");
      if (!/^[1-9][0-9]{0,14}$/.test(body.per_member_minor))
        throw new Error("Enter a valid per-member contribution amount.");
      if (!Number.isInteger(body.expected_program_version) || body.expected_program_version < 1)
        throw new Error("Refresh this merry-go-round before approving it.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<MerryGoRoundView>(
        `/api/v1/admin/grow/merry-go-rounds/${programId}/approve`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    restartAdminMerryGoRound(programId: string, body: MerryGoRoundLifecycleRequest, idempotencyKey: string) {
      return merryGoRoundLifecycle(programId, "restart", body, idempotencyKey);
    },
    stopAdminMerryGoRound(programId: string, body: MerryGoRoundLifecycleRequest, idempotencyKey: string) {
      return merryGoRoundLifecycle(programId, "stop", body, idempotencyKey);
    },
    approveAdminGrowProgram(programId: string, idempotencyKey: string) {
      if (!isUuid(programId)) throw new Error("Invalid contribution program.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ProgramView>(
        `/api/v1/admin/grow/contribution-programs/${programId}/approve`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    declineAdminGrowProgram(
      programId: string,
      body: ProgramDeclineRequest,
      idempotencyKey: string,
    ) {
      if (!isUuid(programId)) throw new Error("Invalid contribution program.");
      if (!Number.isInteger(body.expected_version) || body.expected_version < 1)
        throw new Error("Refresh this contribution proposal before declining it.");
      const reason = body.reason.trim();
      if (reason.length < 10 || reason.length > 500)
        throw new Error("Enter a reason between 10 and 500 characters.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ProgramView>(
        `/api/v1/admin/grow/contribution-programs/${programId}/decline`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: { expected_version: body.expected_version, reason },
          cache: "no-store",
        },
      );
    },
    requestClientGrowParticipation(programId: string, idempotencyKey: string) {
      if (!isUuid(programId)) throw new Error("Invalid contribution program.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ParticipationView>(
        `/api/v1/client/grow/contribution-programs/${programId}/participation/request`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    suggestClientGrowParticipant(
      programId: string,
      body: ParticipationSuggestion,
      idempotencyKey: string,
    ) {
      if (!isUuid(programId) || !isUuid(body.membership_id))
        throw new Error("Invalid contribution program or member.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ParticipationView>(
        `/api/v1/client/grow/contribution-programs/${programId}/participation/suggestions`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    respondClientGrowInvitation(
      programId: string,
      body: ParticipationDecision,
      idempotencyKey: string,
    ) {
      if (!isUuid(programId)) throw new Error("Invalid contribution program.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ParticipationView>(
        `/api/v1/client/grow/contribution-programs/${programId}/participation/respond`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    readAdminGrowParticipants(programId: string, limit = 100) {
      if (!isUuid(programId)) throw new Error("Invalid contribution program.");
      validatePage(undefined, limit);
      return protectedClient.request<ParticipationPage>(
        `/api/v1/admin/grow/contribution-programs/${programId}/participants`,
        { query: { limit }, cache: "no-store" },
      );
    },
    inviteAdminGrowParticipant(
      programId: string,
      membershipId: string,
      idempotencyKey: string,
    ) {
      if (!isUuid(programId) || !isUuid(membershipId))
        throw new Error("Invalid contribution program or member.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ParticipationView>(
        `/api/v1/admin/grow/contribution-programs/${programId}/participants/${membershipId}/invite`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    approveAdminGrowParticipant(
      programId: string,
      membershipId: string,
      body: ParticipationAssignment,
      idempotencyKey: string,
    ) {
      if (!isUuid(programId) || !isUuid(membershipId))
        throw new Error("Invalid contribution program or member.");
      if (!/^[1-9][0-9]{0,14}$/.test(body.assigned_minor))
        throw new Error("Enter a valid assigned contribution amount.");
      if (!Number.isInteger(body.expected_program_version) || body.expected_program_version < 1)
        throw new Error("Refresh this program before assigning amounts.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ParticipationView>(
        `/api/v1/admin/grow/contribution-programs/${programId}/participants/${membershipId}/approve`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    payClientGrowCycle(
      cycleId: string,
      body: ContributionPaymentRequest,
      idempotencyKey: string,
    ) {
      if (!isUuid(cycleId) || !isUuid(body.participation_id))
        throw new Error("Invalid contribution cycle or participation.");
      if (!/^[1-9][0-9]{0,14}$/.test(body.amount_minor))
        throw new Error("Enter a valid contribution payment.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<CycleCommandView>(
        `/api/v1/client/grow/contribution-cycles/${cycleId}/payments`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    optOutClientGrowCycle(cycleId: string, idempotencyKey: string) {
      if (!isUuid(cycleId)) throw new Error("Invalid contribution cycle.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<CycleCommandView>(
        `/api/v1/client/grow/contribution-cycles/${cycleId}/opt-out`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    scheduleAdminGrowCycle(
      cycleId: string,
      body: ScheduleCycleRequest,
      idempotencyKey: string,
    ) {
      if (!isUuid(cycleId)) throw new Error("Invalid contribution cycle.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<CycleCommandView>(
        `/api/v1/admin/grow/contribution-cycles/${cycleId}/schedule`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    readPersonalGoalWithdrawal(cycleId: string) {
      if (!isUuid(cycleId)) throw new Error("Invalid contribution cycle.");
      return protectedClient.requestValidated<GoalWithdrawalAvailability>(
        `/api/v1/client/grow/contribution-cycles/${cycleId}/withdrawals`,
        GoalWithdrawalAvailabilitySchema.refine((view) => view.cycle_id.toLowerCase() === cycleId.toLowerCase()),
        { cache: "no-store" },
      );
    },
    withdrawPersonalGoal(cycleId: string, amountMinor: string, pin: string, key: string) {
      if (!isUuid(cycleId) || !/^[1-9][0-9]{0,14}$/.test(amountMinor) || !/^\d{6}$/.test(pin)) {
        throw new Error("Invalid goal withdrawal details.");
      }
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<GoalWithdrawalView>(
        `/api/v1/client/grow/contribution-cycles/${cycleId}/withdrawals`,
        GoalWithdrawalSchema.refine((receipt) => receipt.cycle_id.toLowerCase() === cycleId.toLowerCase()
          && receipt.amount_minor === amountMinor),
        { method: "POST", body: { amount_minor: amountMinor, wallet_pin: pin },
          headers: { "Idempotency-Key": key }, cache: "no-store" },
      );
    },
    requestClientGrowExtension(
      cycleId: string,
      body: ExtensionRequestBody,
      idempotencyKey: string,
    ) {
      if (!isUuid(cycleId)) throw new Error("Invalid contribution cycle.");
      if (!body.requested_due_at || body.reason.trim().length < 10 || body.reason.length > 500)
        throw new Error("Enter a new deadline and explain why it is needed.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ExtensionView>(
        `/api/v1/client/grow/contribution-cycles/${cycleId}/extensions`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    decideAdminGrowExtension(
      extensionId: string,
      body: ExtensionDecisionBody,
      idempotencyKey: string,
    ) {
      if (!isUuid(extensionId)) throw new Error("Invalid contribution extension request.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ExtensionView>(
        `/api/v1/admin/grow/contribution-extensions/${extensionId}/decision`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    requestClientGrowCloseout(
      cycleId: string,
      body: CloseoutRequestBody,
      idempotencyKey: string,
    ) {
      if (!isUuid(cycleId)) throw new Error("Invalid contribution cycle.");
      if (
        !Number.isSafeInteger(body.expected_cycle_version) ||
        body.expected_cycle_version < 1 ||
        body.reason.trim().length < 10 ||
        body.reason.trim().length > 500
      )
        throw new Error("Enter a valid reason and refresh the contribution cycle.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<CloseoutView>(
        `/api/v1/client/grow/contribution-cycles/${cycleId}/closeout`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    decideAdminGrowCloseout(
      closeoutId: string,
      body: CloseoutDecisionBody,
      idempotencyKey: string,
    ) {
      if (!isUuid(closeoutId)) throw new Error("Invalid contribution closeout request.");
      if (
        !Number.isSafeInteger(body.expected_cycle_version) ||
        body.expected_cycle_version < 1
      )
        throw new Error("Refresh this contribution cycle before deciding its closeout.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<CloseoutView>(
        `/api/v1/admin/grow/contribution-closeouts/${closeoutId}/decision`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    requestAdminGrowPayout(cycleId: string, idempotencyKey: string) {
      if (!isUuid(cycleId)) throw new Error("Invalid contribution cycle.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ApprovalView>(
        `/api/v1/admin/grow/contribution-cycles/${cycleId}/payout`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    approveAdminGrowPayout(
      payoutId: string,
      side: "branch_custodian" | "owner_admin",
      idempotencyKey: string,
    ) {
      if (!isUuid(payoutId)) throw new Error("Invalid contribution payout.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ApprovalView>(
        `/api/v1/admin/grow/contribution-payouts/${payoutId}/approve/${side}`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    approveAdminGrowRefund(
      refundId: string,
      side: "branch_custodian" | "owner_admin",
      idempotencyKey: string,
    ) {
      if (!isUuid(refundId)) throw new Error("Invalid contribution refund.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ApprovalView>(
        `/api/v1/admin/grow/contribution-refunds/${refundId}/approve/${side}`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    readAdminGrowReleases(organizationId: string, limit = 50) {
      if (!isUuid(organizationId)) throw new Error("Invalid release workspace.");
      validatePage(undefined, limit);
      return protectedClient.request<ReleaseQueuePage>(
        "/api/v1/admin/grow/contribution-releases",
        { query: { organization_id: organizationId, limit }, cache: "no-store" },
      );
    },
    readAdminBranchEscrowCycles(
      organizationId: string,
      beforeCycleId?: string,
      limit = 20,
    ) {
      if (!isUuid(organizationId)) throw new Error("Invalid Branch escrow workspace.");
      validatePage(beforeCycleId, limit);
      if (limit > 50) throw new Error("Invalid Branch escrow page size.");
      return protectedClient.request<BranchEscrowCyclesPage>(
        "/api/v1/admin/grow/branch-escrow-cycles",
        {
          query: {
            organization_id: organizationId,
            ...(beforeCycleId ? { before_cycle_id: beforeCycleId } : {}),
            limit,
          },
          cache: "no-store",
        },
      );
    },
    reconcileAdminGrowCycle(
      cycleId: string,
      organizationId: string,
      idempotencyKey: string,
    ) {
      if (!isUuid(cycleId) || !isUuid(organizationId))
        throw new Error("Invalid cycle or release workspace.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ReconciliationView>(
        `/api/v1/admin/grow/contribution-cycles/${cycleId}/reconcile`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          query: { organization_id: organizationId },
          cache: "no-store",
        },
      );
    },
    requestAdminGrowRefunds(cycleId: string, idempotencyKey: string) {
      if (!isUuid(cycleId)) throw new Error("Invalid contribution cycle.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<Array<ApprovalView>>(
        `/api/v1/admin/grow/contribution-cycles/${cycleId}/refunds`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    readAdminBranchTransferDestinations(cursor?: string, limit = 50) {
      validatePage(cursor, limit);
      return protectedClient.request<BranchTransferDestinations>(
        "/api/v1/admin/finance/branch-transfer-destinations",
        { query: { ...(cursor ? { cursor } : {}), limit }, cache: "no-store" },
      );
    },
    createAdminBranchTransfer(body: BranchFinanceTransferCreate, idempotencyKey: string) {
      if (!isUuid(body.source_wallet_id))
        throw new Error("Invalid Branch source wallet.");
      if (
        Number(body.destination_wallet_id != null) +
          Number(body.destination_member_id != null) +
          Number((body.allocations?.length ?? 0) > 0) !==
        1
      )
        throw new Error("Choose one Branch transfer destination.");
      if (!/^[1-9][0-9]{0,14}$/.test(body.amount_minor))
        throw new Error("Invalid finance amount.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<FinanceRequestView>(
        "/api/v1/admin/finance/branch-transfers",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    inviteAdminContributionMember(
      obligationId: string,
      body: ContributionInviteCreate,
      idempotencyKey: string,
    ) {
      if (!isUuid(obligationId) || !isUuid(body.membership_id))
        throw new Error("Invalid contribution member or obligation.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<ContributionSubscriptionView>(
        `/api/v1/admin/finance/contributions/${obligationId}/subscriptions`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    readAdminContributionSubscriptions(obligationId: string) {
      if (!isUuid(obligationId)) throw new Error("Invalid contribution obligation.");
      return protectedClient.request<ContributionSubscriptionAdminPage>(
        `/api/v1/admin/finance/contributions/${obligationId}/subscriptions`,
        { cache: "no-store" },
      );
    },
    decideAdminContributionSubscription(
      subscriptionId: string,
      body: ContributionSubscriptionDecision,
      idempotencyKey: string,
    ) {
      if (!isUuid(subscriptionId)) throw new Error("Invalid contribution subscription.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<ContributionSubscriptionView>(
        `/api/v1/admin/finance/contribution-subscriptions/${subscriptionId}/decision`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    requestClientContributionJoin(obligationId: string, idempotencyKey: string) {
      if (!isUuid(obligationId)) throw new Error("Invalid contribution obligation.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<ContributionSubscriptionView>(
        `/api/v1/client/finance/contributions/${obligationId}/join`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    decideClientContributionInvitation(
      obligationId: string,
      body: ContributionInvitationDecision,
      idempotencyKey: string,
    ) {
      if (!isUuid(obligationId)) throw new Error("Invalid contribution obligation.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<ContributionSubscriptionView>(
        `/api/v1/client/finance/contributions/${obligationId}/invitation`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    createAdminContributionObligation(
      body: ContributionObligationCreate,
      idempotencyKey: string,
    ) {
      if (!isUuid(body.organization_id))
        throw new Error("Invalid contribution organization.");
      if (!body.title.trim() || body.title.length > 120)
        throw new Error("Enter a contribution title.");
      if (!/^[1-9][0-9]{0,14}$/.test(body.target_minor))
        throw new Error("Enter a valid contribution amount.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<ContributionObligationView>(
        "/api/v1/admin/finance/contributions/obligations",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    readClientContributions(limit = 50) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("Invalid contribution page size.");
      return protectedClient.request<ContributionObligationPage>(
        "/api/v1/client/finance/contributions",
        { query: { limit }, cache: "no-store" },
      );
    },
    readClientContributionObligationPayments(
      obligationId: string,
      beforePaymentId?: string,
      limit = 20,
    ) {
      validateContributionObligationPaymentPage(obligationId, beforePaymentId, limit);
      return protectedClient.request<ContributionObligationPaymentPage>(
        `/api/v1/client/finance/contributions/${obligationId}/payments`,
        {
          query: {
            limit,
            ...(beforePaymentId === undefined ? {} : { before_payment_id: beforePaymentId }),
          },
          cache: "no-store",
        },
      );
    },
    readAdminContributions(organizationId: string, limit = 50) {
      if (!isUuid(organizationId))
        throw new Error("Invalid contribution organization.");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("Invalid contribution page size.");
      return protectedClient.request<ContributionObligationPage>(
        "/api/v1/admin/finance/contributions",
        {
          query: { organization_id: organizationId, limit },
          cache: "no-store",
        },
      );
    },
    readAdminContributionObligationPayments(
      obligationId: string,
      beforePaymentId?: string,
      limit = 20,
    ) {
      validateContributionObligationPaymentPage(obligationId, beforePaymentId, limit);
      return protectedClient.request<ContributionAdminObligationPaymentPage>(
        `/api/v1/admin/finance/contributions/${obligationId}/payments`,
        {
          query: {
            limit,
            ...(beforePaymentId === undefined ? {} : { before_payment_id: beforePaymentId }),
          },
          cache: "no-store",
        },
      );
    },
    readCboSubscriptionObligations(cboId: string, before?: number, limit = 20) {
      if (!isUuid(cboId)) throw new Error("Invalid CBO.");
      if (before !== undefined && (!Number.isSafeInteger(before) || before < 1))
        throw new Error("Invalid subscription period cursor.");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("Invalid subscription page size.");
      return protectedClient.requestValidated<CboSubscriptionObligationsResponse>(
        `/api/v1/admin/finance/cbos/${cboId}/subscription-obligations`,
        CboSubscriptionObligationsSchema.refine((page) =>
          page.cbo_organization_id.toLowerCase() === cboId.toLowerCase() &&
          (before === undefined || page.items.every((item) => item.period_number < before))
        ),
        { cache: "no-store", query: { limit, ...(before === undefined ? {} : { before_period_number: before }) } },
      );
    },
    readSubscriptionPayments(cboId: string, obligationId: string, before?: string) {
      validatePage(before, 20);
      return protectedClient.requestValidated<SubscriptionPaymentPage>(
        subscriptionFundingPath(cboId, obligationId),
        SubscriptionPaymentPageSchema.refine((page) => page.items.every(
          (row) => row.cbo_organization_id.toLowerCase() === cboId.toLowerCase() && row.obligation_id.toLowerCase() === obligationId.toLowerCase()
        )),
        { cache: "no-store", query: { limit: 20, ...(before ? { before } : {}) } },
      );
    },
    requestSubscriptionPayment(cboId: string, obligationId: string, body: SubscriptionPaymentRequest, key: string) {
      validateIdempotencyKey(key);
      if (!/^[1-9][0-9]{0,18}$/.test(body.amount_minor) ||
          body.amount_minor.padStart(19, "0") > "9223372036854775807" ||
          !/^\d{6}$/.test(body.wallet_pin)) throw new Error("Invalid subscription payment.");
      return protectedClient.requestValidated<SubscriptionPaymentView>(
        subscriptionFundingPath(cboId, obligationId),
        SubscriptionPaymentSchema.refine((row) => row.cbo_organization_id.toLowerCase() === cboId.toLowerCase() && row.obligation_id.toLowerCase() === obligationId.toLowerCase()),
        { method: "POST", body, headers: { "Idempotency-Key": key }, cache: "no-store" },
      );
    },
    readSubscriptionApprovals(after?: string) {
      validatePage(after, 20);
      return protectedClient.requestValidated<SubscriptionApprovalPage>(
        "/api/v1/admin/finance/cbo-subscription-approvals",
        SubscriptionApprovalPageSchema,
        { cache: "no-store", query: { limit: 20, ...(after ? { after } : {}) } },
      );
    },
    decideSubscriptionPayment(cboId: string, paymentId: string, approve: boolean, key: string) {
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<SubscriptionPaymentView>(
        `${subscriptionFundingPath(cboId, paymentId, true)}/decision`,
        SubscriptionPaymentSchema.refine((row) => row.cbo_organization_id.toLowerCase() === cboId.toLowerCase() && row.payment_id.toLowerCase() === paymentId.toLowerCase()),
        { method: "POST", body: { approve }, headers: { "Idempotency-Key": key }, cache: "no-store" },
      );
    },
    cancelSubscriptionPayment(cboId: string, paymentId: string, key: string) {
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<SubscriptionPaymentView>(
        `${subscriptionFundingPath(cboId, paymentId, true)}/cancel`,
        SubscriptionPaymentSchema.refine((row) => row.cbo_organization_id.toLowerCase() === cboId.toLowerCase() && row.payment_id.toLowerCase() === paymentId.toLowerCase()),
        { method: "POST", headers: { "Idempotency-Key": key }, cache: "no-store" },
      );
    },
    readCboSubscriptionPolicyHistory(foundationId: string) {
      return protectedClient.requestValidated<CboSubscriptionPolicyHistoryResponse>(
        cboSubscriptionPolicyPath(foundationId),
        CboSubscriptionPolicyHistoryResponseSchema,
        { cache: "no-store" },
      );
    },
    createCboSubscriptionPolicyDraft(
      foundationId: string,
      body: CboSubscriptionPolicyDraftRequest,
      idempotencyKey: string,
    ) {
      validateIdempotencyKey(idempotencyKey);
      if (!Number.isSafeInteger(body.expected_version) || body.expected_version < 0)
        throw new Error("Refresh this Foundation policy before editing it.");
      return protectedClient.requestValidated<CboSubscriptionPolicyMutationResponse>(
        `${cboSubscriptionPolicyPath(foundationId)}/drafts`,
        CboSubscriptionPolicyViewSchema,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    publishCboSubscriptionPolicy(
      foundationId: string,
      policyId: string,
      expectedVersion: number,
      idempotencyKey: string,
    ) {
      if (!isUuid(policyId)) throw new Error("Invalid CBO subscription policy.");
      validateIdempotencyKey(idempotencyKey);
      if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
        throw new Error("Refresh this Foundation policy before publishing it.");
      return protectedClient.requestValidated<CboSubscriptionPolicyMutationResponse>(
        `${cboSubscriptionPolicyPath(foundationId)}/${policyId}/publish`,
        CboSubscriptionPolicyViewSchema,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: { expected_version: expectedVersion },
          cache: "no-store",
        },
      );
    },

    readBranchEligibilityPolicies(branchId: string) {
      return protectedClient.requestValidated<EligibilityPolicyHistoryResponse>(
        branchEligibilityPath(branchId),
        BranchEligibilityHistorySchema.refine(({ items }) => items.every(
          (policy) => policy.branch_organization_id.toLowerCase() === branchId.toLowerCase()
        )),
        { cache: "no-store" },
      );
    },
    createBranchEligibilityDraft(branchId: string, body: EligibilityPolicyDraftRequest, key: string) {
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<EligibilityPolicyView>(
        `${branchEligibilityPath(branchId)}/drafts`,
        BranchEligibilityPolicySchema.refine((policy) =>
          policy.branch_organization_id.toLowerCase() === branchId.toLowerCase()
          && policy.state === "draft" && policy.version === body.expected_version + 1
        ),
        { method: "POST", body, headers: { "Idempotency-Key": key }, cache: "no-store" },
      );
    },
    publishBranchEligibilityPolicy(branchId: string, draft: EligibilityPolicyView, key: string) {
      if (draft.state !== "draft" || draft.branch_organization_id.toLowerCase() !== branchId.toLowerCase()
        || !isUuid(draft.policy_id) || !Number.isSafeInteger(draft.version) || draft.version < 1) {
        throw new Error("Invalid Branch policy draft.");
      }
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<EligibilityPolicyView>(
        `${branchEligibilityPath(branchId)}/${draft.policy_id}/publish`,
        BranchEligibilityPolicySchema.refine((policy) =>
          policy.branch_organization_id.toLowerCase() === branchId.toLowerCase()
          && policy.policy_id.toLowerCase() === draft.policy_id.toLowerCase()
          && policy.state === "published" && policy.version === draft.version
        ),
        { method: "POST", body: { expected_version: draft.version }, headers: { "Idempotency-Key": key }, cache: "no-store" },
      );
    },

    readShareCapital() {
      return protectedClient.requestValidated<ShareCapitalPositionView>(
        SHARE_CAPITAL, ShareCapitalPositionSchema, { cache: "no-store" },
      );
    },
    purchaseShareCapital(position: Pick<ShareCapitalPositionView, "branch_organization_id" | "unit_price_minor">,
      units: number, pin: string, key: string) {
      const { branch_organization_id: branchId, unit_price_minor: price } = position;
      if (!isUuid(branchId) || !/^[1-9][0-9]{0,18}$/.test(price)
        || !Number.isSafeInteger(units) || units <= 0 || !/^\d{6}$/.test(pin)) {
        throw new Error("Invalid share purchase details.");
      }
      const amount = BigInt(price) * BigInt(units);
      if (amount > 9_223_372_036_854_775_807n) {
        throw new Error("Invalid share purchase amount.");
      }
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<ShareCapitalPurchaseView>(
        `${SHARE_CAPITAL}/purchases`,
        ShareCapitalPurchaseSchema.refine((receipt) =>
          receipt.branch_organization_id.toLowerCase() === branchId.toLowerCase()
          && receipt.purchased_units === units && receipt.unit_price_minor === price
          && receipt.amount_minor === String(amount)),
        { method: "POST", body: { units, wallet_pin: pin }, headers: { "Idempotency-Key": key }, cache: "no-store" },
      );
    },

    readFixedDeposits(before?: string) {
      validatePage(before, 20);
      return protectedClient.requestValidated<FixedDepositPage>(
        FIXED_DEPOSITS, FixedDepositPageSchema,
        { cache: "no-store", query: { limit: 20, ...(before ? { before } : {}) } },
      );
    },
    readFixedDepositRollover(depositId: string) {
      if (!isUuid(depositId)) throw new Error("Invalid fixed deposit.");
      return protectedClient.requestValidated<FixedDepositRolloverView>(
        `${FIXED_DEPOSITS}/${depositId}/rollover`,
        FixedDepositRolloverSchema.refine((rollover) => rollover.deposit_id.toLowerCase() === depositId.toLowerCase()),
        { cache: "no-store" },
      );
    },
    authorizeFixedDepositRollover(
      depositId: string,
      offerDigest: string,
      pin: string,
      key: string,
      acceptTerms: boolean,
      credential?: RequestCredential,
    ) {
      if (!isUuid(depositId) || !/^[a-f0-9]{64}$/.test(offerDigest) || !/^\d{6}$/.test(pin) || acceptTerms !== true) {
        throw new Error("Invalid fixed-deposit rollover authorization.");
      }
      validateIdempotencyKey(key);
      return clientForCredential(credential).requestValidated<FixedDepositRolloverView>(
        `${FIXED_DEPOSITS}/${depositId}/rollover/authorize`,
        FixedDepositRolloverSchema.refine((rollover) => rollover.deposit_id.toLowerCase() === depositId.toLowerCase()
          && rollover.state === "authorized" && rollover.offer_digest === offerDigest),
        { method: "POST", cache: "no-store", body: { wallet_pin: pin, offer_digest: offerDigest, accept_terms: true },
          headers: { "Idempotency-Key": key } },
      );
    },
    revokeFixedDepositRollover(
      depositId: string,
      offerDigest: string,
      pin: string,
      key: string,
      credential?: RequestCredential,
    ) {
      if (!isUuid(depositId) || !/^[a-f0-9]{64}$/.test(offerDigest) || !/^\d{6}$/.test(pin)) {
        throw new Error("Invalid fixed-deposit rollover revocation.");
      }
      validateIdempotencyKey(key);
      return clientForCredential(credential).requestValidated<FixedDepositRolloverView>(
        `${FIXED_DEPOSITS}/${depositId}/rollover/revoke`,
        FixedDepositRolloverSchema.refine((rollover) => rollover.deposit_id.toLowerCase() === depositId.toLowerCase()
          && rollover.state === "revoked" && rollover.offer_digest === offerDigest),
        { method: "POST", cache: "no-store", body: { wallet_pin: pin, offer_digest: offerDigest },
          headers: { "Idempotency-Key": key } },
      );
    },
    quoteFixedDeposit(principalMinor: number) {
      if (!Number.isSafeInteger(principalMinor) || principalMinor <= 0) {
        throw new Error("Invalid fixed-deposit principal.");
      }
      return protectedClient.requestValidated<FixedDepositTermsView>(
        `${FIXED_DEPOSITS}/quotes`,
        FixedDepositTermsSchema.refine((terms) => terms.principal_minor === String(principalMinor)),
        { method: "POST", cache: "no-store", body: { principal_minor: principalMinor } },
      );
    },
    fundFixedDeposit(terms: FixedDepositTermsView, pin: string, key: string, credential?: RequestCredential) {
      const principalMinor = Number(terms.principal_minor);
      if (!Number.isSafeInteger(principalMinor) || principalMinor <= 0
        || !/^[a-f0-9]{64}$/.test(terms.terms_digest) || !/^\d{6}$/.test(pin)) {
        throw new Error("Invalid fixed-deposit details.");
      }
      validateIdempotencyKey(key);
      return clientForCredential(credential).requestValidated<FixedDepositView>(
        `${FIXED_DEPOSITS}/funding`,
        FixedDepositSchema.refine((receipt) => receipt.state === "funded"
          && receipt.principal_minor === terms.principal_minor && receipt.terms_digest === terms.terms_digest
          && receipt.policy_version === terms.policy_version && receipt.term_days === terms.term_days
          && receipt.annual_rate_basis_points === terms.annual_rate_basis_points
          && receipt.interest_minor === terms.interest_minor && receipt.maturity_amount_minor === terms.maturity_amount_minor),
        {
          method: "POST", cache: "no-store",
          body: { principal_minor: principalMinor, terms_digest: terms.terms_digest, wallet_pin: pin },
          headers: { "Idempotency-Key": key },
        },
      );
    },

    readPersonalSavings(before?: string) {
      validatePage(before, 20);
      return protectedClient.requestValidated<PersonalSavingsStatementView>(
        PERSONAL_SAVINGS,
        PersonalSavingsStatementSchema,
        { cache: "no-store", query: { limit: 20, ...(before ? { before } : {}) } },
      );
    },
    movePersonalSavings(movement: SavingsMovement, amountMinor: number, pin: string, key: string) {
      if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || !/^\d{6}$/.test(pin)) {
        throw new Error("Invalid savings amount or Wallet PIN.");
      }
      validateIdempotencyKey(key);
      const endpoint = movement === "funding" ? "funding" : "withdrawals";
      return protectedClient.requestValidated<PersonalSavingsMovementView>(
        `${PERSONAL_SAVINGS}/${endpoint}`,
        PersonalSavingsMovementSchema.refine((receipt) =>
          receipt.movement === movement && receipt.amount_minor === String(amountMinor)
          && (movement === "withdrawal" || BigInt(receipt.principal_minor) >= BigInt(amountMinor))
        ),
        {
          method: "POST", cache: "no-store",
          body: { amount_minor: amountMinor, wallet_pin: pin }, headers: { "Idempotency-Key": key },
        },
      );
    },

    readLoanApplications() {
      return protectedClient.requestValidated<LoanApplicationHistoryResponse>(
        LOAN_APPLICATIONS, LoanApplicationHistorySchema, { cache: "no-store" },
      );
    },
    readLoanCollateralPreview(applicationId: string) {
      if (!isUuid(applicationId)) throw new Error("Invalid loan application.");
      return protectedClient.requestValidated<LoanCollateralPreview>(
        `${LOAN_APPLICATIONS}/${applicationId}/collateral-preview`,
        LoanCollateralPreviewSchema.refine((preview) =>
          preview.application_id.toLowerCase() === applicationId.toLowerCase()
        ),
        { cache: "no-store" },
      );
    },

    readLoanGuaranteeOffers(before?: string) {
      validatePage(before, 20);
      return protectedClient.requestValidated<LoanGuaranteeOfferPage>(
        LOAN_GUARANTEE_OFFERS,
        LoanGuaranteeOfferPageSchema,
        { cache: "no-store", query: { limit: 20, ...(before ? { before } : {}) } },
      );
    },
    readLoanGuaranteeDecision(offerId: string, digest: string, termsDigest: string) {
      if (!isUuid(offerId) || !/^[a-f0-9]{64}$/.test(digest) || !/^[a-f0-9]{64}$/.test(termsDigest)) {
        throw new Error("Invalid guarantee offer.");
      }
      return protectedClient.requestValidated<LoanGuaranteeDecisionResponse>(
        `${LOAN_GUARANTEE_OFFERS}/${offerId}/decision`,
        LoanGuaranteeDecisionResponseSchema.refine(({ decision, terms }) =>
          terms.terms_digest === termsDigest && (!decision || (
            decision.offer_id.toLowerCase() === offerId.toLowerCase() && decision.disclosure_digest === digest
          ))
        ),
        { cache: "no-store" },
      );
    },
    submitLoanGuaranteeDecision(offerId: string, body: LoanGuaranteeDecisionRequest, key: string) {
      if (!isUuid(offerId) || !/^[a-f0-9]{64}$/.test(body.disclosure_digest)) {
        throw new Error("Invalid guarantee offer.");
      }
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<LoanGuaranteeDecisionView>(
        `${LOAN_GUARANTEE_OFFERS}/${offerId}/decision`,
        LoanGuaranteeDecisionSchema.refine((item) =>
          item.offer_id.toLowerCase() === offerId.toLowerCase()
          && item.decision === body.decision && item.disclosure_digest === body.disclosure_digest
        ),
        { method: "POST", cache: "no-store", body, headers: { "Idempotency-Key": key } },
      );
    },
    readLoanGuaranteeWithdrawal(offerId: string) {
      if (!isUuid(offerId)) throw new Error("Invalid guarantee offer.");
      return protectedClient.requestValidated<LoanGuaranteeWithdrawalResponse>(
        `${LOAN_GUARANTEE_OFFERS}/${offerId}/withdrawal`,
        LoanGuaranteeWithdrawalResponseSchema.refine(({ withdrawal }) =>
          !withdrawal || withdrawal.offer_id.toLowerCase() === offerId.toLowerCase()
        ),
        { cache: "no-store" },
      );
    },
    withdrawLoanGuaranteeConsent(offerId: string, key: string) {
      if (!isUuid(offerId)) throw new Error("Invalid guarantee offer.");
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<LoanGuaranteeWithdrawalView>(
        `${LOAN_GUARANTEE_OFFERS}/${offerId}/withdrawal`,
        LoanGuaranteeWithdrawalSchema.refine((item) =>
          item.offer_id.toLowerCase() === offerId.toLowerCase()
        ),
        { method: "POST", cache: "no-store", headers: { "Idempotency-Key": key } },
      );
    },
    readActivationFeeRecoveries(before?: string) {
      validatePage(before, 20);
      return protectedClient.requestValidated<ActivationFeeRecoveryPage>(
        `${MEMBER_ACTIVATION_FEE}/recoveries`,
        ActivationFeeRecoveryPageSchema,
        { cache: "no-store", query: { limit: 20, ...(before ? { before } : {}) } },
      );
    },
    readActivationFee() {
      return protectedClient.requestValidated<ActivationFeeStatusResponse>(
        MEMBER_ACTIVATION_FEE,
        ActivationFeeStatusSchema,
        { cache: "no-store" },
      );
    },
    payActivationFee(installment: {
      amountMinor: number;
      membershipId: string;
      status: ActivationFeeStatusResponse;
      pin: string;
      key: string;
    }) {
      const { amountMinor, membershipId, status, pin, key } = installment;
      if (!isUuid(membershipId) || !/^\d{6}$/.test(pin) || !Number.isSafeInteger(amountMinor)
        || amountMinor < 1 || amountMinor > Number(status.remaining_minor) || !status.payment_available) {
        throw new Error("Invalid activation fee payment.");
      }
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<ActivationFeePaymentResponse>(
        `${MEMBER_ACTIVATION_FEE}/payments`,
        ActivationFeePaymentSchema.refine((row) =>
          row.branch_organization_id.toLowerCase() === status.branch_organization_id.toLowerCase()
          && row.version === (status.version ?? 1) + 1
          && Number(row.funded_minor) === Number(status.funded_minor) + amountMinor
        ),
        {
          method: "POST", cache: "no-store", headers: { "Idempotency-Key": key },
          body: {
            amount_minor: String(amountMinor),
            wallet_pin: pin,
            review: { membership_id: membershipId, expected_version: status.version },
          },
        },
      );
    },

    readMemberGroupPenalties(memberId: string, before?: string) {
      if (!isUuid(memberId)) throw new Error("Invalid member identity.");
      validatePage(before, 20);
      return protectedClient.requestValidated<GroupPenaltyPage>(
        MEMBER_GROUP_PENALTIES,
        GroupPenaltyPageSchema.refine((page) => page.items.every(
          (row) => row.member_id.toLowerCase() === memberId.toLowerCase()
        )),
        { cache: "no-store", query: { limit: 20, ...(before ? { before } : {}) } },
      );
    },
    readAdminGroupPenalties(groupId: string, before?: string) {
      if (!isUuid(groupId)) throw new Error("Invalid Group.");
      validatePage(before, 20);
      return protectedClient.requestValidated<GroupPenaltyPage>(
        `/api/v1/admin/finance/groups/${groupId}/penalties`,
        GroupPenaltyPageSchema.refine((page) => page.items.every(
          (row) => row.group_id.toLowerCase() === groupId.toLowerCase()
        )),
        { cache: "no-store", query: { limit: 20, ...(before ? { before } : {}) } },
      );
    },
    payGroupPenalty(assessmentId: string, memberId: string, pin: string, key: string) {
      if (!isUuid(assessmentId) || !isUuid(memberId) || !/^\d{6}$/.test(pin)) {
        throw new Error("Invalid group penalty payment.");
      }
      validateIdempotencyKey(key);
      return protectedClient.requestValidated<GroupPenaltyView>(
        `${MEMBER_GROUP_PENALTIES}/${assessmentId}/pay`,
        GroupPenaltySchema.refine((row) => row.assessment_id.toLowerCase() === assessmentId.toLowerCase() &&
          row.member_id.toLowerCase() === memberId.toLowerCase() && row.journal_batch_id !== null
        ),
        { method: "POST", headers: { "Idempotency-Key": key }, body: { wallet_pin: pin }, cache: "no-store" },
      );
    },

    readProviderStatementCases(state?: CaseState, before?: string) {
      validatePage(before, 20);
      return protectedClient.requestValidated<ProviderStatementCasePage>(
        PROVIDER_STATEMENT_CASES,
        ProviderStatementCasePageSchema.refine((page) => !state || page.items.every((item) => item.state === state)),
        { cache: "no-store", query: { limit: 20, ...(before ? { before } : {}), ...(state ? { state } : {}) } },
      );
    },
    updateProviderStatementCase(findingId: string, body: ProviderStatementCaseCommand, key: string) {
      if (!isUuid(findingId) || !Number.isSafeInteger(body.expected_version) || body.expected_version < 0) {
        throw new Error("Invalid provider statement case.");
      }
      validateIdempotencyKey(key);
      const state = { claim: "investigating", release: "open", escalate: "escalated" }[body.action];
      return protectedClient.requestValidated<ProviderStatementCaseView>(
        `${PROVIDER_STATEMENT_CASES}/${findingId}/actions`,
        ProviderStatementCaseSchema.refine((item) =>
          item.finding.finding_id.toLowerCase() === findingId.toLowerCase()
          && item.version === body.expected_version + 1 && item.state === state
          && item.is_owned_by_you === (state !== "open")
        ),
        { method: "POST", cache: "no-store", headers: { "Idempotency-Key": key }, body },
      );
    },

    readProviderStatementBatches(before?: string) {
      validatePage(before, 20);
      return protectedClient.requestValidated<ProviderStatementBatchPage>(
        PROVIDER_STATEMENTS,
        ProviderStatementBatchPageSchema,
        { cache: "no-store", query: { limit: 20, ...(before ? { before } : {}) } },
      );
    },
    importProviderStatement(body: ProviderStatementImport, key: string) {
      validateIdempotencyKey(key);
      const parsed = ProviderStatementImportSchema.safeParse(body);
      if (!parsed.success) throw new Error("Choose a valid normalized statement.");
      return protectedClient.requestValidated<ProviderStatementBatchView>(
        PROVIDER_STATEMENTS,
        ProviderStatementBatchSchema,
        { method: "POST", body: parsed.data, headers: { "Idempotency-Key": key }, cache: "no-store" },
      );
    },
    readProviderStatementFindings(batchId: string, before?: string) {
      if (!isUuid(batchId)) throw new Error("Invalid provider statement.");
      validatePage(before, 20);
      return protectedClient.requestValidated<ProviderStatementFindingsPage>(
        `${PROVIDER_STATEMENTS}/${batchId}/findings`,
        ProviderStatementFindingsSchema.refine((page) => page.batch.batch_id.toLowerCase() === batchId.toLowerCase()),
        { cache: "no-store", query: { limit: 20, ...(before ? { before } : {}) } },
      );
    },
    readProviderPayoutCosts(batchId: string, signal: AbortSignal) {
      if (!isUuid(batchId)) throw new Error("Invalid provider statement.");
      return protectedClient.requestValidated(`${PROVIDER_STATEMENTS}/${batchId}/payout-costs`,
        ProviderPayoutCostsSchema, { signal, cache: "no-store" });
    },
    postProviderPayoutCost(batchId: string, cost: ProviderPayoutCost, key: string) {
      if (!isUuid(batchId)) throw new Error("Invalid provider statement.");
      const exact = ProviderPayoutCostSchema.parse(cost);
      validateIdempotencyKey(key);
      return protectedClient.requestValidated(
        `${PROVIDER_STATEMENTS}/${batchId}/payout-costs/${exact.statement_line_id}/post`,
        ProviderPayoutCostSchema.refine((value) =>
          value.statement_line_id === exact.statement_line_id && value.evidence_sha256 === exact.evidence_sha256 &&
          value.amount_minor === exact.amount_minor && value.state === "posted" && value.journal_batch_id !== null),
        { method: "POST", cache: "no-store", headers: { "Idempotency-Key": key },
          body: { evidence_sha256: exact.evidence_sha256 } },
      );
    },
    readAdminDebitLimitPolicies() {
      return protectedClient.requestValidated<DebitLimitPolicyHistory>(
        DEBIT_LIMIT_POLICIES,
        DebitLimitPolicyHistorySchema,
        { cache: "no-store" },
      );
    },
    createAdminDebitLimitDraft(body: DebitLimitPolicyDraft, idempotencyKey: string) {
      validateIdempotencyKey(idempotencyKey);
      if (!Number.isSafeInteger(body.expected_version) || body.expected_version < 0)
        throw new Error("Refresh the wallet debit policies before editing.");
      return protectedClient.requestValidated<DebitLimitPolicyView>(
        `${DEBIT_LIMIT_POLICIES}/drafts`,
        DebitLimitPolicyViewSchema,
        { method: "POST", headers: { "Idempotency-Key": idempotencyKey }, body, cache: "no-store" },
      );
    },
    publishAdminDebitLimitPolicy(policyId: string, expectedVersion: number, idempotencyKey: string) {
      if (!isUuid(policyId)) throw new Error("Invalid debit limit policy.");
      if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
        throw new Error("Refresh the wallet debit policies before publishing.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.requestValidated<DebitLimitPolicyView>(
        `${DEBIT_LIMIT_POLICIES}/${policyId}/publish`,
        DebitLimitPolicyViewSchema,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: { expected_version: expectedVersion },
          cache: "no-store",
        },
      );
    },
    readAdminFinancePolicyHistory() {
      return protectedClient.request<FinancePolicyHistoryResponse>(
        "/api/v1/admin/finance/policies",
        { cache: "no-store" },
      );
    },
    createAdminFeePolicyDraft(
      body: FinanceFeePolicyDraftRequest,
      idempotencyKey: string,
    ) {
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<FinancePolicyVersionResponse>(
        "/api/v1/admin/finance/policies/fee/drafts",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    createAdminApprovalPolicyDraft(
      body: FinanceApprovalPolicyDraftRequest,
      idempotencyKey: string,
    ) {
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<FinancePolicyVersionResponse>(
        "/api/v1/admin/finance/policies/approval/drafts",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    publishAdminFinancePolicy(
      policyType: "fee" | "approval",
      policyId: string,
      body: FinancePolicyPublishRequest,
      idempotencyKey: string,
    ) {
      if (!isUuid(policyId)) throw new Error("Invalid finance policy version.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<FinancePolicyVersionResponse>(
        `/api/v1/admin/finance/policies/${policyType}/${policyId}/publish`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    createClientFinanceQuote(
      body: FinanceQuoteRequest,
      idempotencyKey: string,
    ) {
      if (!isUuid(body.source_wallet_id))
        throw new Error("Invalid finance source wallet.");
      if (body.operation === "internal_transfer") {
        const hasWallet = body.destination_wallet_id != null;
        const hasMember = body.destination_member_id != null;
        const allocations = body.allocations ?? [];
        const hasAllocations = allocations.length > 0;
        if (
          Number(hasWallet) + Number(hasMember) + Number(hasAllocations) !== 1 ||
          (hasWallet && !isUuid(body.destination_wallet_id ?? "")) ||
          (hasMember && !isUuid(body.destination_member_id ?? "")) ||
          (hasAllocations &&
            (allocations.length < 2 ||
              allocations.length > 100 ||
              allocations.some((leg) =>
                (Number(leg.destination_wallet_id != null) +
                  Number(leg.destination_member_id != null) !==
                  1) ||
                (Number(leg.amount_minor != null) + Number(leg.basis_points != null) !== 1) ||
                (leg.destination_wallet_id != null && !isUuid(leg.destination_wallet_id)) ||
                (leg.destination_member_id != null && !isUuid(leg.destination_member_id))
              )))
        )
          throw new Error("Choose valid finance destinations and allocations.");
      }
      if (
        body.operation === "withdrawal" &&
        ((body.destination_wallet_id !== undefined && body.destination_wallet_id !== null) ||
          (body.destination_member_id !== undefined && body.destination_member_id !== null))
      )
        throw new Error("A withdrawal cannot have an internal destination.");
      if (!/^[1-9][0-9]{0,14}$/.test(body.amount_minor))
        throw new Error("Invalid finance amount.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.requestValidated<FinanceQuoteResponse>(
        "/api/v1/client/finance/quotes",
        FinanceQuoteResponseSchema,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    readClientFinanceQuote(quoteId: string) {
      if (!isUuid(quoteId)) throw new Error("Invalid finance quote.");
      return protectedClient.requestValidated<FinanceQuoteResponse>(
        `/api/v1/client/finance/quotes/${quoteId}`,
        FinanceQuoteResponseSchema,
        { method: "GET", cache: "no-store" },
      );
    },
    validateClientFinanceQuote(quoteId: string) {
      if (!isUuid(quoteId)) throw new Error("Invalid finance quote.");
      return protectedClient.requestValidated<FinanceQuoteValidation>(
        `/api/v1/client/finance/quotes/${quoteId}/validate`,
        FinanceQuoteValidationSchema,
        { method: "POST", cache: "no-store" },
      );
    },
    readClientFinanceTransferDestinations() {
      return protectedClient.requestValidated<FinanceTransferDestinations>(
        "/api/v1/client/finance/transfer-destinations",
        FinanceTransferDestinationsSchema,
        { method: "GET", cache: "no-store" },
      );
    },
    readClientFinanceRecipients(cursor?: string, limit = 25) {
      validatePage(cursor, Math.min(limit, 50));
      if (limit > 50) throw new Error("Invalid finance recipient page size.");
      return protectedClient.requestValidated<FinanceRecipientPage>(
        "/api/v1/client/finance/recipients",
        FinanceRecipientPageSchema,
        {
          method: "GET",
          query: { ...(cursor ? { cursor } : {}), limit },
          cache: "no-store",
        },
      );
    },
    lookupFinanceRecipients(
      audience: "client" | "admin",
      sourceWalletId: string,
      identifier: string,
    ) {
      const normalizedIdentifier = identifier.trim();
      if (!isUuid(sourceWalletId)) throw new Error("Choose a valid source wallet.");
      if (normalizedIdentifier.length < 3 || normalizedIdentifier.length > 254)
        throw new Error("Enter an email address, username, or account number.");
      return protectedClient.requestValidated<FinanceRecipientLookupResponse>(
        "/api/v1/finance/recipients/lookup",
        FinanceRecipientLookupResponseSchema,
        {
          method: "POST",
          query: { audience },
          body: { source_wallet_id: sourceWalletId, identifier: normalizedIdentifier },
          cache: "no-store",
        },
      );
    },
    readClientFinanceRequests(cursor?: string, limit = 20) {
      validatePage(cursor, Math.min(limit, 50));
      if (limit > 50) throw new Error("Invalid finance request page size.");
      return protectedClient.requestValidated<FinanceRequestPage>(
        "/api/v1/client/finance/requests",
        FinanceRequestPageSchema,
        {
          method: "GET",
          query: { ...(cursor ? { cursor } : {}), limit },
          cache: "no-store",
        },
      );
    },
    readClientFinanceReversalEligibility(withdrawalRequestId: string) {
      if (!isUuid(withdrawalRequestId)) throw new Error("Invalid withdrawal request.");
      return protectedClient.request<ReversalEligibilityView>(
        `/api/v1/client/finance/withdrawals/${withdrawalRequestId}/reversal`,
        { cache: "no-store" },
      );
    },
    createClientFinanceReversal(withdrawalRequestId: string, idempotencyKey: string) {
      if (!isUuid(withdrawalRequestId)) throw new Error("Invalid withdrawal request.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<ReversalView>(
        `/api/v1/client/finance/withdrawals/${withdrawalRequestId}/reversal`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    requestClientFinanceStatusQuery(withdrawalRequestId: string, idempotencyKey: string) {
      if (!isUuid(withdrawalRequestId)) throw new Error("Invalid finance request.");
      validateIdempotencyKey(idempotencyKey);
      return protectedClient.request<FinanceStatusQueryView>(
        `/api/v1/client/finance/withdrawals/${withdrawalRequestId}/status-query`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    createClientFinanceRequest(body: FinanceRequestCreate, idempotencyKey: string) {
      if (!isUuid(body.quote_id)) throw new Error("Invalid finance quote.");
      if (!/^[0-9]{6}$/.test(body.wallet_pin))
        throw new Error("Enter your six-digit Wallet PIN.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.requestValidated<FinanceRequestView>(
        "/api/v1/client/finance/requests",
        FinanceRequestViewSchema,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    cancelClientFinanceRequest(requestId: string, idempotencyKey: string) {
      if (!isUuid(requestId)) throw new Error("Invalid finance request.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.requestValidated<FinanceRequestView>(
        `/api/v1/client/finance/requests/${requestId}/cancel`,
        FinanceRequestViewSchema,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          cache: "no-store",
        },
      );
    },
    readAdminFinanceRequests(organizationId: string, cursor?: string, limit = 20) {
      if (!isUuid(organizationId)) throw new Error("Invalid finance organization scope.");
      validateAdminFinanceRequestPage(cursor, limit);
      return protectedClient.requestValidated<FinanceAdminRequestPage>(
        "/api/v1/admin/finance/requests",
        FinanceAdminRequestPageSchema,
        {
          method: "GET",
          query: { organization_id: organizationId, ...(cursor ? { cursor } : {}), limit },
          cache: "no-store",
        },
      );
    },
    readAdminFinanceReconciliation(organizationId: string) {
      if (!isUuid(organizationId))
        throw new Error("Invalid finance organization scope.");
      return protectedClient.request<FinanceReconciliationPage>(
        "/api/v1/admin/finance/reconciliation",
        { query: { organization_id: organizationId }, cache: "no-store" },
      );
    },
    requestAdminFinanceStatusQuery(
      requestId: string,
      organizationId: string,
      idempotencyKey: string,
    ) {
      if (!isUuid(requestId)) throw new Error("Invalid finance request.");
      if (!isUuid(organizationId))
        throw new Error("Invalid finance organization scope.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      const body: FinanceStatusQueryRequest = {
        organization_id: organizationId,
      };
      return protectedClient.request<FinanceStatusQueryView>(
        `/api/v1/admin/finance/reconciliation/${requestId}/status-query`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    decideAdminFinanceRequest(
      requestId: string,
      body: FinanceDecisionRequest,
      idempotencyKey: string,
    ) {
      if (!isUuid(requestId)) throw new Error("Invalid finance request.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.requestValidated<FinanceDecisionView>(
        `/api/v1/admin/finance/requests/${requestId}/decision`,
        FinanceDecisionViewSchema,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    readClientFinance(
      cursor?: string,
      limit = 50,
      search?: string,
      direction?: "debit" | "credit",
    ) {
      validatePage(cursor, limit);
      const query: Record<string, string | number> = {
        ...(cursor ? { cursor } : {}),
        ...(search?.trim() ? { search: search.trim() } : {}),
        ...(direction ? { direction } : {}),
        limit,
      };
      return protectedClient.requestValidated<FinanceOverviewResponse>(
        "/api/v1/client/finance",
        FinanceOverviewResponseSchema,
        { method: "GET", query, cache: "no-store" },
      );
    },
    createClientFinanceDeposit(body: DepositCreate, idempotencyKey: string, signal?: AbortSignal) {
      if (!/^[1-9][0-9]{0,8}$/.test(body.amount_minor))
        throw new Error("Invalid finance amount.");
      if (!/^\+254[17][0-9]{8}$/.test(body.payer_phone))
        throw new Error("Enter a valid Kenyan M-Pesa number in +254 format.");
      if (idempotencyKey.length < 16 || idempotencyKey.length > 128)
        throw new Error("Invalid finance request key.");
      return protectedClient.request<DepositView>("/api/v1/client/finance/deposits", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body,
        cache: "no-store",
        signal,
      }, FinanceDepositSchema);
    },
    readClientFinanceDeposit(depositId: string, signal?: AbortSignal) {
      if (!isUuid(depositId)) throw new Error("Invalid finance deposit.");
      return protectedClient.request<DepositView>(
        `/api/v1/client/finance/deposits/${depositId}`,
        { cache: "no-store", signal },
        FinanceDepositSchema,
      );
    },
    readAdminFinance(
      organizationId?: string,
      cursor?: string,
      limit = 50,
      search?: string,
      direction?: "debit" | "credit",
    ) {
      validatePage(cursor, limit);
      if (organizationId !== undefined && !isUuid(organizationId))
        throw new Error("Invalid finance organization scope.");
      const query: Record<string, string | number> = {
        ...(organizationId ? { organization_id: organizationId } : {}),
        ...(cursor ? { cursor } : {}),
        ...(search?.trim() ? { search: search.trim() } : {}),
        ...(direction ? { direction } : {}),
        limit,
      };
      return protectedClient.requestValidated<FinanceOverviewResponse>(
        "/api/v1/admin/finance",
        FinanceOverviewResponseSchema,
        { method: "GET", query, cache: "no-store" },
      );
    },
  };
}
