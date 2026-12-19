import { ApiError } from "@undugu/api";
import type { DepositCreate } from "@undugu/contracts";

export interface DepositRetryOperation {
  readonly key: string;
  readonly body: Readonly<DepositCreate>;
}

export function isDefiniteDepositRejection(failure: unknown): boolean {
  if (!(failure instanceof ApiError)) return false;
  return (
    (failure.status >= 400 && failure.status < 500 && failure.status !== 408) ||
    (failure.status === 503 && failure.code === "provider_unavailable")
  );
}

/** Keeps an uncertain deposit retry bound to the exact request the user reviewed. */
export function createDepositRetryState(createKey: () => string) {
  let current: DepositRetryOperation | null = null;
  let uncertain = false;

  return {
    begin(body: DepositCreate): DepositRetryOperation {
      if (current) return current;
      current = Object.freeze({
        key: createKey(),
        body: Object.freeze({ ...body }),
      });
      uncertain = false;
      return current;
    },
    current(): DepositRetryOperation | null {
      return current;
    },
    accepted(key: string): void {
      if (current?.key === key) {
        current = null;
        uncertain = false;
      }
    },
    failed(key: string, failure: unknown): boolean {
      if (current?.key !== key) return false;
      // Once any attempt had an ambiguous outcome, later responses cannot
      // prove whether that earlier attempt was accepted. Preserve the exact
      // operation through every retry failure until a success is observed.
      if (uncertain) return true;
      if (isDefiniteDepositRejection(failure)) {
        current = null;
        uncertain = false;
        return false;
      }
      uncertain = true;
      return true;
    },
  };
}
