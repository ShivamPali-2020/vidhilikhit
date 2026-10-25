import type { ReactNode, Ref } from "react";
import { createPortal } from "react-dom";
import { fillTemplate } from "@/lib/format";
import { A4_PX } from "@/lib/pdf/download-pdf";
import { lightThemeStyle } from "@/lib/pdf/report-theme";
import type { UiDictionary } from "@/types";

type ReportSheetProps = { ref: Ref<HTMLDivElement>; lang: string; children: ReactNode };

/**
 * Off-screen holder for report pages while a PDF is made. Always light
 * themed, and outside the page layout so nothing on screen moves.
 */
export function ReportSheet({ ref, lang, children }: ReportSheetProps) {
  return createPortal(
    <div aria-hidden className="pointer-events-none fixed left-[-10000px] top-0">
      <div ref={ref} lang={lang} style={lightThemeStyle} className="bg-bg font-sans text-fg">
        {children}
      </div>
    </div>,
    document.body,
  );
}

type ReportPageProps = {
  title: string;
  subtitle?: string;
  page: number;
  pages: number;
  /** Already formatted date the report was made. */
  generatedOn: string;
  labels: UiDictionary["tools"]["pdf"];
  children: ReactNode;
};

/** One A4 page: logo and title at the top, disclaimer and page number at the bottom. */
export function ReportPage({ title, subtitle, page, pages, generatedOn, labels, children }: ReportPageProps) {
  return (
    <div
      data-report-page
      style={{ width: A4_PX.width, height: A4_PX.height }}
      className="relative flex flex-col overflow-hidden bg-bg px-12 pb-10 pt-10"
    >
      <header className="flex items-center justify-between gap-6 border-b border-border pb-5">
        <div>
          <p className="font-display text-3xl font-semibold leading-tight text-fg">{title}</p>
          {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
        </div>
        {/* A plain image, so the PDF renderer can embed it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-full.svg" alt="" width={120} height={84} className="h-[84px] w-[120px] object-contain" />
      </header>
      <div className="mt-6 flex-1">{children}</div>
      <footer className="border-t border-border pt-4 text-[11px] leading-relaxed text-muted">
        <p>{labels.disclaimer}</p>
        <p className="mt-1 flex justify-between">
          <span>{fillTemplate(labels.generated, { date: generatedOn })}</span>
          <span>{fillTemplate(labels.page, { page, pages })}</span>
        </p>
      </footer>
    </div>
  );
}
