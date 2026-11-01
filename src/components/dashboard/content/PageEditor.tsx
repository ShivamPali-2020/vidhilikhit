"use client";

import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, Eye, RotateCw, Search, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import type { z } from "zod";
import { Button } from "@/components/common/Button";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { sectionSchemas } from "@/components/section/schemas";
import { getPublicEnv } from "@/config/env";
import { i18nConfig } from "@/config/i18n.config";
import { siteConfig } from "@/config/site.config";
import { applyLayout, type PageLayoutDoc } from "@/lib/content/page-layout";
import { pageContentSchema } from "@/lib/content/page-schema";
import { layoutKey, loadPageSeed, pageKey } from "@/lib/content/page-seeds";
import { diffPatch, mergePatch } from "@/lib/content/patch";
import { loadDocuments, saveDraft } from "@/lib/dashboard/content-data";
import { changedWords, humanize, problemsOf } from "@/lib/dashboard/page-form";
import { editablePage, type EditablePage } from "@/lib/dashboard/pages";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ContentDocument, HideableFeature, Locale, PagesDocument } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { usePublish } from "../publish/PublishProvider";
import { Panel, Segmented, Switch } from "../ui/controls";
import { SaveBar } from "../ui/SaveBar";
import { useToast } from "../ui/Toaster";
import { FieldEditor, type FormContext } from "./FieldEditor";
import { PagePreview } from "./PagePreview";

type Content = { meta: Record<string, unknown>; sections: Record<string, unknown> };
type Words = { seed: Content; saved: Content; draft: Content; live: Content };
type Load =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error" }
  | {
      status: "ready";
      page: EditablePage;
      words: Record<Locale, Words>;
      layout: { saved: PageLayoutDoc; draft: PageLayoutDoc };
      /** Whether the page shows on the website (null for pages that can't be switched off). */
      shown: { saved: boolean; draft: boolean } | null;
    };

/** The pages switched off, from the `pages` document's draft. */
const hiddenOf = (document: ContentDocument | undefined): HideableFeature[] => ((document?.draft ?? {}) as PagesDocument).hidden ?? [];

/** The search fields' schemas (title, description…), for their limits. */
const META_FIELDS = pageContentSchema.shape.meta.shape as Record<string, unknown>;

const sameJson = (a: unknown, b: unknown) => diffPatch(a, b) === undefined && diffPatch(b, a) === undefined;

/** How the page shows in Google: title, address and description. */
function SearchPreview({ meta, path, locale }: { meta: Record<string, unknown>; path: string; locale: Locale }) {
  const title = typeof meta.fullTitle === "string" && meta.fullTitle ? meta.fullTitle : `${String(meta.title ?? "")} · ${siteConfig.name}`;
  const description = String(meta.description ?? "");
  const host = new URL(getPublicEnv().siteUrl).host;
  const crumbs = [host, locale, ...path.split("/").filter(Boolean)].join(" › ");
  return (
    <div lang={locale} className="rounded-2xl border border-border bg-bg p-4">
      <div className="flex items-center gap-2">
        <span className="grid size-7 place-items-center rounded-full bg-subtle text-[11px] font-bold text-accent-ink">V</span>
        <span className="min-w-0">
          <span className="block text-sm text-fg">{siteConfig.name}</span>
          <span className="block truncate text-xs text-muted">{crumbs}</span>
        </span>
      </div>
      <p className="mt-2 line-clamp-1 text-lg leading-snug text-primary">{title}</p>
      <p className="mt-1 line-clamp-2 text-sm text-muted">{description}</p>
    </div>
  );
}

const arrowClass =
  "grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-25";

/**
 * Which sections the page shows, in which order: one row each with Shown or
 * Hidden, its switch and the arrows (marketing pages only).
 */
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

