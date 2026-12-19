import { describe, expect, it, vi } from "vitest";
import {
  ApiError,
  createApiClient,
  createAuthenticationApi,
} from "@undugu/api";
import {
  businessPair,
  createMemorySessionStorage,
  createMobileSessionManager,
  type MobileSessionStorage,
} from "@undugu/auth";
import { createCredentialLifecycle } from "./credential-lifecycle";

const now = Date.parse("2030-01-01T00:00:00Z");
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const original = {
  access_token: "A".repeat(43),
  token_type: "Bearer" as const,
  refresh_token: `uvr1_${"R".repeat(43)}`,
  family_id: id(1),
  session_id: id(2),
  user_id: id(3),
  audience: "client" as const,
  purpose: "business" as const,
  expires_at: "2029-12-31T23:59:59Z",
  refresh_expires_at: "2030-01-02T00:00:00Z",
  refresh_absolute_expires_at: "2030-02-01T00:00:00Z",
  role: "member",
  organization_id: id(4),
  organization_name: "Group",
  membership_id: id(5),
  assignment_id: null,
  platform_grant_id: null,
  capabilities: ["old"],
};
const renewed = {
  ...original,
  access_token: "B".repeat(43),
  refresh_token: `uvr1_${"S".repeat(43)}`,
  expires_at: "2030-01-01T00:15:00Z",
  capabilities: ["current"],
};
function stored(value = original) {
  return businessPair(
    value,
    { audience: "client", user_id: id(3) },
    now - 60_000,
  );
}
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function setup(
  options: {
    storage?: MobileSessionStorage;
    fetchImpl?: typeof fetch;
    clock?: () => number;
  } = {},
) {
  const storage = options.storage ?? createMemorySessionStorage(stored());
  const manager = createMobileSessionManager(
    storage,
    "client",
    options.clock ?? (() => now),
  );
  const fetchImpl =
    options.fetchImpl ??
    vi.fn<typeof fetch>().mockResolvedValue(Response.json(renewed));
  const authentication = createAuthenticationApi(
    createApiClient({ baseUrl: "https://api.example", fetchImpl }),
  );
  const lifecycle = createCredentialLifecycle({
    audience: "client",
    sessionManager: manager,
    refresh: authentication.refresh,
    now: options.clock ?? (() => now),
  });
  const owner = lifecycle.attach(),
    generation = lifecycle.beginGeneration(owner);
  return { lifecycle, owner, generation, storage, manager, fetchImpl };
}

