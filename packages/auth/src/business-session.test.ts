import { describe, expect, it } from "vitest";
import { safeBusinessSessionView, businessPair } from "./business-session";
import {
  createMemorySessionStorage,
  createMobileSessionManager,
} from "./session";
const now = Date.parse("2030-01-01T00:00:00Z");
const id = "00000000-0000-4000-8000-000000000001";
const response = {
  access_token: "A".repeat(43),
  token_type: "Bearer",
  refresh_token: `uvr1_${"R".repeat(43)}`,
  family_id: id,
  refresh_expires_at: "2030-01-02T00:00:00Z",
  refresh_absolute_expires_at: "2030-02-01T00:00:00Z",
  session_id: id,
  user_id: id,
  audience: "client",
  purpose: "business",
  expires_at: "2030-01-01T00:15:00Z",
  role: "member",
  organization_id: id,
  organization_name: "Group",
  membership_id: id,
  assignment_id: null,
  platform_grant_id: null,
  capabilities: ["read"],
  receipt_id: id,
};
describe("canonical business pair", () => {
  it("projects exactly safe fields and copies capabilities", () => {
    const safe = safeBusinessSessionView(
      response,
      { audience: "client", user_id: id },
      now,
    );
    expect(Object.keys(safe).sort()).toEqual(
      [
        "session_id",
        "user_id",
        "audience",
        "purpose",
        "expires_at",
        "role",
        "organization_id",
        "organization_name",
        "membership_id",
        "assignment_id",
        "platform_grant_id",
        "capabilities",
      ].sort(),
    );
    expect(safe.capabilities).not.toBe(response.capabilities);
  });
  it("persists a complete pair while expired access remains refreshable", async () => {
    const storage = createMemorySessionStorage();
    const manager = createMobileSessionManager(storage, "client", () => now);
    const pair = businessPair(
      response,
      { audience: "client", user_id: id },
      now,
    );
    await manager.set(pair);
    expect(await storage.get()).toEqual({
      access_token: response.access_token,
      audience: "client",
      purpose: "business",
      expires_at: response.expires_at,
      session_id: id,
      user_id: id,
      refresh_token: response.refresh_token,
      refresh_expires_at: response.refresh_expires_at,
      refresh_absolute_expires_at: response.refresh_absolute_expires_at,
      family_id: id,
      selected_context: { kind: "membership", id },
    });
    const restarted = createMobileSessionManager(
      storage,
      "client",
      () => now + 16 * 60_000,
    );
    expect(await restarted.get()).toEqual(pair);
    expect(await restarted.getAccessToken()).toBeNull();
  });
  it.each([
    { refresh_token: undefined },
    { refresh_expires_at: "2030-01-01T00:00:00Z" },
    { selected_context: { kind: "platform_grant", id } },
    { family_id: "bad" },
  ])("never downgrades malformed pairs %j", async (change) => {
    const manager = createMobileSessionManager(
      createMemorySessionStorage(),
      "client",
      () => now,
    );
    const pair = businessPair(
      response,
      { audience: "client", user_id: id },
      now,
    );
    await expect(manager.set({ ...pair, ...change })).rejects.toThrow(
      "Invalid",
    );
  });
  it("rejects pair fields on restricted continuations", async () => {
    const manager = createMobileSessionManager(
      createMemorySessionStorage(),
      "client",
      () => now,
    );
    await expect(
      manager.set({ ...response, purpose: "onboarding" }),
    ).rejects.toThrow("Invalid");
  });
  it.each([
    { token_type: "bearer" },
    { organization_id: null },
    { capabilities: [1] },
    { refresh_absolute_expires_at: "2029-01-01T00:00:00Z" },
    { purpose: "onboarding" },
  ])("rejects malformed wire authority %j", (change) => {
    expect(() =>
      businessPair(
        { ...response, ...change },
        { audience: "client", user_id: id },
        now,
      ),
    ).toThrow();
  });
  it("an old reservation cannot replace a newer empty epoch", async () => {
    const storage = createMemorySessionStorage();
    const old = createMobileSessionManager(storage, "client", () => now);
    const next = createMobileSessionManager(storage, "client", () => now);
    const pair = businessPair(
      response,
      { audience: "client", user_id: id },
      now,
    );
    const epoch = old.beginEpoch();
    await old.set(pair, () => true, epoch);
    const reservation = await old.consumeForRefresh(pair, epoch, () => true);
    expect(await storage.get()).toBeNull();
    next.beginEpoch();
    expect(await old.commitRefresh(reservation!, pair, () => true)).toBe(false);
    expect(await storage.get()).toBeNull();
  });
});

it("persists exactly selected context kind and ID, excluding extra secrets", async () => {
  const storage = createMemorySessionStorage();
  const manager = createMobileSessionManager(storage, "client", () => now);
  const pair = businessPair(response, { audience: "client", user_id: id }, now);
  await manager.set({
    ...pair,
    selected_context: { ...pair.selected_context, password: "never-persist" },
  });
  expect(await storage.get()).toEqual(pair);
  expect(JSON.stringify(await storage.get())).not.toContain("never-persist");
});

it.each([null, [], "membership", 123])(
  "rejects malformed selected context %j without throwing from coercion",
  async (selected_context) => {
    const storage = createMemorySessionStorage();
    const manager = createMobileSessionManager(storage, "client", () => now);
    const pair = businessPair(
      response,
      { audience: "client", user_id: id },
      now,
    );
    await expect(manager.set({ ...pair, selected_context })).rejects.toThrow(
      "Invalid mobile session",
    );
  },
);

