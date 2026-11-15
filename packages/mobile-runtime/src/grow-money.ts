const MAX_MINOR_UNITS = 999_999_999_999_999n;

export function parseGrowKesMinor(value: string): string | null {
  const match = /^(0|[1-9][0-9]{0,12})(?:\.([0-9]{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const fraction = (match[2] ?? "").padEnd(2, "0");
  const minor = BigInt(match[1] ?? "0") * 100n + BigInt(fraction || "0");
  if (minor < 1n || minor > MAX_MINOR_UNITS) return null;
  return minor.toString();
}

export function formatGrowKes(minorUnits: string): string {
  if (!/^(0|[1-9][0-9]{0,14})$/.test(minorUnits)) return "KES —";
  const value = BigInt(minorUnits);
  const shillings = (value / 100n).toString();
  const cents = (value % 100n).toString().padStart(2, "0");
  const grouped = shillings.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `KES ${grouped}.${cents}`;
}
