import { describe, expect, it } from "vitest";
import { createSecureContinuationStorage } from "./mobile-secure-store";
function store(initial: [string, string][] = []) {
  const values = new Map(initial);
  return {
    values,
    getItemAsync: async (key: string) => values.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => {
      values.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
      values.delete(key);
    },
  };
}
describe("continuation secure storage", () => {
  it("removes old tokens and uses a new audience-specific key", async () => {
    const native = store([["undugu.auth.tokens.client", "legacy-secret"]]);
    const storage = createSecureContinuationStorage(native, "client");
    expect(await storage.get()).toBeNull();
    expect(native.values.has("undugu.auth.tokens.client")).toBe(false);
    await storage.set({ value: "private" });
    expect(native.values.has("uvse.continuation.v1.client")).toBe(true);
    expect(native.values.has("uvse.continuation.v1.admin")).toBe(false);
  });
  it("deletes malformed persisted JSON without returning its contents", async () => {
    const native = store([["uvse.continuation.v1.admin", "{secret"]]);
    expect(
      await createSecureContinuationStorage(native, "admin").get(),
    ).toBeNull();
    expect(native.values.size).toBe(0);
  });
});
