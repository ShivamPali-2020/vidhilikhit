"use client";

import { ArrowUpRight } from "lucide-react";
import { whatsappHref } from "@/lib/booking";
import { BOOKING_CHAT, type FreeTool } from "@/lib/insights/journey";
import { trackAsk } from "@/lib/insights/tracker";
import { cn } from "@/lib/utils/cn";

type AskLinkProps = {
  /** The tool it belongs to, for Insights (`asked`). */
  tool: FreeTool;
  /** The words on the link, e.g. "Ask Siddhesh what this period means for you". */
  label: string;
  /** The WhatsApp message, already written (`src/lib/nudges.ts`). */
  message: string;
  /** Said to screen readers and on hover: it opens WhatsApp with the result written. */
  hint: string;
  /** `dark`: on the night-sky bands (gold); `light` elsewhere. */
  tone?: "light" | "dark";
  className?: string;
};

/**
 * A free tool's "Ask Siddhesh" nudge: one quiet line of text beside the
 * result it is about, never a button or a pop-up. It opens WhatsApp with the
 * visitor's result and birth details already written (they see and send it
 * themselves), ending with their website code like a booking chat, and is
 * noted for Insights as `asked` with the tool (never what was written).
 */
export function AskLink({ tool, label, message, hint, tone = "light", className }: AskLinkProps) {
  return (
    <a
      href={whatsappHref(message)}
      {...BOOKING_CHAT}
      target="_blank"
      rel="noopener noreferrer"
      title={hint}
      onClick={() => trackAsk(tool)}
      className={cn(
        "group inline-flex items-start gap-1 text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
        tone === "dark" ? "text-brand-gold focus-visible:ring-offset-brand-indigo" : "text-accent-ink focus-visible:ring-offset-bg",
        className,
      )}
    >
      <span>
        {label}
        <span className="sr-only"> ({hint})</span>
      </span>
      <ArrowUpRight className="mt-0.5 size-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
    </a>
  );
}
