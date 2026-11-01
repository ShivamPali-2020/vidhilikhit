"use client";

import { Check, CircleAlert, ExternalLink, Loader2, Rocket, Sparkles, Undo2, X } from "lucide-react";
import { m } from "motion/react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Button } from "@/components/common/Button";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { i18nConfig } from "@/config/i18n.config";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ContentDocument } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { useToast } from "../ui/Toaster";
import { usePublish, type PublishTracker } from "./PublishProvider";

type Labels = DashboardContent["publish"];

/** A rebuild usually takes about this long (the progress bar's pace). */
const EXPECTED_MS = 150_000;
const siteHome = `/${i18nConfig.defaultLocale}/`;

/** What a content store document is called: "Business details", "Consultation words (Hindi)"… */
export const documentLabel = (key: string, content: DashboardContent): string => {
  const p = content.publish.docs;
  const languages = content.booking.languages;
  const [kind, first, second] = key.split(":");
  const language = (code: string | undefined) => languages[code as keyof typeof languages] ?? code ?? "";
  if (key === "site") return p.site;
  if (key === "services") return p.services;
  if (key === "pages") return p.pages;
  if (kind === "services" && first) return fillTemplate(p.servicesText, { language: language(first) });
  // Content store keys spell pages with hyphens ("kundli-matching"); the names are by page key ("kundliMatching").
  const page = (name: string) => {
    const pageKey = name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
    return content.pages.names[pageKey as keyof typeof content.pages.names] ?? name;
  };
  if (kind === "page" && first) return fillTemplate(p.page, { page: page(first), language: language(second) });
  if (kind === "layout" && first) return fillTemplate(p.layout, { page: page(first) });
  if (kind === "rashifal" && first) return fillTemplate(p.rashifal, { language: language(first) });
  return fillTemplate(p.other, { key });
};

const pendingText = (count: number, labels: Labels) => (count === 1 ? labels.pendingOne : fillTemplate(labels.pending, { count }));

/** Seconds since the rebuild started, ticking while it runs. */
const useElapsed = (tracker: PublishTracker) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (tracker.status !== "building") return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [tracker.status]);
  return tracker.status === "building" ? Math.max(0, now - tracker.startedAt) : 0;
};