describe("native credential lifecycle", () => {
  it("single-flights real public refresh, preconsumes the pair, and waits for durable replacement", async () => {
    const network = deferred<Response>(),
      writing = deferred<void>(),
      release = deferred<void>();
    const memory = createMemorySessionStorage(stored());
    const storage = {
      ...memory,
      async set(value: unknown) {
        writing.resolve();
        await release.promise;
        await memory.set(value);
      },
    };
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockImplementation(async (_url, init) => {
        expect(await memory.get()).toBeNull();
        expect(new Headers(init?.headers).has("Authorization")).toBe(false);
        expect(JSON.parse(String(init?.body))).toEqual({
          audience: "client",
          refresh_token: original.refresh_token,
        });
        return network.promise;
      });
    const x = setup({ storage, fetchImpl });
    await x.lifecycle.restore(x.owner, x.generation);
    let resolved = 0;
    const a = x.lifecycle.getRequestCredential().then((value) => {
      resolved++;
      return value;
    });
    const b = x.lifecycle.getRequestCredential().then((value) => {
      resolved++;
      return value;
    });
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
    expect(await x.manager.get()).toBeNull(); // network does not hold storage queue
    network.resolve(Response.json(renewed));
    await writing.promise;
    expect(resolved).toBe(0);
    release.resolve();
    const credentials = await Promise.all([a, b]);
    expect(credentials[0]?.accessToken).toBe(renewed.access_token);
    expect(credentials[1]?.revision).toBe(credentials[0]?.revision);
    expect(await memory.get()).toEqual(stored(renewed));
    expect(x.lifecycle.snapshot(x.owner).business?.capabilities).toEqual([
      "current",
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("refreshes a short-lived Admin access token through the Admin public refresh audience", async () => {
    const shortAdmin = {
      ...original,
      audience: "admin" as const,
      expires_at: "2030-01-01T00:00:20Z",
      refresh_expires_at: "2030-01-01T00:15:00Z",
      refresh_absolute_expires_at: "2030-01-01T12:00:00Z",
      role: "group_leader",
      organization_id: id(4),
      organization_name: "Group",
      membership_id: null,
      assignment_id: id(5),
    };
    const renewedAdmin = {
      ...shortAdmin,
      access_token: "C".repeat(43),
      refresh_token: `uvr1_${"T".repeat(43)}`,
      expires_at: "2030-01-01T00:05:00Z",
      refresh_expires_at: "2030-01-01T00:20:00Z",
    };
    const initial = businessPair(
      shortAdmin,
      { audience: "admin", user_id: id(3) },
      now,
    );
    const storage = createMemorySessionStorage(initial);
    const manager = createMobileSessionManager(storage, "admin", () => now);
    const fetchImpl = vi.fn<typeof fetch>(async (_url, init) => {
      expect(new Headers(init?.headers).has("Authorization")).toBe(false);
      expect(JSON.parse(String(init?.body))).toEqual({
        audience: "admin",
        refresh_token: shortAdmin.refresh_token,
      });
      return Response.json(renewedAdmin);
    });
    const authentication = createAuthenticationApi(
      createApiClient({ baseUrl: "https://api.example", fetchImpl }),
    );
    const lifecycle = createCredentialLifecycle({
      audience: "admin",
      sessionManager: manager,
      refresh: authentication.refresh,
      now: () => now,
    });
    const owner = lifecycle.attach();
    const generation = lifecycle.beginGeneration(owner);
    await lifecycle.restore(owner, generation);

    const credential = await lifecycle.getRequestCredential();

    expect(credential?.accessToken).toBe(renewedAdmin.access_token);
    expect(lifecycle.snapshot(owner).business).toMatchObject({
      audience: "admin",
      role: "group_leader",
      assignment_id: id(5),
      expires_at: renewedAdmin.expires_at,
    });
    expect(await storage.get()).toEqual(
      businessPair(renewedAdmin, { audience: "admin", user_id: id(3) }, now, initial),
    );
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("leaves no restart replay credential after dispatch and before a lost response", async () => {
    const network = deferred<Response>();
    const fetchImpl = vi.fn<typeof fetch>().mockReturnValue(network.promise);
    const x = setup({ fetchImpl });
    await x.lifecycle.restore(x.owner, x.generation);
    const old = x.lifecycle.getRequestCredential().catch(() => null);
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
    x.lifecycle.detach(x.owner);
    const restarted = setup({ storage: x.storage });
    await restarted.lifecycle.restore(restarted.owner, restarted.generation);
    expect(await restarted.lifecycle.getRequestCredential()).toBeNull();
    network.resolve(Response.json(renewed));
    expect(await old).toBeNull();
    expect(await x.storage.get()).toBeNull();
    expect(restarted.fetchImpl).not.toHaveBeenCalled();
  });

  it.each([403, 429, 503])(
    "never retries or retains a spent family after refresh %i",
    async (status) => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          Response.json(
            { error: { code: "refresh_rejected", message: "Rejected" } },
            { status },
          ),
        );
      const x = setup({ fetchImpl });
      await x.lifecycle.restore(x.owner, x.generation);
      await expect(x.lifecycle.getRequestCredential()).rejects.toThrow(
        "Sign in again",
      );
      await expect(x.lifecycle.getRequestCredential()).rejects.toThrow(
        "Sign in again",
      );
      expect(x.lifecycle.snapshot(x.owner).kind).toBe("fresh_login_required");
      expect(await x.storage.get()).toBeNull();
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );

  it("sends zero refresh requests when native pre-dispatch deletion fails", async () => {
    const memory = createMemorySessionStorage(stored());
    const x = setup({
      storage: {
        ...memory,
        clear: async () => {
          throw new Error("Delete failed");
        },
      },
    });
    await x.lifecycle.restore(x.owner, x.generation);
    await expect(x.lifecycle.getRequestCredential()).rejects.toThrow();
    expect(x.fetchImpl).not.toHaveBeenCalled();
    expect(x.lifecycle.snapshot(x.owner).kind).toBe("fresh_login_required");
  });

  it.each([
    { family_id: id(99) },
    { membership_id: id(99) },
    { user_id: id(99) },
    { session_id: id(99) },
    { refresh_absolute_expires_at: "2030-03-01T00:00:00Z" },
    { refresh_token: original.refresh_token },
    { expires_at: "2029-01-01T00:00:00Z" },
  ])("discards malformed rotation lineage %j", async (change) => {
    const x = setup({
      fetchImpl: vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ ...renewed, ...change })),
    });
    await x.lifecycle.restore(x.owner, x.generation);
    await expect(x.lifecycle.getRequestCredential()).rejects.toThrow(
      "Sign in again",
    );
    expect(await x.storage.get()).toBeNull();
    expect(x.lifecycle.snapshot(x.owner).business).toBeNull();
  });

  it("cannot publish unsaved rotated credentials", async () => {
    const memory = createMemorySessionStorage(stored());
    const x = setup({
      storage: {
        ...memory,
        set: async () => {
          throw new Error("Save failed");
        },
      },
    });
    await x.lifecycle.restore(x.owner, x.generation);
    await expect(x.lifecycle.getRequestCredential()).rejects.toThrow(
      "Sign in again",
    );
    expect(await memory.get()).toBeNull();
    expect(x.lifecycle.snapshot(x.owner).kind).toBe("fresh_login_required");
  });

  it.each(["clear", "new generation", "detach", "new owner"])(
    "fences delayed refresh success after %s",
    async (action) => {
      const network = deferred<Response>();
      const fetchImpl = vi.fn<typeof fetch>().mockReturnValue(network.promise);
      const x = setup({ fetchImpl });
      await x.lifecycle.restore(x.owner, x.generation);
      const old = x.lifecycle.getRequestCredential().catch(() => null);
      await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
      if (action === "clear") await x.lifecycle.clear(x.owner, x.generation);
      else if (action === "new generation") {
        const generation = x.lifecycle.beginGeneration(x.owner);
        await x.lifecycle.adoptBusiness(
          x.owner,
          generation,
          { ...renewed, user_id: id(8), session_id: id(9), family_id: id(10) },
          id(8),
        );
      } else if (action === "detach") x.lifecycle.detach(x.owner);
      else x.lifecycle.attach();
      network.resolve(Response.json(renewed));
      await old;
      expect(await x.storage.get()).toEqual(
        action === "new generation"
          ? expect.objectContaining({ user_id: id(8) })
          : null,
      );
      expect(x.lifecycle.snapshot(x.owner).business?.user_id).not.toBe(id(3));
    },
  );

  it("pins real transport error revision so an older 401 cannot clear rotation", async () => {
    let time = now;
    const live = { ...original, expires_at: "2030-01-01T00:05:00Z" };
    const x = setup({
      storage: createMemorySessionStorage(stored(live)),
      clock: () => time,
    });
    await x.lifecycle.restore(x.owner, x.generation);
    const response = deferred<Response>();
    const protectedFetch = vi
      .fn<typeof fetch>()
      .mockReturnValue(response.promise);
    const protectedClient = createApiClient({
      baseUrl: "https://api.example",
      accessTokenProvider: x.lifecycle.getRequestCredential,
      fetchImpl: protectedFetch,
    });
    const oldError = protectedClient
      .get("/api/v1/auth/session")
      .catch((error: unknown) => error);
    await vi.waitFor(() => expect(protectedFetch).toHaveBeenCalledTimes(1));
    const oldRevision = x.lifecycle.snapshot(x.owner).revision;
    time += 5 * 60_000;
    const fresh = await x.lifecycle.getRequestCredential();
    response.resolve(
      Response.json(
        { error: { code: "expired", message: "Expired" } },
        { status: 401 },
      ),
    );
    const failure = await oldError;
    if (!(failure instanceof ApiError) || !failure.requestCredentialRevision)
      throw new Error("Expected tagged 401");
    expect(failure.requestCredentialRevision).toBe(oldRevision);
    expect(fresh?.revision).not.toBe(oldRevision);
    expect(
      await x.lifecycle.rejectUnauthorized(
        x.owner,
        x.generation,
        failure.requestCredentialRevision,
      ),
    ).toBe(false);
    expect(await x.storage.get()).toEqual(stored(renewed));
    expect(
      await x.lifecycle.rejectUnauthorized(
        x.owner,
        x.generation,
        fresh!.revision,
      ),
    ).toBe(true);
    expect(await x.storage.get()).toBeNull();
  });

  it("fences a previously resolved request credential synchronously at generation change", async () => {
    const x = setup({ storage: createMemorySessionStorage(stored(renewed)) });
    await x.lifecycle.restore(x.owner, x.generation);
    const lease = await x.lifecycle.getRequestCredential();
    x.lifecycle.beginGeneration(x.owner);
    expect(() => lease?.assertCurrent()).toThrow("superseded");
  });

  it("does not repeatedly rotate a live access at the absolute deadline", async () => {
    const absolute = "2030-01-01T00:00:20Z";
    const value = {
      ...original,
      expires_at: absolute,
      refresh_expires_at: absolute,
      refresh_absolute_expires_at: absolute,
    };
    const x = setup({ storage: createMemorySessionStorage(stored(value)) });
    await x.lifecycle.restore(x.owner, x.generation);
    expect((await x.lifecycle.getRequestCredential())?.accessToken).toBe(
      original.access_token,
    );
    expect((await x.lifecycle.getRequestCredential())?.accessToken).toBe(
      original.access_token,
    );
    expect(x.fetchImpl).not.toHaveBeenCalled();
  });

  it("returns immutable safe snapshots and never notifies a detached owner", async () => {
    const x = setup();
    const notify = vi.fn();
    x.lifecycle.subscribe(x.owner, notify);
    await x.lifecycle.adoptBusiness(
      x.owner,
      x.generation,
      { ...renewed, password: "never-visible" },
      id(3),
    );
    const snapshot = x.lifecycle.snapshot(x.owner);
    expect(JSON.stringify(snapshot)).not.toMatch(
      /access_token|refresh_token|never-visible|family_id/,
    );
    expect(Object.isFrozen(snapshot.business?.capabilities)).toBe(true);
    const count = notify.mock.calls.length;
    x.lifecycle.detach(x.owner);
    const owner = x.lifecycle.attach(),
      generation = x.lifecycle.beginGeneration(owner);
    await x.lifecycle.restore(owner, generation);
    expect(notify).toHaveBeenCalledTimes(count);
  });
});
