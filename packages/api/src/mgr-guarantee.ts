import type {
  GuaranteeAgreementDelivery, GuaranteeAssent, GuaranteeView, RepaymentPlan, RepaymentReceipt, RepaymentRequest,
} from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";

const uuid = z.string().uuid();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const money = z.string().regex(/^(0|[1-9][0-9]*)$/);
const dateTime = z.iso.datetime({ offset: true });
const installmentOrdinal = z.number().int().positive();
const guarantee = z.object({
  commitment_id: uuid, obligation_id: uuid, revision: z.number().int().positive(), group_id: uuid, cbo_id: uuid,
  principal_minor: money, outstanding_minor: money,
  installments: z.array(z.object({ due_date: z.iso.date(), amount_minor: money })),
  agreement_evidence_id: uuid, agreement_sha256: digest, agreement_text: z.string().nullable().default(null),
  terms_sha256: digest, proposed_at: dateTime,
  currency: z.literal("KES").optional(), schedule_timezone: z.literal("Africa/Nairobi").optional(),
  interest_minor: z.literal(0).optional(), fees_minor: z.literal(0).optional(), automatic_wallet_debit: z.literal(false).optional(),
  state: z.enum(["pending_votes", "declined", "awaiting_member", "member_declined", "ready_for_admin", "held_for_review", "superseded", "used"]),
  approved_offices: z.array(z.enum(["chairperson", "secretary", "treasurer"])),
}) satisfies z.ZodType<GuaranteeView>;
const agreement = z.object({
  commitment_id: uuid, agreement_sha256: digest, terms_sha256: digest,
  agreement_text: z.string().min(1), delivered_at: dateTime,
}) satisfies z.ZodType<GuaranteeAgreementDelivery>;
const receipt = z.object({
  receipt_id: uuid, commitment_id: uuid, ordinal: installmentOrdinal, due_date: z.iso.date(), amount_minor: money,
  journal_batch_id: uuid, posted_at: dateTime,
}) satisfies z.ZodType<RepaymentReceipt>;
const plan = z.object({
  commitment_id: uuid, terms_sha256: digest, creditor_cbo_id: uuid, currency: z.literal("KES").optional(), principal_minor: money,
  remaining_minor: money, next_ordinal: installmentOrdinal.nullable(), state: z.enum(["repayable", "repaid", "refund_pending", "voided"]),
  installments: z.array(z.object({ ordinal: installmentOrdinal, due_date: z.iso.date(), amount_minor: money, receipt: receipt.nullable() })),
}) satisfies z.ZodType<RepaymentPlan>;

export function createMgrGuaranteeApi(client: ReturnType<typeof createApiClient>) {
  const rotations = "/api/v1/client/grow/merry-go-round";
  function commitment(commitmentId: string) {
    return `${rotations}/cbo-guarantees/${uuid.parse(commitmentId)}`;
  }
  return {
    readForObligation(obligationId: string, signal?: AbortSignal) {
      return client.request(`${rotations}/obligations/${uuid.parse(obligationId)}/cbo-guarantees`, { cache: "no-store", signal }, guarantee);
    },
    readRepayments(commitmentId: string, signal?: AbortSignal) {
      return client.request(`${commitment(commitmentId)}/repayments`, { cache: "no-store", signal }, plan);
    },
    openAgreement(commitmentId: string, signal: AbortSignal) {
      return client.request(`${commitment(commitmentId)}/agreement`, {
        method: "POST", cache: "no-store", signal,
      }, agreement);
    },
    recordAssent(commitmentId: string, body: GuaranteeAssent, signal: AbortSignal) {
      return client.request(`${commitment(commitmentId)}/assent`, {
        method: "POST", body, cache: "no-store", signal,
      }, guarantee);
    },
    payInstallment(commitmentId: string, ordinal: number, body: RepaymentRequest, key: string) {
      return client.request(`${commitment(commitmentId)}/repayments/${installmentOrdinal.parse(ordinal)}`, {
        method: "POST", body, headers: { "Idempotency-Key": key }, cache: "no-store",
      }, receipt);
    },
  };
}
