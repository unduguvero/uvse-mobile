import { describe, expect, it, vi } from "vitest";
import {
  createSecureStoreTokenStorage,
  createWebTokenStorage,
  type SecureStoreLike,
} from "./mobile-secure-store";

describe("mobile secure store adapter", () => {
  it("persists token pairs in SecureStore-compatible storage", async () => {
    const backing = new Map<string, string>();
    const secureStore: SecureStoreLike = {
      deleteItemAsync: vi.fn(async (key) => {
        backing.delete(key);
      }),
      getItemAsync: vi.fn(async (key) => backing.get(key) ?? null),
      setItemAsync: vi.fn(async (key, value) => {
        backing.set(key, value);
      }),
    };
    const storage = createSecureStoreTokenStorage(secureStore);

    await storage.set({
      accessToken: "access",
      refreshToken: "refresh",
      expiresAt: 123,
    });

    expect(await storage.get()).toEqual({
      accessToken: "access",
      refreshToken: "refresh",
      expiresAt: 123,
    });

    await storage.clear();
    expect(await storage.get()).toBeNull();
  });

  it("uses web storage without calling native SecureStore methods", async () => {
    const backing = new Map<string, string>();
    const webStorage = {
      getItem: vi.fn((key: string) => backing.get(key) ?? null),
      removeItem: vi.fn((key: string) => {
        backing.delete(key);
      }),
      setItem: vi.fn((key: string, value: string) => {
        backing.set(key, value);
      }),
    };
    const storage = createWebTokenStorage(webStorage);

    await storage.set({
      accessToken: "web-access",
      refreshToken: "web-refresh",
      expiresAt: 456,
    });

    expect(await storage.get()).toEqual({
      accessToken: "web-access",
      refreshToken: "web-refresh",
      expiresAt: 456,
    });
    await storage.clear();

    expect(webStorage.setItem).toHaveBeenCalledOnce();
    expect(webStorage.removeItem).toHaveBeenCalledWith("undugu.auth.tokens");
    expect(await storage.get()).toBeNull();
  });

  it("keeps app and onboarding token pairs in isolated storage keys", async () => {
    const backing = new Map<string, string>();
    const secureStore: SecureStoreLike = {
      deleteItemAsync: vi.fn(async (key) => {
        backing.delete(key);
      }),
      getItemAsync: vi.fn(async (key) => backing.get(key) ?? null),
      setItemAsync: vi.fn(async (key, value) => {
        backing.set(key, value);
      }),
    };
    const clientStorage = createSecureStoreTokenStorage(secureStore, {
      key: "undugu.auth.tokens.client",
    });
    const onboardingStorage = createSecureStoreTokenStorage(secureStore, {
      key: "undugu.auth.tokens.onboarding",
    });

    await clientStorage.set({
      accessToken: "client-access",
      refreshToken: "client-refresh",
      expiresAt: 123,
    });
    await onboardingStorage.set({
      accessToken: "onboarding-access",
      refreshToken: "onboarding-refresh",
      expiresAt: 456,
    });

    await clientStorage.clear();

    expect(await clientStorage.get()).toBeNull();
    expect(await onboardingStorage.get()).toMatchObject({
      accessToken: "onboarding-access",
      refreshToken: "onboarding-refresh",
    });
  });
});
