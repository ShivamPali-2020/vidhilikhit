let loading: Promise<typeof import("./echarts-setup")> | null = null;

/** ECharts, downloaded once on first use (a separate file only Insights asks for). A failed download can be tried again. */
export const loadECharts = (): Promise<typeof import("./echarts-setup")> => {
  loading ??= import("./echarts-setup").catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
};
