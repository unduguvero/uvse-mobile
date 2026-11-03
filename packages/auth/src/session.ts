import type { ContinuationResponse } from "@undugu/contracts";

export type MobileAudience = "client" | "admin";
export interface ConfirmationIntent {
  key: string;
  state_version: number;
}
export type StoredMobileSession = Pick<
  ContinuationResponse,
  "access_token" | "expires_at" | "audience" | "session_id" | "user_id"
> & { purpose: "onboarding" | "business"; confirmation?: ConfirmationIntent };
export interface MobileSessionStorage {
  get(): Promise<unknown>;
  set(value: unknown): Promise<void>;
  clear(): Promise<void>;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validIntent(value: unknown): value is ConfirmationIntent {
  if (!value || typeof value !== "object") return false;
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
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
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
    (Date.parse(item.expires_at) > now ||
      (item.purpose === "onboarding" && validIntent(item.confirmation))) &&
    (item.confirmation === undefined ||
      (item.purpose === "onboarding" && validIntent(item.confirmation)))
  );
}
function canonical(value: StoredMobileSession): StoredMobileSession {
  return {
    access_token: value.access_token,
    audience: value.audience,
    purpose: value.purpose,
    expires_at: value.expires_at,
    session_id: value.session_id,
    user_id: value.user_id,
    ...(value.purpose === "onboarding" && validIntent(value.confirmation)
      ? {
          confirmation: {
            key: value.confirmation.key,
            state_version: value.confirmation.state_version,
          },
        }
      : {}),
  };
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
const sessionQueues = new Map<MobileAudience, Promise<void>>();
function exclusive<T>(
  audience: MobileAudience,
  operation: () => Promise<T>,
): Promise<T> {
  const result = (sessionQueues.get(audience) ?? Promise.resolve()).then(
    operation,
  );
  sessionQueues.set(
    audience,
    result.then(
      () => undefined,
      () => undefined,
    ),
  );
  return result;
}
export function createMobileSessionManager(
  storage: MobileSessionStorage,
  audience: MobileAudience,
  now = Date.now,
) {
  async function read(): Promise<StoredMobileSession | null> {
    const value = await storage.get();
    if (!isStoredMobileSession(value, audience, now())) {
      await storage.clear();
      return null;
    }
    return canonical(value);
  }
  async function write(value: StoredMobileSession, isCurrent: () => boolean) {
    if (!isCurrent()) return;
    try {
      await storage.set(canonical(value));
    } finally {
      if (!isCurrent()) await storage.clear();
    }
  }
  return {
    get: () => exclusive(audience, read),
    getAccessToken: () =>
      exclusive(audience, async () => {
        const value = await read();
        return value && Date.parse(value.expires_at) > now()
          ? value.access_token
          : null;
      }),
    set(value: unknown, isCurrent: () => boolean = () => true) {
      return exclusive(audience, async () => {
        if (!isCurrent()) return;
        if (!isStoredMobileSession(value, audience, now()))
          throw new Error("Invalid mobile session.");
        await write(value, isCurrent);
      });
    },
    prepareConfirmation(
      intent: ConfirmationIntent,
      isCurrent: () => boolean = () => true,
    ) {
      return exclusive(audience, async () => {
        if (!isCurrent()) return;
        if (!validIntent(intent))
          throw new Error("Invalid confirmation intent.");
        const current = await read();
        if (!isCurrent()) return;
        if (!current || current.purpose !== "onboarding")
          throw new Error("Setup session unavailable.");
        if (
          current.confirmation &&
          (current.confirmation.key !== intent.key ||
            current.confirmation.state_version !== intent.state_version)
        )
          throw new Error("A previous confirmation must be resolved first.");
        const next = canonical({ ...current, confirmation: intent });
        await write(next, isCurrent);
        return isCurrent() ? next : undefined;
      });
    },
    clearConfirmation(isCurrent: () => boolean = () => true) {
      return exclusive(audience, async () => {
        if (!isCurrent()) return;
        const current = await read();
        if (!current || current.purpose !== "onboarding" || !isCurrent())
          return;
        const next = { ...current };
        delete next.confirmation;
        await write(next, isCurrent);
      });
    },
    clear: () => exclusive(audience, () => storage.clear()),
  };
}
