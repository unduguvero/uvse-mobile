import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createOnboardingApi } from "./onboarding";

const subject = "00000000-0000-4000-8000-000000000001";
const asset = "00000000-0000-4000-8000-000000000002";

describe("scoped admin KYC transport", () => {
  it("reads, reviews, and downloads private documents through protected FastAPI routes", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        `Bearer ${"a".repeat(43)}`,
      );
      if (url.pathname === `/api/v1/admin/kyc/${subject}`)
        return Response.json({
          status: "pending_verification",
          revision: 2,
          documents: [],
          organization_id: subject,
        });
      if (url.pathname === `/api/v1/admin/kyc/${subject}/review`) {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({
          decision: "verified",
          expected_revision: 2,
          reason_code: "documents_match",
        });
        return Response.json({
          status: "verified",
          revision: 3,
          documents: [],
          organization_id: subject,
        });
      }
      expect(url.pathname).toBe(`/api/v1/kyc/admin/documents/${asset}`);
      expect(init?.cache).toBe("no-store");
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
      });
    });
    const publicClient = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
    });
    const protectedClient = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createOnboardingApi(publicClient, protectedClient);
    await expect(api.adminKyc(subject)).resolves.toMatchObject({
      status: "pending_verification",
      revision: 2,
    });
    await expect(
      api.reviewAdminKyc(subject, {
        decision: "verified",
        expected_revision: 2,
        reason_code: "documents_match",
      }),
    ).resolves.toMatchObject({ status: "verified", revision: 3 });
    await expect(api.downloadAdminKycDocument(asset)).resolves.toMatchObject({
      mediaType: "image/png",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(() => api.adminKyc("not-an-id")).toThrow(
      "Invalid KYC subject identifier.",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});
