"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { FreeTool } from "@/lib/insights/journey";
import { trackTool } from "@/lib/insights/tracker";
import { downloadPdf } from "@/lib/pdf/download-pdf";

/**
 * Renders a report only while it is being saved, then turns its pages
 * (elements marked `data-report-page`) into a PDF.
 *
 * ```tsx
 * const pdf = usePdfDownload("kundli");
 * <ToolActions onDownload={() => pdf.download("vidhilikhit-kundli-asha.pdf", "Kundli of Asha")} />
 * {pdf.printing ? <ReportSheet ref={pdf.ref}>…</ReportSheet> : null}
 * ```
 *
 * A download is noted for Insights as `tool`'s PDF (never what's in it).
 */
export const usePdfDownload = (tool: FreeTool) => {
  const [printing, setPrinting] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const download = async (fileName: string, title: string): Promise<File> => {
    flushSync(() => setPrinting(true));
    try {
      const root = ref.current;
      if (!root) throw new Error("Report did not render");
      await Promise.all(Array.from(root.querySelectorAll("img")).map((img) => img.decode().catch(() => undefined)));
      const file = await downloadPdf(Array.from(root.querySelectorAll<HTMLElement>("[data-report-page]")), fileName, title);
      trackTool(tool, "pdf");
      return file;
    } finally {
      setPrinting(false);
    }
  };

  return { printing, ref, download };
};
