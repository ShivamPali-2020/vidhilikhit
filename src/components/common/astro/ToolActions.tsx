"use client";

import { Check, Download, Loader2, PencilLine, Share2 } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils/cn";
import type { UiDictionary } from "@/types";
import { Button } from "../Button";

type ToolActionsProps = {
  labels: UiDictionary["tools"]["actions"];
  /** Builds and saves the PDF. */
  onDownload: () => Promise<void>;
  /** Title used by the phone's share sheet. */
  shareTitle: string;
  /** Takes the visitor back to the form. */
  onEdit?: () => void;
  className?: string;
};

/**
 * Download PDF · Share · Change details. Share uses the phone's share sheet
 * where there is one, and copies the link (with the details in its hash) elsewhere.
 */
export function ToolActions({ labels, onDownload, shareTitle, onEdit, className }: ToolActionsProps) {
  const [pdf, setPdf] = useState<"idle" | "busy" | "error">("idle");
  const [copied, setCopied] = useState(false);

  const download = async () => {
    setPdf("busy");
    try {
      await onDownload();
      setPdf("idle");
    } catch {
      setPdf("error");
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
      <Button onClick={download} disabled={pdf === "busy"}>
        {pdf === "busy" ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Download className="size-4" aria-hidden />
        )}
        {pdf === "busy" ? labels.preparing : labels.download}
      </Button>
      <Button variant="secondary" onClick={share}>
        {copied ? <Check className="size-4" aria-hidden /> : <Share2 className="size-4" aria-hidden />}
        {copied ? labels.copied : labels.share}
      </Button>
      {onEdit ? (
        <Button variant="ghost" onClick={onEdit}>
          <PencilLine className="size-4" aria-hidden />
          {labels.edit}
        </Button>
      ) : null}
      <p role="status" className="w-full text-sm text-red-700 empty:hidden dark:text-red-300">
        {pdf === "error" ? labels.pdfError : ""}
      </p>
    </div>
  );
}
