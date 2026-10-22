import { randomUUID } from "expo-crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMobileIdempotencyKey } from "./idempotency";

vi.mock("expo-crypto", () => ({
  randomUUID: vi.fn(),
}));

describe("mobile idempotency keys", () => {
  beforeEach(() => {
    vi.mocked(randomUUID).mockReset().mockReturnValue(
      "1ccf0a6d-8ef6-4de3-90fb-703067c32e13",
    );
  });

  it("uses Expo Crypto's native UUID generator", () => {
    expect(createMobileIdempotencyKey()).toBe(
      "1ccf0a6d-8ef6-4de3-90fb-703067c32e13",
    );
    expect(randomUUID).toHaveBeenCalledOnce();
  });
});
