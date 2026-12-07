import { describe, expect, it } from "vitest";
import { ApiError, createApiClient, createOnboardingApi } from "./index";

describe("onboarding response contracts", () => {
  it("rejects a malformed onboarding state response", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: async () => Response.json({ user_id: "not-a-uuid" }),
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createOnboardingApi(client, client);

    await expect(api.state("client")).rejects.toMatchObject({
      code: "response_invalid",
      status: 200,
    });
  });
});

describe("business profile avatar transport", () => {
  it.each(["admin", "client"] as const)("sends private multipart image bytes with the expected %s avatar revision", async (audience) => {
    const image = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const avatar = { id: "00000000-0000-4000-8000-000000000071", version: 4, media_type: "image/png", byte_length: image.length, width: 32, height: 32, updated_at: "2026-11-30T19:00:00Z" };
    const client = createApiClient({
      baseUrl: "https://api.example",
      accessTokenProvider: async () => "B".repeat(43),
      fetchImpl: async (url, init) => {
        const request = new Request(url, init);
        expect(new URL(request.url).pathname).toBe(`/api/v1/${audience}/profile/avatar`);
        expect(request.headers.get("Authorization")).toBe(`Bearer ${"B".repeat(43)}`);
        if (request.method === "PUT") {
          const form = await request.formData();
          expect(form.get("expected_revision")).toBe("3");
          const file = form.get("image");
          expect(file).toBeInstanceOf(Blob);
          if (!(file instanceof Blob)) throw new Error("Missing multipart image");
          expect(file.type).toBe("image/png");
          expect(new Uint8Array(await file.arrayBuffer())).toEqual(image);
          return Response.json(avatar);
        }
        expect(request.method).toBe("DELETE");
        expect(new URL(request.url).searchParams.get("expected_revision")).toBe("4");
        return Response.json({ version: 5 });
      },
    });
    const api = createOnboardingApi(client, client);
    await expect(api.uploadBusinessProfileAvatar(audience, 3, { body: image.buffer, contentType: "image/png" }, "00000000-0000-4000-8000-000000000072")).resolves.toEqual(avatar);
    await expect(api.removeBusinessProfileAvatar(audience, 4)).resolves.toEqual({ version: 5 });
  });
});
