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
