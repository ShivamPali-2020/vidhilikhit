import type { Locale, PaymentComeback, PaymentOutcome, PaymentProblemRow, PaymentProblemsPage, PaymentsInsights } from "@/types";
import { planWordsIn } from "../subscriptions/plans";
import { visitOrigin } from "./client-visits";
import { barStyle, categoryAxis, ghostLine, tooltipHtml, valueAxis, type ChartOption, type TooltipRow } from "./chart-options";
import { compactCount, type ChartTheme } from "./chart-theme";
import type { Sentence } from "./pulse";

/**
 * Insights → Payments (docs/dashboard/SKILL.md → Insights → Payments): the
 * failure rate (overall, per gateway and per method), problems over time
 * against the period before, whether people paid in the end, and the
 * takeaway. Pure, so it's tested.
 */

export type ProblemKind = "errors" | "dropped" | "notOpened";

/** The kinds of problem in a fixed order, each with its fixed series colour: failed red, closed orange, didn't open blue. */
export const KINDS: readonly { key: ProblemKind; slot: number }[] = [
  { key: "errors", slot: 7 },
  { key: "dropped", slot: 5 },
  { key: "notOpened", slot: 4 },
];

/** How it ended, in a fixed order, each with its fixed series colour: paid later green, something else blue, can still pay gold, never paid red. */
export const OUTCOMES: readonly { key: PaymentOutcome; slot: number }[] = [
  { key: "recovered", slot: 3 },
  { key: "other", slot: 4 },
  { key: "open", slot: 1 },
  { key: "lost", slot: 7 },
];

/** Failed tries out of every try that ended (failed or went through), as a percentage with one decimal; null with none. */
export const failureRate = (failed: number, paid: number): number | null => (failed + paid > 0 ? Math.round((failed / (failed + paid)) * 1000) / 10 : null);

/** A gateway or method: its failed tries, payments that went through, and its own failure rate. */
export type RateRow = { key: string; failed: number; paid: number; rate: number | null; dropped: number; notOpened: number };

export const gatewayRows = (gateways: PaymentsInsights["gateways"]): RateRow[] =>
  gateways.map((gateway) => ({ key: gateway.key, failed: gateway.errors, paid: gateway.paid, rate: failureRate(gateway.errors, gateway.paid), dropped: gateway.dropped, notOpened: gateway.notOpened }));

export const methodRows = (methods: PaymentsInsights["methods"]): RateRow[] =>
  methods.map((method) => ({ key: method.key, failed: method.count, paid: method.paid, rate: failureRate(method.count, method.paid), dropped: 0, notOpened: 0 }));

/** The fewest tries (failed and went through) a gateway needs before its rate is compared. */
export const MIN_TRIES = 5;
/** The fewest problems a reason or an outcome needs before it's put in words. */
export const MIN_PROBLEMS = 3;

type Names = { gateway: (key: string) => string; category: (key: string) => string };

/**
 * One line under the chart, the first that holds:
 * - `worst`: a gateway with enough tries fails at least twice as often as
 *   all of them together, and 10 points more ("PhonePe: 25% of tries
 *   failed, against 8% overall");
 * - `reason`: one reason is at least half of all problems ("Not enough
 *   balance: 5 of 8 problems");
 * - `recovered`: how many of those who had trouble paid in the end.
 * Nothing with too few problems to say.
 */
export const paymentsTakeaway = (data: PaymentsInsights, names: Names): Sentence | null => {
  const overall = failureRate(data.now.errors, data.now.paid);
  if (overall !== null) {
    const worst = gatewayRows(data.gateways)
      .filter((row) => row.failed + row.paid >= MIN_TRIES && row.failed >= MIN_PROBLEMS && row.rate !== null && row.rate >= overall * 2 && row.rate >= overall + 10)
      .sort((a, b) => b.rate! - a.rate!)[0];
    if (worst) return { key: "worst", values: { name: names.gateway(worst.key), rate: worst.rate!, overall } };
  }
  const problems = data.categories.reduce((sum, item) => sum + item.count, 0);
  const top = data.categories[0];
  if (top && top.count >= MIN_PROBLEMS && top.count * 2 >= problems) {
    return { key: "reason", values: { reason: names.category(top.key), count: top.count, total: problems } };
  }
  const people = OUTCOMES.reduce((sum, outcome) => sum + data.outcomes[outcome.key], 0);
  if (people >= MIN_PROBLEMS) return { key: "recovered", values: { count: data.outcomes.recovered, total: people } };
  return null;
};

