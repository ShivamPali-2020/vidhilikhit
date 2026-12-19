"use client";

import { CalendarDays } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { AskLink } from "@/components/common/astro/AskLink";
import { NudgeCard } from "@/components/common/astro/NudgeCard";
import { PlaceSearch } from "@/components/common/astro/PlaceSearch";
import { ReportPage, ReportSheet } from "@/components/common/astro/report/ReportPage";
import { usePdfDownload } from "@/components/common/astro/report/use-pdf-download";
import { ToolActions } from "@/components/common/astro/ToolActions";
import { ToolBookCard } from "@/components/common/astro/ToolBookCard";
import { DatePicker } from "@/components/common/form/DatePicker";
import { labelClass } from "@/components/common/form/styles";
import { hashParams, replaceHash } from "@/lib/astro/birth-link";
import { isValidTimeZone, localDateKey } from "@/lib/astro/time";
import { fillTemplate, formatLongDate } from "@/lib/format";
import { trackTool } from "@/lib/insights/tracker";
import { NUDGE_DELAY_MS } from "@/lib/nudges";
import { fileSlug } from "@/lib/pdf/download-pdf";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, GeoPlace, Locale, Panchang, PanchangToolContent, ToolBooking, UiDictionary } from "@/types";
import { PanchangBand } from "./PanchangBand";
import { PanchangView } from "./PanchangView";

type PanchangToolProps = {
  content: PanchangToolContent;
  /** Calculated at build time for the default place, so the page has real text before JavaScript runs. */
  initial: Panchang;
  names: AstroNames;
  labels: UiDictionary["tools"];
  locale: Locale;
  /** The consultation the card books (`toolBooking()`), or null for its plain link. */
  booking: ToolBooking | null;
};

