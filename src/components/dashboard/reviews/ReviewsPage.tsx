"use client";

import { ArrowDown, ArrowUp, CalendarCheck, Check, Copy, Download, EyeOff, Mail, MessageCircle, Pencil, Plus, RotateCw, Search, Star, Trash2, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/common/Button";
import { NativeSelect } from "@/components/common/form/NativeSelect";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { i18nConfig } from "@/config/i18n.config";
import { useDebounced } from "@/hooks/use-debounced";
import { addReviews, deleteReview, loadReviewsPage, moveApprovedReview, updateReview, type ReviewChange, type ReviewCounts } from "@/lib/dashboard/reviews-data";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { DashboardReview, Locale, ReviewStatus } from "@/types";
import { socialDraftOf, SocialFields, SocialLine, socialToSave, type SocialDraft } from "./ReviewSocial";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { usePublish } from "../publish/PublishProvider";
import { PageHeader, Panel, Segmented } from "../ui/controls";
import { Pager, usePaging } from "../ui/Pager";
import { useToast } from "../ui/Toaster";
import { SmartText } from "../writing/SmartText";
import { RichReview } from "@/components/common/reviews/RichReview";

type Labels = DashboardContent["reviews"];
type Load =
  | { key: string; status: "error" }
  | { key: string; status: "ready"; rows: DashboardReview[]; total: number; counts: ReviewCounts };

/** A review from the website's files (the seed), for bringing them into the dashboard. */
export type SeedReview = { name: string; text: string; lang: Locale; service?: string; place?: string; highlights?: string[]; social?: DashboardReview["social"] };

type ReviewsPageProps = {
  services: { slug: string; name: string }[];
  /** The real reviews in `src/content/reviews.json` (samples left out). */
  seed: SeedReview[];
};

const TABS: ReviewStatus[] = ["pending", "approved", "hidden"];
const MIN_WORDS = 10;

/** The review's words, shown exactly as the website formats them (paragraphs, bold, bullets) with the gold highlights. */
function Words({ review }: { review: Pick<DashboardReview, "text" | "highlights" | "lang"> }) {
  return (
    <blockquote lang={review.lang}>
      <RichReview text={review.text} highlights={review.highlights} className="text-fg" />
    </blockquote>
  );
}

/** Editing a review: typos only, its details, and a highlight picked by selecting words. */
function EditReview({
  review,
  services,
  labels,
  onSave,
  onCancel,
}: {
  review: DashboardReview;
  services: ReviewsPageProps["services"];
  labels: Labels;
  onSave: (change: ReviewChange) => Promise<void>;
  onCancel: () => void;
}) {
  const e = labels.edit;
  const words = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState({
    name: review.name,
    text: review.text,
    place: review.place ?? "",
    serviceSlug: review.serviceSlug ?? "",
    lang: review.lang,
    highlights: review.highlights,
  });
  const [social, setSocial] = useState<SocialDraft>(socialDraftOf(review.social));
  const [saving, setSaving] = useState(false);
  const highlightOk = draft.highlights.every((phrase) => draft.text.includes(phrase));
  const account = socialToSave(social);
  const valid = draft.name.trim().length > 0 && draft.text.trim().length >= MIN_WORDS && highlightOk && account !== "invalid";

  const useSelection = () => {
    const area = words.current;
    if (!area) return;
    const picked = area.value.slice(area.selectionStart, area.selectionEnd).trim().slice(0, 200);
    if (picked.length >= 2 && !draft.highlights.includes(picked) && draft.highlights.length < 6) setDraft({ ...draft, highlights: [...draft.highlights, picked] });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    setSaving(true);
    await onSave({
      name: draft.name,
      text: draft.text,
      place: draft.place,
      serviceSlug: draft.serviceSlug || null,
      lang: draft.lang,
      highlights: draft.highlights,
      social: account,
    });
    setSaving(false);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="rounded-2xl bg-accent/10 px-4 py-2.5 text-sm text-fg">{e.note}</p>
      <label className="block">
        <span className={labelClass}>{e.words}</span>
        <SmartText
          fieldRef={(node) => {
            words.current = node as HTMLTextAreaElement | null;
          }}
          language={draft.lang}
          value={draft.text}
          onChange={(text) => setDraft({ ...draft, text })}
          rows={5}
          maxLength={1500}
          className={cn(fieldClass, "resize-y leading-relaxed")}
        />
        <span className="mt-1.5 block text-xs text-muted">{e.formatHint}</span>
      </label>
      <div>
        <p className={labelClass}>{e.highlight}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {draft.highlights.length === 0 ? (
            <span className="rounded-xl bg-subtle px-3 py-2 text-sm text-muted">{e.noHighlight}</span>
          ) : (
            draft.highlights.map((phrase, index) => (
              <span key={`${phrase}-${index}`} className="inline-flex max-w-full items-center gap-1.5 rounded-xl bg-accent/15 py-2 pl-3 pr-2 text-sm text-fg">
                <span className="truncate">{phrase}</span>
                <button
                  type="button"
                  aria-label={e.removeHighlight}
                  onClick={() => setDraft({ ...draft, highlights: draft.highlights.filter((_, item) => item !== index) })}
                  className="grid size-5 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </span>
            ))
          )}
          <Button variant="secondary" className="h-10 px-4" disabled={draft.highlights.length >= 6} onMouseDown={(event) => event.preventDefault()} onClick={useSelection}>
            {e.useSelection}
          </Button>
        </div>
        <p className={cn("mt-1.5 text-xs", highlightOk ? "text-muted" : "text-rose-700 dark:text-rose-300")}>{highlightOk ? e.highlightHint : e.highlightMissing}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>{e.name}</span>
          <input value={draft.name} maxLength={60} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className={fieldClass} />
        </label>
        <label className="block">
          <span className={labelClass}>{e.place}</span>
          <input value={draft.place} maxLength={60} onChange={(event) => setDraft({ ...draft, place: event.target.value })} className={fieldClass} />
        </label>
        <div>
          <p className={labelClass}>{e.service}</p>
          <NativeSelect
            className="mt-1.5"
            label={e.service}
            value={draft.serviceSlug}
            options={[{ value: "", label: labels.add.none }, ...services.map((service) => ({ value: service.slug, label: service.name }))]}
            onChange={(serviceSlug) => setDraft({ ...draft, serviceSlug })}
          />
        </div>
        <div>
          <p className={labelClass}>{e.language}</p>
          <div className="mt-1.5">
            <Segmented label={e.language} value={draft.lang} onChange={(lang) => setDraft({ ...draft, lang })} options={i18nConfig.locales.map((code) => ({ value: code, label: i18nConfig.settings[code].label }))} />
          </div>
        </div>
      </div>
      <SocialFields value={social} onChange={setSocial} labels={labels.social} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!valid || saving}>
          {e.save}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {e.cancel}
        </Button>
      </div>
    </form>
  );
}

