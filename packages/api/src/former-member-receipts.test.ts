import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createFormerMemberReceiptsApi } from "./former-member-receipts";

const uuid = "00000000-0000-4000-8000-000000000001";
const challengeToken = "C".repeat(43);
const accessToken = "A".repeat(43);

describe("former-member receipt transport", () => {
  it("keeps sign-in Client-only and uses the short-lived token for receipt, dispute, and logout calls", async () => {
    const calls: Array<{ url: URL; init: RequestInit; headers: Headers }> = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input, init = {}) => {
      const url = new URL(String(input));
      const headers = new Headers(init.headers);
      calls.push({ url, init, headers });
      if (url.pathname.endsWith("/login"))
        return Response.json({
          challenge_id: uuid,
          challenge_token: challengeToken,
          purpose: "login_totp",
          required_factor: "totp",
          expires_at: new Date(Date.now() + 60_000).toISOString(),
        });
      if (url.pathname.endsWith("/login/totp"))
        return Response.json({
          session_id: uuid,
          purpose: "former_member",
          access_token: accessToken,
          expires_at: new Date(Date.now() + 60_000).toISOString(),
        });
      if (url.pathname.endsWith("/receipts"))
        return Response.json({ items: [], next_cursor: null });
      if (url.pathname.endsWith(`/transfer-disputes/${uuid}`))
        return Response.json({
          dispute_id: uuid,
          amount_minor: "1234",
          currency: "KES",
          opened_at: "2026-12-15T10:30:00Z",
          state: "pending",
        });
      if (url.pathname.endsWith("/logout")) return new Response(null, { status: 204 });
      throw new Error(`Unexpected request ${url.pathname}`);
    });
    const api = createFormerMemberReceiptsApi(
      createApiClient({ baseUrl: "https://api.example", fetchImpl }),
    );

    const challenge = await api.beginLogin({
      email: "former@example.test",
      password: "test-only-password",
    });
    expect(challenge.purpose).toBe("login_totp");
    expect(calls[0]?.url.pathname).toBe("/api/v1/auth/former-member/login");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      audience: "client",
      email: "former@example.test",
      password: "test-only-password",
    });
    expect(calls[0]?.headers.has("Authorization")).toBe(false);

    const session = await api.completeLogin(challenge.challenge_token, "123456");
    expect(session.purpose).toBe("former_member");
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({
      audience: "client",
      challenge_token: challengeToken,
      code: "123456",
    });
    expect(calls[1]?.headers.has("Authorization")).toBe(false);

    await api.readReceipts(session.access_token, uuid, 25);
    expect(calls[2]?.url.pathname).toBe("/api/v1/client/former-member/receipts");
    expect(calls[2]?.url.searchParams.get("cursor")).toBe(uuid);
    expect(calls[2]?.url.searchParams.get("limit")).toBe("25");
    expect(calls[2]?.headers.get("Authorization")).toBe(
      `Bearer ${session.access_token}`,
    );
    expect(calls[2]?.init.cache).toBe("no-store");

    const dispute = await api.readDispute(session.access_token, uuid);
    expect(dispute).toMatchObject({ dispute_id: uuid, state: "pending" });
    expect(calls[3]?.url.pathname).toBe(
      `/api/v1/client/former-member/transfer-disputes/${uuid}`,
    );
    expect(calls[3]?.init.method).toBe("GET");
    expect(calls[3]?.headers.get("Authorization")).toBe(
      `Bearer ${session.access_token}`,
    );
    expect(calls[3]?.init.cache).toBe("no-store");

    await api.logout(session.access_token);
    expect(calls[4]?.url.pathname).toBe("/api/v1/auth/former-member/logout");
    expect(calls[4]?.headers.get("Authorization")).toBe(
      `Bearer ${session.access_token}`,
    );
    expect(calls[4]?.init.body).toBeUndefined();
  });

  it("rejects malformed explicit credentials, page cursors, and page sizes locally", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const api = createFormerMemberReceiptsApi(
      createApiClient({ baseUrl: "https://api.example", fetchImpl }),
    );

    expect(() => api.readReceipts("token\r\nInjected: yes")).toThrow(
      "Invalid former member access credential.",
    );
    expect(() => api.readReceipts(accessToken, "not-a-uuid")).toThrow(
      "Invalid former member receipt cursor.",
    );
    expect(() => api.readReceipts(accessToken, undefined, 101)).toThrow(
      "Invalid former member receipt page size.",
    );
    expect(() => api.readDispute(accessToken, "not-a-uuid")).toThrow(
      "Invalid former member dispute reference.",
    );
    expect(() => api.completeLogin("challenge", "123456")).toThrow(
      "Invalid former member sign-in challenge.",
    );
    expect(() => api.completeLogin(challengeToken, "12345")).toThrow(
      "Invalid authenticator code format.",
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("submits only the selected receipt dispute reason and safely replays the exact request", async () => {
    const calls: Array<{ url: URL; init: RequestInit; headers: Headers }> = [];
    const response = {
      dispute_id: "00000000-0000-4000-8000-000000000050",
      amount_minor: "12345",
      currency: "KES",
      opened_at: "2026-12-16T10:30:00Z",
      state: "submitted",
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init = {}) => {
      calls.push({
        url: new URL(String(input)),
        init,
        headers: new Headers(init.headers),
      });
      return Response.json(response, { status: calls.length === 1 ? 201 : 200 });
    });
    const api = createFormerMemberReceiptsApi(
      createApiClient({ baseUrl: "https://api.example", fetchImpl }),
    );
    const entryId = "00000000-0000-4000-8000-000000000020";

    const first = await api.openReceiptDispute(accessToken, entryId, "incorrect_amount");
    const replay = await api.openReceiptDispute(accessToken, entryId, "incorrect_amount");

    expect(first).toEqual(response);
    expect(replay).toEqual(first);
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call.url.pathname).toBe(
        `/api/v1/client/former-member/receipts/${entryId}/transfer-dispute`,
      );
      expect(call.init.method).toBe("POST");
      expect(call.init.cache).toBe("no-store");
      expect(call.headers.get("Authorization")).toBe(`Bearer ${accessToken}`);
      expect(call.headers.get("Idempotency-Key")).toBeNull();
      expect(JSON.parse(String(call.init.body))).toEqual({ reason: "incorrect_amount" });
    }
  });

  it("rejects a malformed receipt dispute reason before sending", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const api = createFormerMemberReceiptsApi(
      createApiClient({ baseUrl: "https://api.example", fetchImpl }),
    );

    expect(() =>
      api.openReceiptDispute(accessToken, uuid, "unsupported" as never),
    ).toThrow("Invalid former member transfer dispute reason.");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
