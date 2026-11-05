"use client";

import { ArrowDown, ArrowLeft, ArrowUp, RotateCw } from "lucide-react";
import { m } from "motion/react";
import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { Button } from "@/components/common/Button";
import { applyLayout, type PageLayoutDoc } from "@/lib/content/page-layout";
import { layoutKey } from "@/lib/content/page-seeds";
import { diffPatch } from "@/lib/content/patch";
import { loadDocuments, saveDraft } from "@/lib/dashboard/content-data";
import { editablePage, humanize, type EditablePage } from "@/lib/dashboard/pages";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ContentDocument, HideableFeature, PagesDocument } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { usePublish } from "../publish/PublishProvider";
import { Panel, Switch } from "../ui/controls";
import { SaveBar } from "../ui/SaveBar";
import { useToast } from "../ui/Toaster";

type Load =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error" }
  | {
      status: "ready";
      page: EditablePage;
      layout: { saved: PageLayoutDoc; draft: PageLayoutDoc };
      /** Whether the page shows on the website (null for pages that can't be switched off). */
      shown: { saved: boolean; draft: boolean } | null;
    };

/** The pages switched off, from the `pages` document's draft. */
const hiddenOf = (document: ContentDocument | undefined): HideableFeature[] => ((document?.draft ?? {}) as PagesDocument).hidden ?? [];

const sameJson = (a: unknown, b: unknown) => diffPatch(a, b) === undefined && diffPatch(b, a) === undefined;

const arrowClass =
  "grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-25";

/** Which sections the page shows, in which order: one row each with Shown or Hidden, its switch and the arrows. */
function LayoutList({
  sections,
  nameOf,
  onMove,
  onShow,
  labels,
}: {
  sections: readonly { id: string; type: string; enabled: boolean }[];
  nameOf: (section: { id: string; type: string }) => string;
  onMove: (id: string, by: -1 | 1) => void;
  onShow: (id: string, shown: boolean) => void;
  labels: DashboardContent["pages"]["editor"];
}) {
  return (
    <ul className="-my-1 divide-y divide-border">
      {sections.map((section, index) => {
        const name = nameOf(section);
        return (
          <m.li key={section.id} layout transition={{ type: "spring", stiffness: 500, damping: 40 }} className="flex items-center gap-1 py-2">
            <span className="min-w-0 flex-1">
              <span className={cn("block truncate text-sm font-semibold", section.enabled ? "text-fg" : "text-muted line-through decoration-muted/60")}>{name}</span>
              <span className={cn("block text-xs", section.enabled ? "text-emerald-700 dark:text-emerald-300" : "text-muted")}>{section.enabled ? labels.shown : labels.hidden}</span>
            </span>
            <button type="button" disabled={index === 0} onClick={() => onMove(section.id, -1)} aria-label={fillTemplate(labels.moveUp, { name })} className={arrowClass}>
              <ArrowUp className="size-4" aria-hidden />
            </button>
            <button type="button" disabled={index === sections.length - 1} onClick={() => onMove(section.id, 1)} aria-label={fillTemplate(labels.moveDown, { name })} className={arrowClass}>
              <ArrowDown className="size-4" aria-hidden />
            </button>
            <Switch checked={section.enabled} onChange={(on) => onShow(section.id, on)} label={fillTemplate(labels.show, { name })} className="ml-1" />
          </m.li>
        );
      })}
    </ul>
  );
}

/**
 * One website page's sections (`/dashboard/page/?page=…`): whether the page
 * shows on the website (pages that can be switched off), and which of its
 * sections show, in which order. Saved together with the save bar as drafts
 * (`layout:<page>`, `pages`) that go live with Publish. The words are in the
 * code (`src/content/`).
 */
