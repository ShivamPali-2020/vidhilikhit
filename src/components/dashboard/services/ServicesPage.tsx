"use client";

import { ArrowDown, ArrowUp, ChevronRight, EyeOff, Layers, Plus, RotateCw, Star } from "lucide-react";
import { m } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonClasses, Button } from "@/components/common/Button";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { i18nConfig } from "@/config/i18n.config";
import type { LiveService } from "@/lib/catalog/service-overrides";
import { loadDocuments, saveDraft } from "@/lib/dashboard/content-data";
import { SERVICE_KEYS, SERVICES_KEY, servicesDoc, servicesFrom, textKey, textsFrom } from "@/lib/dashboard/services-draft";
import { fillTemplate, formatInr } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ContentDocument, ServicesCatalog } from "@/types";
import { useDashboard } from "../DashboardShell";
import { usePublish } from "../publish/PublishProvider";
import { Panel, Switch } from "../ui/controls";
import { SaveBar } from "../ui/SaveBar";
import { useToast } from "../ui/Toaster";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; documents: Record<string, ContentDocument | undefined> };

const draftOf = (documents: Record<string, ContentDocument | undefined>, key: string) => documents[key]?.draft ?? {};
const publishedOf = (documents: Record<string, ContentDocument | undefined>, key: string) => documents[key]?.published ?? {};

/** Slugs whose facts or words differ between what's saved and what's live. */
const unpublished = (documents: Record<string, ContentDocument | undefined>): Set<string> => {
  const changed = new Set<string>();
  const saved = servicesFrom(draftOf(documents, SERVICES_KEY));
  const live = servicesFrom(publishedOf(documents, SERVICES_KEY));
  for (const service of saved) {
    if (JSON.stringify(service) !== JSON.stringify(live.find((item) => item.slug === service.slug))) changed.add(service.slug);
  }
  for (const locale of i18nConfig.locales) {
    const savedText: ServicesCatalog = textsFrom(locale, draftOf(documents, textKey(locale)));
    const liveText: ServicesCatalog = textsFrom(locale, publishedOf(documents, textKey(locale)));
    for (const slug of Object.keys(savedText.items)) {
      if (JSON.stringify(savedText.items[slug]) !== JSON.stringify(liveText.items[slug])) changed.add(slug);
    }
  }
  return changed;
};

/**
 * Consultations (`/dashboard/services/`): every consultation (and combo) in
 * the order the website shows them, with price, length and flags. Reorder, show or hide and
 * feature them here (saved together with the save bar); open one to edit its
 * details and words, or add a new one. Everything goes live with Publish.
 */
