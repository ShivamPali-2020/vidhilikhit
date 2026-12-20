import { createContext, use, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";
import { siteConfig } from "@/config/site.config";
import { fillTemplate } from "@/lib/format";
import { A4_PX } from "@/lib/pdf/download-pdf";
import { lightThemeStyle } from "@/lib/pdf/report-theme";
import type { PdfAsk, UiDictionary } from "@/types";

/** The last page's QR and line, from `usePdfDownload` through `ReportSheet`. */
const AskContext = createContext<PdfAsk | null>(null);

type ReportSheetProps = {
  ref: Ref<HTMLDivElement>;
  lang: string;
  /** The last page's "Questions?" QR and line (`usePdfDownload().ask`), or null for none. */
  ask?: PdfAsk | null;
  children: ReactNode;
};

/**
 * Off-screen holder for report pages while a PDF is made. Always light
 * themed, and outside the page layout so nothing on screen moves.
 */
export function ReportSheet({ ref, lang, ask = null, children }: ReportSheetProps) {
  return createPortal(
    <div aria-hidden className="pointer-events-none fixed left-[-10000px] top-0">
      <div ref={ref} lang={lang} style={lightThemeStyle} className="bg-bg font-sans text-fg">
        <AskContext value={ask}>{children}</AskContext>
      </div>
    </div>,
    document.body,
  );
}

type ReportPageProps = {
  title: string;
  /** Short facts under the title (birth date, time, place…), shown as chips. */
  details?: string[];
  page: number;
  pages: number;
  /** Already formatted date the report was made. */
  generatedOn: string;
  labels: UiDictionary["tools"]["pdf"];
  children: ReactNode;
};

/**
 * A few fixed stars in the header band (percent positions, size in px): along
 * its top and bottom edges and the right-hand side, clear of the text.
 */
const STARS = [
  [6, 9, 2],
  [21, 6, 1.5],
  [37, 10, 1.5],
  [52, 5, 2],
  [64, 12, 1.5],
  [72, 46, 2.5],
  [77, 90, 1.5],
  [97, 14, 2],
  [96, 86, 1.5],
] as const;

/**
 * One A4 page. A night-sky band like the website's results opens it (brand,
 * title, the details as chips, the gold mandala); the disclaimer and page
 * number close it. The page clips anything that runs past its foot, so a
 * report must fit its content to the page.
 *
 * The last page swaps the mandala for a QR that opens WhatsApp and adds
 * "Questions? Scan the code above…" to its foot (docs/sections/kundli-tool/SKILL.md
 * → Nudges), both the same size as what they replace, so nothing moves.
 */
export function ReportPage({ title, details = [], page, pages, generatedOn, labels, children }: ReportPageProps) {
  const sheetAsk = use(AskContext);
  const ask = page === pages ? sheetAsk : null;
  return (
    <div
      data-report-page
      style={{ width: A4_PX.width, height: A4_PX.height }}
      className="relative flex flex-col overflow-hidden bg-bg"
    >
      <header className="relative overflow-hidden bg-brand-indigo px-12 pb-7 pt-8 text-brand-ivory">
        {/* The website's gold and rose glows, as gradients (the PDF renderer can't be trusted with blur). */}
        <div
          aria-hidden
          className="absolute -right-24 -top-32 size-96 rounded-full bg-[radial-gradient(closest-side,rgb(var(--c-accent)/0.32),transparent)]"
        />
        <div
          aria-hidden
          className="absolute -bottom-40 -left-24 size-80 rounded-full bg-[radial-gradient(closest-side,theme(colors.rose.400),transparent)] opacity-25"
        />
        {STARS.map(([left, top, size]) => (
          <span
            key={`${left}-${top}`}
            aria-hidden
            className="absolute rounded-full bg-brand-ivory/70"
            style={{ left: `${left}%`, top: `${top}%`, width: size, height: size }}
          />
        ))}
        <div className="relative flex items-center justify-between gap-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand-gold">{siteConfig.name}</p>
            <p className="mt-2 font-display text-[1.9rem] font-semibold leading-tight">{title}</p>
            {details.length > 0 ? (
              <ul className="mt-3 flex flex-wrap gap-2">
                {details.map((detail) => (
                  <li key={detail} className="rounded-full bg-brand-ivory/10 px-3 py-1 text-xs text-brand-lavender ring-1 ring-brand-ivory/15">
                    {detail}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {/* Plain images, so the PDF renderer can embed them. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ask ? ask.qr : "/brand/logo-mark-gold.svg"} alt="" width={84} height={84} className="size-[84px] shrink-0" />
        </div>
      </header>
      <div className="min-h-0 flex-1 px-12 pt-6">{children}</div>
      <footer className="mx-12 mb-7 mt-3 border-t border-border pt-3 text-[10.5px] leading-relaxed text-muted">
        <p>{labels.disclaimer}</p>
        <p className="mt-1 flex justify-between gap-4">
          <span>{fillTemplate(labels.generated, { date: generatedOn })}</span>
          {ask ? <span className="font-semibold text-accent-ink">{ask.line}</span> : null}
          <span>{fillTemplate(labels.page, { page, pages })}</span>
        </p>
      </footer>
    </div>
  );
}