export function PageSections() {
  const { content } = useDashboard();
  const p = content.pages;
  const toast = useToast();
  const { refresh: refreshPublish, setSheetOpen } = usePublish();
  const [pageName, setPageName] = useState<string | null | undefined>(undefined);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  const readAddress = useEffectEvent(() => setPageName(new URLSearchParams(window.location.search).get("page")));
  useEffect(() => {
    const frame = requestAnimationFrame(() => readAddress());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (pageName === undefined) return;
    const page = editablePage(pageName);
    let active = true;
    if (!page) {
      requestAnimationFrame(() => active && setLoad({ status: "missing" }));
      return () => {
        active = false;
      };
    }
    loadDocuments([layoutKey(page.key), "pages"]).then(
      (rows) => {
        if (!active) return;
        const documents: Record<string, ContentDocument> = Object.fromEntries(rows.map((row) => [row.key, row]));
        const layout = (documents[layoutKey(page.key)]?.draft ?? {}) as PageLayoutDoc;
        const shown = page.canHide && page.feature ? !hiddenOf(documents.pages).includes(page.feature as HideableFeature) : null;
        setLoad({ status: "ready", page, layout: { saved: layout, draft: layout }, shown: shown === null ? null : { saved: shown, draft: shown } });
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [pageName, attempt]);

  const back = (
    <Link href="/dashboard/pages/" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden />
      {p.editor.back}
    </Link>
  );

  if (load.status !== "ready") {
    return (
      <div className="space-y-4">
        {back}
        {load.status === "missing" || load.status === "error" ? (
          <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
            <p className="text-fg">{load.status === "missing" ? p.editor.notFound : content.gate.error}</p>
            {load.status === "error" ? (
              <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
                <RotateCw className="size-4" aria-hidden />
                {content.gate.retry}
              </Button>
            ) : null}
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-muted">
            {p.editor.loading}
          </p>
        )}
      </div>
    );
  }

  const { page, layout, shown } = load;
  const name = p.names[page.key as keyof typeof p.names] ?? page.key;
  const layoutDirty = !sameJson(layout.saved, layout.draft);
  const shownDirty = shown !== null && shown.saved !== shown.draft;
  const sections = applyLayout(page.config.sections, layout.draft);

  const setLayout = (next: PageLayoutDoc) => setLoad({ ...load, layout: { ...layout, draft: next } });
  const moveSection = (id: string, by: -1 | 1) => {
    const order = sections.map((section) => section.id);
    const index = order.indexOf(id);
    order.splice(index, 1);
    order.splice(index + by, 0, id);
    setLayout({ ...layout.draft, order });
  };
  const showSection = (id: string, on: boolean) => {
    const set = new Set(layout.draft.hidden ?? []);
    if (on) set.delete(id);
    else set.add(id);
    setLayout({ ...layout.draft, hidden: [...set] });
  };

  const save = async () => {
    setSaving(true);
    try {
      if (layoutDirty) await saveDraft(layoutKey(page.key), layout.draft as Record<string, unknown>);
      if (shownDirty && shown && page.feature) {
        // The pages document is shared by every page: change this page's switch in its latest draft.
        const [latest] = await loadDocuments(["pages"]);
        const hidden = new Set(hiddenOf(latest));
        if (shown.draft) hidden.delete(page.feature as HideableFeature);
        else hidden.add(page.feature as HideableFeature);
        await saveDraft("pages", { hidden: [...hidden] });
      }
      setLoad({ ...load, layout: { saved: layout.draft, draft: layout.draft }, shown: shown ? { saved: shown.draft, draft: shown.draft } : null });
      refreshPublish();
      toast({ text: p.editor.saved, action: { label: content.publish.short, run: () => setSheetOpen(true) } });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  const discard = () => setLoad({ ...load, layout: { ...layout, draft: layout.saved }, shown: shown ? { ...shown, draft: shown.saved } : null });

  return (
    <div className="max-w-2xl space-y-5">
      {back}
      <header>
        <h1 className="font-display text-3xl font-semibold text-fg">{name}</h1>
        <p className="mt-1 font-mono text-xs text-muted">{page.path}</p>
      </header>

      {shown ? (
        <div className={cn("flex items-center gap-4 rounded-3xl border p-4 transition-colors sm:p-5", shown.draft ? "border-border bg-surface" : "border-dashed border-accent-ink/40 bg-accent/[0.06]")}>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-fg">{shown.draft ? p.editor.visibility.title : p.editor.visibility.hiddenTitle}</span>
            <span className="mt-0.5 block text-sm text-muted">{shown.draft ? p.editor.visibility.on : p.editor.visibility.off}</span>
          </span>
          <Switch checked={shown.draft} onChange={(on) => setLoad({ ...load, shown: { ...shown, draft: on } })} label={fillTemplate(p.editor.visibility.label, { name })} />
        </div>
      ) : null}

      <Panel title={p.editor.layoutTitle} text={p.editor.layoutText}>
        <LayoutList sections={sections} nameOf={(section) => p.sectionNames[section.type] ?? humanize(section.id)} onMove={moveSection} onShow={showSection} labels={p.editor} />
      </Panel>

      <SaveBar open={layoutDirty || shownDirty} saving={saving} canSave onSave={save} onDiscard={discard} labels={content.common} />
    </div>
  );
}
