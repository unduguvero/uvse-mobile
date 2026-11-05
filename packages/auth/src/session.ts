import type { ContinuationResponse } from "@undugu/contracts";
import { sessionUuid as uuid, type SelectedContext } from "./business-session";

export type MobileAudience = "client" | "admin";
export interface ConfirmationIntent {
  key: string;
  state_version: number;
}
type StoredCredential = Pick<
  ContinuationResponse,
  "access_token" | "expires_at" | "audience" | "session_id" | "user_id"
>;
export type StoredContinuation = StoredCredential & {
  purpose: "onboarding";
  confirmation?: ConfirmationIntent;
};
export type StoredBusinessAccess = StoredCredential & {
  purpose: "business";
  confirmation?: never;
};
export type StoredBusinessPair = StoredBusinessAccess & {
  refresh_token: string;
  refresh_expires_at: string;
  refresh_absolute_expires_at: string;
  family_id: string;
  selected_context: SelectedContext;
};
export type StoredMobileSession =
  StoredContinuation | StoredBusinessAccess | StoredBusinessPair;
export type StorageEpoch = symbol;
export type RotationReservation = symbol;
export function isBusinessPair(
  value: StoredMobileSession,
): value is StoredBusinessPair {
  return value.purpose === "business" && "refresh_token" in value;
}
const pairKeys = [
  "refresh_token",
  "refresh_expires_at",
  "refresh_absolute_expires_at",
  "family_id",
  "selected_context",
];
export interface MobileSessionStorage {
  get(): Promise<unknown>;
  set(value: unknown): Promise<void>;
  clear(): Promise<void>;
}

function validIntent(value: unknown): value is ConfirmationIntent {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.key === "string" &&
    /^[A-Za-z0-9_.:-]{16,128}$/.test(item.key) &&
    typeof item.state_version === "number" &&
    Number.isSafeInteger(item.state_version) &&
    item.state_version > 0
  );
}
export function isStoredMobileSession(
  value: unknown,
  audience: MobileAudience,
  now: number,
): value is StoredMobileSession {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  const hasPair = pairKeys.some((key) => key in item);
  if (hasPair) {
    const context = item.selected_context;
    if (
      !context ||
      typeof context !== "object" ||
      Array.isArray(context) ||
      !("id" in context) ||
      !("kind" in context)
    )
      return false;
    const access =
        typeof item.expires_at === "string" ? Date.parse(item.expires_at) : NaN,
      idle =
        typeof item.refresh_expires_at === "string"
          ? Date.parse(item.refresh_expires_at)
          : NaN,
      absolute =
        typeof item.refresh_absolute_expires_at === "string"
          ? Date.parse(item.refresh_absolute_expires_at)
          : NaN;
    if (
      item.purpose !== "business" ||
      typeof item.refresh_token !== "string" ||
      !/^uvr1_[A-Za-z0-9_-]{43}$/.test(item.refresh_token) ||
      typeof item.family_id !== "string" ||
      !uuid.test(item.family_id) ||
      typeof item.refresh_expires_at !== "string" ||
      typeof item.refresh_absolute_expires_at !== "string" ||
      !Number.isFinite(idle) ||
      !Number.isFinite(absolute) ||
      access > idle ||
      idle > absolute ||
      idle <= now ||
      absolute <= now ||
      !context ||
      typeof context.id !== "string" ||
      !uuid.test(context.id) ||
      (audience === "client"
        ? context.kind !== "membership"
        : context.kind !== "admin_assignment" &&
          context.kind !== "platform_grant")
    )
      return false;
  }
  return (
    item.audience === audience &&
    (item.purpose === "onboarding" || item.purpose === "business") &&
    typeof item.access_token === "string" &&
    /^[A-Za-z0-9_-]{43}$/.test(item.access_token) &&
    typeof item.session_id === "string" &&
    uuid.test(item.session_id) &&
    typeof item.user_id === "string" &&
    uuid.test(item.user_id) &&
    typeof item.expires_at === "string" &&
    Number.isFinite(Date.parse(item.expires_at)) &&
    (hasPair ||
      Date.parse(item.expires_at) > now ||
      (item.purpose === "onboarding" && validIntent(item.confirmation))) &&
    (item.confirmation === undefined ||
      (item.purpose === "onboarding" && validIntent(item.confirmation)))
  );
}
function canonical(value: StoredMobileSession): StoredMobileSession {
  const base = {
    access_token: value.access_token,
    audience: value.audience,
    expires_at: value.expires_at,
    session_id: value.session_id,
    user_id: value.user_id,
  };
  if (value.purpose === "onboarding") {
    return {
      ...base,
      purpose: "onboarding",
      ...(validIntent(value.confirmation)
        ? {
            confirmation: {
              key: value.confirmation.key,
              state_version: value.confirmation.state_version,
            },
          }
        : {}),
    };
  }
  if (isBusinessPair(value)) {
    return {
      ...base,
      purpose: "business",
      refresh_token: value.refresh_token,
      refresh_expires_at: value.refresh_expires_at,
      refresh_absolute_expires_at: value.refresh_absolute_expires_at,
      family_id: value.family_id,
      selected_context: {
        kind: value.selected_context.kind,
        id: value.selected_context.id,
      },
    };
  }
  return { ...base, purpose: "business" };
}
export function createMemorySessionStorage(
  initial: unknown = null,
): MobileSessionStorage {
  let value = initial;
  return {
    get: async () => value,
    set: async (next) => {
      value = next;
    },
    clear: async () => {
      value = null;
    },
  };
}
const slots = new Map<
  MobileAudience,
  {
    queue: Promise<void>;
    epoch: StorageEpoch;
    reservation: RotationReservation | null;
  }
