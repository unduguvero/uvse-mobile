import type {
  AdditionalAdminAssignmentResponse,
  DepositView,
  FixedDepositPage,
  FixedDepositRolloverView,
  FixedDepositTermsView,
  FixedDepositView,
  ShareCapitalPositionView,
  ShareCapitalPurchaseView,
  GoalWithdrawalAvailability,
  GoalWithdrawalView,
  PersonalSavingsMovementView,
  PersonalSavingsReceiptView,
  PersonalSavingsStatementView,
  LoanApplicationHistoryResponse,
  LoanApplicationView,
  LoanCollateralPreview,
  LoanGuaranteeWithdrawalResponse,
  LoanGuaranteeWithdrawalView,
  LoanGuaranteeDecisionResponse,
  LoanGuaranteeDecisionView,
  LoanGuaranteeOfferPage,
  LoanGuaranteeOfferView,
  ActivationFeeRecoveryPage,
  ActivationFeeRecoveryView,
  ProviderStatementCasePage,
  ProviderPayoutCostView,
  ProviderStatementCaseView,
  ProviderStatementFindingView,
  EligibilityPolicyHistoryResponse,
  EligibilityPolicyView,
  ActivationFeeStatusResponse,
  ActivationFeePaymentResponse,
  CboSubscriptionObligationsResponse,
  GroupPenaltyPage,
  GroupPenaltyView,
  SubscriptionApprovalPage,
  SubscriptionPaymentPage,
  SubscriptionPaymentView,
  CboSubscriptionObligationView,
  CboSubscriptionPolicyHistoryResponse,
  CboSubscriptionPolicyView,
  ProviderStatementBatchPage,
  ProviderStatementBatchView,
  ProviderStatementFindingsPage,
  ProviderStatementImport,
  DebitCeilings,
  DebitLimitPolicyHistory,
  DebitLimitPolicyView,
  AccountSummary,
  AuthenticatedSessionResponse,
  AdminInvitationView,
  BusinessSessionResponse,
  BusinessSessionView,
  ChallengeResponse,
  CompletionRecoveryView,
  ContextChoice,
  ContinuationResponse,
  CurrentLegalResponse,
  DeliveryView,
  EnrollmentView,
  FactorRecoveryEmailResponse,
  FactorRecoveryEnrollmentResponse,
  FactorRecoveryEnrollmentVerifyResponse,
  FactorRecoveryStartResponse,
  FactorRecoverySubmissionResponse,
  FinanceDecisionView,
  FinanceMetricsView,
  FinanceOverviewResponse,
  FinanceQuoteAllocationView,
  FinanceQuoteResponse,
  FinanceQuoteValidation,
  FinanceRecipient,
  FinanceRecipientLookupItem,
  FinanceRecipientLookupResponse,
  FinanceRecipientPage,
  FinanceRequestAllocationView,
  FinanceRequestPage,
  FinanceRequestView,
  FinanceStatementItem,
  FinanceTransferDestination,
  FinanceTransferDestinations,
  FinanceWalletView,
  LegalAcceptanceSummary,
  LegalDocumentView,
  InvitationView,
  InvitationListResponse,
  LoginChallengeResponse,
  LoginPreviewResponse,
  LoginProofResponse,
  OnboardingStateResponse,
  OnboardingSummary,
  OnboardingStatus,
  OrganizationView,
  OwnSessionPageResponse,
  PasswordResetStartResponse,
  PersonalSummary,
  PinView,
  ProfileAvatarDeleteView,
  ProfileAvatarView,
  ProfileView,
  ProofView,
  RecoveryView,
  SecuritySummary,
  WorkspaceChoicesResponse,
  WorkspaceView,
  KycDocumentSetType,
  KycDocumentType,
  KycDocumentView,
  KycPendingCase,
  KycPendingResponse,
  KycReviewView,
  KycView,
  KraPinStatus,
  uvse_api__domains__compliance__kyc__contracts__KycStatus,
} from "@undugu/contracts";
import { z } from "zod";

const uuidSchema = z.string().uuid();
const dateTimeSchema = z.iso.datetime({ offset: true });
const audienceSchema = z.enum(["client", "admin"]);

const kycStatusValues = [
  "not_submitted",
  "skipped",
  "submitted",
  "pending_verification",
  "verified",
  "needs_changes",
  "rejected",
] as const satisfies readonly uvse_api__domains__compliance__kyc__contracts__KycStatus[];
const kycStatusSchema = z.enum(kycStatusValues);

const kycDocumentTypeValues = [
  "national_id_front",
  "national_id_back",
  "national_id_combined",
  "passport",
  "kra_pin_certificate",
] as const satisfies readonly KycDocumentType[];

const kycDocumentSetTypeValues = [
  "national_id",
  "passport",
] as const satisfies readonly KycDocumentSetType[];

const kraPinStatusValues = [
  "not_provided",
  "pending_verification",
  "verified",
  "needs_changes",
] as const satisfies readonly KraPinStatus[];

const KycDocumentViewSchema = z.strictObject({
  id: z.string().uuid(),
  document_type: z.enum(kycDocumentTypeValues),
  media_type: z.string().min(1),
  byte_length: z.number().int().positive(),
  created_at: z.iso.datetime({ offset: true }),
  page_count: z.number().int().positive().nullable().optional(),
}) satisfies z.ZodType<KycDocumentView>;

const kycViewShape = {
  status: z.enum(kycStatusValues),
  revision: z.number().int().nonnegative(),
  documents: z.array(KycDocumentViewSchema),
  organization_id: z.string().uuid().nullable(),
  document_set_type: z.enum(kycDocumentSetTypeValues).nullable().optional(),
  can_submit: z.boolean().optional(),
  combined_sides_confirmed: z.boolean().optional(),
  has_national_id_number: z.boolean().optional(),
  has_passport_number: z.boolean().optional(),
  kra_pin_status: z.enum(kraPinStatusValues).optional(),
  has_kra_pin_certificate: z.boolean().optional(),
};

export const KycViewSchema = z.strictObject(kycViewShape) satisfies z.ZodType<KycView>;

export const KycReviewViewSchema = z.strictObject({
  ...kycViewShape,
  national_id_number: z.string().nullable().optional(),
  passport_number: z.string().nullable().optional(),
  kra_pin: z.string().nullable().optional(),
}) satisfies z.ZodType<KycReviewView>;

const KycPendingCaseSchema = z.strictObject({
  subject_id: z.string().uuid(),
  organization_id: z.string().uuid(),
  status: z.enum(kycStatusValues),
  revision: z.number().int().nonnegative(),
  document_count: z.number().int().positive(),
  updated_at: z.iso.datetime({ offset: true }),
}) satisfies z.ZodType<KycPendingCase>;

export const KycPendingResponseSchema = z.strictObject({
  cases: z.array(KycPendingCaseSchema),
}) satisfies z.ZodType<KycPendingResponse>;

const selectedContextSchema = z.strictObject({
  kind: z.enum(["membership", "admin_assignment", "platform_grant"]),
  id: uuidSchema,
});

const legalDocumentSchema = z.strictObject({
  id: uuidSchema,
  document_type: z.enum(["privacy_policy", "terms_of_service"]),
  version: z.string().min(1),
  content_hash: z.string().regex(/^[0-9a-f]{64}$/i),
  title: z.string(),
  content: z.string(),
  effective_at: dateTimeSchema,
  published_at: dateTimeSchema,
}) satisfies z.ZodType<LegalDocumentView>;

