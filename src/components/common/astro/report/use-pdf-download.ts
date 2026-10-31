"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { downloadPdf } from "@/lib/pdf/download-pdf";

/**
 * Renders a report only while it is being saved, then turns its pages
 * (elements marked `data-report-page`) into a PDF.
 *
 * ```tsx
 * const pdf = usePdfDownload();
 * <ToolActions onDownload={() => pdf.download("vidhilikhit-kundli-asha.pdf", "Kundli of Asha")} />
 * {pdf.printing ? <ReportSheet ref={pdf.ref}>…</ReportSheet> : null}
 * ```
 */
export const usePdfDownload = () => {
  const [printing, setPrinting] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const download = async (fileName: string, title: string): Promise<File> => {
    flushSync(() => setPrinting(true));
    try {
      const root = ref.current;
      if (!root) throw new Error("Report did not render");
      await Promise.all(Array.from(root.querySelectorAll("img")).map((img) => img.decode().catch(() => undefined)));
      return await downloadPdf(Array.from(root.querySelectorAll<HTMLElement>("[data-report-page]")), fileName, title);
    } finally {
      setPrinting(false);
    }
  };

  return { printing, ref, download };
};
