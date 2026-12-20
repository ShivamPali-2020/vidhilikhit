"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { themeConfig } from "@/config/theme.config";
import { trackTool, websiteRef } from "@/lib/insights/tracker";
import { qrMatrix, qrSvg, svgDataUrl } from "@/lib/marketing/qr";
import { pdfAsk } from "@/lib/nudges";
import { downloadPdf } from "@/lib/pdf/download-pdf";
import type { PdfAsk, PdfTool, UiDictionary } from "@/types";

const { indigo, ivory, gold } = themeConfig.brand;

/**
 * The last page's "Questions?" QR and line (docs/sections/kundli-tool/SKILL.md
 * → Nudges). The QR has no logo and medium error correction, so a printed
 * code at the logo's size stays easy to scan. Null if it can't be drawn: the
 * PDF is still made, with the logo as on every other page.
 */
const lastPageAsk = async (labels: UiDictionary["tools"]["pdf"], tool: PdfTool): Promise<PdfAsk | null> => {
  const { href, line } = pdfAsk(labels, tool, websiteRef());
  try {
    const matrix = await qrMatrix(href, "M");
    return { qr: svgDataUrl(qrSvg(matrix, { dark: indigo, light: ivory, accent: gold, logo: null })), line };
  } catch {
    return null;
  }
};

/**
 * Renders a report only while it is being saved, then turns its pages
 * (elements marked `data-report-page`) into a PDF.
 *
 * ```tsx
 * const pdf = usePdfDownload("kundli", labels.pdf);
 * <ToolActions onDownload={() => pdf.download("vidhilikhit-kundli-asha.pdf", "Kundli of Asha")} />
 * {pdf.printing ? <ReportSheet ref={pdf.ref} ask={pdf.ask}>…</ReportSheet> : null}
 * ```
 *
 * `ask` is the last page's QR and line (pass it to `ReportSheet`); `saved`
 * counts the PDFs saved (the corner nudge card slides up after one). A
 * download is noted for Insights as `tool`'s PDF (never what's in it).
 */
export const usePdfDownload = (tool: PdfTool, labels: UiDictionary["tools"]["pdf"]) => {
  const [printing, setPrinting] = useState(false);
  const [ask, setAsk] = useState<PdfAsk | null>(null);
  const [saved, setSaved] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  const download = async (fileName: string, title: string): Promise<File> => {
    const lastPage = await lastPageAsk(labels, tool);
    flushSync(() => {
      setAsk(lastPage);
      setPrinting(true);
    });
    try {
      const root = ref.current;
      if (!root) throw new Error("Report did not render");
      await Promise.all(Array.from(root.querySelectorAll("img")).map((img) => img.decode().catch(() => undefined)));
      const file = await downloadPdf(Array.from(root.querySelectorAll<HTMLElement>("[data-report-page]")), fileName, title);
      trackTool(tool, "pdf");
      setSaved((count) => count + 1);
      return file;
    } finally {
      setPrinting(false);
    }
  };

  return { printing, ref, download, ask, saved };
};
