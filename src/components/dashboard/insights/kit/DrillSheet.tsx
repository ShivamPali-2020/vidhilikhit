"use client";

import { Download, LoaderCircle } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/common/Button";
import { csvName, toCsv, type CsvCell } from "@/lib/insights/csv";
import { istDay } from "@/lib/insights/periods";
import { useDashboard } from "../../DashboardShell";
import { Sheet } from "../../ui/Sheet";

/** Saves text as a file from the browser (nothing is sent anywhere). */
const saveFile = (name: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
};

export type DrillCsv = { head: readonly string[]; rows: readonly (readonly CsvCell[])[] };

/**
 * The list behind a number (Insights: "every number opens the list it
 * counts"), beside the page: from the right on computers, from the bottom on
 * phones. Download CSV asks `download` for the whole list (not only the rows
 * shown) and saves it for Excel; the caller leaves money columns out for the
 * team.
 */
export function DrillSheet({ title, text, download, onClose, children }: { title: string; text?: string; download?: (() => Promise<DrillCsv>) | null; onClose: () => void; children: ReactNode }) {
  const { content } = useDashboard();
  const w = content.insights.kit;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const save = async () => {
    if (!download) return;
    setBusy(true);
    setFailed(false);
    try {
      const csv = await download();
      saveFile(csvName(title, istDay(Date.now())), toCsv(csv.head, csv.rows));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet side title={title} closeLabel={w.close} onClose={onClose}>
      <div className="space-y-4">
        {text || download ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {text ? <p className="text-sm text-muted">{text}</p> : <span />}
            {download ? (
              <Button variant="secondary" className="h-9 px-4" disabled={busy} onClick={() => void save()}>
                {busy ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
                {w.download}
              </Button>
            ) : null}
          </div>
        ) : null}
        {failed ? (
          <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
            {w.downloadFailed}
          </p>
        ) : null}
        {children}
      </div>
    </Sheet>
  );
}
