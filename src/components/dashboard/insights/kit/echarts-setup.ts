import { BarChart, HeatmapChart, LineChart, SankeyChart } from "echarts/charts";
import { CalendarComponent, GridComponent, MarkLineComponent, TooltipComponent, VisualMapContinuousComponent } from "echarts/components";
import { init, use as register } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";

/**
 * Apache ECharts (Apache-2.0) with only what Insights draws: bars, lines, the
 * Sankey, heat grids and the calendar (with the hidden visual map a heat
 * series must have), through the SVG renderer. Loaded by
 * `loadECharts()` (a dynamic import), so only the Insights page ever downloads
 * it; the website and the rest of the dashboard never do.
 */
register([BarChart, LineChart, SankeyChart, HeatmapChart, GridComponent, TooltipComponent, MarkLineComponent, CalendarComponent, VisualMapContinuousComponent, SVGRenderer]);

export { init };