const contextChoiceSchema = z.strictObject({
  reference: selectedContextSchema,
  role: z.string().min(1),
  organization_id: uuidSchema.nullable(),
  organization_name: z.string().nullable(),
  organization_kind: z.enum(["foundation", "branch", "cbo", "group"]).nullable(),
  capabilities: z.array(z.string()),
}) satisfies z.ZodType<ContextChoice>;

export const ChallengeResponseSchema = z.strictObject({
  challenge_id: uuidSchema,
  expires_at: dateTimeSchema,
  retry_after_seconds: z.number().int().nonnegative(),
  attempts_remaining: z.number().int().nonnegative(),
}) satisfies z.ZodType<ChallengeResponse>;

export const ProfileAvatarSchema = z.strictObject({
  id: uuidSchema,
  version: z.number().int().positive(),
  media_type: z.enum(["image/jpeg", "image/png"]),
  byte_length: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  updated_at: dateTimeSchema,
}) satisfies z.ZodType<ProfileAvatarView>;

export const ProfileAvatarStateSchema = z.strictObject({
  version: z.number().int().nonnegative(),
}) satisfies z.ZodType<ProfileAvatarDeleteView>;

export const ProfileAvatarDeleteSchema = z.strictObject({
  version: z.number().int().positive(),
}) satisfies z.ZodType<ProfileAvatarDeleteView>;

export const ProfileViewSchema = z.strictObject({
  first_name: z.string(),
  middle_name: z.string().nullable(),
  last_name: z.string(),
  phone: z.string(),
  revision: z.number().int().nonnegative(),
  email: z.string().email(),
  email_verified: z.boolean(),
  username: z.string().nullable().optional(),
  avatar: ProfileAvatarSchema.nullable().optional(),
}) satisfies z.ZodType<ProfileView>;

export const LoginChallengeResponseSchema = z.strictObject({
  challenge_id: uuidSchema,
  challenge_token: z.string().min(1),
  purpose: z.literal("login_totp").optional(),
  required_factor: z.literal("totp").optional(),
  expires_at: dateTimeSchema,
}) satisfies z.ZodType<LoginChallengeResponse>;

export const LoginPreviewResponseSchema = z.strictObject({
  user_id: uuidSchema,
  audience: audienceSchema,
  expires_at: dateTimeSchema,
  missing_gates: z.array(z.string()),
  ready: z.boolean(),
  allowed_actions: z.array(z.string()),
  legal_documents: z.array(legalDocumentSchema),
  contexts: z.array(contextChoiceSchema),
  next_cursor: uuidSchema.nullable(),
  preferred_context: selectedContextSchema.nullable(),
  selected_context: selectedContextSchema.nullable(),
}) satisfies z.ZodType<LoginPreviewResponse>;

export const LoginProofResponseSchema = z.strictObject({
  challenge_id: uuidSchema,
  proof_token: z.string().min(1),
  purpose: z.literal("login_selection").optional(),
  expires_at: dateTimeSchema,
  preview: LoginPreviewResponseSchema,
}) satisfies z.ZodType<LoginProofResponse>;

export const AuthenticatedSessionResponseSchema = z.strictObject({
  session_id: uuidSchema,
  user_id: uuidSchema,
  audience: audienceSchema,
  purpose: z.literal("business").optional(),
  expires_at: dateTimeSchema,
  role: z.string().min(1),
  organization_id: uuidSchema.nullable(),
  organization_name: z.string().nullable(),
  membership_id: uuidSchema.nullable(),
  assignment_id: uuidSchema.nullable(),
  platform_grant_id: uuidSchema.nullable(),
  capabilities: z.array(z.string()),
  access_token: z.string().min(1),
  token_type: z.literal("Bearer").optional(),
  refresh_token: z.string().min(1),
  refresh_expires_at: dateTimeSchema,
  refresh_absolute_expires_at: dateTimeSchema,
  family_id: uuidSchema,
}) satisfies z.ZodType<AuthenticatedSessionResponse>;

export const BusinessSessionResponseSchema = z.strictObject({
  ...AuthenticatedSessionResponseSchema.shape,
  receipt_id: uuidSchema,
}) satisfies z.ZodType<BusinessSessionResponse>;

export const ContinuationResponseSchema = z.strictObject({
  access_token: z.string().min(1),
  token_type: z.literal("Bearer").optional(),
  session_id: uuidSchema,
  user_id: uuidSchema,
  audience: audienceSchema,
  purpose: z.literal("onboarding").optional(),
  expires_at: dateTimeSchema,
  next_action: z.enum([
    "accept_legal",
    "verify_email",
    "complete_profile",
    "verify_totp",
    "acknowledge_recovery_codes",
    "set_wallet_pin",
    "review_summary",
  ]),
}) satisfies z.ZodType<ContinuationResponse>;

export const CurrentLegalResponseSchema = z.strictObject({
  documents: z.array(legalDocumentSchema),
}) satisfies z.ZodType<CurrentLegalResponse>;

export const InvitationViewSchema = z.strictObject({
  id: uuidSchema,
  audience: audienceSchema,
  target_role: z.string().min(1),
  masked_email: z.string().min(1),
  assigned_email: z.string().email().nullable().optional(),
  scope_name: z.string().min(1),
  expires_at: dateTimeSchema,
  revision: z.number().int().positive(),
}) satisfies z.ZodType<InvitationView>;

export const AdditionalAdminAssignmentResponseSchema = z.strictObject({
  id: uuidSchema,
  assignment_id: uuidSchema,
  organization_id: uuidSchema,
  role: z.enum(["foundation_admin", "branch_admin", "cbo_admin", "group_leader"]),
  revision: z.number().int().min(2),
  state: z.literal("accepted"),
}) satisfies z.ZodType<AdditionalAdminAssignmentResponse>;

export const OnboardingStateResponseSchema = z.strictObject({
  user_id: uuidSchema,
  audience: audienceSchema,
  purpose: z.literal("onboarding").optional(),
  email_verified: z.boolean(),
  legal_current: z.boolean(),
  next_action: z.enum([
    "accept_legal",
    "verify_email",
    "complete_profile",
    "verify_totp",
    "acknowledge_recovery_codes",
    "set_wallet_pin",
    "review_summary",
  ]),
  mfa_recent: z.boolean().optional(),
  mfa_proof_expires_at: dateTimeSchema.nullable().optional(),
  kyc_status: z.string().optional(),
  kyc_revision: z.number().int().nonnegative().optional(),
  verification: ChallengeResponseSchema.nullable(),
  state_version: z.number().int().nonnegative(),
  gates: z.strictObject({
    email_verified: z.boolean().optional(),
    privacy_policy_current: z.boolean().optional(),
    terms_of_service_current: z.boolean().optional(),
    profile_complete: z.boolean().optional(),
    totp_verified: z.boolean().optional(),
    recovery_codes_acknowledged: z.boolean().optional(),
    wallet_pin_configured: z.boolean().optional(),
  }),
  allowed_actions: z.array(z.string()),
  profile: ProfileViewSchema.nullable().optional(),
  capabilities: z.strictObject({
    profile: z.boolean().optional(),
    kyc: z.boolean().optional(),
    totp: z.boolean().optional(),
    wallet_pin: z.boolean().optional(),
    complete: z.boolean().optional(),
  }).optional(),
}) satisfies z.ZodType<OnboardingStateResponse>;

const legalAcceptanceSummarySchema = z.strictObject({
  document_type: z.enum(["privacy_policy", "terms_of_service"]),
  document_id: uuidSchema,
  title: z.string(),
  version: z.string(),
  accepted_at: dateTimeSchema,
}) satisfies z.ZodType<LegalAcceptanceSummary>;

