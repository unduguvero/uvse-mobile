import { describe, expect, it, vi } from "vitest";
import {
  createMemorySessionStorage,
  createMobileSessionManager,
  type MobileSessionStorage,
  type StoredBusinessPair,
} from "./session";

const now = Date.parse("2030-01-01T00:00:00Z");
const pair: StoredBusinessPair = {
  access_token: "A".repeat(43),
  audience: "client",
  purpose: "business",
  expires_at: "2030-01-01T00:15:00Z",
  session_id: "00000000-0000-4000-8000-000000000001",
  user_id: "00000000-0000-4000-8000-000000000002",
  refresh_token: `uvr1_${"R".repeat(43)}`,
  refresh_expires_at: "2030-01-02T00:00:00Z",
  refresh_absolute_expires_at: "2030-02-01T00:00:00Z",
  family_id: "00000000-0000-4000-8000-000000000003",
  selected_context: {
    kind: "membership",
    id: "00000000-0000-4000-8000-000000000004",
  },
};
const replacement = {
  ...pair,
  access_token: "B".repeat(43),
  refresh_token: `uvr1_${"S".repeat(43)}`,
};
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
const manager = (storage: MobileSessionStorage) =>
  createMobileSessionManager(storage, "client", () => now);

describe("shared storage epochs and one-use reservations", () => {
  it("captures an access read epoch before queueing, so replacement invalidates waiting reads", async () => {
    const entered = deferred(),
      release = deferred();
    const memory = createMemorySessionStorage(pair);
    let first = true;
    const sessions = manager({
      ...memory,
      async get() {
        if (first) {
          first = false;
          entered.resolve();
          await release.promise;
        }
        return memory.get();
      },
    });
    sessions.beginEpoch();
    const oldRead = sessions.get();
    await entered.promise;
    const waitingAccess = sessions.getAccessToken();
    sessions.beginEpoch();
    release.resolve();
    expect(await oldRead).toBeNull();
    expect(await waitingAccess).toBeNull();
    expect(await sessions.getAccessToken()).toBe(pair.access_token);
  });

  it("consumes a reservation on a failed save instead of allowing a second adoption", async () => {
    const memory = createMemorySessionStorage(pair);
    let fail = true;
    const sessions = manager({
      ...memory,
      async set(value) {
        await memory.set(value);
        if (fail) {
          fail = false;
          throw new Error("Native write failed.");
        }
      },
    });
    const epoch = sessions.beginEpoch();
    const reservation = await sessions.consumeForRefresh(
      pair,
      epoch,
      () => true,
    );
    if (!reservation) throw new Error("Expected reservation");
    await expect(
      sessions.commitRefresh(reservation, replacement, () => true),
    ).rejects.toThrow("Native write failed");
    expect(await memory.get()).toBeNull();
    expect(
      await sessions.commitRefresh(reservation, replacement, () => true),
    ).toBe(false);
  });

  it("removes an invalidated write before allowing a newer manager to save", async () => {
    const entered = deferred(),
      release = deferred();
    const memory = createMemorySessionStorage();
    let first = true;
    const storage = {
      ...memory,
      async set(value: unknown) {
        if (first) {
          first = false;
          entered.resolve();
          await release.promise;
        }
        await memory.set(value);
      },
    };
    const old = manager(storage),
      next = manager(storage);
    const epoch = old.beginEpoch();
    const writing = old.set(pair, () => true, epoch);
    await entered.promise;
    const nextEpoch = next.beginEpoch();
    const clearing = old.clearIfCurrent(epoch, () => true);
    const saving = next.set(replacement, () => true, nextEpoch);
    release.resolve();
    expect(await writing).toBe(false);
    expect(await clearing).toBe(false);
    expect(await saving).toBe(true);
    expect(await memory.get()).toEqual(replacement);
  });

  it("cannot reserve or dispatch refresh when durable removal fails", async () => {
    const memory = createMemorySessionStorage(pair);
    const sessions = manager({
      ...memory,
      clear: async () => {
        throw new Error("Native delete failed.");
      },
    });
    const epoch = sessions.beginEpoch();
    const refresh = vi.fn();
    await expect(
      (async () => {
        const reserved = await sessions.consumeForRefresh(
          pair,
          epoch,
          () => true,
        );
        if (reserved) refresh();
      })(),
    ).rejects.toThrow("Native delete failed");
    expect(refresh).not.toHaveBeenCalled();
    expect(await memory.get()).toEqual(pair);
  });

  it("reports failed invalidated-write cleanup and lets a newer write enter afterwards", async () => {
    const entered = deferred(),
      release = deferred();
    const memory = createMemorySessionStorage();
    let failClear = true,
      first = true;
    const storage = {
      ...memory,
      async set(value: unknown) {
        if (first) {
          first = false;
          entered.resolve();
          await release.promise;
        }
        await memory.set(value);
      },
      async clear() {
        if (failClear) {
          failClear = false;
          throw new Error("Cleanup failed.");
        }
        await memory.clear();
      },
    };
    const old = manager(storage),
      next = manager(storage);
    const epoch = old.beginEpoch();
    const writing = old.set(pair, () => true, epoch);
    await entered.promise;
    const rejection = expect(writing).rejects.toThrow("Cleanup failed");
    const nextEpoch = next.beginEpoch();
    const saving = next.set(replacement, () => true, nextEpoch);
    release.resolve();
    await rejection;
    expect(await saving).toBe(true);
    expect(await memory.get()).toEqual(replacement);
  });

  it("checks the complete predecessor and does not hold the queue after consumption", async () => {
    const memory = createMemorySessionStorage(pair),
      sessions = manager(memory);
    const epoch = sessions.beginEpoch();
    expect(
      await sessions.consumeForRefresh(replacement, epoch, () => true),
    ).toBeNull();
    const reservation = await sessions.consumeForRefresh(
      pair,
      epoch,
      () => true,
    );
    if (!reservation) throw new Error("Expected reservation");
    expect(await sessions.get()).toBeNull();
    expect(
      await sessions.commitRefresh(reservation, replacement, () => true),
    ).toBe(true);
    expect(await sessions.commitRefresh(reservation, pair, () => true)).toBe(
      false,
    );
    expect(await memory.get()).toEqual(replacement);
  });
});

