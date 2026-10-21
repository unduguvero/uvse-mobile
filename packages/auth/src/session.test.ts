import { describe, expect, it } from "vitest";
import {
  createMemoryTokenStorage,
  createTokenManager,
  type TokenPair,
} from "./session";

const expiredTokens: TokenPair = {
  accessToken: "expired-access",
  refreshToken: "refresh-token",
  expiresAt: Date.now() - 1000,
};

describe("token manager", () => {
  it("queues concurrent refresh calls behind one backend refresh", async () => {
    const storage = createMemoryTokenStorage(expiredTokens);
    let refreshCalls = 0;
    const manager = createTokenManager({
      storage,
      refreshTokens: async () => {
        refreshCalls += 1;
        return {
          accessToken: `access-${refreshCalls}`,
          refreshToken: "refresh-token",
          expiresAt: Date.now() + 60_000,
        };
      },
    });

    const [first, second] = await Promise.all([
      manager.getValidAccessToken(),
      manager.getValidAccessToken(),
    ]);

    expect(first).toBe("access-1");
    expect(second).toBe("access-1");
    expect(refreshCalls).toBe(1);
    expect(await storage.get()).toMatchObject({ accessToken: "access-1" });
  });

  it("clears storage when refresh fails", async () => {
    const storage = createMemoryTokenStorage(expiredTokens);
    const manager = createTokenManager({
      storage,
      refreshTokens: async () => {
        throw new Error("refresh rejected");
      },
    });

    await expect(manager.getValidAccessToken()).rejects.toThrow(
      "refresh rejected",
    );
    expect(await storage.get()).toBeNull();
  });

  it("preserves tokens when refresh failure is retryable", async () => {
    const storage = createMemoryTokenStorage(expiredTokens);
    const manager = createTokenManager({
      clearTokensOnRefreshFailure: () => false,
      storage,
      refreshTokens: async () => {
        throw new Error("network unavailable");
      },
    });

    await expect(manager.getValidAccessToken()).rejects.toThrow(
      "network unavailable",
    );
    expect(await storage.get()).toEqual(expiredTokens);
  });

  it("returns a defensive snapshot of stored tokens", async () => {
    const storage = createMemoryTokenStorage(expiredTokens);
    const manager = createTokenManager({
      storage,
      refreshTokens: async () => expiredTokens,
    });

    const snapshot = await manager.getTokens();
    expect(snapshot).toEqual(expiredTokens);

    if (snapshot) {
      snapshot.accessToken = "mutated-access";
    }

    expect(await storage.get()).toEqual(expiredTokens);
  });
});
