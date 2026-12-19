import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createMgrMemberNoticesApi } from "./mgr-member-notices";

const noticeId = "00000000-0000-4000-8000-000000000021";
const accountId = "00000000-0000-4000-8000-000000000022";

describe("member rotation notices", () => {
  it("resolves an inbox notice using the notice ID and only then reads its scoped details", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(`https://api.example/api/v1/client/finance/mgr/discipline/notices/${noticeId}`);
      expect(init?.method ?? "GET").toBe("GET");
      expect(init?.cache).toBe("no-store");
      return Response.json({
        case_id: "00000000-0000-4000-8000-000000000023",
        program_id: "00000000-0000-4000-8000-000000000024",
        group_id: "00000000-0000-4000-8000-000000000025",
        member_id: "00000000-0000-4000-8000-000000000026",
        rotation_number: 2,
        state: "response_window",
        notice_available_at: "2026-12-15T09:00:00Z",
        response_due_at: "2026-12-22T09:00:00Z",
        response: null,
        approved_offices: [],
        eligible_offices: [],
      });
    });
    const api = createMgrMemberNoticesApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
    await expect(api.readDisciplineNotice(noticeId)).resolves.toMatchObject({ state: "response_window" });
    expect(() => api.readDisciplineNotice("not-a-notice")).toThrow();
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("binds savings authorization to the exact notice, account, limit and agreed terms", async () => {
    const body = {
      savings_account_id: accountId,
      maximum_minor: 2_000,
      expires_at: "2026-12-27T20:59:59.000Z",
      terms_digest: "a".repeat(64),
      wallet_pin: "123456",
      accept_terms: true as const,
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(`https://api.example/api/v1/client/grow/merry-go-round/savings-recovery-notices/${noticeId}/mandate`);
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("fixture-mandate-key");
      expect(JSON.parse(String(init?.body))).toEqual(body);
      return Response.json({
        notice_id: "00000000-0000-4000-8000-000000000027",
        inbox_id: noticeId,
        obligation_id: "00000000-0000-4000-8000-000000000028",
        savings_account_id: accountId,
        maximum_minor: String(body.maximum_minor),
        terms_digest: body.terms_digest,
        published_at: "2026-12-14T09:00:00Z",
        eligible_at: "2026-12-15T09:00:00Z",
        expires_at: body.expires_at,
        mandate_id: "00000000-0000-4000-8000-000000000029",
        authorized_at: "2026-12-15T09:00:00Z",
        revoked_at: null,
        applied: false,
      }, { status: 201 });
    });
    const api = createMgrMemberNoticesApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
    await expect(api.authorizeSavingsRecovery(noticeId, body, "fixture-mandate-key")).resolves.toMatchObject({
      authorized_at: "2026-12-15T09:00:00Z",
    });
  });

  it("rejects a malformed terms notice before an acceptance can be reviewed", async () => {
    const api = createMgrMemberNoticesApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json({ amount_minor: "not money", terms_digest: "bad" })),
    }));
    await expect(api.readRotationTerms(noticeId)).rejects.toMatchObject({ code: "response_invalid" });
  });
});