const accountSummarySchema = z.strictObject({
  source_type: z.enum(["invitation", "bootstrap"]).optional(),
  audience: audienceSchema,
  invited_role: z.string(),
  organization_name: z.string().nullable().optional(),
  scope_id: uuidSchema.nullable().optional(),
  assignment_id: uuidSchema.nullable().optional(),
  membership_id: uuidSchema.nullable().optional(),
  platform_grant_id: uuidSchema.nullable().optional(),
  invitation_id: uuidSchema.nullable().optional(),
}) satisfies z.ZodType<AccountSummary>;

const personalSummarySchema = z.strictObject({
  full_name: z.string(),
  username: z.string(),
  email: z.string().email(),
  phone: z.string(),
}) satisfies z.ZodType<PersonalSummary>;

const securitySummarySchema = z.strictObject({
  email_verified: z.boolean(),
  totp_verified: z.boolean(),
  recovery_codes_acknowledged: z.boolean(),
  wallet_pin_configured: z.boolean(),
}) satisfies z.ZodType<SecuritySummary>;

const onboardingStatusSchema = z.strictObject({
  state_version: z.number().int().nonnegative(),
  gates: z.strictObject({
    email_verified: z.boolean().optional(),
    privacy_policy_current: z.boolean().optional(),
    terms_of_service_current: z.boolean().optional(),
    profile_complete: z.boolean().optional(),
    totp_verified: z.boolean().optional(),
    recovery_codes_acknowledged: z.boolean().optional(),
    wallet_pin_configured: z.boolean().optional(),
  }),
  kyc_status: kycStatusSchema,
  missing_gates: z.array(z.enum([
    "email_verified",
    "privacy_policy_current",
    "terms_of_service_current",
    "profile_complete",
    "totp_verified",
    "recovery_codes_acknowledged",
    "wallet_pin_configured",
  ])),
  ready_for_confirmation: z.boolean(),
  complete: z.boolean(),
  allowed_actions: z.array(z.enum([
    "verify_email",
    "accept_privacy_policy",
    "accept_terms_of_service",
    "complete_profile",
    "verify_totp",
    "acknowledge_recovery_codes",
    "set_wallet_pin",
    "edit_profile",
    "review_summary",
    "confirm_summary",
    "manage_kyc",
    "continue_home",
  ])),
  next_action: z.enum([
    "verify_email",
    "accept_privacy_policy",
    "accept_terms_of_service",
    "complete_profile",
    "verify_totp",
    "acknowledge_recovery_codes",
    "set_wallet_pin",
    "edit_profile",
    "review_summary",
    "confirm_summary",
    "manage_kyc",
    "continue_home",
  ]),
}) satisfies z.ZodType<OnboardingStatus>;

export const OnboardingSummarySchema = z.strictObject({
  state_version: z.number().int().nonnegative(),
  personal: personalSummarySchema,
  account: accountSummarySchema,
  kyc_status: kycStatusSchema,
  kyc_document_types: z.array(z.string()),
  security: securitySummarySchema,
  legal_acceptances: z.array(legalAcceptanceSummarySchema),
  status: onboardingStatusSchema,
}) satisfies z.ZodType<OnboardingSummary>;

export const EnrollmentViewSchema = z.strictObject({
  enrollment_id: uuidSchema,
  expires_at: dateTimeSchema,
  secret: z.string().min(1),
  otpauth_uri: z.string().min(1),
}) satisfies z.ZodType<EnrollmentView>;

export const RecoveryViewSchema = z.strictObject({
  bundle_id: uuidSchema,
  codes: z.array(z.string().min(1)),
}) satisfies z.ZodType<RecoveryView>;

export const ProofViewSchema = z.strictObject({
  verified: z.boolean(),
}) satisfies z.ZodType<ProofView>;

export const PinViewSchema = z.strictObject({
  configured: z.boolean(),
  revision: z.number().int().nonnegative(),
  attempts_remaining: z.number().int().nonnegative(),
  retry_after_seconds: z.number().int().nonnegative(),
}) satisfies z.ZodType<PinView>;

export const CompletionRecoveryViewSchema = z.strictObject({
  challenge_id: uuidSchema,
  session_id: uuidSchema,
  audience: audienceSchema,
  purpose: z.literal("activation_recovery").optional(),
  expires_at: dateTimeSchema,
  access_token: z.string().min(1),
  token_type: z.literal("Bearer").optional(),
}) satisfies z.ZodType<CompletionRecoveryView>;

export const BusinessSessionViewSchema = z.strictObject({
  session_id: uuidSchema,
  user_id: uuidSchema,
  audience: audienceSchema,
  purpose: z.literal("business").optional(),
  expires_at: dateTimeSchema,
  role: z.string(),
  organization_id: uuidSchema.nullable(),
  organization_name: z.string().nullable(),
  membership_id: uuidSchema.nullable(),
  assignment_id: uuidSchema.nullable(),
  platform_grant_id: uuidSchema.nullable(),
  capabilities: z.array(z.string()),
}) satisfies z.ZodType<BusinessSessionView>;

export const OrganizationViewSchema = z.strictObject({
  id: uuidSchema,
  kind: z.enum(["foundation", "branch", "cbo", "group"]),
  name: z.string(),
  parent_id: uuidSchema.nullable(),
  state: z.string(),
  version: z.number().int().nonnegative(),
  contact_name: z.string().nullable(),
  contact_email: z.string().email().nullable(),
  contact_phone: z.string().nullable(),
  contact_public: z.boolean(),
}) satisfies z.ZodType<OrganizationView>;

const deliveryViewSchema = z.strictObject({
  id: uuidSchema,
  state: z.string().min(1),
  attempts: z.number().int().nonnegative(),
  valid_until: dateTimeSchema,
  completed_at: dateTimeSchema.nullable(),
  last_error_code: z.string().nullable(),
}) satisfies z.ZodType<DeliveryView>;

export const AdminInvitationViewSchema = z.strictObject({
  id: uuidSchema,
  audience: audienceSchema,
  target_role: z.string().min(1),
  recipient_email: z.string().email(),
  organization_id: uuidSchema,
  revision: z.number().int().positive(),
  state: z.string().min(1),
  expires_at: dateTimeSchema,
  delivery: deliveryViewSchema.nullable().optional(),
}) satisfies z.ZodType<AdminInvitationView>;

export const InvitationListResponseSchema = z.strictObject({
  invitations: z.array(AdminInvitationViewSchema),
}) satisfies z.ZodType<InvitationListResponse>;

export const WorkspaceViewSchema = z.strictObject({
  session: BusinessSessionViewSchema,
  profile: ProfileViewSchema.nullable(),
  kyc: KycViewSchema,
  organizations: z.array(OrganizationViewSchema),
}) satisfies z.ZodType<WorkspaceView>;

export const OwnSessionPageResponseSchema = z.strictObject({
  items: z.array(z.strictObject({
    session_id: uuidSchema,
    audience: audienceSchema,
    purpose: z.literal("business"),
    current: z.boolean(),
    created_at: dateTimeSchema,
    expires_at: dateTimeSchema,
    family_id: uuidSchema.nullable(),
    last_refreshed_at: dateTimeSchema.nullable(),
    refresh_expires_at: dateTimeSchema.nullable(),
    refresh_absolute_expires_at: dateTimeSchema.nullable(),
    device_id: z.string().nullable(),
    device_label: z.string().nullable(),
    device_platform: z.enum(["android", "ios", "web"]).nullable(),
    revoked_at: dateTimeSchema.nullable(),
    status: z.enum(["active", "expired", "revoked"]),
  })),
  next_cursor: uuidSchema.nullable(),
}) satisfies z.ZodType<OwnSessionPageResponse>;

