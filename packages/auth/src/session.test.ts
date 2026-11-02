import { describe, expect, it } from "vitest";
import {
  createContinuationManager,
  createMemoryContinuationStorage,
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
    const storage = createMemoryContinuationStorage();
    const manager = createContinuationManager(storage, "client", clock);
    await manager.set(continuation);
    expect(await manager.getAccessToken()).toBe(continuation.access_token);
    expect(await manager.get()).toEqual(continuation);
  });
  it("clears expired credentials without inventing refresh authority", async () => {
    const storage = createMemoryContinuationStorage(continuation);
    const manager = createContinuationManager(storage, "client", () =>
      Date.parse(continuation.expires_at),
    );
    expect(await manager.get()).toBeNull();
    expect(await storage.get()).toBeNull();
  });
  it("rejects a different audience and business purpose", async () => {
    const storage = createMemoryContinuationStorage();
    const manager = createContinuationManager(storage, "admin", clock);
    await expect(manager.set(continuation)).rejects.toThrow(
      "Invalid continuation",
    );
    await storage.set({
      ...continuation,
      audience: "admin",
      purpose: "business",
    });
    expect(await manager.get()).toBeNull();
  });
  it("discards legacy refresh pairs and malformed expiry", async () => {
    const storage = createMemoryContinuationStorage({
      accessToken: "old",
      refreshToken: "old",
    });
    const manager = createContinuationManager(storage, "client", clock);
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
    const memory = createMemoryContinuationStorage();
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
    const old = createContinuationManager(storage, "client", clock);
    const next = createContinuationManager(storage, "client", clock);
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
    const memory = createMemoryContinuationStorage();
    const manager = createContinuationManager(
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
