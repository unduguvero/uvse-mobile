import { describe, expect, it } from "vitest";
import { nativeTheme } from "./tokens";

function hexToRgb(hex: string) {
  const normalized = hex.replace("#", "");
  const value = Number.parseInt(normalized, 16);

  return {
    b: value & 255,
    g: (value >> 8) & 255,
    r: (value >> 16) & 255,
  };
}

function luminance(hex: string) {
  const { b, g, r } = hexToRgb(hex);
  const channel = (value: number) => {
    const normalized = value / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(foreground: string, background: string) {
  const foregroundLuminance = luminance(foreground);
  const backgroundLuminance = luminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);

  return (lighter + 0.05) / (darker + 0.05);
}

describe("native theme contrast", () => {
  it("keeps core text and action pairs above WCAG AA contrast", () => {
    for (const theme of [nativeTheme.light, nativeTheme.dark]) {
      expect(contrastRatio(theme.colors.text, theme.colors.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.colors.onPrimary, theme.colors.primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.colors.heroText, theme.colors.heroOverlaySolid)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("defines enterprise card accents for layered glass surfaces", () => {
    for (const theme of [nativeTheme.light, nativeTheme.dark]) {
      expect(theme.colors.cardGradientStart).toMatch(/^#/);
      expect(theme.colors.cardGradientEnd).toMatch(/^#/);
      expect(theme.colors.cardHighlight).toMatch(/^rgba/);
    }
  });
});
