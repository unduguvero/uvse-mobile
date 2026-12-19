import { beforeAll, describe, expect, it, vi } from "vitest";
import * as SecureStore from "expo-secure-store";
import { businessPair, createMemorySessionStorage } from "@undugu/auth";
import type { BusinessSessionResponse } from "@undugu/contracts";

vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: "test",
}));
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));

let createMobileServices: typeof import("./services").createMobileServices;
beforeAll(async () => {
  vi.stubGlobal("__DEV__", true);
  ({ createMobileServices } = await import("./services"));
});

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("mobile protected transport", () => {
  it("keeps native staging credentials separate when installed over production", async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
    const production = createMobileServices("client", {
      baseUrl: "https://uvse-production-api.hcode.site",
    });
    await production.sessionManager.get();
    expect(SecureStore.getItemAsync).toHaveBeenLastCalledWith(
      "uvse.continuation.v1.client",
    );

    vi.mocked(SecureStore.deleteItemAsync).mockClear();
    const staging = createMobileServices("client", {
      baseUrl: "https://uvse-staging-api.hcode.site",
    });
    await staging.sessionManager.get();
    const scopedKey = "api.https_3a__2f__2f_uvse-staging-api.hcode.site.uvse.continuation.v1.client";
    expect(SecureStore.getItemAsync).toHaveBeenLastCalledWith(scopedKey);
    await staging.sessionManager.clear();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(scopedKey);
    expect(
      vi.mocked(SecureStore.deleteItemAsync).mock.calls.every(([key]) =>
        key.startsWith("api.https_3a__2f__2f_uvse-staging-api.hcode.site."),
      ),
    ).toBe(true);
  });

  it("rotates a nearly expired business pair before protected requests", async () => {
    const now = Date.now();
    const deadline = (offset: number) => new Date(now + offset).toISOString();
    const initial: BusinessSessionResponse = {
      access_token: "A".repeat(43),
      token_type: "Bearer",
      refresh_token: `uvr1_${"R".repeat(43)}`,
      family_id: uuid(1),
      session_id: uuid(2),
      user_id: uuid(3),
      audience: "client",
      purpose: "business",
      expires_at: deadline(10_000),
      refresh_expires_at: deadline(3_600_000),
      refresh_absolute_expires_at: deadline(86_400_000),
      role: "member",
      organization_id: uuid(4),
      organization_name: "QA organization",
      membership_id: uuid(5),
      assignment_id: null,
      platform_grant_id: null,
      capabilities: ["profile.read"],
      receipt_id: uuid(6),
    };
    const renewed: BusinessSessionResponse = {
      ...initial,
      access_token: "B".repeat(43),
      refresh_token: `uvr1_${"S".repeat(43)}`,
      expires_at: deadline(900_000),
      refresh_expires_at: deadline(3_600_000),
      capabilities: ["profile.read"],
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      if (url.pathname === "/api/v1/auth/refresh") {
        expect(init?.method).toBe("POST");
        expect(headers.has("Authorization")).toBe(false);
        expect(JSON.parse(String(init?.body))).toEqual({
          audience: "client",
          refresh_token: initial.refresh_token,
        });
        const { receipt_id: _receiptId, ...refreshResponse } = renewed;
        return Response.json(refreshResponse);
      }
      expect(url.pathname).toBe("/api/v1/auth/sessions");
      expect(url.searchParams.get("audience")).toBe("client");
      expect(headers.get("Authorization")).toBe(
        `Bearer ${renewed.access_token}`,
      );
      return Response.json({ items: [], next_cursor: null });
    });
    const services = createMobileServices("client", {
      baseUrl: "https://api.example",
      fetchImpl,
      storage: createMemorySessionStorage(),
    });
    const saved = await services.sessionManager.set(
      businessPair(initial, { audience: "client", user_id: initial.user_id }, now),
    );
    expect(saved).toBe(true);

    await expect(services.authentication.ownSessions("client")).resolves.toEqual({
      items: [],
      next_cursor: null,
    });
    await expect(services.sessionManager.get()).resolves.toMatchObject({
      access_token: renewed.access_token,
      refresh_token: renewed.refresh_token,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