/** Saved → Building → Live, with a bar that fills at the usual pace (never quite full until it's live). */
function Progress({ tracker, labels }: { tracker: PublishTracker; labels: Labels }) {
  const elapsed = useElapsed(tracker);
  const live = tracker.status === "live";
  const share = live ? 1 : tracker.status === "building" ? Math.min(0.92, 0.12 + (elapsed / EXPECTED_MS) * 0.8) : tracker.status === "slow" ? 0.95 : 0.06;
  const steps = [
    { label: labels.steps.saved, done: true },
    { label: labels.steps.building, done: live },
    { label: labels.steps.live, done: live },
  ];
  return (
    <div>
      <div className="relative h-2 overflow-hidden rounded-full bg-subtle">
        <m.div
          className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-gradient-to-r from-accent-ink to-accent"
          initial={false}
          animate={{ scaleX: share }}
          transition={{ duration: 0.9, ease: EASE_OUT_SOFT }}
        />
        {!live ? (
          <span aria-hidden className="absolute inset-0 animate-shimmer bg-[linear-gradient(90deg,transparent,rgb(var(--c-surface)/0.6),transparent)] bg-[length:200%_100%]" />
        ) : null}
      </div>
      <ol className="mt-2 flex justify-between text-xs font-medium">
        {steps.map((step, index) => (
          <li key={step.label} className={cn("inline-flex items-center gap-1", step.done ? "text-fg" : "text-muted")}>
            {step.done ? <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden /> : index === 1 ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
            {step.label}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The tracker's message for a publish that's under way or done. */
function TrackerNote({ tracker, labels }: { tracker: PublishTracker; labels: Labels }) {
  if (tracker.status === "building" || tracker.status === "publishing") {
    return (
      <div className="space-y-3" role="status">
        <p className="flex items-center gap-2 font-semibold text-fg">
          <Loader2 className="size-4 animate-spin text-accent-ink" aria-hidden />
          {tracker.status === "publishing" ? labels.publishing : labels.building}
        </p>
        {tracker.status === "building" ? <p className="text-sm text-muted">{labels.buildingText}</p> : null}
        <Progress tracker={tracker} labels={labels} />
      </div>
    );
  }
  if (tracker.status === "live") {
    return (
      <div className="space-y-3" role="status">
        <p className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
          <Sparkles className="size-4" aria-hidden />
          {labels.live}
        </p>
        <Progress tracker={tracker} labels={labels} />
        <a href={siteHome} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline">
          {labels.viewSite}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>
    );
  }
  if (tracker.status === "idle") return null;
  const text = tracker.status === "slow" ? labels.slow : tracker.status === "no_hook" ? labels.noHook : tracker.status === "failed" ? labels.failed : labels.error;
  return (
    <p role="alert" className="flex gap-2 rounded-2xl bg-accent/10 px-4 py-3 text-sm text-fg">
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
      {text}
    </p>
  );
}

/** Drafts only owners may change (business details, prices and the consultations list). */
const OWNER_DOCUMENTS = new Set(["site", "services"]);

/** One unpublished document, with Discard (confirmed first; an owners' document only for owners). */
function PendingRow({ document }: { document: ContentDocument }) {
  const { content, isOwner } = useDashboard();
  const labels = content.publish;
  const { discard } = usePublish();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [working, setWorking] = useState(false);
  const run = async () => {
    setWorking(true);
    try {
      await discard(document);
      toast({ text: labels.discarded });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setWorking(false);
      setConfirming(false);
    }
  };
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center gap-3">
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-accent" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-fg">{documentLabel(document.key, content)}</span>
          <span className="block text-xs text-muted">{formatDateTime(document.updatedAt, "en", IST)}</span>
        </span>
        {confirming || (!isOwner && OWNER_DOCUMENTS.has(document.key)) ? null : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Undo2 className="size-3.5" aria-hidden />
            {labels.discard}
          </button>
        )}
      </div>
      {confirming ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl bg-rose-600/[0.07] p-3 pl-4">
          <p className="min-w-0 flex-1 text-sm text-fg">{labels.discardConfirm}</p>
          <Button variant="ghost" className="h-9 px-3" disabled={working} onClick={() => setConfirming(false)}>
            {content.team.keep}
          </Button>
          <button
            type="button"
            disabled={working}
            onClick={run}
            className="inline-flex h-9 items-center rounded-full bg-rose-700 px-4 text-sm font-medium text-white transition-colors hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
          >
            {labels.discard}
          </button>
        </div>
      ) : null}
    </li>
  );
}

/**
 * The Publish sheet: what's saved but not live, each with Discard; Publish
 * now; then the rebuild's progress until it's live. A bottom sheet on phones,
 * a dialog on computers.
 */
export function PublishSheet() {
  const { content } = useDashboard();
  const labels = content.publish;
  const { pending, reviewChanges, waiting, last, tracker, publish, sheetOpen, setSheetOpen, dismiss } = usePublish();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const busy = tracker.status === "publishing" || tracker.status === "building";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (sheetOpen && !dialog.open) dialog.showModal();
    if (!sheetOpen && dialog.open) dialog.close();
  }, [sheetOpen]);

  const close = () => {
    setSheetOpen(false);
    if (tracker.status === "live" || tracker.status === "no_hook" || tracker.status === "failed" || tracker.status === "error") dismiss();
  };
  const onBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) close();
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={close}
      onClick={onBackdrop}
      aria-label={labels.title}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-none w-full max-w-none border-0 bg-transparent p-0 text-fg backdrop:bg-brand-indigo/45 backdrop:backdrop-blur-[3px] sm:inset-0 sm:m-auto sm:h-fit sm:max-w-lg"
    >
      <div className="max-h-[88dvh] overflow-y-auto rounded-t-[1.75rem] border-t border-border bg-bg px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-30px_80px_-40px_rgb(var(--c-primary)/0.6)] motion-safe:animate-sheet-up sm:rounded-[1.75rem] sm:border sm:p-6 sm:motion-safe:animate-rise">
        <span aria-hidden className="mx-auto block h-1.5 w-10 rounded-full bg-border sm:hidden" />
        <div className="mt-3 flex items-start gap-3 sm:mt-0">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-indigo text-brand-gold">
            <Rocket className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-semibold text-fg">{labels.title}</h2>
            <p className="mt-1 text-sm text-muted">{labels.text}</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label={labels.close}
            className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {tracker.status !== "idle" ? (
          <div className="mt-5 rounded-3xl border border-border bg-surface p-4">
            <TrackerNote tracker={tracker} labels={labels} />
          </div>
        ) : null}

        <div className={cn("mt-5", busy && "hidden")}>
          {waiting === 0 ? (
            <p className="flex items-center gap-2 rounded-2xl bg-subtle px-4 py-4 text-sm text-muted">
              <Check className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
              {labels.nothing}
            </p>
          ) : (
            <>
              <p className="text-sm font-semibold text-fg">{pendingText(waiting, labels)}</p>
              <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-surface p-4">
                {pending.map((document) => (
                  <PendingRow key={document.key} document={document} />
                ))}
                {reviewChanges > 0 ? (
                  <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <span aria-hidden className="size-2 shrink-0 rounded-full bg-accent" />
                    <span className="text-sm font-medium text-fg">{fillTemplate(labels.docs.reviews, { count: reviewChanges })}</span>
                  </li>
                ) : null}
              </ul>
            </>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">{last ? fillTemplate(labels.lastPublished, { time: formatDateTime(last.publishedAt, "en", IST) }) : null}</p>
          <Button disabled={busy || waiting === 0} onClick={publish}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Rocket className="size-4" aria-hidden />}
            {tracker.status === "publishing" ? labels.publishing : labels.now}
          </Button>
        </div>
      </div>
    </dialog>
  );
}

