import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createGrowMatchingSponsorApi } from "./grow-matching-sponsor";

const programId = "00000000-0000-4000-8000-000000000801";
const claimId = "00000000-0000-4000-8000-000000000802";
const versionId = "00000000-0000-4000-8000-000000000803";
const intentId = "00000000-0000-4000-8000-000000000804";
const journalId = "00000000-0000-4000-8000-000000000805";
const digest = "a".repeat(64);
const timestamp = "2026-12-23T16:00:00Z";

function api(fetchImpl: typeof fetch) {
  return createGrowMatchingSponsorApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
}

function grantResponse(overrides: Record<string, unknown> = {}) {
  return {
    claim_id: claimId,
    approval_id: intentId,
    approval_sha256: digest,
    amount_minor: "400",
    currency: "KES",
    state: "posted",
    expires_at: timestamp,
    journal_batch_id: journalId,
    posted_at: timestamp,
    ...overrides,
  };
}

function fundingResponse(overrides: Record<string, unknown> = {}) {
  return {
    intent_id: intentId,
    request_sha256: digest,
    amount_minor: "500",
    state: "funded",
    approvals_required: 1,
    approvals_recorded: 1,
    expires_at: timestamp,
    journal_batch_id: journalId,
    ...overrides,
  };
}

describe("Grow sponsor financial response integrity", () => {
  it("rejects a posted grant replay without its journal and posting time", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(grantResponse({
      journal_batch_id: null,
      posted_at: null,
    })));
    const sponsor = api(fetchImpl);

    await expect(sponsor.approve(programId, claimId, {
      claim_sha256: digest,
      verification_audit_id: versionId,
      amount_minor: 400,
    }, new AbortController().signal)).rejects.toMatchObject({ code: "response_invalid" });
  });

  it("rejects funded budget decisions without a posting journal", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(fundingResponse({ journal_batch_id: null })));
    const sponsor = api(fetchImpl);

    await expect(sponsor.decideFunding(programId, versionId, intentId, {
      request_sha256: digest,
      decision: "approved",
    }, new AbortController().signal)).rejects.toMatchObject({ code: "response_invalid" });
  });

  it("accepts the journal-backed grant and funded-budget replay", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input) =>
      String(input).includes("grant-approval")
        ? Response.json(grantResponse())
        : Response.json(fundingResponse()));
    const sponsor = api(fetchImpl);

    await expect(sponsor.approve(programId, claimId, {
      claim_sha256: digest,
      verification_audit_id: versionId,
      amount_minor: 400,
    }, new AbortController().signal)).resolves.toEqual(grantResponse());
    await expect(sponsor.decideFunding(programId, versionId, intentId, {
      request_sha256: digest,
      decision: "approved",
    }, new AbortController().signal)).resolves.toEqual(fundingResponse());
  });
});
