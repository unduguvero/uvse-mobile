export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface TokenStorage {
  clear: () => Promise<void>;
  get: () => Promise<TokenPair | null>;
  set: (tokens: TokenPair) => Promise<void>;
}

export interface TokenManager {
  clear: () => Promise<void>;
  getTokens: () => Promise<TokenPair | null>;
  getValidAccessToken: () => Promise<string | null>;
  setTokens: (tokens: TokenPair) => Promise<void>;
}

export interface TokenManagerOptions {
  clearTokensOnRefreshFailure?: (error: unknown) => boolean;
  refreshSkewMs?: number;
  refreshTokens: (refreshToken: string) => Promise<TokenPair>;
  storage: TokenStorage;
}

export function createMemoryTokenStorage(seed: TokenPair | null = null): TokenStorage {
  let current = seed;

  return {
    async clear() {
      current = null;
    },
    async get() {
      return current ? { ...current } : null;
    },
    async set(tokens) {
      current = { ...tokens };
    },
  };
}

export function isTokenFresh(tokens: TokenPair, refreshSkewMs = 30_000): boolean {
  return tokens.expiresAt - refreshSkewMs > Date.now();
}

export function createTokenManager({
  clearTokensOnRefreshFailure = () => true,
  refreshSkewMs,
  refreshTokens,
  storage,
}: TokenManagerOptions): TokenManager {
  let refreshInFlight: Promise<TokenPair> | null = null;

  async function refreshOnce(current: TokenPair): Promise<TokenPair> {
    if (!refreshInFlight) {
      refreshInFlight = refreshTokens(current.refreshToken)
        .then(async (nextTokens) => {
          await storage.set(nextTokens);
          return nextTokens;
        })
        .catch(async (error: unknown) => {
          if (clearTokensOnRefreshFailure(error)) {
            await storage.clear();
          }
          throw error;
        })
        .finally(() => {
          refreshInFlight = null;
        });
    }

    return refreshInFlight;
  }

  return {
    async clear() {
      await storage.clear();
    },
    async getTokens() {
      const current = await storage.get();
      return current ? { ...current } : null;
    },
    async getValidAccessToken() {
      const current = await storage.get();

      if (!current) {
        return null;
      }

      if (isTokenFresh(current, refreshSkewMs)) {
        return current.accessToken;
      }

      const nextTokens = await refreshOnce(current);
      return nextTokens.accessToken;
    },
    async setTokens(tokens) {
      await storage.set(tokens);
    },
  };
}
