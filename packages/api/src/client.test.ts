import { describe, expect, it, vi } from "vitest";
import { ApiError, createApiClient } from "./client";
describe("FastAPI transport boundary", () => {
  it("uses an opaque bearer only on API-owned routes", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('{"ok":true}'));
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "opaque-proof",
    });
    await client.get("/api/v1/onboarding/client/state");
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://api.example/api/v1/onboarding/client/state",
    );
    expect(
      new Headers(fetchImpl.mock.calls[0]?.[1]?.headers).get("Authorization"),
    ).toBe("Bearer opaque-proof");
    await expect(client.get("/api/auth/login/")).rejects.toThrow("API-owned");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
  it("retains structured error codes and redacts proof and code values", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: "verification_invalid",
              message: "Try again",
              request_id: "request-1",
            },
            proof: "secret",
            code: "123456",
          }),
          { status: 422 },
        ),
      ),
    });
    try {
      await client.post(
        "/api/v1/onboarding/client/email-verification/confirm",
        {},
      );
      throw new Error("Expected error");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        code: "verification_invalid",
        requestId: "request-1",
        message: "Try again",
        status: 422,
      });
      expect(JSON.stringify(error)).not.toContain("secret");
      expect(JSON.stringify(error)).not.toContain("123456");
    }
  });
  it("does not leak malformed server bodies or retry failed commands", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response("private server details", { status: 503 }),
      );
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
    });
    await expect(
      client.post("/api/v1/auth/register", {}),
    ).rejects.toMatchObject({ status: 503 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

it("redacts one-time security material in structured failures", async () => {
  const client = createApiClient({
    baseUrl: "https://api.example",
    fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        {
          error: { code: "rejected", message: "Retry" },
          codes: ["one-time-recovery-material"],
          otpauth_uri: "otpauth://totp/Undugu?secret=private-seed",
          confirmation: "654321",
        },
        { status: 422 },
      ),
    ),
  });
  try {
    await client.post("/api/v1/onboarding/client/totp/confirm", {});
    throw new Error("Expected failure");
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    const serialized = JSON.stringify(error);
    expect(serialized).not.toContain("one-time-recovery-material");
    expect(serialized).not.toContain("private-seed");
    expect(serialized).not.toContain("654321");
  }
});

it("uploads private image bytes without JSON conversion and encodes a bounded revision query", async () => {
  const fetchImpl = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ revision: 2 }));
  const client = createApiClient({
    baseUrl: "https://api.example",
    fetchImpl,
    accessTokenProvider: async () => "opaque",
  });
  const image = new Blob([new Uint8Array([137, 80, 78, 71])], {
    type: "image/png",
  });
  await client.putBinary(
    "/api/v1/onboarding/client/kyc/documents/passport",
    image,
    { query: { expected_revision: 1 } },
  );
  const [url, options] = fetchImpl.mock.calls[0]!;
  expect(url).toBe(
    "https://api.example/api/v1/onboarding/client/kyc/documents/passport?expected_revision=1",
  );
  expect(options?.body).toBe(image);
  expect(new Headers(options?.headers).get("Content-Type")).toBe("image/png");
  expect(new Headers(options?.headers).get("Authorization")).toBe(
    "Bearer opaque",
  );
  await expect(client.putBinary("/api/auth/upload/", image)).rejects.toThrow(
    "API-owned",
  );
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

it("sends native ArrayBuffer image bytes directly with an explicit supported media type", async () => {
  const fetchImpl = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ revision: 1 }));
  const client = createApiClient({ baseUrl: "https://api.example", fetchImpl });
  const bytes = new Uint8Array([137, 80, 78, 71]).buffer;
  await client.putBinary(
    "/api/v1/onboarding/client/kyc/documents/passport",
    bytes,
    { headers: { "Content-Type": "image/png" } },
  );
  expect(fetchImpl.mock.calls[0]?.[1]?.body).toBe(bytes);
  expect(() =>
    client.putBinary("/api/v1/onboarding/client/kyc/documents/passport", bytes),
  ).toThrow("content type");
});
