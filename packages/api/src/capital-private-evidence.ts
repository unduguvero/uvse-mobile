import type { CapitalEvidencePage, CapitalEvidenceView } from "@undugu/contracts";
import { z } from "zod";
import type { createApiClient } from "./client";
import type { PrivateKycDocument } from "./onboarding";

const uuid = z.string().uuid();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const purpose = z.enum(["redemption_funding", "dividend_accounts", "dividend_resolution", "dividend_withholding"]);
const item = z.object({
  evidence_id: uuid,
  evidence_sha256: digest,
  issuer_terms_id: uuid,
  purpose,
  media_type: z.enum(["image/jpeg", "image/png", "application/pdf"]),
  byte_size: z.number().int().positive().max(4 * 1024 * 1024),
  uploaded_at: z.iso.datetime({ offset: true }),
  page_count: z.number().int().positive().max(10).nullable(),
}).refine((evidence) => (evidence.media_type === "application/pdf") === (evidence.page_count !== null)) satisfies z.ZodType<CapitalEvidenceView>;
const page = z.object({ items: z.array(item).max(20), next_after: uuid.nullable() }) satisfies z.ZodType<CapitalEvidencePage>;

export type CapitalEvidencePurpose = z.infer<typeof purpose>;
export type CapitalEvidence = z.infer<typeof item>;
export type CapitalEvidenceScope = {
  branchId: string;
  issuerTermsId: string;
  caseId: string;
  purpose: CapitalEvidencePurpose;
};

export function createCapitalPrivateEvidenceApi(client: ReturnType<typeof createApiClient>) {
  function path(scope: CapitalEvidenceScope) {
    return `/api/v1/admin/finance/share-capital/issuers/${uuid.parse(scope.branchId)}/evidence/${purpose.parse(scope.purpose)}/${uuid.parse(scope.caseId)}`;
  }

  function query(scope: CapitalEvidenceScope) {
    return { issuer_terms_id: uuid.parse(scope.issuerTermsId) };
  }

  function inScope(evidence: CapitalEvidence, scope: CapitalEvidenceScope) {
    return evidence.issuer_terms_id === scope.issuerTermsId && evidence.purpose === scope.purpose;
  }

  return {
    list(scope: CapitalEvidenceScope, after: string | undefined, signal: AbortSignal) {
      return client.requestValidated(path(scope), page.refine((value) => value.items.every((entry) => inScope(entry, scope))),
        { signal, cache: "no-store", query: { ...query(scope), limit: 20, ...(after ? { after: uuid.parse(after) } : {}) } },
      );
    },
    upload(scope: CapitalEvidenceScope, document: PrivateKycDocument, signal: AbortSignal) {
      return client.requestValidated(path(scope),
        item.refine((value) => inScope(value, scope) && value.media_type === document.contentType),
        { method: "POST", cache: "no-store", headers: { "Content-Type": document.contentType },
          rawBody: document.body, query: query(scope), signal },
      );
    },
    open(scope: CapitalEvidenceScope, evidenceId: string, signal: AbortSignal) {
      return client.getPrivateKycDocument(`${path(scope)}/${uuid.parse(evidenceId)}`,
        { signal, query: query(scope) });
    },
  };
}
