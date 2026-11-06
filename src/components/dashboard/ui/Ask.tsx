"use client";

import { m } from "motion/react";
import { Button } from "@/components/common/Button";
import { cn } from "@/lib/utils/cn";

/** An inline "are you sure?" with two buttons. */
export function Ask({ text, yes, no, onYes, onNo, danger }: { text: string; yes: string; no: string; onYes: () => void; onNo: () => void; danger?: boolean }) {
  return (
    <m.div
      role="alertdialog"
      aria-label={text}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className={cn("flex flex-wrap items-center gap-2 rounded-2xl p-3 pl-4", danger ? "bg-rose-600/[0.07]" : "bg-accent/10")}
    >
      <p className="min-w-0 flex-1 basis-56 text-sm text-fg">{text}</p>
      <Button variant="ghost" className="h-9 px-3" onClick={onNo}>
        {no}
      </Button>
      {danger ? (
        <button type="button" onClick={onYes} className="inline-flex h-9 items-center rounded-full bg-rose-700 px-4 text-sm font-medium text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {yes}
        </button>
      ) : (
        <Button className="h-9 px-4" onClick={onYes}>
          {yes}
        </Button>
      )}
    </m.div>
  );
}