/**
 * The sidebar's publish card (computers): how many saved changes aren't live,
 * and the rebuild's progress after publishing. Hidden when there's nothing to say.
 */
export function PublishCard() {
  const { content } = useDashboard();
  const labels = content.publish;
  const { waiting, tracker, setSheetOpen } = usePublish();
  if (waiting === 0 && tracker.status === "idle") return null;
  const busy = tracker.status === "publishing" || tracker.status === "building";
  return (
    <m.button
      type="button"
      onClick={() => setSheetOpen(true)}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE_OUT_SOFT }}
      className={cn(
        "mx-3 mb-3 block w-[calc(100%-1.5rem)] rounded-2xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        tracker.status === "live" ? "border-emerald-600/30 bg-emerald-600/[0.07]" : "border-accent-ink/30 bg-accent/10 hover:bg-accent/15",
      )}
    >
      <span className="flex items-center gap-2 text-sm font-semibold text-fg">
        {busy ? (
          <Loader2 className="size-4 animate-spin text-accent-ink" aria-hidden />
        ) : tracker.status === "live" ? (
          <Sparkles className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
        ) : (
          <span aria-hidden className="relative flex size-2.5">
            <span className="absolute inline-flex size-full rounded-full bg-accent opacity-60 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2.5 rounded-full bg-accent" />
          </span>
        )}
        {busy ? labels.building : tracker.status === "live" ? labels.live : pendingText(waiting, labels)}
      </span>
      {!busy && tracker.status !== "live" ? (
        <span className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-xs font-semibold text-on-primary">
          <Rocket className="size-3.5" aria-hidden />
          {labels.short}
        </span>
      ) : null}
    </m.button>
  );
}

/** The phone header's publish button: a count of changes not live, or a spinner while the site rebuilds. */
export function PublishPill() {
  const { content } = useDashboard();
  const labels = content.publish;
  const { waiting, tracker, setSheetOpen } = usePublish();
  if (waiting === 0 && tracker.status === "idle") return null;
  const busy = tracker.status === "publishing" || tracker.status === "building";
  return (
    <button
      type="button"
      onClick={() => setSheetOpen(true)}
      aria-label={busy ? labels.building : tracker.status === "live" ? labels.live : pendingText(waiting, labels)}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        tracker.status === "live" ? "bg-emerald-600/10 text-emerald-800 dark:text-emerald-200" : "bg-primary text-on-primary",
      )}
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : tracker.status === "live" ? <Sparkles className="size-3.5" aria-hidden /> : <Rocket className="size-3.5" aria-hidden />}
      {busy || tracker.status === "live" ? null : <span className="tabular-nums">{waiting}</span>}
      {labels.short}
    </button>
  );
}
