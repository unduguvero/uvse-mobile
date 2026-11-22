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

  it("formats the full PostgreSQL/API range used by matched targets", () => {
    expect(formatGrowKes("9223372036854775807")).toBe("KES 92,233,720,368,547,758.07");
    expect(formatGrowKes("9223372036854775808")).toBe("KES —");
  });
});