type CardProps = {
  review: DashboardReview;
  services: ReviewsPageProps["services"];
  labels: Labels;
  first: boolean;
  last: boolean;
  canReorder: boolean;
  onChange: (change: ReviewChange, message: string) => Promise<boolean>;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
};

/** One review: who, where, which consultation and language, how it came, the words, and what can be done with it. */
function ReviewCard({ review, services, labels, first, last, canReorder, onChange, onMove, onDelete }: CardProps) {
  const c = labels.card;
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const service = services.find((item) => item.slug === review.serviceSlug)?.name ?? review.serviceSlug;
  const details = [review.place, service].filter(Boolean).join(" · ");
  const iconButton =
    "grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-25";

  return (
    <m.li
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 30, transition: { duration: 0.2 } }}
      transition={{ duration: 0.3, ease: EASE_OUT_SOFT }}
      className={cn("rounded-3xl border bg-surface p-5", review.status === "approved" && first ? "border-accent-ink/40" : "border-border")}
    >
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary font-display font-bold text-on-primary" aria-hidden>
          {Array.from(review.name)[0]?.toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-fg">{review.name}</span>
            {review.status === "approved" && first ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
                <Star className="size-3 fill-current" aria-hidden />
                {c.first}
              </span>
            ) : null}
            {review.bookingId ? (
              <Link
                href={`/dashboard/booking/?id=${review.bookingId}`}
                title={c.openBooking}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-600/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
              >
                <CalendarCheck className="size-3" aria-hidden />
                {c.booked}
              </Link>
            ) : null}
            <span className="rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-muted">{i18nConfig.settings[review.lang].label}</span>
          </p>
          {details ? <p className="text-sm text-muted">{details}</p> : null}
        </div>
        {canReorder && !editing ? (
          <span className="flex shrink-0">
            <button type="button" disabled={first} onClick={() => onMove(-1)} aria-label={`${c.moveUp}: ${review.name}`} className={iconButton}>
              <ArrowUp className="size-4" aria-hidden />
            </button>
            <button type="button" disabled={last} onClick={() => onMove(1)} aria-label={`${c.moveDown}: ${review.name}`} className={iconButton}>
              <ArrowDown className="size-4" aria-hidden />
            </button>
          </span>
        ) : null}
      </div>

      <div className="mt-4">
        {editing ? (
          <EditReview
            review={review}
            services={services}
            labels={labels}
            onCancel={() => setEditing(false)}
            onSave={async (change) => {
              if (await onChange(change, c.saved)) setEditing(false);
            }}
          />
        ) : (
          <Words review={review} />
        )}
      </div>

      {editing ? null : (
        <div className="mt-4 flex flex-col gap-2.5 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p className="min-w-0 flex-1 text-xs text-muted">
            {c.sources[review.source]} · {fillTemplate(c.received, { time: formatDateTime(review.createdAt, "en", IST) })}
            {review.email ? (
              <>
                {" · "}
                <a href={`mailto:${review.email}`} title={c.email} className="inline-flex items-center gap-1 text-accent-ink hover:underline">
                  <Mail className="size-3" aria-hidden />
                  {review.email}
                </a>
              </>
            ) : null}
            {review.social ? (
              <>
                {" · "}
                <SocialLine social={review.social} labels={labels.social} />
              </>
            ) : null}
          </p>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
            {review.status !== "approved" ? (
              <Button className="h-9 px-3 text-xs sm:px-4 sm:text-sm" onClick={() => onChange({ status: "approved" }, c.approved)}>
                <Check className="size-3.5 sm:size-4" aria-hidden />
                {review.status === "hidden" ? c.show : c.approve}
              </Button>
            ) : null}
            {review.status !== "hidden" ? (
              <Button variant="ghost" className="h-9 px-2.5 text-xs sm:px-3 sm:text-sm" onClick={() => onChange({ status: "hidden" }, c.hidden)}>
                <EyeOff className="size-3.5 sm:size-4" aria-hidden />
                {c.hide}
              </Button>
            ) : null}
            <Button variant="ghost" className="h-9 px-2.5 text-xs sm:px-3 sm:text-sm" onClick={() => setEditing(true)}>
              <Pencil className="size-3.5 sm:size-4" aria-hidden />
              {c.edit}
            </Button>
            {review.status !== "approved" ? (
              <button type="button" onClick={() => setConfirming(true)} aria-label={`${c.delete}: ${review.name}`} className={cn(iconButton, "hover:bg-rose-600/10 hover:text-rose-700 dark:hover:text-rose-300")}>
                <Trash2 className="size-4" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
      )}
      <AnimatePresence>
        {confirming ? (
          <m.div role="alertdialog" aria-label={c.deleteConfirm} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-rose-600/[0.07] p-3 pl-4">
            <p className="min-w-0 flex-1 text-sm text-fg">{c.deleteConfirm}</p>
            <Button variant="ghost" className="h-9 px-3" onClick={() => setConfirming(false)}>
              {c.keep}
            </Button>
            <button type="button" onClick={onDelete} className="inline-flex h-9 items-center rounded-full bg-rose-700 px-4 text-sm font-medium text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              {c.deleteYes}
            </button>
          </m.div>
        ) : null}
      </AnimatePresence>
    </m.li>
  );
}

