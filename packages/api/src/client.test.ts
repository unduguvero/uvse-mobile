import { describe, expect, it, vi } from "vitest";
import { createApiClient, ApiError } from "./client";

describe("api client", () => {
  it("adds bearer tokens from the token manager", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ email: "member@example.com" }),
    );
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: fetchMock,
      tokenManager: {
        clear: async () => {},
        getTokens: async () => null,
        getValidAccessToken: async () => "access-token",
        setTokens: async () => {},
      },
    });

    await client.get("/api/users/profiles/me");

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.com/api/users/profiles/me",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer access-token",
        }),
      }),
    );
  });

  it("adds request-scoped headers and lets explicit headers override them", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        Response.json({ ok: true }),
    );
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: fetchMock,
      headersProvider: async () => ({
        "X-Device-Telemetry": "generated",
        "X-Request-Source": "mobile",
      }),
    });

    await client.post(
      "/api/client/onboarding/security/status",
      {},
      { headers: { "X-Device-Telemetry": "caller" } },
    );

    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers)).toEqual(
      new Headers({
        "Content-Type": "application/json",
        "X-Device-Telemetry": "caller",
        "X-Request-Source": "mobile",
      }),
    );
  });

  it("throws typed errors for failed responses", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: async () => Response.json({ detail: "Nope" }, { status: 403 }),
    });

    await expect(client.get("/api/protected")).rejects.toMatchObject({
      message: "Nope",
      status: 403,
    } satisfies Partial<ApiError>);
  });

  it("redacts sensitive failed-response payload fields before exposing ApiError", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: async () =>
        Response.json(
          {
            detail: "Invalid request",
            pin: "1234",
            recipient_details: "+254700123456",
            nested: {
              Authorization: "Bearer access-token",
              documents: [{ doc_number: "ID123456", front_image: "base64-data" }],
              otp: "654321",
            },
          },
          { status: 400 },
        ),
    });

    await expect(client.post("/api/wallets/profile/send-money", {})).rejects.toMatchObject({
      message: "Invalid request",
      payload: {
        detail: "Invalid request",
        nested: {
          Authorization: "[REDACTED]",
          documents: [{ doc_number: "[REDACTED]", front_image: "[REDACTED]" }],
          otp: "[REDACTED]",
        },
        pin: "[REDACTED]",
        recipient_details: "[REDACTED]",
      },
    } satisfies Partial<ApiError>);
  });

  it("sends FormData bodies without JSON serialization or content-type override", async () => {
    const formData = new FormData();
    formData.append("doc_number", "12345678");
    const fetchMock = vi.fn(async () => Response.json({ ok: true }));
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: fetchMock,
    });

    await client.post("/api/users/documents/upload", formData);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.com/api/users/documents/upload",
      expect.objectContaining({
        body: formData,
        headers: {},
      }),
    );
  });

  it("can return successful response status for auth challenge flows", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: async () =>
        Response.json(
          { temp_token: "two-factor-token", message: "2FA required" },
          { status: 203 },
        ),
    });

    await expect(client.requestWithMeta("/api/users/auth/login")).resolves.toEqual({
      payload: { temp_token: "two-factor-token", message: "2FA required" },
      status: 203,
    });
  });
});