export function ServicesPage() {
  const { content, isOwner } = useDashboard();
  const s = content.services;
  const toast = useToast();
  const { refresh: refreshPublish, setSheetOpen } = usePublish();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [list, setList] = useState<LiveService[] | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    loadDocuments(SERVICE_KEYS).then(
      (rows) => {
        if (!active) return;
        const documents = Object.fromEntries(rows.map((row) => [row.key, row]));
        setLoad({ status: "ready", documents });
        setList(servicesFrom(draftOf(documents, SERVICES_KEY)));
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const header = (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-3xl font-semibold text-fg">{s.title}</h1>
        <p className="mt-1 max-w-2xl text-muted">{s.text}</p>
      </div>
      {isOwner ? (
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/combo/?new=1" className={buttonClasses({ variant: "secondary" })}>
            <Layers className="size-4" aria-hidden />
            {s.addCombo}
          </Link>
          <Link href="/dashboard/service/?new=1" className={buttonClasses()}>
            <Plus className="size-4" aria-hidden />
            {s.add}
          </Link>
        </div>
      ) : null}
    </header>
  );

  if (load.status !== "ready" || !list) {
    return (
      <div className="space-y-6">
        {header}
        {load.status === "error" ? (
          <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
            <p className="text-fg">{content.gate.error}</p>
            <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
              <RotateCw className="size-4" aria-hidden />
              {content.gate.retry}
            </Button>
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-muted">
            {s.loading}
          </p>
        )}
      </div>
    );
  }

  const { documents } = load;
  const savedList = servicesFrom(draftOf(documents, SERVICES_KEY));
  // Compared as the documents they'd save, so field order doesn't count as a change.
  const dirty = JSON.stringify(servicesDoc(list)) !== JSON.stringify(servicesDoc(savedList));
  const changed = unpublished(documents);
  const english = textsFrom("en", draftOf(documents, textKey("en")));

  const update = (slug: string, change: Partial<LiveService>) => setList(list.map((service) => (service.slug === slug ? { ...service, ...change } : service)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...list];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(index + by, 0, item);
    setList(next);
  };

  const save = async () => {
    setSaving(true);
    try {
      const document = await saveDraft(SERVICES_KEY, servicesDoc(list));
      setLoad({ status: "ready", documents: { ...documents, [SERVICES_KEY]: document } });
      refreshPublish();
      toast({ text: content.publish.savedToast, action: { label: content.publish.short, run: () => setSheetOpen(true) } });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {header}
      <Panel title={s.title} text={isOwner ? s.hiddenHint : s.teamNote}>
        <ul className="space-y-2">
          {list.map((service, index) => {
            const name = english.items[service.slug]?.name ?? service.slug;
            return (
              <m.li
                key={service.slug}
                layout
                transition={{ type: "spring", stiffness: 500, damping: 40 }}
                className={cn(
                  "flex flex-wrap items-center gap-3 rounded-2xl border bg-bg p-3 sm:flex-nowrap",
                  service.featured || service.combo ? "border-accent-ink/40" : "border-border",
                )}
              >
                {/* Order, featuring and showing are the owners' (the `services` draft). */}
                <div className={cn("flex shrink-0 flex-col", !isOwner && "hidden")}>
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    aria-label={fillTemplate(s.moveUp, { name })}
                    className="grid size-7 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-25"
                  >
                    <ArrowUp className="size-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={index === list.length - 1}
                    onClick={() => move(index, 1)}
                    aria-label={fillTemplate(s.moveDown, { name })}
                    className="grid size-7 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-25"
                  >
                    <ArrowDown className="size-3.5" aria-hidden />
                  </button>
                </div>
                <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl bg-subtle text-accent-ink ring-1 ring-border transition-opacity", service.hidden && "opacity-40")}>
                  <ServiceIcon name={service.icon} className="size-6" />
                </span>
                <div className={cn("min-w-0 flex-1 transition-opacity", service.hidden && "opacity-60")}>
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-fg">{name}</span>
                    {service.combo ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-indigo px-2 py-0.5 text-[11px] font-semibold text-brand-gold">
                        <Layers className="size-3" aria-hidden />
                        {s.comboBadge}
                      </span>
                    ) : null}
                    {service.hidden ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-semibold text-muted">
                        <EyeOff className="size-3" aria-hidden />
                        {s.hidden}
                      </span>
                    ) : null}
                    {changed.has(service.slug) ? <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-ink">{s.unpublished}</span> : null}
                  </p>
                  <p className="text-sm tabular-nums text-muted">
                    {formatInr(service.priceInr, "en")} · {fillTemplate(s.minutes, { count: service.durationMinutes })}
                    {service.combo ? ` · ${fillTemplate(s.comboCount, { count: service.combo.consultations })}` : ""}
                  </p>
                </div>
                <div className="flex w-full items-center justify-end gap-1 border-t border-border/70 pt-2 sm:w-auto sm:border-0 sm:pt-0">
                  <button
                    type="button"
                    disabled={!isOwner}
                    onClick={() => update(service.slug, { featured: !service.featured })}
                    aria-pressed={Boolean(service.featured)}
                    aria-label={fillTemplate(s.feature, { name })}
                    title={s.featured}
                    className={cn(
                      "grid size-10 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none",
                      service.featured ? "text-accent-ink" : "text-muted hover:bg-subtle hover:text-fg",
                      !isOwner && !service.featured && "invisible",
                    )}
                  >
                    <Star className={cn("size-4", service.featured && "fill-current")} aria-hidden />
                  </button>
                  <Switch checked={!service.hidden} onChange={(shown) => update(service.slug, { hidden: !shown })} label={fillTemplate(s.showName, { name })} disabled={!isOwner} className="mx-1" />
                  <Link
                    href={service.combo ? `/dashboard/combo/?slug=${service.slug}` : `/dashboard/service/?slug=${service.slug}`}
                    className="inline-flex h-10 items-center gap-0.5 rounded-full pl-3 pr-2 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {s.edit}
                    <ChevronRight className="size-4" aria-hidden />
                  </Link>
                </div>
              </m.li>
            );
          })}
        </ul>
      </Panel>
      <SaveBar open={dirty} saving={saving} canSave onSave={save} onDiscard={() => setList(savedList)} labels={content.common} />
    </div>
  );
}
