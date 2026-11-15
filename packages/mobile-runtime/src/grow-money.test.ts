import { describe, expect, it } from "vitest";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";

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
});
