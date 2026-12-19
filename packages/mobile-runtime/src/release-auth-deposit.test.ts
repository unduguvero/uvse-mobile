import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@undugu/api";
import {
  createDepositRetryState,
  isDefiniteDepositRejection,
} from "./finance-deposit-retry";

const body = { amount_minor: "12500", payer_phone: "+254712345678" };
const apiError = (status: number, code: string) =>
  new ApiError("Request failed", status, code, null);

describe("Client deposit unavailable and retry behavior", () => {
  it("releases a pre-dispatch provider_unavailable response so the user can leave or retry later", () => {
    const createKey = vi.fn(() => "deposit-key-00000001");
    const retry = createDepositRetryState(createKey);
    const attempt = retry.begin(body);

    expect(retry.failed(attempt.key, apiError(503, "provider_unavailable"))).toBe(
      false,
    );
    expect(retry.current()).toBeNull();
    expect(isDefiniteDepositRejection(apiError(503, "provider_unavailable"))).toBe(
      true,
    );

    // A later request is a new operation with a new key after the unavailable
    // result has definitively established that the previous one never dispatched.
    expect(retry.begin(body)).not.toBe(attempt);
    expect(createKey).toHaveBeenCalledTimes(2);
  });

  it("replays an ambiguous attempt with the identical key and reviewed body", () => {
    const createKey = vi.fn(() => "deposit-key-00000002");
    const retry = createDepositRetryState(createKey);
    const attempt = retry.begin(body);

    expect(retry.failed(attempt.key, apiError(503, "internal_error"))).toBe(
      true,
    );
    const replay = retry.begin({
      amount_minor: "50000",
      payer_phone: "+254799999999",
    });

    expect(replay).toBe(attempt);
    expect(replay.key).toBe(attempt.key);
    expect(replay.body).toEqual(body);
    expect(Object.isFrozen(replay)).toBe(true);
    expect(Object.isFrozen(replay.body)).toBe(true);
    expect(createKey).toHaveBeenCalledOnce();
  });

  it.each([
    [503, "provider_unavailable"],
    [401, "authentication_required"],
  ] as const)(
    "retains the original operation when retry returns HTTP %i %s after an ambiguous first result",
    (status, code) => {
      const retry = createDepositRetryState(() => "deposit-key-00000003");
      const attempt = retry.begin(body);

      expect(retry.failed(attempt.key, new TypeError("Network lost response"))).toBe(
        true,
      );
      expect(retry.failed(attempt.key, apiError(status, code))).toBe(true);
      expect(retry.current()).toBe(attempt);
      expect(retry.begin({ amount_minor: "25000", payer_phone: body.payer_phone })).toBe(
        attempt,
      );
    },
  );

  it.each([
    [422, "finance_deposit_amount_invalid", true],
    [409, "idempotency_conflict", true],
    [408, "request_timeout", false],
    [500, "internal_error", false],
    [503, "provider_unavailable", true],
    [503, "gateway_timeout", false],
  ] as const)(
    "classifies HTTP %i %s as definite=%s",
    (status, code, definite) => {
      expect(isDefiniteDepositRejection(apiError(status, code))).toBe(definite);
    },
  );

  it("keeps transport and untyped failures ambiguous for safe replay", () => {
    expect(isDefiniteDepositRejection(new TypeError("Network unavailable"))).toBe(
      false,
    );
    expect(isDefiniteDepositRejection(new Error("Unexpected response"))).toBe(
      false,
    );
  });

  it("does not let a stale completion clear a newer attempt and clears an accepted request", () => {
    const retry = createDepositRetryState(
      vi
        .fn<() => string>()
        .mockReturnValueOnce("deposit-key-old-0001")
        .mockReturnValueOnce("deposit-key-new-0002"),
    );
    const oldAttempt = retry.begin(body);
    retry.accepted(oldAttempt.key);
    const currentAttempt = retry.begin(body);

    expect(retry.failed(oldAttempt.key, apiError(422, "invalid"))).toBe(false);
    expect(retry.current()).toBe(currentAttempt);
    retry.accepted(currentAttempt.key);
    expect(retry.current()).toBeNull();
  });
});
