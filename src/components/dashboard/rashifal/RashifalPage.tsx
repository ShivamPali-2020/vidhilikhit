"use client";

import { AnimatePresence, m } from "motion/react";
import { useState } from "react";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import type { UiDictionary } from "@/types";
import { useDashboard } from "../DashboardShell";
import { Segmented } from "../ui/controls";
import { ReadingsTab } from "./ReadingsTab";
import { useRashifalEngine } from "./use-rashifal-engine";
import { WordsTab } from "./WordsTab";

type Tab = "readings" | "words";

/**
 * Rashifal (`/dashboard/rashifal/`): Siddhesh's own readings for any rashi
 * and day, week or month (live as soon as they're saved), and the sentences
 * the calculated readings are made of (live after Publish). The astronomy
 * engine loads with the page and calculates in the browser.
 */
export function RashifalPage({ labels }: { labels: UiDictionary["horoscope"] }) {
  const { content } = useDashboard();
  const t = content.rashifal;
  const engine = useRashifalEngine();
  const [tab, setTab] = useState<Tab>("readings");

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-semibold text-fg">{t.title}</h1>
          <p className="mt-1 max-w-2xl text-muted">{t.text}</p>
        </div>
        <Segmented
          label={t.tabs.label}
          value={tab}
          onChange={setTab}
          options={[
            { value: "readings", label: t.tabs.readings },
            { value: "words", label: t.tabs.words },
          ]}
        />
      </header>

      {engine.status === "loading" ? (
        <p role="status" className="py-16 text-center text-muted">
          {t.loading}
        </p>
      ) : engine.status === "error" ? (
        <p role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center text-fg">
          {t.error}
        </p>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <m.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2, ease: EASE_OUT_SOFT }}>
            {tab === "readings" ? <ReadingsTab engine={engine.engine} labels={labels} /> : <WordsTab engine={engine.engine} labels={labels} />}
          </m.div>
        </AnimatePresence>
      )}
    </div>
  );
}
