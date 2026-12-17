import { changePercent, findingAbout, quietWeek, WEEKLY_METRICS, weeklyFindings, weeklyPath, weeklyTodos } from "../../../../src/lib/insights/weekly.ts";
import type { WeeklyFinding, WeeklyInsights, WeeklyLocale, WeeklyMetric, WeeklyRange } from "../../../../src/types/weekly.ts";
import { EMAIL_BRAND, EMAIL_FONTS, escapeHtml, fill } from "./brand.ts";
import { formatAmount } from "./booking-emails.ts";
import { WEEKLY_COPY } from "./weekly-copy.ts";
import type { RenderedEmail } from "./welcome-email.ts";

/**
 * The Monday Insights email to owners (docs/dashboard/SKILL.md → Insights →
 * The Monday email): last week's four numbers against the week before, the
 * top findings (`weeklyFindings()`, fixed rules) each opening Insights for
 * that week, and the to-dos with where they're handled. A week with nothing
 * at all says so instead. In the owner's chosen language; light only, like
 * the other emails.
 */

const C = EMAIL_BRAND.colors;
const INTL: Record<WeeklyLocale, string> = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };
const GOOD = { bg: "#E7F6EE", fg: "#11633A" };
const BAD = { bg: "#FDECEF", fg: "#9F1239" };
const PLAIN = { bg: C.subtle, fg: C.muted };
const TEXT = `font-family:${EMAIL_FONTS.body};font-size:15px;line-height:24px;color:${C.fg}`;
const HEADING = `margin:0 0 10px;font-family:${EMAIL_FONTS.display};font-size:13px;font-weight:700;line-height:18px;letter-spacing:0.5px;text-transform:uppercase;color:${C.accentInk}`;

/** Well-known sources by their own spelling; others with a capital letter. */
const SOURCE_NAMES: Record<string, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  google: "Google",
  youtube: "YouTube",
  whatsapp: "WhatsApp",
  email: "Email",
  linkedin: "LinkedIn",
  twitter: "X",
  x: "X",
};
export const sourceLabel = (key: string): string => SOURCE_NAMES[key] ?? (key.charAt(0).toUpperCase() + key.slice(1)).replace(/[-_]/g, " ");

const count = (value: number) => value.toLocaleString("en-IN");
const valueOf = (metric: WeeklyMetric, value: number, locale: WeeklyLocale) => (metric === "money" ? formatAmount(value, locale) : count(value));

/** "7–13 Dec 2026" in the email's language (Western digits). */
export const rangeText = (range: WeeklyRange, locale: WeeklyLocale): string => {
  const day = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(INTL[locale], { ...options, timeZone: "UTC", numberingSystem: "latn" }).format(new Date(`${iso}T00:00:00Z`));
  const sameMonth = range.monday.slice(0, 7) === range.sunday.slice(0, 7);
  return `${day(range.monday, sameMonth ? { day: "numeric" } : { day: "numeric", month: "short" })}–${day(range.sunday, { day: "numeric", month: "short", year: "numeric" })}`;
};

/** A finding in the owner's words. */
export const findingText = (finding: WeeklyFinding, locale: WeeklyLocale): string => {
  const c = WEEKLY_COPY[locale];
  switch (finding.key) {
    case "up":
    case "down":
      return fill(c.findings[finding.key], {
        metric: c.metrics[finding.metric],
        percent: String(finding.percent),
        now: valueOf(finding.metric, finding.now, locale),
        before: valueOf(finding.metric, finding.before, locale),
      });
    case "bestBookings":
      return fill(c.findings.bestBookings, { count: count(finding.count) });
    case "bestMoney":
      return fill(c.findings.bestMoney, { money: formatAmount(finding.paise, locale) });
    case "source":
      return fill(c.findings.source, { source: sourceLabel(finding.source), count: count(finding.count) });
    case "offer":
      return fill(c.findings.offer, { offer: finding.code ? `${finding.name} (${finding.code})` : finding.name, count: count(finding.count) });
    case "failures":
      return fill(c.findings.failures, { count: count(finding.count), usual: String(finding.usual) });
    case "drifting":
      return fill(c.findings.drifting, { more: count(finding.more), now: count(finding.now) });
  }
};

/** The change chip under a number: green when it went up, rose when down (the owners read it as more or less). */
const change = (metric: WeeklyMetric, week: WeeklyInsights, locale: WeeklyLocale) => {
  const c = WEEKLY_COPY[locale];
  const now = week.now[metric];
  const before = week.before[metric];
  const percent = changePercent(now, before);
  if (percent === null) return { text: now > 0 ? c.fresh : c.same, tone: now > 0 ? GOOD : PLAIN };
  if (percent === 0) return { text: c.same, tone: PLAIN };
  return percent > 0 ? { text: fill(c.up, { percent: String(percent) }), tone: GOOD } : { text: fill(c.down, { percent: String(-percent) }), tone: BAD };
};

