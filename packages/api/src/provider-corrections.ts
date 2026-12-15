import { z } from "zod";
import type { createApiClient } from "./client";

const id = z.string().uuid();
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const minor = z.string().regex(/^(0|[1-9][0-9]{0,18})$/)
  .refine((value) => BigInt(value) <= 9_223_372_036_854_775_807n);
const state = z.enum(["ready", "proposed", "applied", "rejected"]);
const kind = z.enum([
  "payout_reversal",
  "terminal_failure_hold_release",
  "duplicate_internal_posting",
]);
const action = z.enum(["propose", "approve", "reject"]);
const journalLines = z.array(z.object({
  account_id: id,
  direction: z.enum(["debit", "credit"]),
  amount_minor: minor,
})).max(20);
const unavailableEvidence = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("duplicate_internal_posting"),
    reason: z.literal("duplicate_posting_proof_unavailable"),
  }),
  z.object({
    kind: z.literal("provider_charge_correction"),
    reason: z.literal("provider_charge_reversal_proof_unavailable"),
  }),
]);
const correction = z.object({
  correction_id: id,
  kind,
  state,
  version: z.number().int().positive(),
  request_id: id,
  evidence_id: id,
  evidence_sha256: digest,
  terms_sha256: digest,
  amount_minor: minor,
  platform_fee_minor: minor,
  wallet_account_id: id,
  currency: z.literal("KES"),
  journal_lines: journalLines,
  hold_id: id.nullable(),
  proposed_by_id: id.nullable(),
  decided_by_id: id.nullable(),
  journal_batch_id: id.nullable(),
  created_at: z.iso.datetime({ offset: true }),
});
const page = z.object({
  items: z.array(correction).max(20),
  next_before: id.nullable(),
  evidence_unavailable: z.array(unavailableEvidence).max(2),
}).refine((value) => value.next_before === null || value.items.at(-1)?.correction_id === value.next_before);

export type ProviderCorrection = z.infer<typeof correction>;
export type ProviderCorrectionPage = z.infer<typeof page>;
export type ProviderCorrectionState = z.infer<typeof state>;
export type ProviderCorrectionAction = z.infer<typeof action>;

const root = "/api/v1/admin/finance/provider-corrections";
const resultState: Record<ProviderCorrectionAction, ProviderCorrectionState> = {
  propose: "proposed", approve: "applied", reject: "rejected",
};

function sameTerms(receipt: ProviderCorrection, selected: ProviderCorrection) {
  return receipt.correction_id === selected.correction_id &&
    receipt.kind === selected.kind &&
    receipt.request_id === selected.request_id &&
    receipt.evidence_id === selected.evidence_id &&
    receipt.evidence_sha256 === selected.evidence_sha256 &&
    receipt.terms_sha256 === selected.terms_sha256 &&
    receipt.amount_minor === selected.amount_minor &&
    receipt.platform_fee_minor === selected.platform_fee_minor &&
    receipt.wallet_account_id === selected.wallet_account_id &&
    receipt.hold_id === selected.hold_id &&
    receipt.journal_lines.length === selected.journal_lines.length &&
    receipt.journal_lines.every((line, index) => {
      const expected = selected.journal_lines[index];
      return expected?.account_id === line.account_id && expected.direction === line.direction &&
        expected.amount_minor === line.amount_minor;
    });
}

export function createProviderCorrectionsApi(client: ReturnType<typeof createApiClient>) {
  return {
    list(filter: ProviderCorrectionState, before: string | undefined, signal: AbortSignal) {
      const selected = state.parse(filter);
      return client.requestValidated(root, page.refine((value) => value.items.every((item) => item.state === selected)), {
        cache: "no-store",
        query: { state: selected, limit: 20, ...(before ? { before: id.parse(before) } : {}) },
        signal,
      });
    },
    deriveDuplicateWithdrawalEvidence(withdrawalRequestId: string, key: string) {
      const requestId = id.parse(withdrawalRequestId).toLowerCase();
      return client.requestValidated(
        `${root}/duplicate-withdrawals/${requestId}/evidence`,
        correction.refine((candidate) =>
          candidate.request_id === requestId &&
          candidate.kind === "duplicate_internal_posting" &&
          candidate.state === "ready",
        ),
        {
          method: "POST",
          cache: "no-store",
          headers: { "Idempotency-Key": key },
        },
      );
    },
    decide(selected: ProviderCorrection, operation: ProviderCorrectionAction, key: string) {
      const decision = action.parse(operation);
      const expected_version = z.number().int().positive().parse(selected.version);
      const terms_sha256 = digest.parse(selected.terms_sha256);
      return client.requestValidated(
        `${root}/${id.parse(selected.correction_id)}/actions`,
        correction.refine((receipt) => sameTerms(receipt, selected)
          && receipt.version === expected_version + 1 && receipt.state === resultState[decision]),
        {
          method: "POST",
          cache: "no-store",
          body: { action: decision, expected_version, terms_sha256 },
          headers: { "Idempotency-Key": key },
        },
      );
    },
  };
}
