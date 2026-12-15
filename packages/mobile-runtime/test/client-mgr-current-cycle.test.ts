import type { MerryGoRoundClientStatus, ProgramView } from "@undugu/contracts";
import { describe, expect, it } from "vitest";
import {
  isClientMgrCurrentCycle,
  isClientMgrNextCycle,
  isClientMgrPaymentEligible,
} from "../src/client-mgr-current-cycle";

const currentProgram: ProgramView = {
  program_id: "mgr-program",
  scope_organization_id: "group",
  program_type: "merry_go_round",
  funding_mode: "rotation",
  title: "Rotation",
  target_minor: "30000",
  collected_minor: "10000",
  due_at: "2026-12-20T00:00:00Z",
  state: "active",
  version: 2,
  participation_id: "participation-1",
  participation_state: "approved",
  cycle_id: "cycle-1",
  cycle_number: 1,
  cycle_state: "active",
  cycle_participation_state: "enrolled",
};

const currentStatus: MerryGoRoundClientStatus = {
  program_id: "mgr-program",
  title: "Rotation",
  recurrence: "monthly",
  program_state: "active",
  program_version: 2,
  participation_state: "approved",
  cycle_number: 1,
  cycle_state: "active",
  round_number: 1,
  round_state: "collecting",
  recipient_membership_id: "recipient",
  assigned_minor: "10000",
  paid_minor: "2500",
  remaining_minor: "7500",
  collected_minor: "10000",
  target_minor: "30000",
  due_at: "2026-12-20T00:00:00Z",
  is_overdue: false,
};

describe("Client MGR current cycle presentation", () => {
  it("enables payment only when the enrolled program cycle matches the collecting round", () => {
    expect(isClientMgrPaymentEligible(currentProgram, currentStatus)).toBe(true);
  });

  it("does not treat a future enrollment as the current round", () => {
    expect(isClientMgrPaymentEligible({
      ...currentProgram,
      cycle_id: "cycle-2",
      cycle_number: 2,
      cycle_state: "enrolling",
      cycle_participation_state: "enrolled",
    }, currentStatus)).toBe(false);
    expect(isClientMgrNextCycle({
      ...currentProgram,
      cycle_id: "cycle-2",
      cycle_number: 2,
      cycle_state: "enrolling",
      cycle_participation_state: "enrolled",
    }, currentStatus)).toBe(true);
  });

  it("keeps payment unavailable when the round details fail or remaining amount is unknown", () => {
    expect(isClientMgrPaymentEligible(currentProgram, undefined)).toBe(false);
    expect(isClientMgrPaymentEligible(currentProgram, {
      ...currentStatus,
      remaining_minor: null,
    })).toBe(false);
  });

  it("distinguishes a matching fully paid round from a mismatched round", () => {
    expect(isClientMgrCurrentCycle(currentProgram, {
      ...currentStatus,
      remaining_minor: "0",
    })).toBe(true);
    expect(isClientMgrPaymentEligible(currentProgram, {
      ...currentStatus,
      remaining_minor: "0",
    })).toBe(false);
    expect(isClientMgrCurrentCycle({
      ...currentProgram,
      cycle_number: 2,
    }, currentStatus)).toBe(false);
  });

  it("keeps payment unavailable after a round stops collecting", () => {
    expect(isClientMgrPaymentEligible(currentProgram, {
      ...currentStatus,
      round_state: "release_pending",
    })).toBe(false);
  });

  it("keeps payment unavailable when the active cycle has no identified round", () => {
    expect(isClientMgrPaymentEligible(currentProgram, {
      ...currentStatus,
      round_number: null,
    })).toBe(false);
  });

  it("keeps payment unavailable without an enrolled participation", () => {
    expect(isClientMgrPaymentEligible({
      ...currentProgram,
      cycle_participation_state: "opted_out",
    }, currentStatus)).toBe(false);
  });
});