export const WorkspaceChoicesResponseSchema = z.strictObject({
  items: z.array(contextChoiceSchema),
}) satisfies z.ZodType<WorkspaceChoicesResponse>;

export const PasswordResetStartResponseSchema = z.strictObject({
  challenge_id: uuidSchema,
  expires_at: dateTimeSchema,
}) satisfies z.ZodType<PasswordResetStartResponse>;

export const FactorRecoveryStartResponseSchema = z.strictObject({
  request_token: z.string().min(1),
  expires_at: dateTimeSchema,
}) satisfies z.ZodType<FactorRecoveryStartResponse>;

export const FactorRecoveryEmailResponseSchema = z.strictObject({
  upload_token: z.string().min(1),
  expires_at: dateTimeSchema,
}) satisfies z.ZodType<FactorRecoveryEmailResponse>;

export const FactorRecoveryEnrollmentResponseSchema = z.strictObject({
  enrollment_token: z.string().min(1),
  enrollment_id: uuidSchema,
  expires_at: dateTimeSchema,
  secret: z.string().min(1),
  otpauth_uri: z.string().min(1),
}) satisfies z.ZodType<FactorRecoveryEnrollmentResponse>;

export const FactorRecoveryEnrollmentVerifyResponseSchema = z.strictObject({
  bundle_id: uuidSchema,
  recovery_codes: z.array(z.string().min(1)),
}) satisfies z.ZodType<FactorRecoveryEnrollmentVerifyResponse>;

export const FactorRecoverySubmissionResponseSchema = z.strictObject({
  case_id: uuidSchema,
  state: z.string(),
  version: z.number().int().positive(),
  submitted_at: dateTimeSchema,
}) satisfies z.ZodType<FactorRecoverySubmissionResponse>;

const positiveMinorAmountSchema = z.string().regex(/^[1-9][0-9]{0,18}$/);

export const FinanceDepositSchema = z.strictObject({
  deposit_id: uuidSchema,
  wallet_id: uuidSchema,
  amount_minor: positiveMinorAmountSchema,
  currency: z.literal("KES").optional(),
  state: z.enum(["ready", "dispatching", "processing", "needs_reconciliation", "settled", "failed"]),
  provider_receipt_id: z.string().nullable(),
  created_at: dateTimeSchema,
  settled_at: dateTimeSchema.nullable(),
}) satisfies z.ZodType<DepositView>;
const debitCeilingsSchema = z.strictObject({
  transaction_minor: positiveMinorAmountSchema,
  daily_minor: positiveMinorAmountSchema,
  monthly_minor: positiveMinorAmountSchema,
}).refine(({ transaction_minor, daily_minor, monthly_minor }) => {
  const transaction = transaction_minor.padStart(19, "0");
  const daily = daily_minor.padStart(19, "0");
  const monthly = monthly_minor.padStart(19, "0");
  return transaction <= daily && daily <= monthly && monthly <= "9223372036854775807";
}) satisfies z.ZodType<DebitCeilings>;

export const DebitLimitPolicyViewSchema = z.strictObject({
  policy_id: uuidSchema,
  version: z.number().int().positive(),
  state: z.enum(["draft", "published"]),
  time_zone: z.string().min(1).max(64),
  member: debitCeilingsSchema,
  organization: debitCeilingsSchema,
  published_at: dateTimeSchema.nullable(),
}).refine((policy) => (policy.state === "published") === (policy.published_at !== null)) satisfies z.ZodType<DebitLimitPolicyView>;

export const DebitLimitPolicyHistorySchema = z.strictObject({
  active_policy: DebitLimitPolicyViewSchema.nullable(),
  items: z.array(DebitLimitPolicyViewSchema),
}).refine((history) => history.active_policy === null || history.active_policy.state === "published") satisfies z.ZodType<DebitLimitPolicyHistory>;

const cboSubscriptionObligationSchema = z.strictObject({
  obligation_id: uuidSchema,
  period_number: z.number().int().positive(),
  policy_id: uuidSchema,
  policy_version: z.number().int().positive(),
  currency: z.literal("KES"),
  amount_minor: positiveMinorAmountSchema,
  period_months: z.number().int().positive(),
  period_start_at: dateTimeSchema,
  due_at: dateTimeSchema,
  created_at: dateTimeSchema,
}) satisfies z.ZodType<CboSubscriptionObligationView>;

export const CboSubscriptionObligationsSchema = z.strictObject({
  cbo_organization_id: uuidSchema,
  anchor_at: dateTimeSchema.nullable(),
  next_period_start_at: dateTimeSchema.nullable(),
  next_due_at: dateTimeSchema.nullable(),
  items: z.array(cboSubscriptionObligationSchema),
  next_before_period_number: z.number().int().positive().nullable(),
}).refine((page) => (
  page.items.every((row, position) => position === 0 ||
    row.period_number < page.items[position - 1]!.period_number
  ) && (page.next_before_period_number === null ||
    page.next_before_period_number === page.items.at(-1)?.period_number
  )
)) satisfies z.ZodType<CboSubscriptionObligationsResponse>;

export const SubscriptionPaymentSchema = z.strictObject({
  payment_id: uuidSchema,
  cbo_organization_id: uuidSchema,
  obligation_id: uuidSchema,
  amount_minor: positiveMinorAmountSchema,
  state: z.enum(["pending", "held", "settled", "rejected", "cancelled", "expired"]),
  is_own_request: z.boolean(),
  created_at: dateTimeSchema,
  expires_at: dateTimeSchema,
  settled_at: dateTimeSchema.nullable(),
}).refine((row) => (row.state === "settled") === (row.settled_at !== null)) satisfies z.ZodType<SubscriptionPaymentView>;

const unsignedAmount = z.string().regex(/^(0|[1-9][0-9]{0,18})$/);

export const SubscriptionPaymentPageSchema = z.strictObject({
  amount_due_minor: positiveMinorAmountSchema,
  held_minor: unsignedAmount,
  pending_minor: unsignedAmount,
  receipt: z.strictObject({
    journal_batch_id: uuidSchema,
    amount_minor: positiveMinorAmountSchema,
    posted_at: dateTimeSchema,
  }).nullable(),
  items: z.array(SubscriptionPaymentSchema),
  next_before: uuidSchema.nullable(),
}) satisfies z.ZodType<SubscriptionPaymentPage>;

export const SubscriptionApprovalPageSchema = z.strictObject({
  items: z.array(z.strictObject({
    payment: SubscriptionPaymentSchema.refine((row) => row.state === "pending" && !row.is_own_request),
    cbo_name: z.string().min(1),
    period_number: z.number().int().positive(),
    due_at: dateTimeSchema,
  })),
  next_after: uuidSchema.nullable(),
}) satisfies z.ZodType<SubscriptionApprovalPage>;

export const BranchEligibilityPolicySchema = z.strictObject({
  policy_id: uuidSchema,
  branch_organization_id: uuidSchema,
  version: z.number().int().positive(),
  state: z.enum(["draft", "published"]),
  kyc_required: z.boolean(),
  activation_fee_required: z.boolean(),
  grace_period_seconds: z.number().int().nonnegative(),
  notice_effective_at: dateTimeSchema.nullable(),
  created_at: dateTimeSchema,
  published_at: dateTimeSchema.nullable(),
  effective_at: dateTimeSchema.nullable(),
}).refine((row) => (
  (row.kyc_required || row.activation_fee_required) === (row.notice_effective_at !== null)
  && (row.state === "published" ? row.effective_at !== null && row.published_at !== null
    : row.effective_at === null && row.published_at === null)
)) satisfies z.ZodType<EligibilityPolicyView>;

