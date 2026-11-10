import type { OpenApiOperations } from "@undugu/contracts";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createApiClient, createAuthenticationApi } from "./index";

type Operations = OpenApiOperations;
type AuthenticationApi = ReturnType<typeof createAuthenticationApi>;

const challenge = {
  challenge_id: "11111111-1111-4111-8111-111111111111",
  challenge_token: "c".repeat(43),
  purpose: "login_totp",
  required_factor: "totp",
  expires_at: "2026-11-04T09:05:00Z",
} satisfies Operations["/api/v1/auth/login"]["post"]["responses"]["200"];

function transport(path: string, body: unknown, response: unknown) {
  const fetchImpl = vi.fn<typeof fetch>(async (input, options) => {
    expect(input).toBe(`https://api.example${path}`);
    expect(options?.method).toBe("POST");
    expect(options?.body).toBe(JSON.stringify(body));
    const headers = new Headers(options?.headers);
    expect(headers.get("Authorization")).toBeNull();
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("Accept")).toBe("application/json");
    return Response.json(response);
  });
  return {
    api: createAuthenticationApi(
      createApiClient({ baseUrl: "https://api.example/", fetchImpl }),
    ),
    fetchImpl,
  };
}

describe.each(["client", "admin"] as const)(
  "%s authentication transport",
  (audience) => {
    const capabilities =
      audience === "client"
        ? ["member.home.read", "memberships.read_self", "organizations.read"]
        : [
            "assignments.grant.group_leader",
            "assignments.read",
            "assignments.revoke.group_leader",
            "audit.read",
            "invitations.create",
            "kyc.review",
            "memberships.manage",
            "memberships.read",
            "organizations.create",
            "organizations.read",
          ];
    const context = {
      kind: audience === "client" ? "membership" : "admin_assignment",
      id: "22222222-2222-4222-8222-222222222222",
    } satisfies Operations["/api/v1/auth/login/complete"]["post"]["requestBody"]["context"];
    const preview = {
      user_id: "33333333-3333-4333-8333-333333333333",
      audience,
      expires_at: challenge.expires_at,
      missing_gates: ["current_legal"],
      ready: false,
      allowed_actions: [
        "logout",
        "discover_contexts",
        "accept_legal",
        "complete_login",
      ],
      legal_documents: [
        {
          id: "44444444-4444-4444-8444-444444444444",
          document_type: "terms_of_service",
          version: "2026-11",
          content_hash: "a".repeat(64),
          title: "Terms",
          content: "Current terms",
          published_at: "2026-11-01T00:00:00Z",
        },
      ],
      contexts: [
        {
          reference: context,
          role: audience === "client" ? "member" : "cbo_admin",
          organization_id: "55555555-5555-4555-8555-555555555555",
          organization_name: "Synthetic organization",
          organization_kind: "cbo",
          capabilities,
        },
      ],
      next_cursor: "66666666-6666-4666-8666-666666666666",
      preferred_context: null,
      selected_context: null,
    } satisfies Operations["/api/v1/auth/login/contexts"]["post"]["responses"]["200"];
    const pair = {
      session_id: "77777777-7777-4777-8777-777777777777",
      user_id: preview.user_id,
      audience,
      purpose: "business",
      expires_at: "2026-11-04T09:15:00Z",
      role: audience === "client" ? "member" : "cbo_admin",
      organization_id: "55555555-5555-4555-8555-555555555555",
      organization_name: "Synthetic organization",
      membership_id: audience === "client" ? context.id : null,
      assignment_id: audience === "admin" ? context.id : null,
      platform_grant_id: null,
      capabilities,
      access_token: "a".repeat(43),
      token_type: "Bearer",
      refresh_token: `uvr1_${"r".repeat(43)}`,
      refresh_expires_at:
        audience === "client" ? "2026-11-11T09:00:00Z" : "2026-11-04T09:30:00Z",
      refresh_absolute_expires_at:
        audience === "client" ? "2026-12-04T09:00:00Z" : "2026-11-04T21:00:00Z",
      family_id: "88888888-8888-4888-8888-888888888888",
    } satisfies Operations["/api/v1/auth/refresh"]["post"]["responses"]["200"];

    it("posts credentials with the requested audience and returns the challenge", async () => {
      const body = {
        audience,
        email: "synthetic@example.test",
        password: "private-password",
      };
      const { api, fetchImpl } = transport(
        "/api/v1/auth/login",
        body,
        challenge,
      );
      await expect(api.login(body)).resolves.toEqual(challenge);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it("posts the challenge and preserves a leading-zero authenticator code", async () => {
      const body = {
        audience,
        challenge_token: challenge.challenge_token,
        code: "001234",
      };
      const response = {
        challenge_id: challenge.challenge_id,
        proof_token: "p".repeat(43),
        purpose: "login_selection",
        expires_at: challenge.expires_at,
        preview,
      } satisfies Operations["/api/v1/auth/login/totp"]["post"]["responses"]["200"];
      const { api, fetchImpl } = transport(
        "/api/v1/auth/login/totp",
        body,
        response,
      );
      await expect(api.proveTotp(body)).resolves.toEqual(response);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it("posts pagination and proof in the body and returns current context choices", async () => {
      const body = {
        audience,
        proof_token: "p".repeat(43),
        cursor: preview.next_cursor,
        limit: 25,
      };
      const { api, fetchImpl } = transport(
        "/api/v1/auth/login/contexts",
        body,
        preview,
      );
      await expect(api.contexts(body)).resolves.toEqual(preview);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it("posts the selected context and legal acceptance and returns the real pair without a receipt", async () => {
      const body = {
        audience,
        proof_token: "p".repeat(43),
        context,
        legal_acceptances: [
          {
            document_id: "44444444-4444-4444-8444-444444444444",
            document_type: "terms_of_service",
            version: "2026-11",
            content_hash: "a".repeat(64),
            accepted: true,
          },
        ],
      } satisfies Operations["/api/v1/auth/login/complete"]["post"]["requestBody"];
      const { api, fetchImpl } = transport(
        "/api/v1/auth/login/complete",
        body,
        pair,
      );
      const response = await api.complete(body);
      expect(response).toEqual(pair);
      expect(response).not.toHaveProperty("receipt_id");
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it("posts refresh credentials in the body and returns the rotated pair unchanged", async () => {
      const body = { audience, refresh_token: `uvr1_${"o".repeat(43)}` };
      const { api, fetchImpl } = transport("/api/v1/auth/refresh", body, pair);
      const response = await api.refresh(body);
      expect(response).toEqual(pair);
      expect(response).not.toHaveProperty("receipt_id");
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });
  },
);

it("lists and revokes only the caller's sessions through the protected client", async () => {
  const sessionId = "11111111-1111-4111-8111-111111111111";
  const fetchImpl = vi.fn<typeof fetch>(async (input, options) => {
    const url = new URL(String(input));
    const headers = new Headers(options?.headers);
    expect(headers.get("Authorization")).toBe(`Bearer ${"a".repeat(43)}`);
    if (url.pathname === "/api/v1/auth/sessions") {
      expect(options?.method).toBe("GET");
      expect(url.searchParams.get("audience")).toBe("client");
      return Response.json({ items: [], next_cursor: null });
    }
    expect(url.pathname).toBe(`/api/v1/auth/sessions/${sessionId}/revoke`);
    expect(options?.method).toBe("POST");
    expect(options?.body).toBe(JSON.stringify({ audience: "client" }));
    return new Response(null, { status: 204 });
  });
  const api = createAuthenticationApi(
    createApiClient({ baseUrl: "https://api.example", fetchImpl }),
    createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    }),
  );
  await expect(api.ownSessions("client")).resolves.toEqual({
    items: [],
    next_cursor: null,
  });
  await api.revokeSession(sessionId, "client");
  expect(fetchImpl).toHaveBeenCalledTimes(2);
  expect(() => api.revokeSession("bad/path", "client")).toThrow(
    "Invalid session identifier.",
  );
});

describe("authentication failures", () => {
  const operations: [string, (api: AuthenticationApi) => Promise<unknown>][] = [
    [
      "login",
      (api) =>
        api.login({
          audience: "client",
          email: "synthetic@example.test",
          password: "private-password",
        }),
    ],
    [
      "proveTotp",
      (api) =>
        api.proveTotp({
          audience: "client",
          challenge_token: challenge.challenge_token,
          code: "001234",
        }),
    ],
    [
      "contexts",
      (api) =>
        api.contexts({ audience: "client", proof_token: "p".repeat(43) }),
    ],
    [
      "complete",
      (api) =>
        api.complete({
          audience: "client",
          proof_token: "p".repeat(43),
          context: {
            kind: "membership",
            id: "22222222-2222-4222-8222-222222222222",
          },
        }),
    ],
    [
      "refresh",
      (api) =>
        api.refresh({
          audience: "client",
          refresh_token: `uvr1_${"o".repeat(43)}`,
        }),
    ],
  ];

  it.each(operations)(
    "preserves structured %s denials and redacts nested credential payloads",
    async (_, invoke) => {
      const fetchImpl = vi.fn<typeof fetch>(async () =>
        Response.json(
          {
            error: {
              code: "authentication_denied",
              message: "Authentication denied.",
              request_id: "request-123",
            },
            details: [
              {
                password: "private-password",
                challenge_token: challenge.challenge_token,
                proof_token: "p".repeat(43),
                code: "001234",
                access_token: "a".repeat(43),
                refresh_token: `uvr1_${"o".repeat(43)}`,
              },
            ],
          },
          { status: 403 },
        ),
      );
      const api = createAuthenticationApi(
        createApiClient({ baseUrl: "https://api.example", fetchImpl }),
      );
      const error: unknown = await invoke(api).catch(
        (failure: unknown) => failure,
      );
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        status: 403,
        code: "authentication_denied",
        requestId: "request-123",
        message: "Authentication denied.",
      });
      if (!(error instanceof ApiError))
        throw new Error("Expected an API error");
      expect(error.payload).toEqual({
        error: {
          code: "[REDACTED]",
          message: "Authentication denied.",
          request_id: "request-123",
        },
        details: [
          {
            password: "[REDACTED]",
            challenge_token: "[REDACTED]",
            proof_token: "[REDACTED]",
            code: "[REDACTED]",
            access_token: "[REDACTED]",
            refresh_token: "[REDACTED]",
          },
        ],
      });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );

  it.each(operations)(
    "does not retry %s after a lost response",
    async (_, invoke) => {
      const failure = new TypeError("Network request failed");
      const fetchImpl = vi.fn<typeof fetch>(async () => {
        throw failure;
      });
      const api = createAuthenticationApi(
        createApiClient({ baseUrl: "https://api.example", fetchImpl }),
      );
      await expect(invoke(api)).rejects.toBe(failure);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );
});
