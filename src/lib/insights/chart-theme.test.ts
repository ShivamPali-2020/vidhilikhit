import { describe, expect, it } from "vitest";
import { themeConfig } from "@/config/theme.config";
import { chartTheme, compactCount, compactMoney, heatColor, mixHex, sparkPath, withAlpha } from "./chart-theme";

describe("the chart colours for the theme showing", () => {
  it("gives the eight series in their fixed order, and the phases faint to strong", () => {
    const light = chartTheme("light");
    expect(light.series).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"].map((key) => themeConfig.chart.light[key as "1"]));
    expect(light.phases[3]).toBe(themeConfig.chart.light["phase-4"]);
    expect(light.surface).toBe(themeConfig.colors.light.surface);
    const dark = chartTheme("dark");
    expect(dark.series[0]).toBe(themeConfig.chart.dark["1"]);
    expect(dark.muted).toBe(themeConfig.colors.dark.muted);
  });

  it("writes a colour with an alpha, and mixes two", () => {
    expect(withAlpha("#6a4ce2", 0.1)).toBe("rgba(106,76,226,0.1)");
    expect(mixHex("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mixHex("#000000", "#ffffff", 7)).toBe("#ffffff");
  });

  it("shades heat from the surface into the strong colour, with nothing as the subtle background", () => {
    const theme = chartTheme("light");
    expect(heatColor(theme, 0, 10)).toBe(theme.subtle);
    expect(heatColor(theme, 3, 0)).toBe(theme.subtle);
    expect(heatColor(theme, 10, 10)).toBe(theme.heat);
    expect(heatColor(theme, 1, 10)).not.toBe(theme.surface);
    expect(heatColor(theme, 20, 10)).toBe(theme.heat);
  });
});

describe("short numbers for axes and tiles", () => {
  it("keeps counts whole under 10,000, then thousands, lakhs and crores", () => {
    expect(compactCount(0)).toBe("0");
    expect(compactCount(1_240)).toBe("1,240");
    expect(compactCount(9_999)).toBe("9,999");
    expect(compactCount(12_900)).toBe("12.9k");
    expect(compactCount(40_000)).toBe("40k");
    expect(compactCount(120_000)).toBe("1.2L");
    expect(compactCount(34_000_000)).toBe("3.4Cr");
  });

  it("writes money from paise in rupees, with refunds below zero", () => {
    expect(compactMoney(95_000)).toBe("₹950");
    expect(compactMoney(4_230_000)).toBe("₹42.3k");
    expect(compactMoney(12_000_000)).toBe("₹1.2L");
    expect(compactMoney(-500_000)).toBe("−₹5,000");
    expect(compactMoney(0)).toBe("₹0");
  });
});

describe("the Pulse band's small trend lines", () => {
  it("needs two points", () => {
    expect(sparkPath([], 100, 32)).toBeNull();
    expect(sparkPath([5], 100, 32)).toBeNull();
  });

  it("runs left to right with the highest value at the top and zero at the bottom", () => {
    const shape = sparkPath([0, 5, 10], 100, 32, 2)!;
    expect(shape.line).toBe("M2 30 L50 16 L98 2");
    expect(shape.last).toEqual({ x: 98, y: 2 });
    expect(shape.area).toBe("M2 30 L50 16 L98 2 L98 32 L2 32 Z");
  });

  it("lays all zeros flat on the bottom, and a steady number along the top", () => {
    expect(sparkPath([0, 0, 0], 100, 32, 2)!.line).toBe("M2 30 L50 30 L98 30");
    expect(sparkPath([4, 4, 4], 100, 32, 2)!.line).toBe("M2 2 L50 2 L98 2");
  });

  it("keeps zero as the floor, so a small rise doesn't look like a leap", () => {
    const shape = sparkPath([90, 100], 100, 32, 2)!;
    expect(shape.line).toBe("M2 4.8 L98 2");
  });
});