export type WeeklyEmailInput = { week: WeeklyInsights; range: WeeklyRange; locale: WeeklyLocale; siteUrl: string; test?: boolean };

export const weeklyEmail = ({ week, range, locale, siteUrl, test = false }: WeeklyEmailInput): RenderedEmail => {
  const c = WEEKLY_COPY[locale];
  const when = rangeText(range, locale);
  const quiet = quietWeek(week);
  const findings = quiet ? [] : weeklyFindings(week);
  const todos = weeklyTodos(week.todo);
  const url = (path: string) => `${siteUrl}${path}`;
  const subject = fill(test ? c.testSubject : c.subject, { range: when });
  const preview = fill(c.preview, { bookings: count(week.now.bookings), money: formatAmount(week.now.money, locale), visitors: count(week.now.visitors) });
  const latin = locale === "en";

  const tile = (metric: WeeklyMetric) => {
    const moved = change(metric, week, locale);
    return `<td valign="top" width="50%" style="width:50%;padding:6px">
  <a href="${escapeHtml(url(weeklyPath(range, metric)))}" target="_blank" style="display:block;text-decoration:none;background:${C.surface};border:1px solid ${C.border};border-radius:18px;padding:14px 16px">
    <span style="display:block;font-family:${EMAIL_FONTS.body};font-size:13px;line-height:18px;color:${C.muted}">${escapeHtml(c.metrics[metric])}</span>
    <span style="display:block;margin-top:4px;font-family:${EMAIL_FONTS.display};font-size:24px;font-weight:700;line-height:30px;color:${C.fg}">${escapeHtml(valueOf(metric, week.now[metric], locale))}</span>
    <span style="display:inline-block;margin-top:6px;padding:2px 8px;border-radius:999px;background:${moved.tone.bg};font-family:${EMAIL_FONTS.body};font-size:12px;font-weight:600;line-height:18px;color:${moved.tone.fg}">${escapeHtml(moved.text)}</span>
    <span style="display:block;margin-top:4px;font-family:${EMAIL_FONTS.body};font-size:12px;line-height:18px;color:${C.muted}">${escapeHtml(fill(c.before, { value: valueOf(metric, week.before[metric], locale) }))}</span>
  </a>
</td>`;
  };
  const [first, second, third, fourth] = WEEKLY_METRICS as [WeeklyMetric, WeeklyMetric, WeeklyMetric, WeeklyMetric];

  const findingsHtml = quiet
    ? `<p style="margin:0 0 18px;${TEXT}">${escapeHtml(c.quiet)}</p>`
    : findings.length
      ? `<p style="${HEADING}">${escapeHtml(c.findingsHeading)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px">
  ${findings
    .map(
      (finding, at) => `<tr>
    <td valign="top" width="30" style="width:30px;padding:6px 0"><span style="display:inline-block;width:24px;height:24px;border-radius:999px;background:${C.indigo};color:${C.gold};font-family:${EMAIL_FONTS.display};font-size:12px;font-weight:700;line-height:24px;text-align:center">${at + 1}</span></td>
    <td valign="top" style="padding:6px 0 6px 6px;${TEXT}">${escapeHtml(findingText(finding, locale))} <a href="${escapeHtml(url(weeklyPath(range, findingAbout(finding))))}" target="_blank" style="font-weight:600;color:${C.accentInk};text-decoration:none">${escapeHtml(c.open)}&nbsp;&rarr;</a></td>
  </tr>`,
    )
    .join("")}
</table>`
      : "";

  const todosHtml = `<p style="${HEADING}">${escapeHtml(c.todosHeading)}</p>
${
  todos.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.subtle}" style="margin:0 0 8px;background:${C.subtle};border-radius:20px">
  <tr><td style="padding:8px 18px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      ${todos
        .map(
          (todo, at) => `<tr>
        <td style="padding:10px 0;${at === 0 ? "" : `border-top:1px solid ${C.border};`}${TEXT}">${escapeHtml(fill(c.todos[todo.key], { count: count(todo.count) }))}</td>
        <td align="right" style="padding:10px 0 10px 10px;${at === 0 ? "" : `border-top:1px solid ${C.border};`}white-space:nowrap"><a href="${escapeHtml(url(todo.path))}" target="_blank" style="font-family:${EMAIL_FONTS.body};font-size:14px;font-weight:600;color:${C.accentInk};text-decoration:none">${escapeHtml(c.open)}&nbsp;&rarr;</a></td>
      </tr>`,
        )
        .join("")}
    </table>
  </td></tr>
</table>`
    : `<p style="margin:0 0 8px;${TEXT}">${escapeHtml(c.allClear)}</p>`
}`;

  const html = `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(subject)}</title>