type ProblemsWords = Record<ProblemKind, string> & { before: string; format: (value: number) => string };

/** Each bucket's problems by kind, stacked, and the period before's total as a dotted ghost line. */
export const problemsOption = (
  theme: ChartTheme,
  labels: readonly string[],
  rows: readonly Record<ProblemKind, number>[],
  before: readonly (number | null)[] | null,
  words: ProblemsWords,
): ChartOption => {
  const color = (slot: number) => theme.series[slot]!;
  return {
    grid: { top: 18 },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow", shadowStyle: { color: theme.subtle, opacity: 0.6 } },
      formatter: (raw: unknown) => {
        const at = (raw as { dataIndex: number }[])[0]?.dataIndex ?? 0;
        const row = rows[at]!;
        const lines: TooltipRow[] = KINDS.filter((kind) => row[kind.key] > 0).map((kind) => ({ color: color(kind.slot), label: words[kind.key], value: words.format(row[kind.key]) }));
        const ghost = before?.[at];
        if (ghost !== undefined && ghost !== null) lines.push({ color: theme.muted, label: words.before, value: words.format(ghost), dashed: true });
        return tooltipHtml(theme, labels[at] ?? "", lines);
      },
    },
    xAxis: categoryAxis(theme, labels),
    yAxis: valueAxis(theme, compactCount),
    series: [
      ...KINDS.map((kind) => ({
        type: "bar" as const,
        name: words[kind.key],
        stack: "problems",
        data: rows.map((row) => row[kind.key]),
        ...barStyle(theme, color(kind.slot), { stacked: true }),
      })),
      ...(before ? [ghostLine(theme, words.before, before)] : []),
    ],
  };
};

/** A problem's id: its booking, else its plan order (what a pay alert's `?problem=` names). */
export const problemId = (row: Pick<PaymentProblemRow, "bookingId" | "orderId">) => row.bookingId ?? row.orderId ?? "";

/** The most pages read looking for a pay alert's problem. */
export const SEEK_PAGES = 5;

/**
 * The list's first page and, while looking for `wanted` (a pay alert's
 * problem), more pages until it's there, the list ends or `pages` are read.
 */
export const pagesUntil = async (load: (offset: number) => Promise<PaymentProblemsPage>, wanted: string | null, pages = SEEK_PAGES): Promise<PaymentProblemsPage> => {
  let page = await load(0);
  let rows = page.rows;
  for (let read = 1; wanted && read < pages && rows.length < page.total && !rows.some((row) => problemId(row) === wanted); read += 1) {
    page = await load(rows.length);
    if (page.rows.length === 0) break;
    rows = [...rows, ...page.rows];
  }
  return { total: page.total, rows };
};

/** The campaign on the links in the "Having trouble paying?" email (and its reminders): `clientEmailTags("payment-trouble")`. */
export const TROUBLE_CAMPAIGN = "payment-trouble";

/** Where someone who had trouble paying came back from: the reminder email, a saved link, a source; null when they came straight to the site. */
export const comebackOrigin = (
  back: Pick<PaymentComeback, "source" | "campaign" | "linkName">,
  words: { reminder: string; direct: string; other: string; unknown: string },
): string | null => (back.campaign === TROUBLE_CAMPAIGN ? words.reminder : visitOrigin({ source: back.source, linkName: back.linkName }, words));

/**
 * What they were paying for, in `locale` (for the WhatsApp message in their
 * language): the consultation's name in it (else English, else its slug), or
 * the plan's (its words in that language, else English), else a plain word.
 */
export const paidForIn = (
  row: Pick<PaymentProblemRow, "what" | "service" | "plan" | "planWords">,
  locale: Locale,
  names: Partial<Record<Locale, Record<string, string>>>,
  fallback: { booking: string; plan: string; credits: string },
): string => {
  if (row.what === "booking") return row.service ? (names[locale]?.[row.service] ?? names.en?.[row.service] ?? row.service) : fallback.booking;
  return planWordsIn(row.planWords, locale) || row.plan || fallback[row.what];
};