it.each([
  { audience: "admin" },
  { user_id: "00000000-0000-4000-8000-000000000002" },
  { session_id: "00000000-0000-4000-8000-000000000002" },
  { family_id: "00000000-0000-4000-8000-000000000002" },
  { membership_id: "00000000-0000-4000-8000-000000000002" },
  { refresh_absolute_expires_at: "2030-03-01T00:00:00Z" },
  { access_token: response.access_token },
  { refresh_token: response.refresh_token },
])("pins rotation lineage and requires both tokens to change %j", (change) => {
  const predecessor = businessPair(
    response,
    { audience: "client", user_id: id },
    now,
  );
  const rotated = {
    ...response,
    access_token: "B".repeat(43),
    refresh_token: `uvr1_${"S".repeat(43)}`,
    ...change,
  };
  expect(() =>
    businessPair(
      rotated,
      { audience: "client", user_id: id },
      now,
      predecessor,
    ),
  ).toThrow();
});

it.each(["admin_assignment", "platform_grant"] as const)(
  "validates and projects the actual admin %s context",
  (kind) => {
    const value = {
      ...response,
      audience: "admin",
      membership_id: null,
      assignment_id: kind === "admin_assignment" ? id : null,
      platform_grant_id: kind === "platform_grant" ? id : null,
      role: kind === "platform_grant" ? "platform_admin" : "group_leader",
      organization_id: kind === "platform_grant" ? null : id,
      organization_name: kind === "platform_grant" ? null : "Group",
    };
    expect(
      businessPair(value, { audience: "admin", user_id: id }, now)
        .selected_context,
    ).toEqual({ kind, id });
    expect(() =>
      businessPair(
        { ...value, membership_id: id },
        { audience: "admin", user_id: id },
        now,
      ),
    ).toThrow();
  },
);

it("rejects sparse capability arrays instead of projecting missing entries", () => {
  expect(() =>
    safeBusinessSessionView(
      { ...response, capabilities: Array<string>(2) },
      { audience: "client", user_id: id },
      now,
    ),
  ).toThrow("invalid business session");
});

it("rejects array-shaped persisted records", async () => {
  const storage = createMemorySessionStorage();
  const manager = createMobileSessionManager(storage, "client", () => now);
  const pair = businessPair(response, { audience: "client", user_id: id }, now);
  await expect(manager.set(Object.assign([], pair))).rejects.toThrow(
    "Invalid mobile session",
  );
  await expect(
    manager.set({
      ...pair,
      selected_context: Object.assign([], pair.selected_context),
    }),
  ).rejects.toThrow("Invalid mobile session");
});

it.each([
  "refresh_token",
  "refresh_expires_at",
  "refresh_absolute_expires_at",
  "family_id",
  "selected_context",
])(
  "rejects every missing pair field %s and every pair hint on onboarding",
  async (key) => {
    const manager = createMobileSessionManager(
      createMemorySessionStorage(),
      "client",
      () => now,
    );
    const pair = businessPair(
      response,
      { audience: "client", user_id: id },
      now,
    );
    const partial: Record<string, unknown> = { ...pair };
    delete partial[key];
    await expect(manager.set(partial)).rejects.toThrow("Invalid");
    await expect(
      manager.set({
        access_token: response.access_token,
        expires_at: response.expires_at,
        audience: "client",
        purpose: "onboarding",
        session_id: id,
        user_id: id,
        [key]: undefined,
      }),
    ).rejects.toThrow("Invalid");
  },
);

it.each([
  { expires_at: "2030-01-03T00:00:00Z" },
  { refresh_expires_at: "2030-02-02T00:00:00Z" },
  { refresh_expires_at: "2030-01-01T00:00:00Z" },
  { refresh_absolute_expires_at: "2030-01-01T00:00:00Z" },
  { expires_at: "not-a-deadline" },
  { refresh_expires_at: "not-a-deadline" },
])(
  "rejects invalid or expired canonical family deadlines %j",
  async (change) => {
    const manager = createMobileSessionManager(
      createMemorySessionStorage(),
      "client",
      () => now,
    );
    const pair = businessPair(
      response,
      { audience: "client", user_id: id },
      now,
    );
    await expect(manager.set({ ...pair, ...change })).rejects.toThrow(
      "Invalid",
    );
  },
);

it("accepts an actual rotated pair and replaces the safe capability projection", () => {
  const predecessor = businessPair(
    response,
    { audience: "client", user_id: id },
    now,
  );
  const rotated = {
    ...response,
    access_token: "B".repeat(43),
    refresh_token: `uvr1_${"S".repeat(43)}`,
    capabilities: ["current-only"],
    refresh_absolute_expires_at: "2030-02-01T00:00:00.000Z",
  };
  expect(
    businessPair(
      rotated,
      { audience: "client", user_id: id },
      now,
      predecessor,
    ),
  ).toEqual({
    ...predecessor,
    access_token: rotated.access_token,
    refresh_token: rotated.refresh_token,
    refresh_absolute_expires_at: rotated.refresh_absolute_expires_at,
  });
  expect(
    safeBusinessSessionView(rotated, { audience: "client", user_id: id }, now)
      .capabilities,
  ).toEqual(["current-only"]);
});