export const BranchEligibilityHistorySchema = z.strictObject({
  items: z.array(BranchEligibilityPolicySchema).max(50),
}).refine(({ items }) => items.every((row, index) =>
  index === 0 || row.version < items[index - 1]!.version
)) satisfies z.ZodType<EligibilityPolicyHistoryResponse>;

export const LoanGuaranteeWithdrawalSchema = z.strictObject({
  offer_id: uuidSchema,
  withdrawn_at: dateTimeSchema,
}) satisfies z.ZodType<LoanGuaranteeWithdrawalView>;

export const LoanGuaranteeWithdrawalResponseSchema = z.strictObject({
  can_withdraw: z.boolean(),
  withdrawal: LoanGuaranteeWithdrawalSchema.nullable(),
}).refine((row) => !row.can_withdraw || row.withdrawal === null) satisfies z.ZodType<LoanGuaranteeWithdrawalResponse>;

export const LoanGuaranteeDecisionSchema = z.strictObject({
  offer_id: uuidSchema,
  decision: z.enum(["accepted", "declined"]),
  disclosure_digest: z.string().regex(/^[a-f0-9]{64}$/),
  decided_at: dateTimeSchema,
}) satisfies z.ZodType<LoanGuaranteeDecisionView>;

export const LoanGuaranteeDecisionResponseSchema = z.strictObject({
  decision: LoanGuaranteeDecisionSchema.nullable(),
  terms: z.strictObject({
    terms_digest: z.string().regex(/^[a-f0-9]{64}$/),
    loan_principal_minor: positiveMinorAmountSchema,
    interest_enabled: z.boolean(),
    interest_rate_basis_points: z.number().int().nonnegative().nullable(),
    tenor_days: z.number().int().positive(),
    repayment_frequency: z.string().min(1).max(240),
  }).refine((terms) => !terms.interest_enabled || terms.interest_rate_basis_points !== null),
}) satisfies z.ZodType<LoanGuaranteeDecisionResponse>;

const loanApplication = z.strictObject({
  application_id: uuidSchema,
  cbo_organization_id: uuidSchema,
  product_code: z.string().min(1).max(80),
  product_policy_version: z.number().int().positive(),
  requested_principal_minor: positiveMinorAmountSchema,
  state: z.enum(["draft", "security_pending", "review_pending", "approved", "rejected", "cancelled", "expired"]),
  terms_digest: z.string().regex(/^[a-f0-9]{64}$/),
  created_at: dateTimeSchema,
}) satisfies z.ZodType<LoanApplicationView>;

export const LoanApplicationHistorySchema = z.strictObject({
  items: z.array(loanApplication).max(100),
}) satisfies z.ZodType<LoanApplicationHistoryResponse>;

const collateralMinorAmount = z.string().regex(/^(0|[1-9][0-9]{0,18})$/);

const goalWithdrawalPositionFields = {
  cycle_id: uuidSchema,
  balance_minor: collateralMinorAmount,
  calendar_year: z.number().int().min(1900).max(9999),
};

export const GoalWithdrawalAvailabilitySchema = z.strictObject({
  ...goalWithdrawalPositionFields,
  remaining_ordinary_withdrawals: z.number().int().nonnegative(),
}) satisfies z.ZodType<GoalWithdrawalAvailability>;

export const GoalWithdrawalSchema = z.strictObject({
  ...goalWithdrawalPositionFields,
  withdrawal_id: uuidSchema,
  amount_minor: positiveMinorAmountSchema,
  state: z.literal("posted"),
}) satisfies z.ZodType<GoalWithdrawalView>;

const shareCapitalPositionFields = {
  branch_organization_id: uuidSchema,
  unit_price_minor: positiveMinorAmountSchema,
  total_capital_minor: collateralMinorAmount,
  owned_share_units: z.number().int().nonnegative(),
  residual_minor: collateralMinorAmount,
};

export const ShareCapitalPositionSchema = z.strictObject(shareCapitalPositionFields) satisfies z.ZodType<ShareCapitalPositionView>;

export const ShareCapitalPurchaseSchema = z.strictObject({
  ...shareCapitalPositionFields,
  purchase_id: uuidSchema,
  purchased_units: z.number().int().positive(),
  amount_minor: positiveMinorAmountSchema,
  created_at: dateTimeSchema,
}) satisfies z.ZodType<ShareCapitalPurchaseView>;

const fixedDepositTermFields = {
  policy_version: z.number().int().positive(),
  currency: z.literal("KES"),
  principal_minor: positiveMinorAmountSchema,
  term_days: z.number().int().positive(),
  annual_rate_basis_points: z.number().int().nonnegative().max(10_000),
  interest_minor: collateralMinorAmount,
  maturity_amount_minor: positiveMinorAmountSchema,
  early_withdrawal_allowed: z.literal(false),
  maturity_destination: z.literal("source_wallet"),
  terms_digest: z.string().regex(/^[a-f0-9]{64}$/),
};

function checkFixedDepositAmounts(terms: FixedDepositTermsView) {
  return BigInt(terms.principal_minor) + BigInt(terms.interest_minor) === BigInt(terms.maturity_amount_minor);
}

export const FixedDepositTermsSchema = z.strictObject(fixedDepositTermFields)
  .refine(checkFixedDepositAmounts) satisfies z.ZodType<FixedDepositTermsView>;

export const FixedDepositSchema = z.strictObject({
  ...fixedDepositTermFields,
  deposit_id: uuidSchema,
  state: z.enum(["funded", "matured"]),
  funded_at: dateTimeSchema,
  matures_at: dateTimeSchema,
  matured_at: dateTimeSchema.nullable(),
  funding_journal_id: uuidSchema,
  maturity_journal_id: uuidSchema.nullable(),
}).refine((term) => checkFixedDepositAmounts(term) && Date.parse(term.matures_at) > Date.parse(term.funded_at)
  && (term.state === "funded"
    ? term.matured_at === null && term.maturity_journal_id === null
    : term.matured_at !== null && Date.parse(term.matured_at) >= Date.parse(term.matures_at)
      && term.maturity_journal_id !== null)
) satisfies z.ZodType<FixedDepositView>;

export const FixedDepositPageSchema = z.strictObject({
  items: z.array(FixedDepositSchema).max(50),
  next_before: uuidSchema.nullable(),
}).refine((page) => page.next_before === null || page.next_before === page.items.at(-1)?.deposit_id) satisfies z.ZodType<FixedDepositPage>;

