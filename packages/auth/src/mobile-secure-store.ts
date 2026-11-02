import type { ContinuationStorage, MobileAudience } from "./session";
export interface SecureStoreLike {
  deleteItemAsync(key: string): Promise<void>;
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
}
const legacyKeys = [
  "undugu.auth.tokens",
  "undugu.auth.tokens.client",
  "undugu.auth.tokens.admin",
  "undugu.auth.tokens.onboarding",
  "undugu.auth.tokens.admin-onboarding",
  "undugu.auth.onboarding.challenge",
  "undugu.security.biometric-binding",
];
export function createSecureContinuationStorage(
  secureStore: SecureStoreLike,
  audience: MobileAudience,
): ContinuationStorage {
  const key = `uvse.continuation.v1.${audience}`;
  let cleanup: Promise<void> | undefined;
  function prepare() {
    cleanup ??= Promise.all(
      legacyKeys.map((oldKey) => secureStore.deleteItemAsync(oldKey)),
    ).then(() => undefined);
    return cleanup;
  }
  return {
    async get() {
      await prepare();
      const value = await secureStore.getItemAsync(key);
      if (value === null) return null;
      try {
        return JSON.parse(value) as unknown;
      } catch {
        await secureStore.deleteItemAsync(key);
        return null;
      }
    },
    async set(value) {
      await prepare();
      await secureStore.setItemAsync(key, JSON.stringify(value));
    },
    async clear() {
      await prepare();
      await secureStore.deleteItemAsync(key);
    },
  };
}
