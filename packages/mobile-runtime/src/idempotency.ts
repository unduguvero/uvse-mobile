import { randomUUID } from "expo-crypto";

export function createMobileIdempotencyKey(): string {
  return randomUUID();
}
