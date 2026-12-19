import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createReleaseClientGoalsApi } from "./release-client-goals";

const cycleId = "00000000-0000-4000-8000-000000000011";
const caseId = "00000000-0000-4000-8000-000000000012";
const key = "goal-action-idempotency-key";
const dueAt = "2027-06-30T20:59:59Z";

function makeApi(fetchImpl: typeof fetch) {
  return createReleaseClientGoalsApi(createApiClient({
    baseUrl: "https://api.example",
    fetchImpl,
    accessTokenProvider: async () => "a".repeat(43),
  }));
}

describe("Client personal-goal release API", () => {
  it("posts an exact owner continuation with a stable idempotency key", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        `/api/v1/client/grow/contribution-cycles/${cycleId}/goal-continuation`,
      );
      expect(init?.method).toBe("POST");
      expect(init?.cache).toBe("no-store");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(key);
      expect(JSON.parse(String(init?.body))).toEqual({
        action: "rollover",
        expected_version: 4,
        due_at: dueAt,
        target_minor: "25000",
        wallet_pin: "123456",
      });
      return Response.json({
        continuation_id: "00000000-0000-4000-8000-000000000013",
        cycle_id: cycleId,
        action: "rollover",
        cycle_version: 5,
        previous_due_at: "2027-05-31T20:59:59Z",
        due_at: dueAt,
        retained_minor: "20000",
        target_minor: "25000",
      }, { status: 201 });
    });
    const api = makeApi(fetchImpl);

    await expect(api.continueGoal(cycleId, {
      action: "rollover",
      expected_version: 4,
      due_at: dueAt,
      target_minor: "25000",
      wallet_pin: "123456",
    }, key)).resolves.toMatchObject({ cycle_id: cycleId, cycle_version: 5 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("opens a separate tranche without changing the source goal receipt identity", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        `/api/v1/client/grow/contribution-cycles/${cycleId}/goal-tranches`,
      );
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(key);
      return Response.json({
        tranche_id: "00000000-0000-4000-8000-000000000021",
        source_cycle_id: cycleId,
        program_id: "00000000-0000-4000-8000-000000000022",
        cycle_id: "00000000-0000-4000-8000-000000000023",
        participation_id: "00000000-0000-4000-8000-000000000024",
        program_version: 1,
        target_minor: "750000",
        due_at: dueAt,
      }, { status: 201 });
    });
    const api = makeApi(fetchImpl);

    await expect(api.openTranche(cycleId, {
      expected_source_version: 4,
      target_minor: "750000",
      due_at: dueAt,
      wallet_pin: "123456",
    }, key)).resolves.toMatchObject({ source_cycle_id: cycleId, target_minor: "750000" });
  });

  it("submits an independently reviewed exception and reads its owner-scoped status", async () => {
    const paths: string[] = [];
    const view = {
      case_id: caseId,
      program_id: "00000000-0000-4000-8000-000000000031",
      cycle_id: cycleId,
      cycle_version: 4,
      branch_id: "00000000-0000-4000-8000-000000000032",
      kind: "withdrawal",
      amount_minor: "3000",
      original_balance_minor: "20000",
      calendar_year: 2027,
      timezone_name: "Africa/Nairobi",
      terms_digest: "a".repeat(64),
      state: "pending",
      requested_at: dueAt,
      decided_at: null,
      withdrawal_id: null,
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input)).pathname;
      paths.push(path);
      expect(init?.cache).toBe("no-store");
      if (init?.method === "POST") {
        expect(new Headers(init.headers).get("Idempotency-Key")).toBe(key);
        expect(JSON.parse(String(init.body))).toEqual({
          amount_minor: "3000",
          wallet_pin: "123456",
          kind: "withdrawal",
          expected_cycle_version: 4,
          reason: "Urgent travel expense before month end",
        });
        return Response.json(view, { status: 201 });
      }
      return Response.json({ ...view, reason: "Urgent travel expense before month end" });
    });
    const api = makeApi(fetchImpl);

    const requested = await api.proposeException(cycleId, {
      amount_minor: "3000",
      wallet_pin: "123456",
      kind: "withdrawal",
      expected_cycle_version: 4,
      reason: "Urgent travel expense before month end",
    }, key);
    const status = await api.readException(requested.case_id);

    expect(paths).toEqual([
      `/api/v1/client/grow/contribution-cycles/${cycleId}/withdrawal-exceptions`,
      `/api/v1/client/grow/goal-withdrawal-exceptions/${caseId}`,
    ]);
    expect(status).toMatchObject({ case_id: caseId, reason: "Urgent travel expense before month end", state: "pending" });
  });

  it("rejects invalid IDs, idempotency keys, request combinations and mismatched receipts", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({}));
    const api = makeApi(fetchImpl);

    expect(() => api.readException("not-a-uuid")).toThrow("Invalid goal exception reference.");
    expect(() => api.continueGoal(cycleId, {
      action: "extend",
      expected_version: 2,
      due_at: dueAt,
      target_minor: "20000",
      wallet_pin: "123456",
    }, key)).toThrow("Invalid goal continuation details.");
    expect(() => api.openTranche(cycleId, {
      expected_source_version: 1,
      target_minor: "1000",
      due_at: dueAt,
      wallet_pin: "123456",
    }, "short")).toThrow("Invalid goal action request key.");
    await expect(api.openTranche(cycleId, {
      expected_source_version: 1,
      target_minor: "1000",
      due_at: dueAt,
      wallet_pin: "123456",
    }, key)).rejects.toMatchObject({ code: "response_invalid" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
