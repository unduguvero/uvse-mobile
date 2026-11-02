import type { ContinuationResponse } from "@undugu/contracts";

export type MobileAudience = "client" | "admin";
export type ContinuationSession = Pick<
  ContinuationResponse,
  | "access_token"
  | "expires_at"
  | "audience"
  | "purpose"
  | "session_id"
  | "user_id"
>;
export interface ContinuationStorage {
  get(): Promise<unknown>;
  set(value: unknown): Promise<void>;
  clear(): Promise<void>;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isContinuation(
  value: unknown,
  audience: MobileAudience,
  now: number,
): value is ContinuationSession {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    item.audience === audience &&
    item.purpose === "onboarding" &&
    typeof item.access_token === "string" &&
    /^[A-Za-z0-9_-]{43}$/.test(item.access_token) &&
    typeof item.session_id === "string" &&
    uuid.test(item.session_id) &&
    typeof item.user_id === "string" &&
    uuid.test(item.user_id) &&
    typeof item.expires_at === "string" &&
    Date.parse(item.expires_at) > now
  );
}
export function createMemoryContinuationStorage(
  initial: unknown = null,
): ContinuationStorage {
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
// One queue per audience also fences old/new providers sharing the native key.
const continuationQueues = new Map<MobileAudience, Promise<void>>();
function exclusive<T>(
  audience: MobileAudience,
  operation: () => Promise<T>,
): Promise<T> {
  const result = (continuationQueues.get(audience) ?? Promise.resolve()).then(
    operation,
  );
  // Each caller receives its failure; the queue remains usable for explicit cleanup.
  continuationQueues.set(
    audience,
    result.then(
      () => undefined,
      () => undefined,
    ),
  );
  return result;
}
export function createContinuationManager(
  storage: ContinuationStorage,
  audience: MobileAudience,
  now = Date.now,
) {
  function get(): Promise<ContinuationSession | null> {
    return exclusive(audience, async () => {
      const value = await storage.get();
      if (!isContinuation(value, audience, now())) {
        await storage.clear();
        return null;
      }
      return value;
    });
  }
  return {
    get,
    async getAccessToken() {
      return (await get())?.access_token ?? null;
    },
    set(value: unknown, isCurrent: () => boolean = () => true) {
      return exclusive(audience, async () => {
        if (!isCurrent()) return;
        if (!isContinuation(value, audience, now()))
          throw new Error("Invalid continuation session.");
        try {
          await storage.set({
            access_token: value.access_token,
            audience: value.audience,
            purpose: value.purpose,
            expires_at: value.expires_at,
            session_id: value.session_id,
            user_id: value.user_id,
          });
        } finally {
          // Clear inside the same queue: a stale in-flight write cannot erase a later write.
          if (!isCurrent()) await storage.clear();
        }
      });
    },
    clear: () => exclusive(audience, () => storage.clear()),
  };
}
