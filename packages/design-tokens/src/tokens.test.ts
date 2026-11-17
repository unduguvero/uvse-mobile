import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { nativeTheme, tailwindTheme } from "./tokens";
import palette from "./palette.json";

describe("design tokens", () => {
  it("exposes palette-driven light and dark accent colors for web and native", () => {
    expect(tailwindTheme.colors.primary.DEFAULT).toBe("#004F2E");
    expect(tailwindTheme.colors.primary.dark).toBe("#F2B635");
    expect(nativeTheme.dark.colors.primary).toBe("#F2B635");
    expect(nativeTheme.light.colors.background).toBe("#F6F4F1");
  });

  it("uses the supplied rounded card and control scale", () => {
    expect(nativeTheme.dark.radii.card).toBe(20);
    expect(nativeTheme.dark.radii.control).toBe(14);
    expect(nativeTheme.dark.radii.panel).toBe(28);
    expect(nativeTheme.light.radii.card).toBe(20);
    expect(nativeTheme.light.radii.control).toBe(14);
    expect(nativeTheme.light.radii.panel).toBe(28);
    expect(tailwindTheme.borderRadius.card).toBe("20px");
  });

  it("provides adaptive pattern colors for native surfaces", () => {
    expect(nativeTheme.light.colors.patternTint).toBe("#457534");
    expect(nativeTheme.dark.colors.patternTint).toBe("#F2B635");
    expect(nativeTheme.light.colors.heroText).toBe("#FDFDD0");
    expect(nativeTheme.dark.colors.tabActiveIcon).toBe("#1C1F1D");
    expect(nativeTheme.light.colors.patternOpacity).toBeLessThan(
      nativeTheme.dark.colors.patternOpacity,
    );
  });

  it("exposes the supplied identity palette and font families", () => {
    expect(tailwindTheme.fontFamily).toEqual({
      body: ["Satoshi Variable"],
      heading: ["Cabinet Grotesk Variable"],
      mono: ["JetBrains Mono"],
    });
  });

  it("keeps the Tailwind v4 CSS palette aligned with design tokens", () => {
    const css = readFileSync(new URL("./nativewind.css", import.meta.url), "utf8");

    for (const [name, value] of Object.entries(palette)) {
      expect(css).toContain(`--color-${name}: ${value};`);
    }
    expect(css).toContain(`--radius-card: ${tailwindTheme.borderRadius.card};`);
    expect(css).toContain(`--font-body: "${tailwindTheme.fontFamily.body[0]}";`);
    expect(css).toContain(`--font-heading: "${tailwindTheme.fontFamily.heading[0]}";`);
    expect(css).toContain(`--font-mono: "${tailwindTheme.fontFamily.mono[0]}";`);
  });
});