/** Adding a review a client sent another way, with their permission. */
function AddReview({ services, labels, onAdd, onClose }: { services: ReviewsPageProps["services"]; labels: Labels; onAdd: (review: SeedReview) => Promise<boolean>; onClose: () => void }) {
  const a = labels.add;
  const [draft, setDraft] = useState<SeedReview & { consent: boolean }>({ name: "", text: "", lang: "en", service: "", place: "", consent: false });
  const [social, setSocial] = useState<SocialDraft>(socialDraftOf(null));
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const account = socialToSave(social);
  const valid = draft.name.trim().length > 0 && draft.text.trim().length >= MIN_WORDS && draft.consent && account !== "invalid";
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!valid) return;
    setSaving(true);
    const added = await onAdd({ ...draft, social: account });
    setSaving(false);
    if (added) onClose();
  };
  return (
    <m.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ duration: 0.3, ease: EASE_OUT_SOFT }}>
      <Panel title={a.title} text={a.text} actions={
        <button type="button" onClick={onClose} aria-label={a.cancel} className="grid size-9 place-items-center rounded-full text-muted hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          <X className="size-4" aria-hidden />
        </button>
      }>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>{a.name}</span>
              <input value={draft.name} maxLength={60} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className={fieldClass} />
            </label>
            <label className="block">
              <span className={labelClass}>{a.place}</span>
              <input value={draft.place} maxLength={60} onChange={(event) => setDraft({ ...draft, place: event.target.value })} className={fieldClass} />
            </label>
          </div>
          <label className="block">
            <span className={labelClass}>{a.words}</span>
            <SmartText language={draft.lang} value={draft.text} onChange={(text) => setDraft({ ...draft, text })} rows={5} maxLength={1500} className={cn(fieldClass, "resize-y leading-relaxed")} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className={labelClass}>{a.language}</p>
              <div className="mt-1.5">
                <Segmented label={a.language} value={draft.lang} onChange={(lang) => setDraft({ ...draft, lang })} options={i18nConfig.locales.map((code) => ({ value: code, label: i18nConfig.settings[code].label }))} />
              </div>
            </div>
            <div>
              <p className={labelClass}>{a.service}</p>
              <NativeSelect className="mt-1.5" label={a.service} value={draft.service ?? ""} options={[{ value: "", label: a.none }, ...services.map((service) => ({ value: service.slug, label: service.name }))]} onChange={(service) => setDraft({ ...draft, service })} />
            </div>
          </div>
          <SocialFields value={social} onChange={setSocial} labels={labels.social} />
          <label className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border p-4", tried && !draft.consent ? "border-rose-500/60" : "border-border")}>
            <input type="checkbox" checked={draft.consent} onChange={(event) => setDraft({ ...draft, consent: event.target.checked })} className="mt-1 size-4 accent-primary" />
            <span className="text-sm text-fg">{a.consent}</span>
          </label>
          {tried && !valid ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{a.invalid}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={saving}>
              <Plus className="size-4" aria-hidden />
              {a.save}
            </Button>
            <Button variant="ghost" onClick={onClose}>
              {a.cancel}
            </Button>
          </div>
        </form>
      </Panel>
    </m.div>
  );
}

