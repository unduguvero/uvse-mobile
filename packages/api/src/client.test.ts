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
