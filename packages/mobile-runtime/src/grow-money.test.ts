import { describe, expect, it } from "vitest";
import {
  contributionPayoutStatusCopy,
  formatGrowKes,
  parseGrowKesMinor,
  personalGoalSavingsMinor,
} from "./grow-money";

describe("Grow KES entry", () => {
  it("converts a decimal KES amount to integer minor units", () => {
    expect(parseGrowKesMinor("100.25")).toBe("10025");
  });

  it("rejects amounts with more than two decimal places", () => {
    expect(parseGrowKesMinor("100.255")).toBeNull();
  });

  it("formats integer minor units for review", () => {
    expect(formatGrowKes("10025")).toBe("KES 100.25");
  });

  it("formats the full PostgreSQL/API range used by matched targets", () => {
    expect(formatGrowKes("9223372036854775807")).toBe("KES 92,233,720,368,547,758.07");
    expect(formatGrowKes("9223372036854775808")).toBe("KES —");
  });
});

describe("Grow payout review state", () => {
  it("explains that a held payout remains in escrow until Admin review", () => {
    expect(contributionPayoutStatusCopy("held_for_review")).toEqual({
      label: "Payout held for review",
      detail:
        "Collected funds remain in group escrow until an authorized Admin reviews the recipient wallet and retries the payout.",
    });
  });

  it("keeps normal payout states readable without adding review guidance", () => {
    expect(contributionPayoutStatusCopy("posted")).toEqual({
      label: "Payout posted",
      detail: null,
    });
  });
});

describe("Personal goal savings", () => {
  it("keeps collected amounts in savings until settlement and excludes released cycles", () => {
    const goals = [
      { state: "active", cycle_state: "active", collected_minor: "2000" },
      { state: "active", cycle_state: "release_pending", collected_minor: "15000" },
      { state: "active", cycle_state: "refund_pending", collected_minor: "700" },
      { state: "active", cycle_state: "expired", collected_minor: "300" },
      { state: "completed", cycle_state: "completed", collected_minor: "18000" },
      { state: "active", cycle_state: "completed", collected_minor: "9000" },
      { state: "cancelled", cycle_state: "cancelled", collected_minor: "1000" },
      { state: "completed", cycle_state: null, collected_minor: "12000" },
    ];
    expect(personalGoalSavingsMinor(goals)).toBe("18000");
    expect(personalGoalSavingsMinor(goals.slice(4))).toBe("0");
  });
});
