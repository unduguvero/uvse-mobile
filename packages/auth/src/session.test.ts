import { describe, expect, it } from "vitest";
import {
  createMobileSessionManager,
  createMemorySessionStorage,
} from "./session";
const continuation = {
  access_token: "Abc-def_" + "x".repeat(35),
  audience: "client" as const,
  purpose: "onboarding" as const,
  expires_at: "2030-01-01T00:15:00Z",
  session_id: "00000000-0000-4000-8000-000000000001",
  user_id: "00000000-0000-4000-8000-000000000002",
};
const clock = () => Date.parse("2030-01-01T00:00:00Z");
describe("restricted continuation sessions", () => {
  it("preserves the opaque proof and server expiry without JWT decoding", async () => {
    const storage = createMemorySessionStorage();
    const manager = createMobileSessionManager(storage, "client", clock);
    await manager.set(continuation);
    expect(await manager.getAccessToken()).toBe(continuation.access_token);
    expect(await manager.get()).toEqual(continuation);
  });
  it("clears expired credentials without inventing refresh authority", async () => {
    const storage = createMemorySessionStorage(continuation);
    const manager = createMobileSessionManager(storage, "client", () =>
      Date.parse(continuation.expires_at),
    );
    expect(await manager.get()).toBeNull();
    expect(await storage.get()).toBeNull();
  });
  it("rejects a different audience and unpersistable recovery purpose", async () => {
    const storage = createMemorySessionStorage();
    const manager = createMobileSessionManager(storage, "admin", clock);
    await expect(manager.set(continuation)).rejects.toThrow(
      "Invalid mobile",
    );
    await storage.set({
      ...continuation,
      audience: "admin",
      purpose: "activation_recovery",
    });
    expect(await manager.get()).toBeNull();
  });
  it("discards legacy refresh pairs and malformed expiry", async () => {
    const storage = createMemorySessionStorage({
      accessToken: "old",
      refreshToken: "old",
    });
    const manager = createMobileSessionManager(storage, "client", clock);
    expect(await manager.get()).toBeNull();
    await storage.set({ ...continuation, expires_at: "invalid" });
    expect(await manager.get()).toBeNull();
  });
  it("fences a delayed native write and serializes old/new provider mutations", async () => {
    let release!: () => void;
    let started!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const entered = new Promise<void>((resolve) => {
      started = resolve;
    });
    const memory = createMemorySessionStorage();
    let first = true;
    const storage = {
      ...memory,
      async set(value: unknown) {
        if (first) {
          first = false;
          started();
          await gate;
        }
        await memory.set(value);
      },
    };
    const old = createMobileSessionManager(storage, "client", clock);
    const next = createMobileSessionManager(storage, "client", clock);
    let current = true;
    const pending = old.set(continuation, () => current);
    await entered;
    current = false;
    const removal = old.clear();
    const replacement = next.set({
      ...continuation,
      access_token: "B".repeat(43),
    });
    release();
    await Promise.all([pending, removal, replacement]);
    expect(await next.getAccessToken()).toBe("B".repeat(43));
  });
  it("removes a write whose operation was invalidated during SecureStore I/O", async () => {
    let release!: () => void;
    let started!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const entered = new Promise<void>((resolve) => {
      started = resolve;
    });
    const memory = createMemorySessionStorage();
    const manager = createMobileSessionManager(
      {
        ...memory,
        async set(value) {
          started();
          await gate;
          await memory.set(value);
        },
      },
      "client",
      clock,
    );
    let current = true;
    const pending = manager.set(continuation, () => current);
    await entered;
    current = false;
    release();
    await pending;
    expect(await memory.get()).toBeNull();
  });
});

it("persists a business bearer using only the canonical credential fields and rejects recovery challenges", async () => {
  const storage = createMemorySessionStorage();
  const manager = createMobileSessionManager(storage, "client", () => Date.parse("2026-01-01T00:00:00Z"));
  const business = { access_token: "B".repeat(43), session_id: "00000000-0000-4000-8000-000000000001", user_id: "00000000-0000-4000-8000-000000000002", audience: "client", purpose: "business", expires_at: "2099-01-01T00:00:00Z", role: "member", recovery_codes: ["never-persist"] };
  await manager.set(business);
  expect(await storage.get()).toEqual({ access_token: business.access_token, session_id: business.session_id, user_id: business.user_id, audience: "client", purpose: "business", expires_at: business.expires_at });
  await expect(manager.set({ ...business, purpose: "activation_recovery" })).rejects.toThrow("Invalid");
});

it("retains only a bound confirmation key/version across restart and expired setup credentials", async () => {
  const storage = createMemorySessionStorage(continuation);
  const manager = createMobileSessionManager(storage, "client", clock);
  await manager.prepareConfirmation({ key: "a-safe-confirmation-key", state_version: 5 });
  const restarted = createMobileSessionManager(storage, "client", () => Date.parse(continuation.expires_at) + 1);
  expect((await restarted.get())?.confirmation).toEqual({ key: "a-safe-confirmation-key", state_version: 5 });
  expect(await restarted.getAccessToken()).toBeNull();
  await restarted.set({ ...continuation, purpose: "business", expires_at: "2099-01-01T00:00:00Z" });
  expect(await storage.get()).not.toHaveProperty("confirmation");
});