<style>
  :root { color-scheme: light only; }
  @media (max-width: 520px) { .vl-pad { padding-left: 18px !important; padding-right: 18px !important; } }
</style>
</head>
<body style="margin:0;padding:0;background:${C.ivory};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.ivory}">${escapeHtml(preview)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ivory}" style="background:${C.ivory}">
  <tr>
    <td align="center" style="padding:28px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.surface}" style="max-width:600px;border-radius:28px;overflow:hidden;border:1px solid ${C.border}">
        <tr>
          <td class="vl-pad" align="center" bgcolor="${C.indigo}" style="padding:28px 32px 30px;background-color:${C.indigo};background-image:radial-gradient(60% 70% at 50% 0%,rgba(246,172,11,0.26),rgba(22,0,59,0) 70%)">
            ${siteUrl ? `<img src="${siteUrl}/email/mandala-gold.png" width="48" height="48" alt="" style="display:block;margin:0 auto 10px;width:48px;height:48px;border:0">` : ""}
            <p style="margin:0;font-family:${EMAIL_FONTS.display};font-size:12px;font-weight:700;color:${C.gold}"><span style="letter-spacing:4px">VIDHILIKHIT</span></p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:14px auto 0">
              <tr>
                <td style="border:1px solid rgba(246,172,11,0.55);border-radius:999px;padding:5px 14px;font-family:${EMAIL_FONTS.body};font-size:12px;font-weight:600;color:${C.gold}${latin ? ";letter-spacing:1px;text-transform:uppercase" : ""}">${escapeHtml(c.badge)}</td>
              </tr>
            </table>
            <h1 style="margin:12px 0 0;font-family:${EMAIL_FONTS.display};font-size:26px;font-weight:700;line-height:34px;color:${C.ivory}">${escapeHtml(c.title)}</h1>
            <p style="margin:6px 0 0;font-family:${EMAIL_FONTS.body};font-size:14px;line-height:20px;color:${C.lavender}">${escapeHtml(fill(c.intro, { range: when }))}</p>
          </td>
        </tr>
        <tr>
          <td class="vl-pad" style="padding:20px 26px 4px">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>${tile(first)}${tile(second)}</tr>
              <tr>${tile(third)}${tile(fourth)}</tr>
            </table>
          </td>
        </tr>
        <tr>
          <td class="vl-pad" style="padding:18px 32px 8px">
            ${findingsHtml}
            ${todosHtml}
          </td>
        </tr>
        <tr><td class="vl-pad" align="center" style="padding:18px 32px 6px">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td bgcolor="${C.primary}" style="border-radius:999px;background:${C.primary}">
              <a href="${escapeHtml(url(weeklyPath(range, "all")))}" target="_blank" style="display:inline-block;padding:13px 28px;font-family:${EMAIL_FONTS.body};font-size:15px;font-weight:600;line-height:20px;color:${C.ivory};text-decoration:none;border-radius:999px">${escapeHtml(c.button)}</a>
            </td>
          </tr></table>
        </td></tr>
        <tr>
          <td class="vl-pad" align="center" style="padding:22px 32px 26px">
            <p style="margin:0;font-family:${EMAIL_FONTS.body};font-size:12px;line-height:18px;color:${C.muted}">${escapeHtml(c.footer)} <a href="${escapeHtml(url("/dashboard/team/"))}" target="_blank" style="color:${C.accentInk};font-weight:600;text-decoration:none">${escapeHtml(c.teamLink)}</a></p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;

  const text = [
    c.title,
    fill(c.intro, { range: when }),
    "",
    ...WEEKLY_METRICS.map((metric) => `${c.metrics[metric]}: ${valueOf(metric, week.now[metric], locale)} (${change(metric, week, locale).text}; ${fill(c.before, { value: valueOf(metric, week.before[metric], locale) })})`),
    "",
    ...(quiet ? [c.quiet, ""] : findings.length ? [`${c.findingsHeading}:`, ...findings.map((finding, at) => `${at + 1}. ${findingText(finding, locale)} ${url(weeklyPath(range, findingAbout(finding)))}`), ""] : []),
    `${c.todosHeading}:`,
    ...(todos.length ? todos.map((todo) => `• ${fill(c.todos[todo.key], { count: count(todo.count) })} ${url(todo.path)}`) : [c.allClear]),
    "",
    `${c.footer} ${c.teamLink}: ${url("/dashboard/team/")}`,
  ].join("\n");

  return { subject, html, text };
};
