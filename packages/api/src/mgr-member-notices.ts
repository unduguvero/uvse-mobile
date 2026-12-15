import type {
  AcceptRotationTerms,
  DisciplineResponseRequest,
  DisciplineView,
  MandateRequest,
  RecoveryAuthorizationRequest,
  RecoveryMandateView,
  RecoveryQuoteRequest,
  RecoveryQuoteView,
  RecoveryReviewView,
  RecoveryRevocationRequest,
  RotationTermsView,
  SavingsRecoveryView,
} from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

const uuid = z.string().uuid();
const money = z.string().regex(/^(0|[1-9][0-9]*)$/);
const dateTime = z.iso.datetime({ offset: true });
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const office = z.enum(["chairperson", "secretary", "treasurer"]);
const walletQuote = z.object({
  obligation_id: uuid, program_id: uuid, cycle_id: uuid, participation_id: uuid, group_id: uuid, wallet_id: uuid,
  currency: z.literal("KES").optional(), source: z.literal("own_wallet").optional(),
  due_at: dateTime, assigned_minor: money, outstanding_minor: money, maximum_minor: money,
  eligible_at: dateTime, expires_at: dateTime, terms_digest: digest,
}) satisfies z.ZodType<RecoveryQuoteView>;
const walletMandate = walletQuote.extend({
  mandate_id: uuid, authorized_at: dateTime, revoked_at: dateTime.nullable(), consumed_at: dateTime.nullable().optional(),
}) satisfies z.ZodType<RecoveryMandateView>;
const walletNotice = z.object({
  obligation_id: uuid, program_id: uuid, cycle_id: uuid, participation_id: uuid, inbox_id: uuid,
  due_at: dateTime, eligible_at: dateTime.nullable(), outstanding_minor: money.nullable(), mandate: walletMandate.nullable(),
  attempt: z.object({ attempted_at: dateTime, submitted_minor: money, eligible_minor: money, applied_minor: money, remaining_minor: money, reason: z.string() }).nullable(),
  savings_application: z.object({ savings_account_id: uuid, applied_minor: money, posted_at: dateTime }).nullable().optional(),
  unavailable_reason: z.enum(["attempt_consumed", "turn_not_collecting"]).nullable(),
}) satisfies z.ZodType<RecoveryReviewView>;
const savingsNotice = z.object({
  notice_id: uuid, inbox_id: uuid, obligation_id: uuid, savings_account_id: uuid,
  source: z.literal("own_ordinary_personal_savings").optional(), currency: z.literal("KES").optional(),
  maximum_minor: money, terms_digest: digest, published_at: dateTime, eligible_at: dateTime.nullable(), expires_at: dateTime,
  mandate_id: uuid.nullable(), authorized_at: dateTime.nullable(), revoked_at: dateTime.nullable(), applied: z.boolean(),
}) satisfies z.ZodType<SavingsRecoveryView>;
const disciplineNotice = z.object({
  case_id: uuid, program_id: uuid, group_id: uuid, member_id: uuid, rotation_number: z.number().int().positive(),
  strike_count: z.literal(3).optional(),
  state: z.enum(["awaiting_notice", "response_window", "group_review", "cbo_review", "group_refused", "cbo_refused", "confirmed"]),
  notice_available_at: dateTime.nullable(), response_due_at: dateTime.nullable(), response: z.string().nullable(),
  approved_offices: z.array(office), eligible_offices: z.array(office),
}) satisfies z.ZodType<DisciplineView>;
const rotationTerms = z.object({
  proposal_id: uuid, program_id: uuid, rotation_number: z.number().int().positive(), amount_minor: money,
  currency: z.literal("KES").optional(), recurrence: z.string(), terms_digest: digest,
  state: z.enum(["awaiting_approval", "awaiting_assent", "applied", "stale"]), approved_offices: z.array(office),
  notification_id: uuid.nullable().optional(), accepted_at: dateTime.nullable().optional(), stale_reason: z.string().nullable().optional(),
}) satisfies z.ZodType<RotationTermsView>;

export { disciplineNotice as mgrDisciplineSchema, rotationTerms as mgrRotationTermsSchema };

const rotations = "/api/v1/client/grow/merry-go-round";
const discipline = "/api/v1/client/finance/mgr/discipline";

export function createMgrMemberNoticesApi(client: ReturnType<typeof createApiClient>) {
  function walletPath(obligationId: string) {
    return `${rotations}/obligations/${uuid.parse(obligationId)}/recovery`;
  }
  function savingsPath(inboxId: string) {
    return `${rotations}/savings-recovery-notices/${uuid.parse(inboxId)}`;
  }
  function rotationTermsPath(inboxId: string) {
    return `/api/v1/client/notifications/${uuid.parse(inboxId)}/merry-go-round-terms`;
  }
  function send<Response>(path: string, body: unknown, key: string, schema: z.ZodType<Response>) {
    return client.request<Response>(path, {
      method: "POST", body, headers: { "Idempotency-Key": key }, cache: "no-store",
    }, schema);
  }
  return {
    readWalletNotice(inboxId: string, signal?: AbortSignal) {
      return client.request(`${rotations}/recovery-notices/${uuid.parse(inboxId)}`, { cache: "no-store", signal }, walletNotice);
    },
    quoteWalletRecovery(obligationId: string, body: RecoveryQuoteRequest) {
      return client.request(`${walletPath(obligationId)}/quote`, { method: "POST", body, cache: "no-store" }, walletQuote);
    },
    authorizeWalletRecovery(obligationId: string, body: RecoveryAuthorizationRequest, key: string) {
      return send(`${walletPath(obligationId)}/mandate`, body, key, walletMandate);
    },
    revokeWalletRecovery(obligationId: string, mandateId: string, body: RecoveryRevocationRequest, key: string) {
      return send(`${walletPath(obligationId)}/mandates/${uuid.parse(mandateId)}/revoke`, body, key, walletMandate);
    },
    readSavingsNotice(inboxId: string, signal?: AbortSignal) {
      return client.request(savingsPath(inboxId), { cache: "no-store", signal }, savingsNotice);
    },
    authorizeSavingsRecovery(inboxId: string, body: MandateRequest, key: string) {
      return send(`${savingsPath(inboxId)}/mandate`, body, key, savingsNotice);
    },
    revokeSavingsRecovery(inboxId: string, body: RecoveryRevocationRequest, key: string) {
      return send(`${savingsPath(inboxId)}/mandate/revoke`, body, key, savingsNotice);
    },
    readDisciplineNotice(inboxId: string, signal?: AbortSignal) {
      return client.request(`${discipline}/notices/${uuid.parse(inboxId)}`, { cache: "no-store", signal }, disciplineNotice);
    },
    respondToDiscipline(caseId: string, body: DisciplineResponseRequest, key: string) {
      return send(`${discipline}/${uuid.parse(caseId)}/response`, body, key, disciplineNotice);
    },
    readRotationTerms(inboxId: string, signal?: AbortSignal) {
      return client.request(rotationTermsPath(inboxId), { cache: "no-store", signal }, rotationTerms);
    },
    acceptRotationTerms(inboxId: string, body: AcceptRotationTerms, key: string) {
      return send(`${rotationTermsPath(inboxId)}/accept`, body, key, rotationTerms);
    },
  };
}