export const FixedDepositRolloverSchema = z.strictObject({
  deposit_id: uuidSchema,
  state: z.enum(["available", "closed", "authorized", "revoked", "wallet", "rolled_over"]),
  authorization_expires_at: dateTimeSchema,
  offer_digest: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  next_terms: FixedDepositTermsSchema.nullable(),
  authorized_at: dateTimeSchema.nullable(),
  resolved_at: dateTimeSchema.nullable(),
  renewed_deposit_id: uuidSchema.nullable(),
  reason: z.string().min(1).max(80).nullable(),
}).refine((rollover) => {
  const hasOffer = rollover.offer_digest !== null && rollover.next_terms !== null;
  if ((rollover.offer_digest === null) !== (rollover.next_terms === null)) return false;
  switch (rollover.state) {
    case "available":
      return hasOffer && rollover.authorized_at === null && rollover.resolved_at === null
        && rollover.renewed_deposit_id === null;
    case "authorized":
      return hasOffer && rollover.authorized_at !== null && rollover.resolved_at === null
        && rollover.renewed_deposit_id === null;
    case "closed":
      return !hasOffer && rollover.authorized_at === null && rollover.resolved_at === null
        && rollover.renewed_deposit_id === null;
    case "revoked":
    case "wallet":
      return hasOffer && rollover.authorized_at !== null && rollover.resolved_at !== null
        && rollover.renewed_deposit_id === null;
    case "rolled_over":
      return hasOffer && rollover.authorized_at !== null && rollover.resolved_at !== null
        && rollover.renewed_deposit_id !== null;
  }
}) satisfies z.ZodType<FixedDepositRolloverView>;

const personalSavingsReceiptFields = {
  journal_batch_id: uuidSchema,
  amount_minor: positiveMinorAmountSchema,
  posted_at: dateTimeSchema,
  movement: z.enum(["funding", "withdrawal"]),
};

const personalSavingsReceipt = z.strictObject(personalSavingsReceiptFields) satisfies z.ZodType<PersonalSavingsReceiptView>;

export const PersonalSavingsStatementSchema = z.strictObject({
  state: z.enum(["not_opened", "active", "frozen", "closed"]),
  currency: z.literal("KES"),
  principal_minor: collateralMinorAmount,
  items: z.array(personalSavingsReceipt).max(50),
  next_before: uuidSchema.nullable(),
}).refine((page) => page.next_before === null || page.next_before === page.items.at(-1)?.journal_batch_id) satisfies z.ZodType<PersonalSavingsStatementView>;

export const PersonalSavingsMovementSchema = z.strictObject({
  ...personalSavingsReceiptFields,
  principal_minor: collateralMinorAmount,
  currency: z.literal("KES"),
}) satisfies z.ZodType<PersonalSavingsMovementView>;

export const LoanCollateralPreviewSchema = z.strictObject({
  application_id: uuidSchema,
  currency: z.literal("KES"),
  share_capital_minor: collateralMinorAmount,
  whole_share_units: z.number().int().nonnegative(),
  residual_minor: collateralMinorAmount,
  share_factor_basis_points: z.number().int().min(0).max(10_000),
  share_collateral_estimate_minor: collateralMinorAmount,
  savings_principal_estimate_minor: collateralMinorAmount,
  fixed_deposit_principal_estimate_minor: collateralMinorAmount,
}) satisfies z.ZodType<LoanCollateralPreview>;

const loanGuaranteeOffer = z.strictObject({
  offer_id: uuidSchema,
  application_id: uuidSchema,
  status: z.enum(["offered", "expired", "unavailable"]),
  maximum_liability_minor: positiveMinorAmountSchema,
  currency: z.literal("KES"),
  terms_digest: z.string().regex(/^[a-f0-9]{64}$/),
  disclosure_version: z.number().int().positive(),
  disclosure_digest: z.string().regex(/^[a-f0-9]{64}$/),
  risk_disclosure: z.string().min(1).max(2_000),
  expires_at: dateTimeSchema,
}) satisfies z.ZodType<LoanGuaranteeOfferView>;

export const LoanGuaranteeOfferPageSchema = z.strictObject({
  items: z.array(loanGuaranteeOffer).max(50),
  next_before: uuidSchema.nullable(),
}).refine((page) =>
  page.next_before === null || page.next_before === page.items.at(-1)?.offer_id
) satisfies z.ZodType<LoanGuaranteeOfferPage>;

const activationFeeRecovery = z.strictObject({
  recovery_id: uuidSchema,
  state: z.enum(["refunded", "under_review"]),
  amount_minor: z.string().regex(/^[1-9][0-9]{0,4}$/).refine((value) => Number(value) < 60_000),
  journal_batch_id: uuidSchema.nullable(),
  recorded_at: dateTimeSchema,
}).refine((item) => (item.state === "refunded") === (item.journal_batch_id !== null)) satisfies z.ZodType<ActivationFeeRecoveryView>;

export const ActivationFeeRecoveryPageSchema = z.strictObject({
  items: z.array(activationFeeRecovery).max(50),
  next_before: uuidSchema.nullable(),
}).refine((page) =>
  page.next_before === null || page.next_before === page.items.at(-1)?.recovery_id
) satisfies z.ZodType<ActivationFeeRecoveryPage>;

const activationAmount = z.string().regex(/^(0|[1-9][0-9]{0,4})$/);
const activationFeeFields = {
  branch_organization_id: uuidSchema,
  required: z.boolean(),
  payment_available: z.boolean(),
  effective_at: dateTimeSchema.nullable(),
  fee_minor: z.literal("60000"),
  funded_minor: activationAmount,
  remaining_minor: activationAmount,
  satisfied: z.boolean(),
  version: z.number().int().positive().nullable(),
};

function coherentActivationStatus(row: ActivationFeeStatusResponse) {
  return Number(row.funded_minor) + Number(row.remaining_minor) === Number(row.fee_minor)
    && row.satisfied === (row.remaining_minor === "0")
    && (!row.satisfied || !row.payment_available)
    && (row.version !== null || row.funded_minor === "0");
}

export const ActivationFeeStatusSchema = z.strictObject(activationFeeFields)
  .refine(coherentActivationStatus) satisfies z.ZodType<ActivationFeeStatusResponse>;

export const ActivationFeePaymentSchema = z.strictObject({
  ...activationFeeFields,
  payment_id: uuidSchema,
}).refine((row) => coherentActivationStatus(row) && row.version !== null) satisfies z.ZodType<ActivationFeePaymentResponse>;

export const GroupPenaltySchema = z.strictObject({
  assessment_id: uuidSchema,
  group_id: uuidSchema,
  member_id: uuidSchema,
  amount_minor: positiveMinorAmountSchema,
  outstanding_at_due_minor: positiveMinorAmountSchema,
  due_at: dateTimeSchema,
  assessed_at: dateTimeSchema,
  journal_batch_id: uuidSchema.nullable(),
  paid_at: dateTimeSchema.nullable(),
}).refine((row) => (row.journal_batch_id !== null) === (row.paid_at !== null)) satisfies z.ZodType<GroupPenaltyView>;

export const GroupPenaltyPageSchema = z.strictObject({
  items: z.array(GroupPenaltySchema),
  next_before: uuidSchema.nullable(),
}) satisfies z.ZodType<GroupPenaltyPage>;

