"use client";

import { lazy, Suspense } from "react";
import { cn } from "@/lib/utils/cn";
import { useDashboard } from "../DashboardShell";
import type { NoteEditorProps } from "./NoteEditor";

// The editor (Tiptap) loads only when a note field is on screen.
const NoteEditor = lazy(() => import("./NoteEditor"));

/** The notes editor, loaded on demand; a quiet box of the same size until then. */
export function NoteField(props: NoteEditorProps) {
  const { content } = useDashboard();
  return (
    <Suspense
      fallback={
        <div className={cn("rounded-2xl border border-border bg-bg px-3.5 py-3 text-sm text-muted", props.tall ? "min-h-[12rem]" : "min-h-[8.5rem]")} role="status">
          {content.writing.loading}
        </div>
      }
    >
      <NoteEditor {...props} />
    </Suspense>
  );
}
