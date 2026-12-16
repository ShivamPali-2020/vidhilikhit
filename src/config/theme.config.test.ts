import { describe, expect, it } from "vitest";
import { themeConfig } from "./theme.config";

/** WCAG relative luminance and contrast, to keep the chart colours' checks (theme.config.ts → chart). */
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
};

describe("the chart colours", () => {
  const { light, dark } = themeConfig.chart;

  it("has the same names in both themes, eight different series colours in each", () => {
    expect(Object.keys(dark)).toEqual(Object.keys(light));
    for (const mode of [light, dark]) {
      const series = (["1", "2", "3", "4", "5", "6", "7", "8"] as const).map((key) => mode[key].toLowerCase());
      expect(new Set(series).size).toBe(8);
    }
  });

  it("keeps the brand's order: violet first, then gold", () => {
    expect(light["1"]).toBe("#6a4ce2");
    expect(light["2"]).toBe("#f2a600");
  });

  it("steps the phases from faint to strong, the faint end still at least 2:1 on the surface", () => {
    for (const [mode, surface] of [
      [light, themeConfig.colors.light.surface],
      [dark, themeConfig.colors.dark.surface],
    ] as const) {
      const phases = [mode["phase-1"], mode["phase-2"], mode["phase-3"], mode["phase-4"]];
      const against = phases.map((colour) => contrast(colour, surface));
      expect(against[0]).toBeGreaterThanOrEqual(2);
      for (let at = 1; at < against.length; at += 1) expect(against[at]!).toBeGreaterThan(against[at - 1]!);
      expect(mode.heat).toBe(mode["phase-4"]);
    }
  });
});