const providerStatementSource = z.enum(["mpesa_daraja_stk", "mpesa_daraja_b2c"]);
const providerStatementDirection = z.enum(["debit", "credit"]);
const providerStatementCurrency = z.string().regex(/^[A-Z]{3}$/);
const minorStatementAmount = positiveMinorAmountSchema.refine((value) =>
  value.padStart(19, "0") <= "9223372036854775807"
);
const statementReferenceSchema = z.string().regex(/^[A-Za-z][A-Za-z0-9_.:-]{2,79}$/);
export const ProviderStatementImportSchema = z.strictObject({
  provider_key: providerStatementSource,
  statement_reference: statementReferenceSchema,
  window_start: dateTimeSchema,
  window_end: dateTimeSchema,
  records: z.array(z.strictObject({
    line_number: z.number().int().min(1).max(2_147_483_647),
    record_kind: z.enum(["deposit", "payout", "payout_reversal"]),
    provider_reference: z.string().regex(/^[A-Z0-9][A-Z0-9-]{5,39}$/).refine((value) => /[A-Z]/.test(value)),
    direction: providerStatementDirection,
    amount_minor: minorStatementAmount,
    currency: providerStatementCurrency,
    occurred_at: dateTimeSchema,
    provider_charge: z.strictObject({
      amount_minor: minorStatementAmount,
      currency: z.literal("KES"),
      debited_from: z.literal("b2c_clearing"),
    }).nullable().optional(),
  })).max(128),
}).refine(({ provider_key, window_start, window_end, records }) => {
  const start = Date.parse(window_start);
  const end = Date.parse(window_end);
  return start < end && end - start <= 86_400_000 &&
    new Set(records.map((row) => row.line_number)).size === records.length &&
    records.every((row) => {
      const date = Date.parse(row.occurred_at);
      return date >= start && date < end &&
        (row.record_kind === "deposit") === (provider_key === "mpesa_daraja_stk") &&
        (!row.provider_charge || (provider_key === "mpesa_daraja_b2c" && row.record_kind === "payout"
          && row.direction === "debit" && row.currency === "KES"));
    });
}) satisfies z.ZodType<ProviderStatementImport>;

export const ProviderPayoutCostSchema = z.object({
  statement_line_id: uuidSchema,
  line_number: z.number().int().positive(),
  receipt_suffix: z.string().min(1).max(40),
  evidence_sha256: z.string().regex(/^[a-f0-9]{64}$/),
  amount_minor: minorStatementAmount,
  currency: z.literal("KES"),
  state: z.enum(["unreconciled", "pending_review", "posted"]),
  can_post: z.boolean(),
  journal_batch_id: uuidSchema.nullable(),
}).refine((entry) => (entry.state === "posted") === (entry.journal_batch_id !== null)
  && (!entry.can_post || entry.state === "pending_review")) satisfies z.ZodType<ProviderPayoutCostView>;
export const ProviderPayoutCostsSchema = z.array(ProviderPayoutCostSchema).max(128);
export type ProviderPayoutCost = z.infer<typeof ProviderPayoutCostSchema>;

export const ProviderStatementBatchSchema = z.strictObject({
  batch_id: uuidSchema,
  provider_key: providerStatementSource,
  statement_reference: z.string().min(1).max(120),
  window_start: dateTimeSchema,
  window_end: dateTimeSchema,
  imported_at: dateTimeSchema,
  source_sha256: z.string().regex(/^[a-f0-9]{64}$/),
  line_count: z.number().int().nonnegative(),
  job_status: z.enum(["pending", "leased", "completed", "dead_letter", "unavailable"]),
}) satisfies z.ZodType<ProviderStatementBatchView>;

export const ProviderStatementBatchPageSchema = z.strictObject({
  items: z.array(ProviderStatementBatchSchema),
  next_before: uuidSchema.nullable(),
}) satisfies z.ZodType<ProviderStatementBatchPage>;

const providerStatementFinding = z.strictObject({
  finding_id: uuidSchema,
  outcome: z.enum([
    "ledger_mismatch", "unexpected_provider_success", "missing_internal_intent",
    "duplicate_statement_reference", "amount_mismatch", "currency_mismatch",
    "direction_mismatch", "missing_external_statement_record",
  ]),
  receipt_suffix: z.string().max(4).nullable(),
  source_line_number: z.number().int().positive().nullable(),
  expected_minor: minorStatementAmount.nullable(),
  observed_minor: minorStatementAmount.nullable(),
  expected_currency: providerStatementCurrency.nullable(),
  observed_currency: providerStatementCurrency.nullable(),
  expected_direction: providerStatementDirection.nullable(),
  observed_direction: providerStatementDirection.nullable(),
  intent_id: uuidSchema.nullable(),
  journal_batch_id: uuidSchema.nullable(),
  evaluated_at: dateTimeSchema,
}) satisfies z.ZodType<ProviderStatementFindingView>;

export const ProviderStatementFindingsSchema = z.strictObject({
  batch: ProviderStatementBatchSchema,
  run_id: uuidSchema.nullable(),
  items: z.array(providerStatementFinding),
  next_before: uuidSchema.nullable(),
}).refine((page) => page.run_id !== null || page.items.length === 0) satisfies z.ZodType<ProviderStatementFindingsPage>;

export const ProviderStatementCaseSchema = z.strictObject({
  batch_id: uuidSchema,
  finding: providerStatementFinding,
  state: z.enum(["open", "investigating", "escalated"]),
  owner_id: uuidSchema.nullable(),
  is_owned_by_you: z.boolean(),
  version: z.number().int().nonnegative(),
  updated_at: dateTimeSchema.nullable(),
  severity: z.enum(["medium", "high"]),
  recommended_action: z.enum([
    "trace_internal_intent", "trace_provider_receipt", "compare_source_amount",
    "check_currency", "check_direction", "check_duplicate_reference", "inspect_ledger_link",
    "inspect_provider_status",
  ]),
}).refine((item) =>
  (item.state === "open") === (item.owner_id === null)
  && (!item.is_owned_by_you || item.owner_id !== null)
  && (item.version === 0) === (item.updated_at === null)
  && (item.version !== 0 || item.state === "open")
) satisfies z.ZodType<ProviderStatementCaseView>;

export const ProviderStatementCasePageSchema = z.strictObject({
  items: z.array(ProviderStatementCaseSchema).max(50),
  next_before: uuidSchema.nullable(),
}).refine((page) => page.next_before === null || page.next_before === page.items.at(-1)?.finding.finding_id) satisfies z.ZodType<ProviderStatementCasePage>;

export const CboSubscriptionPolicyViewSchema = z.strictObject({
  policy_id: uuidSchema,
  foundation_organization_id: uuidSchema.nullable(),
  previous_policy_id: uuidSchema.nullable(),
  version: z.number().int().positive(),
  scope: z.enum(["global", "foundation"]),
  state: z.enum(["draft", "published"]),
  currency: z.literal("KES"),
  amount_minor: z.string().regex(/^[1-9][0-9]*$/),
  period_months: z.number().int().positive(),
  reminder_after_days: z.number().int().min(1).max(365).nullable().optional(),
  escalation_after_days: z.number().int().min(1).max(365).nullable().optional(),
  rationale: z.string().min(1),
  created_at: dateTimeSchema,
  published_at: dateTimeSchema.nullable(),
  effective_at: dateTimeSchema,
}).refine((policy) => {
  const { reminder_after_days: reminder, escalation_after_days: escalation } = policy;
  return (reminder == null && escalation == null)
    || (reminder != null && escalation != null && escalation > reminder);
}) satisfies z.ZodType<CboSubscriptionPolicyView>;

export const CboSubscriptionPolicyHistoryResponseSchema = z.strictObject({
  effective_policy: CboSubscriptionPolicyViewSchema,
  items: z.array(CboSubscriptionPolicyViewSchema),
}) satisfies z.ZodType<CboSubscriptionPolicyHistoryResponse>;

export const FinanceWalletViewSchema = z.strictObject({
  wallet_id: uuidSchema,
  account_number: z.string().min(1),
  owner_kind: z.enum(["personal", "foundation", "branch", "cbo", "group"]),
  organization_id: uuidSchema.nullable(),
  organization_name: z.string().nullable(),
  currency: z.literal("KES"),
  posted_minor: z.string().regex(/^-?[0-9]+$/),
  held_minor: z.string().regex(/^-?[0-9]+$/),
  available_minor: z.string().regex(/^-?[0-9]+$/),
  version: z.number().int().nonnegative(),
}) satisfies z.ZodType<FinanceWalletView>;

