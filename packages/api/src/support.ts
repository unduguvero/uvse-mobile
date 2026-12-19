import type { createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;

export type SupportMessage = {
  message_id: string;
  sender: "member" | "support";
  body: string;
  created_at: string;
};

export type SupportCaseSummary = {
  case_id: string;
  subject?: string;
  state: "open" | "closed";
  version: number;
  created_at: string;
  updated_at: string;
};

export type SupportCaseDetail = SupportCaseSummary & {
  subject: string;
  messages: SupportMessage[];
  messages_next_cursor: string | null;
};

export type SupportCasePage = {
  items: SupportCaseSummary[];
  next_cursor: string | null;
};

type SupportCaseCreate = { subject: string; body: string };
type SupportMessageCreate = { body: string; expected_version: number };
type SupportCaseStatusChange = {
  state: "open" | "closed";
  expected_version: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertCaseId(value: string) {
  if (!UUID.test(value)) throw new Error("Invalid support case identifier.");
}

function assertPage(cursor: string | undefined, limit: number) {
  if (cursor !== undefined && (cursor.length < 1 || cursor.length > 512))
    throw new Error("Invalid support case cursor.");
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new Error("Invalid support case page size.");
}

function assertIdempotencyKey(key: string) {
  if (key.length < 16 || key.length > 128)
    throw new Error("Invalid support case idempotency key.");
}

function assertExpectedVersion(version: number) {
  if (!Number.isInteger(version) || version < 1)
    throw new Error("Invalid support case revision.");
}

/** Protected, no-store transport for the in-app support queue. */
export function createSupportApi(protectedClient: ApiClient) {
  const root = (audience: "client" | "admin") => `/api/v1/${audience}/support/cases`;
  return {
    listCases(
      audience: "client" | "admin",
      options: { cursor?: string; limit?: number; state?: "open" | "closed" } = {},
    ) {
      const limit = options.limit ?? 25;
      assertPage(options.cursor, limit);
      if (options.state && audience !== "admin")
        throw new Error("Only the support queue can filter case state.");
      return protectedClient.request<SupportCasePage>(root(audience), {
        query: {
          ...(options.cursor ? { cursor: options.cursor } : {}),
          limit,
          ...(options.state ? { state: options.state } : {}),
        },
        cache: "no-store",
      });
    },
    readCase(
      audience: "client" | "admin",
      caseId: string,
      options: { messagesCursor?: string; messagesLimit?: number } = {},
    ) {
      assertCaseId(caseId);
      assertPage(options.messagesCursor, options.messagesLimit ?? 50);
      return protectedClient.request<SupportCaseDetail>(
        `${root(audience)}/${caseId}`,
        {
          query: {
            messages_limit: options.messagesLimit ?? 50,
            ...(options.messagesCursor ? { messages_cursor: options.messagesCursor } : {}),
          },
          cache: "no-store",
        },
      );
    },
    createClientCase(body: SupportCaseCreate, idempotencyKey: string) {
      assertIdempotencyKey(idempotencyKey);
      if (!body.subject.trim() || !body.body.trim())
        throw new Error("A support case needs a subject and message.");
      return protectedClient.request<SupportCaseDetail>(root("client"), {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body,
        cache: "no-store",
      });
    },
    reply(
      audience: "client" | "admin",
      caseId: string,
      body: SupportMessageCreate,
      idempotencyKey: string,
    ) {
      assertCaseId(caseId);
      assertIdempotencyKey(idempotencyKey);
      assertExpectedVersion(body.expected_version);
      if (!body.body.trim()) throw new Error("A support reply cannot be empty.");
      return protectedClient.request<SupportCaseDetail>(
        `${root(audience)}/${caseId}/messages`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
    changeAdminCaseState(
      caseId: string,
      body: SupportCaseStatusChange,
      idempotencyKey: string,
    ) {
      assertCaseId(caseId);
      assertIdempotencyKey(idempotencyKey);
      assertExpectedVersion(body.expected_version);
      if (body.state !== "open" && body.state !== "closed")
        throw new Error("Invalid support case state.");
      return protectedClient.request<SupportCaseDetail>(
        `${root("admin")}/${caseId}/status`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
          cache: "no-store",
        },
      );
    },
  };
}