>();
function slot(audience: MobileAudience) {
  let current = slots.get(audience);
  if (!current) {
    current = { queue: Promise.resolve(), epoch: Symbol(), reservation: null };
    slots.set(audience, current);
  }
  return current;
}
function exclusive<T>(
  audience: MobileAudience,
  operation: () => Promise<T>,
): Promise<T> {
  const current = slot(audience);
  const result = current.queue.then(operation);
  current.queue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}
export function createMobileSessionManager(
  storage: MobileSessionStorage,
  audience: MobileAudience,
  now = Date.now,
) {
  const currentSlot = slot(audience);
  let epoch = currentSlot.epoch;
  const active = (expected: StorageEpoch, guard: () => boolean) =>
    currentSlot.epoch === expected && guard();
  async function read(
    expected: StorageEpoch,
    guard = () => true,
  ): Promise<StoredMobileSession | null> {
    if (!active(expected, guard)) return null;
    const value = await storage.get();
    if (!active(expected, guard)) return null;
    if (!isStoredMobileSession(value, audience, now())) {
      await storage.clear();
      return null;
    }
    return canonical(value);
  }
  async function write(
    value: StoredMobileSession,
    expected: StorageEpoch,
    guard: () => boolean,
  ): Promise<boolean> {
    if (!active(expected, guard)) return false;
    const saved = canonical(value);
    const previous = await storage.get();
    if (!active(expected, guard)) return false;
    // Keep cleanup inside this audience's queue and remove only our exact write.
    const cleanWrittenValue = async () => {
      if (JSON.stringify(await storage.get()) === JSON.stringify(saved))
        await storage.clear();
    };
    try {
      await storage.set(saved);
    } catch (failure) {
      // Identical pre-existing bytes cannot be attributed to a failed write.
      if (JSON.stringify(previous) !== JSON.stringify(saved))
        await cleanWrittenValue();
      throw failure;
    }
    if (!active(expected, guard)) {
      await cleanWrittenValue();
      return false;
    }
    return true;
  }
  return {
    beginEpoch(): StorageEpoch {
      epoch = Symbol();
      currentSlot.epoch = epoch;
      currentSlot.reservation = null;
      return epoch;
    },
    get: (expected = epoch) => exclusive(audience, () => read(expected)),
    getAccessToken() {
      const expected = epoch;
      return exclusive(audience, async () => {
        const value = await read(expected);
        return value &&
          active(expected, () => true) &&
          Date.parse(value.expires_at) > now()
          ? value.access_token
          : null;
      });
    },
    set(value: unknown, guard: () => boolean = () => true, expected = epoch) {
      return exclusive(audience, async () => {
        if (!active(expected, guard)) return false;
        if (!isStoredMobileSession(value, audience, now()))
          throw new Error("Invalid mobile session.");
        currentSlot.reservation = null;
        return write(value, expected, guard);
      });
    },
    consumeForRefresh(
      value: StoredBusinessPair,
      expected: StorageEpoch,
      guard: () => boolean,
    ): Promise<RotationReservation | null> {
      return exclusive(audience, async () => {
        if (!active(expected, guard)) return null;
        const saved = await read(expected, guard);
        if (
          !active(expected, guard) ||
          !saved ||
          JSON.stringify(canonical(saved)) !== JSON.stringify(canonical(value))
        )
          return null;
        await storage.clear();
        if (!active(expected, guard)) return null;
        const reservation = Symbol();
        currentSlot.reservation = reservation;
        return reservation;
      });
    },
    commitRefresh(
      reservation: RotationReservation,
      value: StoredBusinessPair,
      guard: () => boolean,
    ) {
      const expected = epoch;
      return exclusive(audience, async () => {
        if (!active(expected, guard) || currentSlot.reservation !== reservation)
          return false;
        currentSlot.reservation = null;
        if (!isStoredMobileSession(value, audience, now()))
          throw new Error("Invalid mobile session.");
        return write(value, expected, guard);
      });
    },
    prepareConfirmation(
      intent: ConfirmationIntent,
      guard: () => boolean = () => true,
    ) {
      const expected = epoch;
      return exclusive(audience, async () => {
        if (!active(expected, guard)) return;
        if (!validIntent(intent))
          throw new Error("Invalid confirmation intent.");
        const current = await read(expected, guard);
        if (!active(expected, guard)) return;
        if (!current || current.purpose !== "onboarding")
          throw new Error("Setup session unavailable.");
        if (
          current.confirmation &&
          (current.confirmation.key !== intent.key ||
            current.confirmation.state_version !== intent.state_version)
        )
          throw new Error("A previous confirmation must be resolved first.");
        const next = canonical({ ...current, confirmation: intent });
        return (await write(next, expected, guard)) ? next : undefined;
      });
    },
    clearConfirmation(guard: () => boolean = () => true) {
      const expected = epoch;
      return exclusive(audience, async () => {
        const current = await read(expected, guard);
        if (
          !current ||
          current.purpose !== "onboarding" ||
          !active(expected, guard)
        )
          return;
        const next = { ...current };
        delete next.confirmation;
        await write(next, expected, guard);
      });
    },
    clearIfCurrent(expected: StorageEpoch, guard: () => boolean) {
      return exclusive(audience, async () => {
        if (!active(expected, guard)) return false;
        currentSlot.reservation = null;
        await storage.clear();
        return active(expected, guard);
      });
    },
    clear() {
      const expected = epoch;
      return exclusive(audience, async () => {
        if (!active(expected, () => true)) return;
        currentSlot.reservation = null;
        await storage.clear();
      });
    },
  };
}