/** The link to send clients, to copy or share on WhatsApp. */
function ShareLink({ labels }: { labels: Labels["share"] }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/${i18nConfig.defaultLocale}/review/`;
  return (
    <Panel title={labels.title} text={labels.text}>
      <p className="truncate rounded-xl bg-bg px-3 py-2 font-mono text-sm text-fg">{link}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="secondary"
          className="h-10 px-4"
          onClick={() =>
            navigator.clipboard.writeText(link).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          {copied ? <Check className="size-4 text-emerald-600" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? labels.copied : labels.copy}
        </Button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(fillTemplate(labels.message, { link }))}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-brand-whatsapp px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <MessageCircle className="size-4" aria-hidden />
          {labels.whatsapp}
        </a>
      </div>
    </Panel>
  );
}

/**
 * Reviews (`/dashboard/reviews/`): new ones wait for a decision; approved ones
 * are ordered as the website shows them (the first is featured); hidden ones
 * can come back. Each can be edited for typos and given a gold highlight.
 * Reviews sent another way can be added with the client's permission, and the
 * site's current reviews brought in from its files. Changes show on the
 * website after Publish.
 */
export function ReviewsPage({ services, seed }: ReviewsPageProps) {
  const { content, refreshRequests } = useDashboard();
  const r = content.reviews;
  const toast = useToast();
  const { refresh: refreshPublish, setSheetOpen } = usePublish();
  const [load, setLoad] = useState<Load | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<ReviewStatus>("pending");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const pickedTab = useRef(false);
  const search = useDebounced(query.trim());
  const paging = usePaging("reviews");
  const key = [tab, search, paging.page, paging.size, attempt].join("|");

  useEffect(() => {
    let active = true;
    loadReviewsPage(tab, search, paging.offset, paging.size).then(
      (page) => {
        if (!active) return;
        if (!pickedTab.current) {
          pickedTab.current = true;
          if (tab === "pending" && !search && paging.page === 1 && page.counts.pending === 0 && page.counts.approved > 0) {
            setTab("approved");
            return;
          }
        }
        setLoad({ key, status: "ready", rows: page.rows, total: page.total, counts: page.counts });
      },
      () => active && setLoad({ key, status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [key, tab, search, paging.offset, paging.size, paging.page]);

  const current = load?.key === key ? load : null;
  const shown = load?.status === "ready" ? load : null;

  const header = (
    <PageHeader
      title={r.title}
      text={r.text}
      actions={
        adding ? undefined : (
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden />
            {r.add.button}
          </Button>
        )
      }
    />
  );

  if (!shown && current?.status !== "error") {
    return (
      <div className="space-y-6">
        {header}
        <p role="status" className="py-16 text-center text-muted">
          {r.loading}
        </p>
      </div>
    );
  }

  if (current?.status === "error") {
    return (
      <div className="space-y-6">
        {header}
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{content.gate.error}</p>
          <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
            <RotateCw className="size-4" aria-hidden />
            {content.gate.retry}
          </Button>
        </div>
      </div>
    );
  }

  const rows = shown?.rows ?? [];
  const counts = shown?.counts ?? { pending: 0, approved: 0, hidden: 0 };
  const total = shown?.total ?? 0;
  const canImport = seed.length > 0 && counts.approved === 0 && counts.hidden === 0;

  const pickTab = (next: ReviewStatus) => {
    pickedTab.current = true;
    setTab(next);
    if (paging.page !== 1) paging.reset();
  };

  const changed = () => {
    refreshPublish();
    refreshRequests();
  };
  const refresh = () => setAttempt((count) => count + 1);
  const publishAction = { label: content.publish.short, run: () => setSheetOpen(true) };

  const change = async (review: DashboardReview, update: ReviewChange, message: string) => {
    try {
      await updateReview(review.id, update);
      changed();
      refresh();
      toast({ text: message, ...(update.status ? { action: publishAction } : {}) });
      return true;
    } catch {
      toast({ text: content.common.error, tone: "error" });
      return false;
    }
  };

  const move = async (index: number, by: -1 | 1) => {
    const item = rows[index];
    if (!item) return;
    const target = index + by;
    if (target >= 0 && target < rows.length && shown) {
      const next = [...rows];
      next.splice(index, 1);
      next.splice(target, 0, item);
      setLoad({ ...shown, rows: next });
    }
    try {
      await moveApprovedReview(item.id, by);
      changed();
      refresh();
    } catch {
      toast({ text: content.common.error, tone: "error" });
      refresh();
    }
  };

  const remove = async (review: DashboardReview) => {
    try {
      await deleteReview(review.id);
      changed();
      refresh();
      toast({ text: r.card.deleted });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    }
  };

  const add = async (review: SeedReview) => {
    try {
      await addReviews([
        { name: review.name, text: review.text, lang: review.lang, serviceSlug: review.service || null, place: review.place || null, highlights: review.highlights ?? [], source: "added", social: review.social ?? null },
      ]);
      pickedTab.current = true;
      setTab("approved");
      if (paging.page !== 1) paging.reset();
      changed();
      refresh();
      toast({ text: r.add.added, action: publishAction });
      return true;
    } catch {
      toast({ text: content.common.error, tone: "error" });
      return false;
    }
  };

  const bringIn = async () => {
    setImporting(true);
    try {
      const created = await addReviews(
        seed.map((review, position) => ({
          name: review.name,
          text: review.text,
          lang: review.lang,
          serviceSlug: review.service ?? null,
          place: review.place ?? null,
          highlights: review.highlights ?? [],
          source: "imported",
          position,
        })),
      );
      pickedTab.current = true;
      setTab("approved");
      if (paging.page !== 1) paging.reset();
      changed();
      refresh();
      toast({ text: created.length === 1 ? r.import.doneOne : fillTemplate(r.import.done, { count: created.length }), action: publishAction });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {header}
      <AnimatePresence>{adding ? <AddReview key="add" services={services} labels={r} onAdd={add} onClose={() => setAdding(false)} /> : null}</AnimatePresence>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div role="tablist" aria-label={r.title} className="grid grid-cols-2 gap-1 rounded-2xl bg-subtle p-1 sm:grid-cols-3 sm:gap-0 sm:rounded-full">
            {TABS.map((status) => {
              const count = counts[status];
              const selected = tab === status;
              return (
                <button
                  key={status}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => pickTab(status)}
                  className={cn(
                    "inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-medium transition-colors last:odd:col-span-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:rounded-full sm:last:odd:col-span-1 sm:px-4",
                    selected ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg",
                  )}
                >
                  <span className="truncate">{r.tabs[status]}</span>
                  <span className={cn("shrink-0 rounded-full px-1.5 text-xs tabular-nums", status === "pending" && count > 0 ? "bg-accent text-on-accent" : "bg-bg text-muted")}>{count}</span>
                </button>
              );
            })}
          </div>
          <label className="relative block">
            <span className="sr-only">{r.search}</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                if (paging.page !== 1) paging.reset();
              }}
              placeholder={r.search}
              className="h-11 w-full rounded-full border border-border bg-surface pl-10 pr-4 text-base text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
            />
          </label>
          {rows.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-border px-5 py-10 text-center text-muted">
              {search ? fillTemplate(r.noMatch, { query: search }) : r.empty[tab]}
            </p>
          ) : (
            <div aria-busy={!current} className={cn("transition-opacity", !current && "opacity-60")}>
              <ul className="space-y-3">
                <AnimatePresence initial={false}>
                  {rows.map((review, index) => (
                    <ReviewCard
                      key={review.id}
                      review={review}
                      services={services}
                      labels={r}
                      first={paging.offset + index === 0}
                      last={paging.offset + index >= total - 1}
                      canReorder={review.status === "approved" && !search}
                      onChange={(update, message) => change(review, update, message)}
                      onMove={(by) => move(index, by)}
                      onDelete={() => remove(review)}
                    />
                  ))}
                </AnimatePresence>
              </ul>
              <Pager page={paging.page} size={paging.size} total={total} onPage={paging.setPage} onSize={paging.setSize} className="mt-4" />
            </div>
          )}
        </div>
        <div className="space-y-6 xl:sticky xl:top-8 xl:self-start">
          {canImport ? (
            <Panel title={r.import.title} text={seed.length === 1 ? r.import.textOne : fillTemplate(r.import.text, { count: seed.length })}>
              <Button variant="secondary" disabled={importing} onClick={bringIn}>
                <Download className="size-4" aria-hidden />
                {r.import.button}
              </Button>
            </Panel>
          ) : null}
          <ShareLink labels={r.share} />
        </div>
      </div>
    </div>
  );
}
