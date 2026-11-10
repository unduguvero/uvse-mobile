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

it("downloads scoped private images without caching or accepting other content", async () => {
  const bytes = new Uint8Array([137, 80, 78, 71]).buffer;
  const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
    new Response(bytes, {
      headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
    }),
  );
  const client = createApiClient({
    baseUrl: "https://api.example",
    fetchImpl,
    accessTokenProvider: async () => "reviewer-token",
  });
  await expect(
    client.getBinary("/api/v1/kyc/admin/documents/asset-id"),
  ).resolves.toEqual({ data: bytes, mediaType: "image/png" });
  const [url, options] = fetchImpl.mock.calls[0]!;
  expect(url).toBe("https://api.example/api/v1/kyc/admin/documents/asset-id");
  expect(options?.cache).toBe("no-store");
  expect(options?.redirect).toBe("error");
  expect(new Headers(options?.headers).get("Accept")).toBe(
    "image/jpeg, image/png",
  );
  expect(new Headers(options?.headers).get("Authorization")).toBe(
    "Bearer reviewer-token",
  );

  const invalid = createApiClient({
    baseUrl: "https://api.example",
    fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
      new Response("not private image", {
        headers: { "Content-Type": "text/html" },
      }),
    ),
  });
  await expect(
    invalid.getBinary("/api/v1/kyc/admin/documents/asset-id"),
  ).rejects.toMatchObject({ code: "private_document_invalid" });
});

it.each(["json", "binary"])(
  "fences structured credentials immediately before %s dispatch",
  async (kind) => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({}));
    const revision = Symbol();
    let current = true;
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => {
        queueMicrotask(() => {
          current = false;
        });
        return {
          accessToken: "private-token",
          revision,
          assertCurrent() {
            if (!current) throw new Error("Superseded operation.");
          },
        };
      },
    });
    await expect(
      kind === "json"
        ? client.post("/api/v1/auth/logout", {})
        : client.putBinary(
            "/api/v1/documents/image",
            new Blob(["bytes"], { type: "image/png" }),
          ),
    ).rejects.toThrow("Superseded");
    expect(fetchImpl).not.toHaveBeenCalled();
  },
);
it("attaches only an opaque nonenumerable revision to protected errors without retry", async () => {
  const revision = Symbol();
  const fetchImpl = vi
    .fn<typeof fetch>()
    .mockResolvedValue(
      Response.json(
        { error: { code: "denied", message: "Denied" } },
        { status: 401 },
      ),
    );
  const client = createApiClient({
    baseUrl: "https://api.example",
    fetchImpl,
    accessTokenProvider: async () => ({
      accessToken: "private-token",
      revision,
      assertCurrent() {},
    }),
  });
  const failure = await client
    .post("/api/v1/auth/logout", {})
    .catch((failure: unknown) => failure);
  expect(failure).toBeInstanceOf(ApiError);
  expect((failure as ApiError).requestCredentialRevision).toBe(revision);
  expect(Object.keys(failure as object)).not.toContain(
    "requestCredentialRevision",
  );
  expect(JSON.stringify(failure)).not.toContain("private-token");
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

it("pins the revision at dispatch even when the provider later replaces its lease revision", async () => {
  const dispatched = Symbol(),
    newer = Symbol();
  const credential = {
    accessToken: "private-access-proof",
    revision: dispatched,
    assertCurrent() {},
  };
  const client = createApiClient({
    baseUrl: "https://api.example",
    accessTokenProvider: async () => credential,
    fetchImpl: vi.fn<typeof fetch>().mockImplementation(async () => {
      credential.revision = newer;
      return Response.json(
        {
          error: { code: "expired", message: "Expired" },
          nested: {
            access_token: "private-access-proof",
            refresh_token: "private-refresh-proof",
          },
        },
        { status: 401 },
      );
    }),
  });
  const failure: unknown = await client
    .get("/api/v1/auth/session")
    .catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(ApiError);
  if (!(failure instanceof ApiError)) throw new Error("Expected API failure");
  expect(failure.requestCredentialRevision).toBe(dispatched);
  expect(JSON.stringify(failure)).not.toContain("private-access-proof");
  expect(JSON.stringify(failure)).not.toContain("private-refresh-proof");
});

it.each(["json", "binary"])(
  "sends one structured bearer and retains its revision for malformed %s responses",
  async (kind) => {
    const revision = Symbol();
    const checks: string[] = [];
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockImplementation(async (_url, options) => {
        checks.push("fetch");
        expect(new Headers(options?.headers).get("Authorization")).toBe(
          "Bearer private-access-proof",
        );
        return new Response("private response body", { status: 401 });
      });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => ({
        accessToken: "private-access-proof",
        revision,
        assertCurrent() {
          checks.push("assert");
        },
      }),
    });
    const failure: unknown = await (
      kind === "json"
        ? client.post("/api/v1/auth/logout", {})
        : client.putBinary(
            "/api/v1/documents/image",
            new Blob(["private bytes"], { type: "image/png" }),
          )
    ).catch((error: unknown) => error);
    expect(checks).toEqual(["assert", "fetch"]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    if (!(failure instanceof ApiError)) throw new Error("Expected API failure");
    expect(failure.requestCredentialRevision).toBe(revision);
    expect(JSON.stringify(failure)).not.toMatch(/private/);
  },
);

it("leaves public failures untagged", async () => {
  const client = createApiClient({
    baseUrl: "https://api.example",
    fetchImpl: vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({}, { status: 401 })),
  });
  const failure: unknown = await client
    .get("/api/v1/auth/session")
    .catch((error: unknown) => error);
  expect(failure).not.toHaveProperty("requestCredentialRevision");
});