/** Reads a place from the hash (`p`, `la`, `lo`, `z`), as the share link writes it. */
const placeFromHash = (params: URLSearchParams): GeoPlace | null => {
  const latitude = Number(params.get("la"));
  const longitude = Number(params.get("lo"));
  const timeZone = params.get("z") ?? "";
  if (!params.get("la") || !params.get("lo") || !isValidTimeZone(timeZone)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { name: (params.get("p") ?? "").slice(0, 160), latitude, longitude, timeZone };
};

/**
 * Panchang for any date and place. Starts from the build-time panchang for
 * Pusad, switches to today's date when the page is opened on a later day,
 * and recalculates whenever the date or place changes. Its nudge
 * (docs/sections/kundli-tool/SKILL.md → Nudges): "Ask Siddhesh for a
 * muhurta" for the day and place shown, and the corner card once they've
 * read the day.
 */
export function PanchangTool({ content, initial, names, labels, locale, booking }: PanchangToolProps) {
  const [date, setDate] = useState(initial.date);
  const [place, setPlace] = useState<GeoPlace | null>(initial.place);
  const [panchang, setPanchang] = useState<Panchang>(initial);
  const [busy, setBusy] = useState(false);
  const dateId = useId();
  const placeId = useId();
  const resultsRef = useRef<HTMLDivElement>(null);
  const { printing, ref: reportRef, download, ask: pdfAsk, saved: pdfSaved } = usePdfDownload("panchang", labels.pdf);
  const bandRef = useRef<HTMLDivElement>(null);
  const p = labels.panchang;

  /** `chosen`: the visitor picked the date or place (opening on today, or a shared link, isn't "used" for Insights). */
  const calculate = async (nextDate: string, nextPlace: GeoPlace, chosen = false) => {
    setBusy(true);
    try {
      const { calculatePanchang } = await import("@/lib/astro/panchang");
      setPanchang(calculatePanchang(nextDate, nextPlace));
      if (chosen) trackTool("panchang", "used");
      const params = new URLSearchParams({
        d: nextDate,
        p: nextPlace.name,
        la: String(nextPlace.latitude),
        lo: String(nextPlace.longitude),
        z: nextPlace.timeZone,
      });
      replaceHash(params);
    } finally {
      setBusy(false);
    }
  };

  // On open: a shared link's date and place, otherwise today at the default place.
  const start = useEffectEvent(() => {
    const params = hashParams();
    const sharedPlace = placeFromHash(params);
    const sharedDate = /^\d{4}-\d{2}-\d{2}$/.test(params.get("d") ?? "") ? params.get("d")! : null;
    const nextPlace = sharedPlace ?? initial.place;
    const nextDate = sharedDate ?? localDateKey(new Date(), nextPlace.timeZone);
    if (nextDate === initial.date && !sharedPlace) return;
    setDate(nextDate);
    setPlace(nextPlace);
    void calculate(nextDate, nextPlace);
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => start());
    return () => cancelAnimationFrame(frame);
  }, []);

  const changeDate = (next: string) => {
    setDate(next);
    if (next && place) void calculate(next, place, true);
  };

  const changePlace = (next: GeoPlace | null) => {
    setPlace(next);
    if (next && date) void calculate(date, next, true);
  };

  const showToday = () => {
    const zone = place?.timeZone ?? initial.place.timeZone;
    changeDate(localDateKey(new Date(), zone));
  };

  const muhurtaMessage = fillTemplate(labels.ask.panchang.message, { date: formatLongDate(panchang.date, locale), place: panchang.place.name });
  const title = fillTemplate(content.title, {
    date: formatLongDate(panchang.date, locale),
    place: panchang.place.name.split(",")[0] ?? panchang.place.name,
  });

  return (
    <div className="space-y-8">
      <div className="mx-auto grid max-w-4xl grid-cols-1 gap-4 rounded-[2rem] border border-border bg-surface p-5 shadow-[0_30px_80px_-50px_rgb(var(--c-primary)/0.45)] md:grid-cols-[0.8fr_1.2fr] md:p-7">
        <div>
          <label htmlFor={dateId} className={labelClass}>
            {p.date}
          </label>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <DatePicker
                id={dateId}
                value={date}
                onChange={changeDate}
                locale={locale}
                labels={labels.form.picker}
                min="1900-01-01"
              />
            </div>
            <button
              type="button"
              onClick={showToday}
              className="mt-1.5 inline-flex h-12 shrink-0 items-center gap-1.5 rounded-2xl border border-border px-3 text-sm font-medium text-fg hover:border-accent-ink/50"
            >
              <CalendarDays className="size-4 text-accent-ink" aria-hidden />
              {p.today}
            </button>
          </div>
        </div>
        <PlaceSearch id={placeId} value={place} onChange={changePlace} labels={labels.form} label={p.place} />
      </div>

      <div ref={resultsRef} aria-live="polite" aria-busy={busy} className="space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold text-fg md:text-4xl">{title}</h2>
            <p className="mt-2 text-sm text-muted">{fillTemplate(p.times, { place: panchang.place.name })}</p>
          </div>
          <ToolActions
            labels={labels.actions}
            shareTitle={title}
            onDownload={() =>
              download(
                `vidhilikhit-panchang-${panchang.date}-${fileSlug(panchang.place.name.split(",")[0] ?? "")}.pdf`,
                title,
              )
            }
          />
        </div>
        <div className={cn("space-y-6 transition-opacity", busy && "opacity-60")}>
          <div ref={bandRef}>
            <PanchangBand panchang={panchang} names={names} labels={p} locale={locale} />
          </div>
          <PanchangView panchang={panchang} names={names} labels={p} locale={locale} />
        </div>
        <p className="text-sm text-muted">{content.note}</p>
        <AskLink
          tool="panchang"
          label={labels.ask.panchang.label}
          hint={labels.ask.hint}
          message={muhurtaMessage}
        />
        <ToolBookCard
          title={content.cta.title}
          text={content.cta.text}
          label={content.cta.label}
          href={content.cta.href}
          booking={booking}
          locale={locale}
          layout="wide"
        />
      </div>

      <NudgeCard
        tool="panchang"
        title={content.cta.title}
        text={labels.ask.popup.panchang}
        message={muhurtaMessage}
        booking={booking}
        href={content.cta.href}
        labels={labels.ask.popup}
        locale={locale}
        armed
        watch={bandRef}
        delayMs={NUDGE_DELAY_MS}
        pdfSaved={pdfSaved}
      />

      {printing ? (
        <ReportSheet ref={reportRef} lang={locale} ask={pdfAsk}>
          <ReportPage
            title={title}
            details={[fillTemplate(p.times, { place: panchang.place.name })]}
            page={1}
            pages={1}
            generatedOn={formatLongDate(localDateKey(new Date(), panchang.place.timeZone), locale)}
            labels={labels.pdf}
          >
            <PanchangView panchang={panchang} names={names} labels={p} locale={locale} print />
          </ReportPage>
        </ReportSheet>
      ) : null}
    </div>
  );
}