it("failed writes clean only their own bytes and retain an untouched predecessor", async () => {
  const memory = createMemorySessionStorage(pair);
  const sessions = manager({
    ...memory,
    set: async () => {
      throw new Error("Write never started.");
    },
  });
  sessions.beginEpoch();
  await expect(sessions.set(replacement)).rejects.toThrow(
    "Write never started",
  );
  expect(await memory.get()).toEqual(pair);
});

it("stores the entire canonical pair in the existing single native key across manager restart", async () => {
  const { createSecureSessionStorage } = await import("./mobile-secure-store");
  const native = new Map<string, string>();
  const storage = createSecureSessionStorage(
    {
      getItemAsync: async (key) => native.get(key) ?? null,
      setItemAsync: async (key, value) => {
        native.set(key, value);
      },
      deleteItemAsync: async (key) => {
        native.delete(key);
      },
    },
    "client",
  );
  const sessions = manager(storage);
  const epoch = sessions.beginEpoch();
  await sessions.set(
    { ...pair, receipt_id: "never-persist", password: "never-persist" },
    () => true,
    epoch,
  );
  expect([...native.keys()]).toEqual(["uvse.continuation.v1.client"]);
  expect(JSON.parse(native.get("uvse.continuation.v1.client")!)).toEqual(pair);
  const restarted = manager(storage);
  restarted.beginEpoch();
  expect(await restarted.get()).toEqual(pair);
});

it("retains an identical predecessor when a same-value native set throws before writing", async () => {
  const memory = createMemorySessionStorage();
  let fail = false;
  const sessions = manager({
    ...memory,
    set: async (value) => {
      if (fail) throw new Error("No write occurred.");
      await memory.set(value);
    },
  });
  sessions.beginEpoch();
  await sessions.set(pair);
  fail = true;
  await expect(sessions.set(pair)).rejects.toThrow("No write occurred");
  expect(await memory.get()).toEqual(pair);
});

it("retains a bound confirmation when its identical durable retry fails before writing", async () => {
  const intent = { key: "confirmation-retry-key", state_version: 1 };
  const continuation = {
    access_token: pair.access_token,
    audience: "client",
    purpose: "onboarding",
    session_id: pair.session_id,
    user_id: pair.user_id,
    expires_at: pair.expires_at,
    confirmation: intent,
  };
  const memory = createMemorySessionStorage();
  let fail = false;
  const sessions = manager({
    ...memory,
    set: async (value) => {
      if (fail) throw new Error("No write occurred.");
      await memory.set(value);
    },
  });
  sessions.beginEpoch();
  await sessions.set(continuation);
  fail = true;
  await expect(sessions.prepareConfirmation(intent)).rejects.toThrow(
    "No write occurred",
  );
  expect(await memory.get()).toEqual(continuation);
});

it("removes a successful same-value write when its owner is invalidated during native I/O", async () => {
  const entered = deferred(),
    release = deferred();
  const memory = createMemorySessionStorage(pair);
  const sessions = manager({
    ...memory,
    async set(value) {
      entered.resolve();
      await release.promise;
      await memory.set(value);
    },
  });
  sessions.beginEpoch();
  const saving = sessions.set(pair);
  await entered.promise;
  sessions.beginEpoch();
  release.resolve();
  expect(await saving).toBe(false);
  expect(await memory.get()).toBeNull();
});

it("does not start a write if a newer epoch wins during the prewrite snapshot read", async () => {
  const entered = deferred(),
    release = deferred();
  const memory = createMemorySessionStorage(pair);
  const set = vi.fn(async (value: unknown) => {
    await memory.set(value);
  });
  const sessions = manager({
    ...memory,
    set,
    async get() {
      entered.resolve();
      await release.promise;
      return memory.get();
    },
  });
  const epoch = sessions.beginEpoch();
  const saving = sessions.set(replacement, () => true, epoch);
  await entered.promise;
  sessions.beginEpoch();
  release.resolve();
  expect(await saving).toBe(false);
  expect(set).not.toHaveBeenCalled();
  expect(await memory.get()).toEqual(pair);
});
