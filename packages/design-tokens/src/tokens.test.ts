import { describe, expect, it } from "vitest";
import { nativeTheme, tailwindTheme } from "./tokens";

describe("design tokens", () => {
  it("exposes palette-driven light and dark accent colors for web and native", () => {
    expect(tailwindTheme.colors.primary.DEFAULT).toBe("#007457");
    expect(tailwindTheme.colors.primary.dark).toBe("#c1ff1c");
    expect(nativeTheme.dark.colors.primary).toBe("#c1ff1c");
    expect(nativeTheme.light.colors.background).toBe("#f0f9f9");
  });

  it("keeps operational and analytics radius scales aligned to the design systems", () => {
    expect(nativeTheme.dark.radii.card).toBe(20);
    expect(nativeTheme.dark.radii.control).toBe(16);
    expect(nativeTheme.dark.radii.panel).toBe(30);
    expect(nativeTheme.light.radii.card).toBe(16);
    expect(nativeTheme.light.radii.control).toBe(8);
    expect(nativeTheme.light.radii.panel).toBe(24);
    expect(tailwindTheme.borderRadius.card).toBe("20px");
  });

  it("provides adaptive pattern colors for native surfaces", () => {
    expect(nativeTheme.light.colors.patternTint).toBe("#007457");
    expect(nativeTheme.dark.colors.patternTint).toBe("#c1ff1c");
    expect(nativeTheme.light.colors.heroText).toBe("#ffffff");
    expect(nativeTheme.dark.colors.tabActiveIcon).toBe("#020200");
    expect(nativeTheme.light.colors.patternOpacity).toBeLessThan(
      nativeTheme.dark.colors.patternOpacity,
    );
  });
});
