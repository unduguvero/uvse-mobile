import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createGrowProgramsApi } from "./grow-programs";

const programId = "00000000-0000-4000-8000-000000000041";
const versionId = "00000000-0000-4000-8000-000000000042";
const walletId = "00000000-0000-4000-8000-000000000043";
const termsDigest = "a".repeat(64);
const date = "2026-12-15T00:00:00Z";

describe("Grow programme terms and mandates", () => {
  it("records acceptance and recurring debit authorization as distinct operations", async () => {
    const requests: string[] = [];
    const base = `https://api.example/api/v1/client/grow/program-catalogue/${programId}`;
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const path = String(input);
      requests.push(path);
      const key = new Headers(init?.headers).get("Idempotency-Key");
      const payload = JSON.parse(String(init?.body));
      if (path.endsWith("/terms/accept")) {
        expect(key).toBe("grow-terms-key-fixture");
        expect(payload).toEqual({ accepted: true, version_id: versionId, terms_sha256: termsDigest });
        return Response.json({
          acceptance_id: "00000000-0000-4000-8000-000000000044",
          enrollment_id: "00000000-0000-4000-8000-000000000045",
          program_id: programId, version_id: versionId, terms_sha256: termsDigest, accepted_at: date,
        });
      }
      expect(key).toBe("grow-mandate-key-fixture");
      expect(payload).toEqual({
        authorize_recurring_debit: true, version_id: versionId,
        wallet_id: walletId, terms_sha256: termsDigest, wallet_pin: "123456",
      });
      return Response.json({
        mandate_id: "00000000-0000-4000-8000-000000000046",
        program_id: programId, version_id: versionId, wallet_id: walletId, terms_sha256: termsDigest,
        state: "authorized", authorized_at: date, revoked_at: null,
      });
    });
    const api = createGrowProgramsApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
    await expect(api.acceptTerms(programId, { accepted: true, version_id: versionId, terms_sha256: termsDigest }, "grow-terms-key-fixture"))
      .resolves.toMatchObject({ terms_sha256: termsDigest });
    expect(requests).toEqual([`${base}/terms/accept`]);
    await expect(api.authorizeMandate(programId, {
      authorize_recurring_debit: true, version_id: versionId, wallet_id: walletId, terms_sha256: termsDigest, wallet_pin: "123456",
    }, "grow-mandate-key-fixture")).resolves.toMatchObject({ state: "authorized" });
    expect(requests).toEqual([`${base}/terms/accept`, `${base}/contribution-mandates`]);
  });

  it("rejects a response without an exact enrolled version and terms digest", async () => {
    const api = createGrowProgramsApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json({ accepted_at: date })),
    }));
    await expect(api.acceptTerms(programId, { accepted: true, version_id: versionId, terms_sha256: termsDigest }, "grow-terms-key-fixture"))
      .rejects.toMatchObject({ code: "response_invalid" });
  });
});
