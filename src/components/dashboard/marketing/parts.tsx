"use client";

import { Copy, QrCode, Share2 } from "lucide-react";
import { useState } from "react";
import { funnelWidths } from "@/lib/marketing/cards";
import { cn } from "@/lib/utils/cn";
import type { LinkNumbers } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useToast } from "../ui/Toaster";
import { QrSheet } from "./QrSheet";

type Words = DashboardContent["marketing"];

/** "1 visit", "1,240 visits". */
export const countWith = (value: number, unit: { one: string; many: string }): string => `${value.toLocaleString("en-IN")} ${value === 1 ? unit.one : unit.many}`;

/** A small line of daily visits (the card's last 30 days). */
export function Sparkline({ values, label, className }: { values: readonly number[]; label: string; className?: string }) {
  const width = 120;
  const height = 32;
  const top = Math.max(1, ...values);
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const points = values.map((value, index) => `${Math.round(index * step * 10) / 10},${Math.round((height - 3 - (value / top) * (height - 6)) * 10) / 10}`);
  const area = points.length > 0 ? `M0,${height} L${points.join(" L")} L${width},${height} Z` : "";
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className={cn("h-8 w-28", className)} preserveAspectRatio="none">
      <path d={area} className="fill-accent/15" />
      <polyline points={points.join(" ")} fill="none" className="stroke-accent-ink" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Visits as the whole bar, chats and bookings as the part of it they became. */
export function MiniFunnel({ numbers, words }: { numbers: Pick<LinkNumbers, "visits" | "chats" | "bookings">; words: Words }) {
  const widths = funnelWidths(numbers);
  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm text-muted">
        <span className="font-semibold tabular-nums text-fg">{countWith(numbers.visits, words.units.visits)}</span>
        <span aria-hidden>→</span>
        <span className="font-semibold tabular-nums text-fg">{countWith(numbers.chats, words.units.chats)}</span>
        <span aria-hidden>→</span>
        <span className="font-semibold tabular-nums text-fg">{countWith(numbers.bookings, words.units.bookings)}</span>
      </p>
      <div aria-hidden className="relative h-2.5 overflow-hidden rounded-full bg-subtle">
        <span className={cn("absolute inset-y-0 left-0 rounded-full bg-primary/25", numbers.visits > 0 ? "w-full" : "w-0")} />
        <span className="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width] duration-700" style={{ width: `${widths.chats}%` }} />
        <span className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-700" style={{ width: `${widths.bookings}%` }} />
      </div>
    </div>
  );
}

/** Copy, QR and Share for a link: copied with a toast; shared with the phone's own sheet (on a computer, copied). */
export function LinkActions({ name, url, words, compact = false }: { name: string; url: string; words: Words; compact?: boolean }) {
  const toast = useToast();
  const [qrOpen, setQrOpen] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ text: words.actions.copied });
    } catch {
      toast({ text: words.actions.copyFailed, tone: "error" });
    }
  };
  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: name, url });
        return;
      } catch (error) {
        // Closed without sharing: nothing more to do.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copy();
  };
  const button = cn(
    "inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-sm font-medium text-fg transition hover:-translate-y-0.5 hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
    compact && "px-2.5",
  );
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} onClick={() => void copy()}>
        <Copy className="size-4" aria-hidden />
        {words.actions.copy}
      </button>
      <button type="button" className={button} onClick={() => setQrOpen(true)}>
        <QrCode className="size-4" aria-hidden />
        {words.actions.qr}
      </button>
      <button type="button" className={button} onClick={() => void share()}>
        <Share2 className="size-4" aria-hidden />
        {words.actions.share}
      </button>
      {qrOpen ? <QrSheet name={name} url={url} words={words} onClose={() => setQrOpen(false)} /> : null}
    </div>
  );
}
