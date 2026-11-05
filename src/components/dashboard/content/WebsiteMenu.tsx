"use client";

import { useState } from "react";
import { loadDocuments, saveDraft } from "@/lib/dashboard/content-data";
import type { EditablePage } from "@/lib/dashboard/pages";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { HideableFeature, PagesDocument } from "@/types";
import { useDashboard } from "../DashboardShell";
import { usePublish } from "../publish/PublishProvider";
import { Panel, Switch } from "../ui/controls";
import { useToast } from "../ui/Toaster";

type WebsiteMenuProps = {
  /** The pages that can be switched off, in the list's order. */
  pages: EditablePage[];
  /** Switched off in the saved draft, and as live. */
  hidden: Set<string>;
  liveHidden: Set<string>;
  onChange: (hidden: Set<string>) => void;
};

/**
 * The top of the Pages list: every page that can be switched off (the free
 * tools and the marketing pages), each with its switch. A switch saves at once
 * into the shared `pages` draft (the same one a page's own switch uses);
 * after Publish the page leaves the menus, the footer, the Home page and Google.
 */
export function WebsiteMenu({ pages, hidden, liveHidden, onChange }: WebsiteMenuProps) {
  const { content } = useDashboard();
  const toast = useToast();
  const { refresh: refreshPublish, setSheetOpen } = usePublish();
  const [busy, setBusy] = useState(false);
  const p = content.pages;

  const toggle = async (feature: HideableFeature, name: string, on: boolean) => {
    const before = hidden;
    const optimistic = new Set(hidden);
    if (on) optimistic.delete(feature);
    else optimistic.add(feature);
    onChange(optimistic);
    setBusy(true);
    try {
      // The document is shared with each page's own switch: change this page in its latest draft.
      const [latest] = await loadDocuments(["pages"]);
      const next = new Set<string>(((latest?.draft ?? {}) as PagesDocument).hidden ?? []);
      if (on) next.delete(feature);
      else next.add(feature);
      await saveDraft("pages", { hidden: [...next] });
      onChange(next);
      refreshPublish();
      toast({ text: fillTemplate(on ? p.menu.showSaved : p.menu.hideSaved, { name }), action: { label: content.publish.short, run: () => setSheetOpen(true) } });
    } catch {
      onChange(before);
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={p.menu.title} text={p.menu.text}>
      <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {pages.map((page) => {
          const feature = page.feature as HideableFeature;
          const name = p.names[page.key as keyof typeof p.names] ?? page.key;
          const on = !hidden.has(feature);
          const changed = hidden.has(feature) !== liveHidden.has(feature);
          return (
            <li
              key={page.key}
              className={cn("flex items-center gap-3 rounded-2xl border px-4 py-3 transition-colors", on ? "border-border bg-bg" : "border-dashed border-accent-ink/40 bg-accent/[0.06]")}
            >
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate font-medium", on ? "text-fg" : "text-muted")}>{name}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={cn("text-xs", on ? "text-emerald-700 dark:text-emerald-300" : "text-muted")}>{on ? p.menu.shown : p.menu.hidden}</span>
                  {changed ? <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-ink">{p.unpublished}</span> : null}
                </span>
              </span>
              <Switch checked={on} disabled={busy} onChange={(next) => void toggle(feature, name, next)} label={fillTemplate(p.editor.visibility.label, { name })} />
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