const financeMetricsSchema = z.strictObject({
  period_days: z.literal(30).optional(),
  inflow_minor: z.string().regex(/^-?[0-9]+$/),
  outflow_minor: z.string().regex(/^-?[0-9]+$/),
}) satisfies z.ZodType<FinanceMetricsView>;

const financeStatementItemSchema = z.strictObject({
  entry_id: uuidSchema,
  posted_at: dateTimeSchema,
  direction: z.enum(["debit", "credit"]),
  amount_minor: z.string().regex(/^-?[0-9]+$/),
  operation: z.string().min(1),
}) satisfies z.ZodType<FinanceStatementItem>;

export const FinanceOverviewResponseSchema = z.strictObject({
  wallet: FinanceWalletViewSchema,
  metrics: financeMetricsSchema,
  items: z.array(financeStatementItemSchema),
  next_cursor: uuidSchema.nullable(),
}) satisfies z.ZodType<FinanceOverviewResponse>;

const financeQuoteAllocationSchema = z.strictObject({
  destination_wallet_id: uuidSchema,
  account_number: z.string().min(1),
  amount_minor: z.string().regex(/^-?[0-9]+$/),
}) satisfies z.ZodType<FinanceQuoteAllocationView>;

export const FinanceQuoteResponseSchema = z.strictObject({
  quote_id: uuidSchema,
  operation: z.enum(["internal_transfer", "withdrawal"]),
  currency: z.literal("KES").optional(),
  source_wallet_id: uuidSchema,
  destination_wallet_id: uuidSchema.nullable(),
  destination_account_number: z.string().nullable().optional(),
  allocations: z.array(financeQuoteAllocationSchema).optional(),
  recipient_preview: z.string().nullable().optional(),
  amount_minor: z.string().regex(/^[0-9]+$/),
  platform_fee_minor: z.string().regex(/^[0-9]+$/),
  provider_charge_minor: z.string().regex(/^[0-9]+$/),
  total_debit_minor: z.string().regex(/^[0-9]+$/),
  fee_policy_version: z.number().int().positive(),
  approval_policy_version: z.number().int().positive(),
  required_source_approvals: z.number().int().nonnegative(),
  snapshot_digest: z.string().regex(/^[0-9a-f]{64}$/i),
  state: z.enum(["issued", "expired", "invalidated", "consumed"]),
  created_at: dateTimeSchema,
  expires_at: dateTimeSchema,
}) satisfies z.ZodType<FinanceQuoteResponse>;

export const FinanceQuoteValidationSchema = z.strictObject({
  valid: z.boolean(),
  reason: z.enum(["current", "expired", "policy_changed", "authorization_changed"]),
}) satisfies z.ZodType<FinanceQuoteValidation>;

const financeRecipientSchema = z.strictObject({
  member_id: uuidSchema,
  display_name: z.string(),
  group_id: uuidSchema.nullable(),
}) satisfies z.ZodType<FinanceRecipient>;

const financeRecipientLookupItemSchema = z.strictObject({
  wallet_id: uuidSchema.nullable(),
  member_id: uuidSchema.nullable(),
  account_number: z.string().nullable(),
  currency: z.literal("KES").nullable().optional(),
  display_name: z.string(),
  username: z.string().nullable(),
  owner_kind: z.enum(["personal", "branch", "cbo", "group"]),
  group_id: uuidSchema.optional().nullable(),
  organization_id: uuidSchema.optional().nullable(),
  organization_name: z.string().optional().nullable(),
}) satisfies z.ZodType<FinanceRecipientLookupItem>;

export const FinanceRecipientLookupResponseSchema = z.strictObject({
  items: z.array(financeRecipientLookupItemSchema),
}) satisfies z.ZodType<FinanceRecipientLookupResponse>;

export const FinanceRecipientPageSchema = z.strictObject({
  items: z.array(financeRecipientSchema),
  next_cursor: uuidSchema.nullable(),
}) satisfies z.ZodType<FinanceRecipientPage>;

const financeRequestAllocationSchema = z.strictObject({
  destination_wallet_id: uuidSchema,
  account_number: z.string().min(1),
  amount_minor: z.string().regex(/^-?[0-9]+$/),
}) satisfies z.ZodType<FinanceRequestAllocationView>;

export const FinanceRequestViewSchema = z.strictObject({
  request_id: uuidSchema,
  operation: z.enum(["internal_transfer", "withdrawal"]),
  source_wallet_id: uuidSchema,
  destination_wallet_id: uuidSchema.nullable(),
  destination_account_number: z.string().nullable().optional(),
  allocations: z.array(financeRequestAllocationSchema).optional(),
  source_organization_id: uuidSchema.nullable(),
  amount_minor: z.string().regex(/^[0-9]+$/),
  platform_fee_minor: z.string().regex(/^[0-9]+$/),
  total_debit_minor: z.string().regex(/^[0-9]+$/),
  state: z.enum([
    "pending_approval",
    "approved",
    "processing",
    "needs_reconciliation",
    "posted",
    "failed",
    "rejected",
    "cancelled",
    "expired",
  ]),
  required_approvals: z.number().int().nonnegative(),
  completed_approvals: z.number().int().nonnegative(),
  approval_policy_version: z.number().int().positive(),
  justification: z.string().nullable(),
  journal_batch_id: uuidSchema.nullable(),
  created_at: dateTimeSchema,
  expires_at: dateTimeSchema,
  settled_at: dateTimeSchema.nullable(),
  revision: z.number().int().nullable().optional(),
}) satisfies z.ZodType<FinanceRequestView>;

export const FinanceRequestPageSchema = z.strictObject({
  items: z.array(FinanceRequestViewSchema),
  next_cursor: uuidSchema.nullable(),
}) satisfies z.ZodType<FinanceRequestPage>;

export type FinanceAdminRequestView = FinanceRequestView & {
  emergency_priority: boolean;
};

export type FinanceAdminRequestPage = Omit<FinanceRequestPage, "items"> & {
  items: FinanceAdminRequestView[];
};

export const FinanceAdminRequestCursorSchema = z.union([
  uuidSchema,
  z.string().regex(/^[01]\./).refine((cursor) =>
    uuidSchema.safeParse(cursor.slice(2)).success,
  ),
]);

export const FinanceAdminRequestViewSchema = FinanceRequestViewSchema.extend({
  emergency_priority: z.boolean(),
}) satisfies z.ZodType<FinanceAdminRequestView>;

export const FinanceAdminRequestPageSchema = z.strictObject({
  items: z.array(FinanceAdminRequestViewSchema),
  next_cursor: FinanceAdminRequestCursorSchema.nullable(),
}) satisfies z.ZodType<FinanceAdminRequestPage>;

export const FinanceDecisionViewSchema = z.strictObject({
  request: FinanceRequestViewSchema,
  completed_approvals: z.number().int().nonnegative(),
}) satisfies z.ZodType<FinanceDecisionView>;

const financeTransferDestinationSchema = z.strictObject({
  wallet_id: uuidSchema,
  account_number: z.string().min(1),
  organization_id: uuidSchema,
  organization_kind: z.enum(["branch", "cbo", "group"]),
  organization_name: z.string(),
  can_initiate: z.boolean(),
}) satisfies z.ZodType<FinanceTransferDestination>;

export const FinanceTransferDestinationsSchema = z.strictObject({
  items: z.array(financeTransferDestinationSchema),
}) satisfies z.ZodType<FinanceTransferDestinations>;
