import type { TokenPair, TokenStorage } from "./session";

const tokenKey = "undugu.auth.tokens";

export interface SecureStoreLike {
  deleteItemAsync: (key: string) => Promise<void>;
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
}

export interface WebStorageLike {
  getItem: (key: string) => string | null;
  removeItem: (key: string) => void;
  setItem: (key: string, value: string) => void;
}

export interface TokenStorageOptions {
  key?: string;
}

export function createSecureStoreTokenStorage(
  secureStore: SecureStoreLike,
  { key = tokenKey }: TokenStorageOptions = {},
): TokenStorage {
  return {
    async clear() {
      await secureStore.deleteItemAsync(key);
    },
    async get() {
      const value = await secureStore.getItemAsync(key);

      if (!value) {
        return null;
      }

      return JSON.parse(value) as TokenPair;
    },
    async set(tokens) {
      await secureStore.setItemAsync(key, JSON.stringify(tokens));
    },
  };
}

export function createWebTokenStorage(
  webStorage: WebStorageLike,
  { key = tokenKey }: TokenStorageOptions = {},
): TokenStorage {
  return {
    async clear() {
      webStorage.removeItem(key);
    },
    async get() {
      const value = webStorage.getItem(key);

      if (!value) {
        return null;
      }

      return JSON.parse(value) as TokenPair;
    },
    async set(tokens) {
      webStorage.setItem(key, JSON.stringify(tokens));
    },
  };
}
