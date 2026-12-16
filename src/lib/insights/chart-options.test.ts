import { describe, expect, it } from "vitest";
import { baseOption, barStyle, escapeHtml, ghostLine, referenceLine, tooltipHtml, valueAxis, withBase } from "./chart-options";
import { chartTheme } from "./chart-theme";

const theme = chartTheme("light");

describe("the pieces every Insights chart is built from", () => {
  it("never trusts names in a tooltip (they come from links' tags and clients)", () => {
    expect(escapeHtml(`<img src=x onerror="alert(1)">&'`)).toBe("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&#39;");
    const html = tooltipHtml(theme, "<b>14 Dec</b>", [{ color: theme.series[0]!, label: "<script>", value: "12" }]);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>14 Dec</b>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("puts the value first in each tooltip row, and dashes the ghost's key", () => {
    const html = tooltipHtml(theme, "Mon", [
      { color: "#111111", label: "This month", value: "₹4.2k" },
      { color: "#222222", label: "Before", value: "₹3.1k", dashed: true },
    ]);
    expect(html.indexOf("₹4.2k")).toBeLessThan(html.indexOf("This month"));
    expect(html).toContain("2px dashed #222222");
    expect(html).toContain("2px solid #111111");
  });

  it("animates only when the device doesn't ask for less motion", () => {
    expect(baseOption(theme, { animate: true, font: "Poppins" }).animation).toBe(true);
    expect(baseOption(theme, { animate: false, font: "Poppins" }).animation).toBe(false);
  });

  it("merges a chart's own grid and tooltip over the base, keeping the rest", () => {
    const base = baseOption(theme, { animate: true, font: "Poppins" });
    const merged = withBase(base, { grid: { top: 40 }, tooltip: { trigger: "axis" } }) as Record<string, Record<string, unknown>>;
    expect(merged.grid).toMatchObject({ top: 40, left: 4, outerBoundsMode: "same" });
    expect(merged.tooltip).toMatchObject({ trigger: "axis", confine: true, borderWidth: 1 });
    expect(merged.animation).toBe(true);
  });

  it("draws bars at most 24 px thick, rounded at the data end, with a surface gap when stacked", () => {
    expect(barStyle(theme, "#123456")).toMatchObject({ barMaxWidth: 24, itemStyle: { borderRadius: [4, 4, 0, 0] } });
    expect(barStyle(theme, "#123456", { below: true }).itemStyle).toMatchObject({ borderRadius: [0, 0, 4, 4] });
    expect(barStyle(theme, "#123456", { stacked: true }).itemStyle).toMatchObject({ borderColor: theme.surface, borderWidth: 1 });
  });

  it("draws the period before as a quiet dotted line, and a goal as a dashed line with its name", () => {
    const ghost = ghostLine(theme, "Before", [1, null, 3]);
    expect(ghost).toMatchObject({ name: "Before", data: [1, null, 3], symbol: "none", lineStyle: { color: theme.muted, width: 1.5 } });
    const goal = referenceLine(theme, "Goal ₹60k", 6_000_000);
    expect(goal).toMatchObject({ silent: true, data: [{ yAxis: 6_000_000 }], label: { formatter: "Goal ₹60k" }, lineStyle: { width: 1.5, type: [6, 4] } });
  });

  it("keeps the value axis quiet: solid hairlines, short labels", () => {
    const axis = valueAxis(theme, (value) => `₹${value}`);
    expect(axis.splitLine.lineStyle).toEqual({ color: theme.border, width: 1, type: "solid" });
    expect(axis.axisLabel.formatter(5)).toBe("₹5");
  });
});
