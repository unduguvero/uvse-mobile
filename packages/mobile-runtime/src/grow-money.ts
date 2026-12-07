export const MAX_GROW_MINOR_UNITS = 9_223_372_036_854_775_807n;
const MAX_GROW_ENTRY_MINOR_UNITS = 999_999_999_999_999n;

export function personalGoalSavingsMinor(
  goals: readonly { state: string; cycle_state?: string | null; collected_minor: string }[],
): string {
  let total = 0n;
  for (const goal of goals) {
    const state = goal.cycle_state ?? goal.state;
    // Completed cycles retain the historical collection after paying out of escrow.
    if (state !== "completed" && state !== "cancelled") {
      total += BigInt(goal.collected_minor);
    }
  }
  return total.toString();
}

export function contributionPayoutStatusCopy(state: string): {
  label: string;
  detail: string | null;
} {
  if (state === "held_for_review")
    return {
      label: "Payout held for review",
      detail:
        "Collected funds remain in group escrow until an authorized Admin reviews the recipient wallet and retries the payout.",
    };
  return {
    label: `Payout ${state.replaceAll("_", " ")}`,
    detail: null,
  };
}

export function parseGrowKesMinor(value: string): string | null {
  const match = /^(0|[1-9][0-9]{0,12})(?:\.([0-9]{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const fraction = (match[2] ?? "").padEnd(2, "0");
  const minor = BigInt(match[1] ?? "0") * 100n + BigInt(fraction || "0");
  if (minor < 1n || minor > MAX_GROW_ENTRY_MINOR_UNITS) return null;
  return minor.toString();
}

export function formatGrowKes(minorUnits: string): string {
  if (!/^(0|[1-9][0-9]{0,18})$/.test(minorUnits)) return "KES —";
  const value = BigInt(minorUnits);
  if (value > MAX_GROW_MINOR_UNITS) return "KES —";
  const shillings = (value / 100n).toString();
  const cents = (value % 100n).toString().padStart(2, "0");
  const grouped = shillings.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `KES ${grouped}.${cents}`;
}
