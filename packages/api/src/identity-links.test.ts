import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createIdentityLinksApi } from "./identity-links";

const requestId = "00000000-0000-4000-8000-000000000001";

describe("verified-person identity link transport", () => {
  it("uses audience-specific authenticated, uncached link routes", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"c".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      if (url.pathname.endsWith("/pending")) {
        expect(url.pathname).toBe("/api/v1/admin/identity-links/pending");
        expect(url.searchParams.get("limit")).toBe("10");
        return Response.json({ items: [] });
      }
      expect(url.pathname).toBe(`/api/v1/client/identity-links/${requestId}/accept`);
      expect(init?.method).toBe("POST");
      return Response.json({ completed: true });
    });
    const api = createIdentityLinksApi(
      createApiClient({
        baseUrl: "https://api.example",
        fetchImpl,
        accessTokenProvider: async () => "c".repeat(43),
      }),
    );
    await expect(api.listPending("admin", 10)).resolves.toEqual({ items: [] });
    await expect(api.accept("client", requestId)).resolves.toEqual({ completed: true });
    expect(() => api.accept("client", "invalid")).toThrow("Invalid identity link request.");
    expect(() => api.listPending("admin", 51)).toThrow("Invalid identity link page size.");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