/** One section of the page: its name (and Hidden), and its fields when open. */
function SectionCard({
  name,
  hidden,
  open,
  onToggle,
  problems,
  labels,
  children,
}: {
  name: string;
  hidden: boolean;
  open: boolean;
  onToggle: () => void;
  problems: number;
  labels: DashboardContent["pages"]["editor"];
  children: ReactNode;
}) {
  return (
    <m.li layout transition={{ type: "spring", stiffness: 500, damping: 40 }} className={cn("rounded-3xl border bg-surface", problems > 0 ? "border-rose-500/50" : "border-border")}>
      <div className="flex items-center gap-1 p-2 pl-4">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className={cn("min-w-0 truncate font-semibold", hidden ? "text-muted" : "text-fg")}>{name}</span>
          {hidden ? <span className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-semibold text-muted">{labels.hidden}</span> : null}
          {problems > 0 ? <span className="size-2 shrink-0 rounded-full bg-rose-500" aria-hidden /> : null}
          <ChevronDown className={cn("ml-auto size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open ? (
          <m.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.25, ease: EASE_OUT_SOFT }}
            className={cn("space-y-4 border-t border-border p-4 sm:p-5", hidden && "opacity-60")}
          >
            {children}
          </m.div>
        ) : null}
      </AnimatePresence>
    </m.li>
  );
}

/**
 * One website page's words (`/dashboard/page/?page=…`): language tabs, how
 * it shows in Google, then each section's fields (built from its schema),
 * which marketing pages can also reorder and hide. Beside it on wide screens
 * (or in a sheet), the real page with the changes shown as they're typed.
 * Every language's changes save together with the save bar, as drafts that
 * go live with Publish; problems are marked before anything is saved.
 */
