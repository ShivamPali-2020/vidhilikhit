"use client";

import { Check, CircleCheck, Download, Loader2, PencilLine, Send, Share2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import type { UiDictionary } from "@/types";
import { Button } from "../Button";

type ToolActionsProps = {
  labels: UiDictionary["tools"]["actions"];
  /** Builds and saves the PDF; resolves with the file (to offer sending it). */
  onDownload: () => Promise<File>;
  /** Title used by the phone's share sheet. */
  shareTitle: string;
  /** Takes the visitor back to the form. */
  onEdit?: () => void;
  /** More actions after Share (e.g. "Save to my account"). */
  extra?: ReactNode;
  className?: string;
};

type PdfState = { state: "idle" | "busy" | "error" } | { state: "done"; file: File };

/** True where the phone can hand a file to other apps (WhatsApp, Drive, Files…). */
const canSendFile = (file: File): boolean => {
  try {
    return typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
};

/**
 * Download PDF · Share · Change details. Share uses the phone's share sheet
 * where there is one, and copies the link (with the details in its hash) elsewhere.
 * Once a PDF is saved, a line says where to find it, and phones that can
 * share files get "Send PDF" (straight to WhatsApp, Drive, …).
 */
export function ToolActions({ labels, onDownload, shareTitle, onEdit, extra, className }: ToolActionsProps) {
  const [pdf, setPdf] = useState<PdfState>({ state: "idle" });
  const [copied, setCopied] = useState(false);

  const download = async () => {
    setPdf({ state: "busy" });
    try {
      setPdf({ state: "done", file: await onDownload() });
    } catch {
      setPdf({ state: "error" });
    }
  };

  const sendPdf = async (file: File) => {
    try {
      await navigator.share({ files: [file], title: shareTitle });
    } catch {
      // The visitor closed the share sheet.
    }
  };

  const share = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: shareTitle, url });
      } catch {
        // The visitor closed the share sheet.
      }
      return;
    }
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Button onClick={download} disabled={pdf.state === "busy"}>
        {pdf.state === "busy" ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Download className="size-4" aria-hidden />
        )}
        {pdf.state === "busy" ? labels.preparing : labels.download}
      </Button>
      <Button variant="secondary" onClick={share}>
        {copied ? <Check className="size-4" aria-hidden /> : <Share2 className="size-4" aria-hidden />}
        {copied ? labels.copied : labels.share}
      </Button>
      {extra}
      {onEdit ? (
        <Button variant="ghost" onClick={onEdit}>
          <PencilLine className="size-4" aria-hidden />
          {labels.edit}
        </Button>
      ) : null}
      <div role="status" className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 text-sm empty:hidden">
        {pdf.state === "error" ? <p className="text-red-700 dark:text-red-300">{labels.pdfError}</p> : null}
        {pdf.state === "done" ? (
          <>
            <p className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
              <CircleCheck className="size-4 shrink-0" aria-hidden />
              {labels.pdfSaved}
            </p>
            {canSendFile(pdf.file) ? (
              <button
                type="button"
                onClick={() => void sendPdf(pdf.file)}
                className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1.5 font-semibold text-fg transition-colors hover:bg-accent/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Send className="size-4 text-accent-ink" aria-hidden />
                {labels.sendPdf}
              </button>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
