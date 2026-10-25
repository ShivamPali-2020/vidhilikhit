import { Chart, type ChartStyle } from "@/components/common/astro/ChartView";
import { FactList } from "@/components/common/astro/FactList";
import {
  attributeFacts,
  birthFacts,
  chartFor,
  keyFacts,
  planetRows,
  type ToolLabels,
} from "@/components/common/astro/kundli-view";
import { PlanetTable } from "@/components/common/astro/PlanetTable";
import { ReportPage } from "@/components/common/astro/report/ReportPage";
import { activePeriod } from "@/lib/astro/dasha";
import { fillTemplate, formatClockTime, formatMonthYearOf } from "@/lib/format";
import { reportPalette } from "@/lib/pdf/report-theme";
import { at } from "@/lib/utils/at";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, Kundli, Locale } from "@/types";

type KundliReportProps = {
  kundli: Kundli;
  title: string;
  names: AstroNames;
  labels: ToolLabels;
  locale: Locale;
  chartStyle: ChartStyle;
  generatedOn: string;
  now: Date;
};

/** The Janam Kundli as two A4 pages for the PDF download. */
export function KundliReport({
  kundli,
  title,
  names,
  labels,
  locale,
  chartStyle,
  generatedOn,
  now,
}: KundliReportProps) {
  const k = labels.kundli;
  const subtitle = `${kundli.birth.date} · ${formatClockTime(kundli.birth.time, labels.form.picker)} · ${kundli.birth.place.name}`;
  const page = { title, subtitle, pages: 2, generatedOn, labels: labels.pdf };
  const maha = activePeriod(kundli.dasha, now) ?? at(kundli.dasha, 0);
  const period = (start: string, end: string) =>
    fillTemplate(k.period, { from: formatMonthYearOf(start, locale), to: formatMonthYearOf(end, locale) });

  return (
    <>
      <ReportPage {...page} page={1}>
        <ul className="grid grid-cols-4 gap-3">
          {keyFacts(kundli, names, labels).map((fact) => (
            <li key={fact.label} className="rounded-2xl border border-border p-3">
              <p className="text-[11px] text-muted">{fact.label}</p>
              <p className="mt-1 font-display text-xl font-semibold text-fg">{fact.value}</p>
              <p className="text-xs text-muted">{fact.detail}</p>
            </li>
          ))}
        </ul>
        <div className="mt-6 grid grid-cols-2 gap-6">
          <figure>
            <Chart
              style={chartStyle}
              {...chartFor(kundli, "d1", names, labels)}
              palette={reportPalette}
              className="w-full"
            />
            <figcaption className="mt-2 text-center text-sm font-semibold text-fg">{k.lagnaChart}</figcaption>
          </figure>
          <figure>
            <Chart
              style={chartStyle}
              {...chartFor(kundli, "d9", names, labels)}
              palette={reportPalette}
              className="w-full"
            />
            <figcaption className="mt-2 text-center text-sm font-semibold text-fg">{k.navamsaChart}</figcaption>
          </figure>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-8">
          <div>
            <p className="font-display text-lg font-semibold text-fg">{k.basics}</p>
            <FactList facts={birthFacts(kundli, names, labels, locale).slice(0, 6)} className="mt-1" />
          </div>
          <div>
            <p className="font-display text-lg font-semibold text-fg">{k.attributes}</p>
            <FactList facts={attributeFacts(kundli, names, labels)} className="mt-1" />
          </div>
        </div>
      </ReportPage>

      <ReportPage {...page} page={2}>
        <p className="font-display text-lg font-semibold text-fg">{k.planets}</p>
        <PlanetTable rows={planetRows(kundli, names, labels)} labels={k} dense className="mt-2" />
        <div className="mt-6 grid grid-cols-2 gap-8">
          <div>
            <p className="font-display text-lg font-semibold text-fg">{k.dasha}</p>
            <ul className="mt-2 text-sm">
              {kundli.dasha.map((entry) => (
                <li
                  key={entry.start}
                  className={cn(
                    "flex justify-between border-b border-border/70 py-1.5",
                    entry === maha ? "font-semibold text-fg" : "text-muted",
                  )}
                >
                  <span>{names.grahas[entry.lord].name}</span>
                  <span>{period(entry.start, entry.end)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-display text-lg font-semibold text-fg">
              {k.antardasha} · {names.grahas[maha.lord].name}
            </p>
            <ul className="mt-2 text-sm">
              {maha.antardashas.map((entry) => (
                <li key={entry.start} className="flex justify-between border-b border-border/70 py-1.5 text-muted">
                  <span>{names.grahas[entry.lord].name}</span>
                  <span>{period(entry.start, entry.end)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-6 rounded-2xl border border-border p-4">
          <p className="font-display text-lg font-semibold text-fg">
            {labels.manglik.title}: {labels.manglik.levels[kundli.manglik.level]}
          </p>
          <p className="mt-1 text-sm text-muted">{labels.manglik.summaries[kundli.manglik.level]}</p>
        </div>
      </ReportPage>
    </>
  );
}
