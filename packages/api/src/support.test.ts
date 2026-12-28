import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createSupportApi } from "./support";

const caseId = "00000000-0000-4000-8000-000000000021";
const cursor = "opaque-support-cursor";
const key = "support-case-reply-retry-key";
const detail = {
  case_id: caseId,
  subject: "Synthetic mobile access question",
  state: "open",
  version: 2,
  created_at: "2026-12-15T08:00:00Z",
  updated_at: "2026-12-15T08:10:00Z",
  messages: [{
    message_id: "00000000-0000-4000-8000-000000000022",
    sender: "support",
    body: "Synthetic support response",
    created_at: "2026-12-15T08:10:00Z",
  }],
  messages_next_cursor: null,
};

function makeApi(fetchImpl: typeof fetch) {
  return createSupportApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl,
    accessTokenProvider: async () => "synthetic-access-token",
  }));
}

describe("support case transport", () => {
  it("reads metadata-only Admin queue pages with state and opaque cursor", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(
        `https://api.example/api/v1/admin/support/cases?cursor=${cursor}&limit=25&state=open`,
      );
      expect(init?.cache).toBe("no-store");
      expect(init?.method ?? "GET").toBe("GET");
      return Response.json({
        items: [{
          case_id: caseId,
          state: "open",
          version: 1,
          created_at: "2026-12-15T08:00:00Z",
          updated_at: "2026-12-15T08:00:00Z",
        }],
        next_cursor: null,
      });
    });
    await expect(makeApi(fetchImpl).listCases("admin", { cursor, state: "open" }))
      .resolves.toMatchObject({ items: [{ case_id: caseId }], next_cursor: null });
  });

  it("reads bounded message pages and uses the opaque older-message cursor", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(
        `https://api.example/api/v1/client/support/cases/${caseId}?messages_limit=50&messages_cursor=${cursor}`,
      );
      expect(init?.cache).toBe("no-store");
      return Response.json(detail);
    });
    await expect(makeApi(fetchImpl).readCase("client", caseId, {
      messagesCursor: cursor,
      messagesLimit: 50,
    })).resolves.toMatchObject({ case_id: caseId, messages: detail.messages });
  });

  it("opens a Client case with the first member message and a stable idempotency key", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe("/api/v1/client/support/cases");
      expect(init?.method).toBe("POST");
      expect(init?.cache).toBe("no-store");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(key);
      expect(JSON.parse(String(init?.body))).toEqual({
        subject: "Synthetic support question",
        body: "Synthetic first message",
      });
      return Response.json(detail, { status: 201 });
    });
    await expect(makeApi(fetchImpl).createClientCase({
      subject: "Synthetic support question",
      body: "Synthetic first message",
    }, key)).resolves.toMatchObject({ case_id: caseId, subject: detail.subject });
  });

  it("keeps idempotency and expected revision on replies and status changes", async () => {
    const requests: { path: string; method: string | undefined; key: string | null; body: unknown }[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      requests.push({
        path: new URL(String(input)).pathname,
        method: init?.method,
        key: new Headers(init?.headers).get("Idempotency-Key"),
        body: JSON.parse(String(init?.body)),
      });
      return Response.json(detail);
    });
    const api = makeApi(fetchImpl);
    await api.reply("client", caseId, { body: "Synthetic follow-up", expected_version: 2 }, key);
    await api.changeAdminCaseState(caseId, { state: "closed", expected_version: 2 }, key);
    expect(requests).toEqual([
      {
        path: `/api/v1/client/support/cases/${caseId}/messages`,
        method: "POST",
        key,
        body: { body: "Synthetic follow-up", expected_version: 2 },
      },
      {
        path: `/api/v1/admin/support/cases/${caseId}/status`,
        method: "POST",
        key,
        body: { state: "closed", expected_version: 2 },
      },
    ]);
  });

  it("rejects invalid case identifiers and page bounds before network access", () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const api = makeApi(fetchImpl);
    expect(() => api.readCase("client", "../other")).toThrow("Invalid support case identifier.");
    expect(() => api.listCases("admin", { limit: 101 })).toThrow("Invalid support case page size.");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