export function PageEditor() {
  const { content } = useDashboard();
  const p = content.pages;
  const toast = useToast();
  const { refresh: refreshPublish, setSheetOpen } = usePublish();
  const [pageName, setPageName] = useState<string | null | undefined>(undefined);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [locale, setLocale] = useState<Locale>("en");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState<{ text: string; at: number } | null>(null);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const sheetRef = useRef<HTMLDialogElement>(null);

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
    const locales = i18nConfig.locales;
    Promise.all([loadDocuments([...locales.map((code) => pageKey(page.key, code)), layoutKey(page.key), "pages"]), Promise.all(locales.map((code) => loadPageSeed(page.key, code)))]).then(
      ([rows, seeds]) => {
        if (!active) return;
        const documents: Record<string, ContentDocument> = Object.fromEntries(rows.map((row) => [row.key, row]));
        const words = Object.fromEntries(
          locales.map((code, index) => {
            const seed = seeds[index] as Content;
            const document = documents[pageKey(page.key, code)];
            const saved = mergePatch(seed, document?.draft ?? {});
            return [code, { seed, saved, draft: saved, live: mergePatch(seed, document?.published ?? {}) }];
          }),
        ) as Record<Locale, Words>;
        const layout = (documents[layoutKey(page.key)]?.draft ?? {}) as PageLayoutDoc;
        const shown = page.canHide && page.feature ? !hiddenOf(documents.pages).includes(page.feature as HideableFeature) : null;
        setLoad({ status: "ready", page, words, layout: { saved: layout, draft: layout }, shown: shown === null ? null : { saved: shown, draft: shown } });
        setOpen(new Set(page.config.sections.slice(0, 1).map((section) => section.id)));
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [pageName, attempt]);

  useEffect(() => {
    const dialog = sheetRef.current;
    if (!dialog) return;
    if (previewOpen && !dialog.open) dialog.showModal();
    if (!previewOpen && dialog.open) dialog.close();
  }, [previewOpen]);

  // Problems of every language with changes, by path.
  const problems = useMemo(() => {
    const found: Record<Locale, Map<string, z.core.$ZodIssue>> = { en: new Map(), hi: new Map(), mr: new Map() };
    if (load.status !== "ready") return found;
    for (const code of i18nConfig.locales) {
      const { draft } = load.words[code];
      const all = problemsOf(pageContentSchema, draft, []);
      for (const section of load.page.config.sections) {
        for (const [path, issue] of problemsOf(sectionSchemas[section.type], draft.sections[section.id], ["sections", section.id])) all.set(path, issue);
      }
      found[code] = all;
    }
    return found;
  }, [load]);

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

  const { page, words, layout, shown } = load;
  const current = words[locale];
  const dirtyLocales = i18nConfig.locales.filter((code) => !sameJson(words[code].saved, words[code].draft));
  const layoutDirty = !sameJson(layout.saved, layout.draft);
  const shownDirty = shown !== null && shown.saved !== shown.draft;
  const dirty = dirtyLocales.length > 0 || layoutDirty || shownDirty;
  const valid = dirtyLocales.every((code) => problems[code].size === 0);
  const sections = applyLayout(page.config.sections, layout.draft);
  const hidden = sections.filter((section) => !section.enabled).map((section) => section.id);
  const previewWords = changedWords(current.live, current.draft);

  const setDraft = (next: Content) => setLoad({ ...load, words: { ...words, [locale]: { ...current, draft: next } } });
  const setLayout = (next: PageLayoutDoc) => setLoad({ ...load, layout: { ...layout, draft: next } });
  const moveSection = (id: string, by: -1 | 1) => {
    const order = sections.map((section) => section.id);
    const index = order.indexOf(id);
    order.splice(index, 1);
    order.splice(index + by, 0, id);
    setLayout({ ...layout.draft, order });
  };
  const showSection = (id: string, shown: boolean) => {
    const set = new Set(layout.draft.hidden ?? []);
    if (shown) set.delete(id);
    else set.add(id);
    setLayout({ ...layout.draft, hidden: [...set] });
  };

  const context: FormContext = {
    labels: p,
    problems: problems[locale],
    showProblems: tried,
    onFocusText: (text) => setFocus(text ? { text, at: Date.now() } : null),
    locale,
  };

  const save = async () => {
    setTried(true);
    if (!valid) {
      toast({ text: p.editor.invalid, tone: "error" });
      const bad = dirtyLocales.find((code) => problems[code].size > 0);
      if (bad) setLocale(bad);
      return;
    }
    setSaving(true);
    try {
      const nextWords = { ...words };
      for (const code of dirtyLocales) {
        const entry = words[code];
        await saveDraft(pageKey(page.key, code), (diffPatch(entry.seed, entry.draft) as Record<string, unknown> | undefined) ?? {});
        nextWords[code] = { ...entry, saved: entry.draft };
      }
      if (layoutDirty) await saveDraft(layoutKey(page.key), layout.draft as Record<string, unknown>);
      if (shownDirty && shown && page.feature) {
        // The pages document is shared by every page: change this page's switch in its latest draft.
        const [latest] = await loadDocuments(["pages"]);
        const hidden = new Set(hiddenOf(latest));
        if (shown.draft) hidden.delete(page.feature as HideableFeature);
        else hidden.add(page.feature as HideableFeature);
        await saveDraft("pages", { hidden: [...hidden] });
      }
      setLoad({ ...load, words: nextWords, layout: { saved: layout.draft, draft: layout.draft }, shown: shown ? { saved: shown.draft, draft: shown.draft } : null });
      setTried(false);
      refreshPublish();
      toast({ text: p.editor.saved, action: { label: content.publish.short, run: () => setSheetOpen(true) } });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  const discard = () =>
    setLoad({
      ...load,
      words: Object.fromEntries(i18nConfig.locales.map((code) => [code, { ...words[code], draft: words[code].saved }])) as Record<Locale, Words>,
      layout: { ...layout, draft: layout.saved },
      shown: shown ? { ...shown, draft: shown.saved } : null,
    });

  const preview = (fill: boolean) => (
    <PagePreview path={page.path} locale={locale} words={previewWords} hidden={hidden} focus={focus} labels={p.preview} fill={fill} />
  );

  const meta = current.draft.meta;
  const liveMeta = current.live.meta;

  return (
    <div className="space-y-5">
      {back}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold text-fg">{p.names[page.key as keyof typeof p.names] ?? page.key}</h1>
        <Segmented
          label={p.editor.language}
          value={locale}
          onChange={setLocale}
          options={i18nConfig.locales.map((code) => ({
            value: code,
            label: `${i18nConfig.settings[code].label}${tried && problems[code].size > 0 && dirtyLocales.includes(code) ? " •" : dirtyLocales.includes(code) ? " ·" : ""}`,
          }))}
        />
      </header>

      {shown ? (
        <div className={cn("flex items-center gap-4 rounded-3xl border p-4 transition-colors sm:p-5", shown.draft ? "border-border bg-surface" : "border-dashed border-accent-ink/40 bg-accent/[0.06]")}>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-fg">{shown.draft ? p.editor.visibility.title : p.editor.visibility.hiddenTitle}</span>
            <span className="mt-0.5 block text-sm text-muted">{shown.draft ? p.editor.visibility.on : p.editor.visibility.off}</span>
          </span>
          <Switch
            checked={shown.draft}
            onChange={(on) => setLoad({ ...load, shown: { ...shown, draft: on } })}
            label={fillTemplate(p.editor.visibility.label, { name: p.names[page.key as keyof typeof p.names] ?? page.key })}
          />
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-5" lang={locale}>
          <Panel
            title={p.editor.search}
            text={p.editor.searchText}
            actions={<Search className="size-5 text-accent-ink" aria-hidden />}
          >
            <SearchPreview meta={meta} path={page.path} locale={locale} />
            <div className="mt-4 space-y-4">
              {Object.entries(meta).map(([key, value]) => (
                <FieldEditor
                  key={key}
                  name={key}
                  schema={META_FIELDS[key]}
                  value={value}
                  live={liveMeta[key]}
                  path={["meta", key]}
                  onChange={(next) => setDraft({ ...current.draft, meta: { ...meta, [key]: next } })}
                  context={context}
                />
              ))}
            </div>
          </Panel>

          {page.layout ? (
            <Panel title={p.editor.layoutTitle} text={p.editor.layoutText}>
              <LayoutList sections={sections} nameOf={(section) => p.sectionNames[section.type] ?? humanize(section.id)} onMove={moveSection} onShow={showSection} labels={p.editor} />
            </Panel>
          ) : null}

          <section aria-labelledby="sections-title">
            <h2 id="sections-title" className="font-display text-lg font-semibold text-fg">
              {p.editor.sections}
            </h2>
            <p className="mt-1 text-sm text-muted">{p.editor.sectionsText}</p>
            <ul className="mt-3 space-y-3">
              {sections.map((section) => {
                const name = p.sectionNames[section.type] ?? humanize(section.id);
                const value = current.draft.sections[section.id];
                const live = current.live.sections[section.id];
                const schema = sectionSchemas[section.type];
                const count = tried ? [...problems[locale].keys()].filter((path) => path.startsWith(`sections.${section.id}.`) || path === `sections.${section.id}`).length : 0;
                const shown = open.has(section.id);
                return (
                  <SectionCard
                    key={section.id}
                    name={name}
                    hidden={!section.enabled}
                    open={shown}
                    onToggle={() => setOpen(new Set(shown ? [...open].filter((id) => id !== section.id) : [...open, section.id]))}
                    problems={count}
                    labels={p.editor}
                  >
                    {value && typeof value === "object"
                      ? Object.entries(value as Record<string, unknown>).map(([key, entry]) => (
                          <FieldEditor
                            key={key}
                            name={key}
                            schema={(schema as unknown as { shape?: Record<string, unknown> }).shape?.[key]}
                            value={entry}
                            live={(live as Record<string, unknown> | undefined)?.[key]}
                            path={["sections", section.id, key]}
                            onChange={(next) => setDraft({ ...current.draft, sections: { ...current.draft.sections, [section.id]: { ...(value as Record<string, unknown>), [key]: next } } })}
                            context={context}
                          />
                        ))
                      : null}
                  </SectionCard>
                );
              })}
            </ul>
          </section>
        </div>

        <div className="hidden xl:sticky xl:top-8 xl:block">
          <Panel title={p.preview.title} text={p.preview.text}>
            {preview(false)}
          </Panel>
        </div>
      </div>

      {/* Smaller screens: the preview opens as a sheet. */}
      <button
        type="button"
        onClick={() => setPreviewOpen(true)}
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-brand-indigo px-5 text-sm font-semibold text-brand-gold shadow-[0_18px_40px_-16px_rgb(var(--c-primary)/0.8)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:bottom-6 xl:hidden"
      >
        <Eye className="size-4" aria-hidden />
        {p.preview.show}
      </button>
      <dialog
        ref={sheetRef}
        onClose={() => setPreviewOpen(false)}
        aria-label={p.preview.title}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-bg p-0 text-fg backdrop:bg-brand-indigo/45 xl:hidden"
      >
        <div className="flex h-full flex-col p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-3 pb-2 pl-2">
            <p className="font-display text-lg font-semibold text-fg">{p.preview.title}</p>
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              aria-label={p.preview.close}
              className="grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="min-h-0 flex-1">{previewOpen ? preview(true) : null}</div>
        </div>
      </dialog>

      <SaveBar open={dirty} saving={saving} canSave onSave={save} onDiscard={discard} labels={content.common} />
    </div>
  );
}
