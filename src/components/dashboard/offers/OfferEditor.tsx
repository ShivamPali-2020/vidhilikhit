"use client";

import { Archive, Copy, Gem, HandHeart, HeartHandshake, Info, Layers, Loader2, Megaphone, MessageCircle, PartyPopper, RotateCw, Sparkles, Trash2, TriangleAlert, Users } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useState, type MouseEvent } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { ConsultationCard } from "@/components/section/consultations/ConsultationCard";
import type { ConsultationCardData, ConsultationLabels } from "@/components/section/consultations/types";
import { getPublicEnv } from "@/config/env";
import { isFeatureOn } from "@/config/features.config";
import { takeClientHandover } from "@/lib/dashboard/client-handover";
import { loadClientTypes, loadLoyalCount } from "@/lib/dashboard/client-types-data";
import { istDate, istInstant, istTime } from "@/lib/dashboard/hours";
import { archiveOffer, deleteOffer, fieldsOf, isTakenCode, loadOffer, loadOffers, loadOfferUses, saveOffer, type OfferFields, type OfferUse } from "@/lib/dashboard/offers-data";
import { fillTemplate, formatDateTime, formatPaise } from "@/lib/format";
import { coversService, discountFor, OFFER_CODE } from "@/lib/offers/pricing";
import { cn } from "@/lib/utils/cn";
import type { ClientHandover, ClientTypes, Offer, OfferAudience, OfferDiscount } from "@/types";
import { ClientPicker } from "../campaigns/ClientPicker";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { Ask } from "../ui/Ask";
import { BackLink, ChoiceChips, Panel, Segmented, Switch } from "../ui/controls";
import { SaveBar } from "../ui/SaveBar";
import { useToast } from "../ui/Toaster";
import { IST } from "../parts";
import { discountText, offerState, scopeText } from "./offer-words";
import { OfferBookings } from "./OfferBookings";
import { OfferStatus } from "./OffersPage";

type Labels = DashboardContent["offers"]["editor"];
type Load =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error" }
  | { status: "ready"; offer: Offer | null; use: OfferUse; types: ClientTypes; loyal: number; others: Offer[] };

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const AUDIENCES: readonly OfferAudience[] = ["all", "new", "loyal", "tag", "chosen"];
const NO_USE: OfferUse = { uses: 0, discountPaise: 0, paidPaise: 0 };
/** Letters for made-up codes: no 0/O or 1/I, so they read out clearly. */
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A new offer: 10% off every consultation for everyone, from now, no end. */
const blankOffer = (now: number): OfferFields => ({
  name: "",
  kind: "sale",
  code: "",
  discountType: "percent",
  percent: 10,
  maxDiscountPaise: null,
  flatPaise: null,
  services: null,
  appliesTo: "all",
  audience: "all",
  tagId: null,
  chosen: [],
  startsAt: new Date(Math.floor(now / MINUTE) * MINUTE).toISOString(),
  endsAt: null,
  maxUses: null,
  perClient: null,
  banner: false,
  paused: false,
});

type Idea = keyof Labels["ideas"]["items"];
const IDEAS: readonly { key: Idea; icon: typeof Sparkles }[] = [
  { key: "festival", icon: PartyPopper },
  { key: "campaign", icon: Megaphone },
  { key: "welcome", icon: HandHeart },
  { key: "loyal", icon: Gem },
  { key: "family", icon: HeartHandshake },
];

/** A ready-made offer to start from (anything can be changed after). */
const ideaFields = (idea: Idea, base: OfferFields, labels: Labels, tags: ClientTypes["tags"], now: number): OfferFields => {
  const name = labels.ideas.items[idea].name;
  const week = istInstant(istDate(now + 7 * DAY), "23:59");
  switch (idea) {
    case "festival":
      return { ...base, name, kind: "sale", discountType: "percent", percent: 15, maxDiscountPaise: null, flatPaise: null, audience: "all", banner: true, endsAt: week };
    case "campaign":
      return { ...base, name, kind: "code", code: makeCode(name), discountType: "flat", flatPaise: 30_000, percent: null, maxDiscountPaise: null, audience: "all", perClient: 1, endsAt: istInstant(istDate(now + 30 * DAY), "23:59") };
    case "welcome":
      return { ...base, name, kind: "sale", discountType: "flat", flatPaise: 30_000, percent: null, maxDiscountPaise: null, audience: "new", perClient: 1 };
    case "loyal":
      return { ...base, name, kind: "sale", discountType: "percent", percent: 20, maxDiscountPaise: null, flatPaise: null, audience: "loyal" };
    case "family": {
      const tag = tags.find((item) => item.name.toLowerCase() === "family") ?? tags[0];
      return { ...base, name, kind: "sale", discountType: "percent", percent: 100, maxDiscountPaise: null, flatPaise: null, audience: tag ? "tag" : "chosen", tagId: tag?.id ?? null };
    }
  }
};

/** The offer in one plain sentence, as clients will meet it. */
const summaryOf = (fields: OfferFields, labels: Labels, offerLabels: DashboardContent["offers"], names: Record<string, string>, tags: ClientTypes["tags"]) => {
  const s = labels.summary;
  const tag = tags.find((item) => item.id === fields.tagId)?.name ?? "";
  const who = fillTemplate(s.who[fields.audience], { tag, count: fields.chosen.length });
  const start = formatDateTime(fields.startsAt, "en", IST);
  const when = fields.endsAt ? fillTemplate(s.fromUntil, { start, end: formatDateTime(fields.endsAt, "en", IST) }) : fillTemplate(s.from, { start });
  return [
    fillTemplate(s.sentence, {
      who,
      discount: fields.discountType === "percent" && fields.percent === 100 && !fields.maxDiscountPaise ? s.free : discountText(discountOf(fields), offerLabels),
      scope: scopeText(fields, names, offerLabels),
      code: fields.kind === "code" && fields.code ? fillTemplate(s.code, { code: fields.code }) : "",
      when,
    }),
    fields.maxUses ? fillTemplate(s.limits, { max: fields.maxUses }) : "",
    fields.perClient ? fillTemplate(s.perClient, { count: fields.perClient }) : "",
    fields.paused ? s.paused : "",
  ].join("");
};

/** "DIWALI-7K2Q": the name's letters and a short random part. */
const makeCode = (name: string) => {
  const base = name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) || "OFFER";
  const random = Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => CODE_LETTERS[byte % CODE_LETTERS.length]).join("");
  return `${base}-${random}`;
};

const discountOf = (fields: OfferFields): OfferDiscount =>
  fields.discountType === "flat" ? { type: "flat", flatPaise: fields.flatPaise ?? 0 } : { type: "percent", percent: fields.percent ?? 0, maxDiscountPaise: fields.maxDiscountPaise };

/** What stops it saving, in the owner's words. */
const problemsOf = (fields: OfferFields, labels: Labels): string[] => {
  const p = labels.problems;
  return [
    fields.name.trim() ? null : p.name,
    fields.kind === "code" && !OFFER_CODE.test(fields.code) ? p.code : null,
    fields.discountType === "percent" && !(fields.percent !== null && fields.percent >= 1 && fields.percent <= 100) ? p.percent : null,
    fields.discountType === "flat" && !(fields.flatPaise !== null && fields.flatPaise >= 100) ? p.flat : null,
    fields.services !== null && fields.services.length === 0 ? p.services : null,
    fields.audience === "tag" && !fields.tagId ? p.tag : null,
    fields.audience === "chosen" && fields.chosen.length === 0 ? p.chosen : null,
    fields.endsAt && Date.parse(fields.endsAt) <= Date.parse(fields.startsAt) ? p.window : null,
  ].filter((problem): problem is string => problem !== null);
};

/** Whole rupees typed → paise, or null when empty. */
const rupeesToPaise = (typed: string) => {
  const digits = typed.replace(/\D/g, "").slice(0, 7);
  return digits ? Number(digits) * 100 : null;
};
const paiseToRupees = (paise: number | null) => (paise === null ? "" : String(Math.round(paise / 100)));
const wholeNumber = (typed: string, max: number) => {
  const digits = typed.replace(/\D/g, "").slice(0, 7);
  return digits ? Math.min(Number(digits), max) : null;
};

/**
 * One offer (`/dashboard/offer/?id=…`, or `?new=1`; owners): its name; a sale
 * (applies by itself, prices crossed out on the website) or a code (typed
 * when paying, with a link to share); the discount, with what every
 * consultation then costs; which consultations; who (everyone, new clients,
 * Loyal, a tag, clients ticked); when; limits; the website's banner; pause.
 * Beside it, a consultation card as the website shows it, and how it did.
 * Saved with the save bar; a used offer is ended (archived), an unused one
 * deleted.
 */
export function OfferEditor({ cards, cardLabels }: { cards: ConsultationCardData[]; cardLabels: ConsultationLabels }) {
  const { content } = useDashboard();
  const o = content.offers;
  const e = o.editor;
  const router = useRouter();
  const toast = useToast();
  const ids = { ideas: useId(), name: useId(), code: useId(), percent: useId(), cap: useId(), flat: useId(), tag: useId(), startDate: useId(), startTime: useId(), endDate: useId(), endTime: useId(), maxUses: useId(), perClient: useId() };
  const [id, setId] = useState<string | null | undefined>(undefined);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<OfferFields | null>(null);
  const [saved, setSaved] = useState<OfferFields | null>(null);
  const [busy, setBusy] = useState<null | "save" | "archive" | "delete">(null);
  const [asking, setAsking] = useState<null | "archive" | "delete">(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [showProblems, setShowProblems] = useState(false);
  const [now, setNow] = useState(0);
  /** A new offer: an idea was picked, or "Start blank". */
  const [started, setStarted] = useState(false);
  /** A new offer for the clients of an Insights list (`?clients=1`, "Make an offer for them"). */
  const [handed, setHanded] = useState<ClientHandover | null>(null);

  const readAddress = useEffectEvent(() => {
    const params = new URLSearchParams(window.location.search);
    const value = params.get("id");
    setNow(Date.now());
    if (value) setId(value);
    else if (params.get("new")) {
      setHanded(params.get("clients") ? takeClientHandover(window.sessionStorage, Date.now()) : null);
      setId(null);
    } else setLoad({ status: "missing" });
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readAddress());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (id === undefined) return;
    let active = true;
    Promise.all([id ? loadOffer(id) : Promise.resolve(null), id ? loadOfferUses([id]) : Promise.resolve(new Map<string, OfferUse>()), loadClientTypes(), loadLoyalCount(), loadOffers()]).then(
      ([offer, uses, types, loyal, offers]) => {
        if (!active) return;
        if (id && !offer) return setLoad({ status: "missing" });
        const blank = blankOffer(Date.now());
        const fields = offer ? fieldsOf(offer) : handed ? { ...blank, audience: "chosen" as const, chosen: handed.emails } : blank;
        if (handed && !offer) setStarted(true);
        setLoad({
          status: "ready",
          offer,
          use: (offer && uses.get(offer.id)) || NO_USE,
          types,
          loyal,
          others: offers.filter((item) => item.id !== offer?.id),
        });
        setDraft(fields);
        // Handed-over clients count as a change, so the save bar shows straight away.
        setSaved(offer ? fields : blank);
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [id, attempt, handed]);

  const back = <BackLink href="/dashboard/offers/" label={e.back} />;

  if (load.status !== "ready" || !draft || !saved) {
    return (
      <div className="space-y-4">
        {back}
        {load.status === "missing" || load.status === "error" ? (
          <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
            <p className="text-fg">{load.status === "missing" ? e.notFound : content.gate.error}</p>
            {load.status === "error" ? (
              <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
                <RotateCw className="size-4" aria-hidden />
                {content.gate.retry}
              </Button>
            ) : null}
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-muted">
            {e.loading}
          </p>
        )}
      </div>
    );
  }

  const offer = load.offer;
  const set = (patch: Partial<OfferFields>) => {
    setDraft({ ...draft, ...patch });
    setProblem(null);
  };
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const problems = problemsOf(draft, e);
  const discount = discountOf(draft);
  const covered = cards.filter((card) => coversService(draft, card.slug, Boolean(card.combo)));
  const hasCombos = cards.some((card) => card.combo);
  const coversCombos = covered.some((card) => card.combo);
  const priced = covered.map((card) => {
    const off = discountFor(discount, card.priceInr * 100);
    return { card, off, pay: card.priceInr * 100 - off };
  });
  const sample = priced[0] ?? null;
  // Other sales for everyone that run in this one's time on the same consultations: the bigger discount applies.
  const overlap =
    draft.kind === "sale" && draft.audience === "all"
      ? load.others.find(
          (other) =>
            other.kind === "sale" &&
            other.audience === "all" &&
            !other.archivedAt &&
            !other.paused &&
            (!other.endsAt || Date.parse(other.endsAt) > Math.max(now, Date.parse(draft.startsAt))) &&
            (!draft.endsAt || Date.parse(other.startsAt) < Date.parse(draft.endsAt)) &&
            cards.some((card) => coversService(draft, card.slug, Boolean(card.combo)) && coversService(other, card.slug, Boolean(card.combo))),
        )
      : undefined;
  const state = offer ? offerState(offer, load.use.uses, now) : null;
  const shareLink =
    offer?.code && offer.kind === "code"
      ? `${getPublicEnv().siteUrl}/en/${isFeatureOn("booking") && offer.services?.length === 1 ? `book/${offer.services[0]}/` : "services/"}?code=${encodeURIComponent(offer.code)}`
      : null;

  const save = async () => {
    if (problems.length > 0) {
      setShowProblems(true);
      return;
    }
    setBusy("save");
    setProblem(null);
    try {
      const stored = await saveOffer(offer?.id ?? null, draft);
      const fields = fieldsOf(stored);
      setDraft(fields);
      setSaved(fields);
      setLoad({ ...load, offer: stored });
      // A new offer keeps its address from now on (without loading the page again).
      if (!offer) window.history.replaceState(null, "", `/dashboard/offer/?id=${stored.id}`);
      toast({ text: e.saved });
    } catch (error) {
      if (isTakenCode(error)) setProblem(e.codeTaken);
      else toast({ text: content.common.error, tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  const finish = async (how: "archive" | "delete") => {
    if (!offer) return;
    setBusy(how);
    setAsking(null);
    try {
      if (how === "archive") await archiveOffer(offer.id);
      else if (!(await deleteOffer(offer.id))) throw new Error("used");
      toast({ text: how === "archive" ? e.archived : e.deleted });
      router.push("/dashboard/offers/");
    } catch {
      toast({ text: content.common.error, tone: "error" });
      setBusy(null);
    }
  };

  const copyLink = async () => {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(shareLink);
      toast({ text: e.copied });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    }
  };

  // The preview is for looking: its links don't go anywhere.
  const stopLinks = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest("a")) event.preventDefault();
  };

  const startDate = istDate(draft.startsAt);
  const startTime = istTime(draft.startsAt);

  return (
    <div className="space-y-5">
      {back}
      {!offer && !started ? (
        <section aria-labelledby={ids.ideas} className="rounded-3xl border border-accent-ink/30 bg-[radial-gradient(80%_120%_at_100%_0%,rgb(var(--c-accent)/0.14),transparent_70%)] p-5 sm:p-6">
          <h2 id={ids.ideas} className="font-display text-lg font-semibold text-fg">
            {e.ideas.title}
          </h2>
          <p className="mt-1 text-sm text-muted">{e.ideas.text}</p>
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {IDEAS.map(({ key, icon: Icon }) => (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => {
                    setDraft(ideaFields(key, draft, e, load.types.tags, Date.now()));
                    setStarted(true);
                  }}
                  className="group flex h-full w-full items-start gap-3 rounded-2xl border border-border bg-surface p-4 text-left transition duration-300 hover:-translate-y-0.5 hover:border-accent-ink/50 hover:shadow-[0_16px_40px_-28px_rgb(var(--c-primary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-indigo text-brand-gold transition-transform duration-300 group-hover:rotate-6" aria-hidden>
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-fg">{e.ideas.items[key].name}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">{e.ideas.items[key].text}</span>
                  </span>
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => setStarted(true)}
                className="flex h-full min-h-[4.5rem] w-full items-center justify-center rounded-2xl border border-dashed border-border px-4 text-sm font-semibold text-muted transition-colors hover:border-accent-ink/50 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {e.ideas.blank}
              </button>
            </li>
          </ul>
        </section>
      ) : null}
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 font-display text-3xl font-semibold text-fg">{offer?.name || draft.name.trim() || e.newTitle}</h1>
        {offer && state ? <OfferStatus offer={offer} state={state} labels={o} /> : null}
      </header>
      {handed && !offer ? (
        <p role="status" className="flex items-start gap-2.5 rounded-2xl border border-accent-ink/25 bg-accent/10 px-4 py-3 text-sm leading-relaxed text-fg">
          <Users className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
          {fillTemplate(e.handed, { count: handed.emails.length.toLocaleString("en-IN"), list: handed.list })}
        </p>
      ) : null}
      {draft.name.trim() || offer ? (
        <p aria-live="polite" className="flex items-start gap-2.5 rounded-2xl border border-accent-ink/25 bg-accent/10 px-4 py-3 text-sm leading-relaxed text-fg">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
          {summaryOf(draft, e, o, Object.fromEntries(cards.map((card) => [card.slug, card.name])), load.types.tags)}
        </p>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Panel title={e.name}>
            <input id={ids.name} aria-label={e.name} value={draft.name} maxLength={60} onChange={(event) => set({ name: event.target.value })} placeholder="Diwali offer" className={fieldClass} />
            <p className={hintClass}>{e.nameHint}</p>
          </Panel>

          <Panel title={e.kind} text={e.kindHints[draft.kind]}>
            <Segmented
              label={e.kind}
              value={draft.kind}
              onChange={(kind) => set({ kind, ...(kind === "code" && draft.perClient === null ? { perClient: 1 } : {}), ...(kind === "code" && !draft.code ? { code: makeCode(draft.name) } : {}) })}
              options={[
                { value: "sale", label: e.kinds.sale },
                { value: "code", label: e.kinds.code },
              ]}
            />
            {draft.kind === "code" ? (
              <div className="mt-4">
                <label htmlFor={ids.code} className={labelClass}>
                  {e.code}
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id={ids.code}
                    value={draft.code}
                    onChange={(event) => set({ code: event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20) })}
                    autoComplete="off"
                    spellCheck={false}
                    className={cn(fieldClass, "mt-0 font-mono uppercase tracking-wide")}
                  />
                  <Button variant="secondary" onClick={() => set({ code: makeCode(draft.name) })} className="shrink-0">
                    {e.generate}
                  </Button>
                </div>
                <p className={hintClass}>{e.codeHint}</p>
              </div>
            ) : null}
          </Panel>

          <Panel title={e.discount}>
            <Segmented
              label={e.discount}
              value={draft.discountType}
              onChange={(discountType) =>
                set(discountType === "flat" ? { discountType, flatPaise: draft.flatPaise ?? 50_000 } : { discountType, percent: draft.percent ?? 10 })
              }
              options={[
                { value: "percent", label: e.discountTypes.percent },
                { value: "flat", label: e.discountTypes.flat },
              ]}
            />
            <div className="mt-4 grid max-w-md grid-cols-2 items-end gap-3">
              {draft.discountType === "percent" ? (
                <>
                  <div>
                    <label htmlFor={ids.percent} className={labelClass}>
                      {e.percent}
                    </label>
                    <input id={ids.percent} inputMode="numeric" value={draft.percent ?? ""} onChange={(event) => set({ percent: wholeNumber(event.target.value, 100) })} className={fieldClass} />
                  </div>
                  <div>
                    <label htmlFor={ids.cap} className={labelClass}>
                      {e.cap}
                    </label>
                    <input id={ids.cap} inputMode="numeric" value={paiseToRupees(draft.maxDiscountPaise)} onChange={(event) => set({ maxDiscountPaise: rupeesToPaise(event.target.value) })} className={fieldClass} />
                  </div>
                </>
              ) : (
                <div>
                  <label htmlFor={ids.flat} className={labelClass}>
                    {e.flat}
                  </label>
                  <input id={ids.flat} inputMode="numeric" value={paiseToRupees(draft.flatPaise)} onChange={(event) => set({ flatPaise: rupeesToPaise(event.target.value) })} className={fieldClass} />
                </div>
              )}
            </div>
            {priced.length > 0 ? (
              <>
                <h3 className="mt-5 text-sm font-semibold text-fg">{e.prices}</h3>
                <ul className="mt-2 divide-y divide-border rounded-2xl border border-border text-sm">
                  {priced.map(({ card, off, pay }) => (
                    <li key={card.slug} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="min-w-0 truncate text-fg">{card.name}</span>
                      <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
                        {off > 0 ? <s className="text-xs text-muted">{card.price}</s> : null}
                        <span className={cn("font-semibold", pay === 0 ? "text-emerald-700 dark:text-emerald-300" : "text-fg")}>{pay === 0 ? e.free : formatPaise(pay, "en")}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                {priced.some((item) => item.pay === 0) ? <p className={hintClass}>{e.freeHint}</p> : null}
              </>
            ) : null}
          </Panel>

          <Panel title={e.services}>
            {/* With combos on the site: every consultation, the single ones, the combos, or picked ones. */}
            <ChoiceChips
              label={e.services}
              value={draft.services !== null ? "some" : draft.appliesTo}
              // "Plans" takes the offer off the banner (it's a plans-scope sale, shown on the plans band, not the consultation banner).
              onChange={(value) => (value === "some" ? set({ services: draft.services ?? [] }) : set({ services: null, appliesTo: value, ...(value === "plans" ? { banner: false } : {}) }))}
              choices={[
                { value: "all" as const, label: e.allServices },
                ...(hasCombos
                  ? [
                      { value: "singles" as const, label: e.singlesOnly },
                      { value: "combos" as const, label: e.combosOnly },
                    ]
                  : []),
                { value: "plans" as const, label: e.plansOnly },
                { value: "some" as const, label: e.someServices },
              ]}
            />
            {coversCombos ? (
              <p className="mt-3 flex items-start gap-2 text-xs text-accent-ink">
                <Layers className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {e.comboNote}
              </p>
            ) : null}
            {draft.services !== null ? (
              <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {cards.map((card) => {
                  const on = draft.services?.includes(card.slug) ?? false;
                  return (
                    <li key={card.slug}>
                      <label className={cn("flex cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2.5 text-sm transition-colors", on ? "border-accent-ink/50 bg-accent/10" : "border-border hover:bg-subtle/60")}>
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={(event) =>
                            set({ services: event.target.checked ? [...(draft.services ?? []), card.slug] : (draft.services ?? []).filter((slug) => slug !== card.slug) })
                          }
                          className="size-5 shrink-0 accent-primary"
                        />
                        <span className="min-w-0 flex-1 truncate text-fg">{card.name}</span>
                        {card.combo ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-indigo px-2 py-0.5 text-[11px] font-semibold text-brand-gold">
                            <Layers className="size-3" aria-hidden />
                            {cardLabels.combo.badge}
                          </span>
                        ) : null}
                        <span className="shrink-0 text-xs tabular-nums text-muted">{card.price}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </Panel>

          <Panel title={e.audience} text={fillTemplate(e.audienceHints[draft.audience], { count: load.loyal })}>
            <ChoiceChips
              label={e.audience}
              value={draft.audience}
              onChange={(audience) => set({ audience, ...(audience !== "all" ? { banner: false } : {}), ...(audience === "tag" && !draft.tagId ? { tagId: load.types.tags[0]?.id ?? null } : {}) })}
              choices={AUDIENCES.map((value) => ({ value, label: e.audiences[value] }))}
            />
            {draft.audience === "tag" ? (
              <div className="mt-4 max-w-sm">
                {load.types.tags.length === 0 ? (
                  <p className="text-sm text-muted">{e.noTags}</p>
                ) : (
                  <>
                    <label htmlFor={ids.tag} className={labelClass}>
                      {e.tag}
                    </label>
                    <select id={ids.tag} value={draft.tagId ?? ""} onChange={(event) => set({ tagId: event.target.value || null })} className={fieldClass}>
                      {load.types.tags.map((tag) => (
                        <option key={tag.id} value={tag.id}>
                          {tag.name}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            ) : null}
            {draft.audience === "chosen" ? (
              <div className="mt-4">
                <ClientPicker
                  picked={new Set(draft.chosen)}
                  onPick={(email, on) => set({ chosen: on ? [...draft.chosen, email] : draft.chosen.filter((item) => item !== email) })}
                  onPickMany={(emails, on) => set({ chosen: on ? [...new Set([...draft.chosen, ...emails])] : draft.chosen.filter((item) => !emails.includes(item)) })}
                  blockSaidNo={false}
                  showAnswers={false}
                  labels={content.campaigns.editor.picker}
                />
              </div>
            ) : null}
          </Panel>

          <Panel title={e.when} text={e.endHint}>
            <div className="grid max-w-md grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={ids.startDate} className={labelClass}>
                  {e.starts}
                </label>
                <input id={ids.startDate} type="date" value={startDate} onChange={(event) => event.target.value && set({ startsAt: istInstant(event.target.value, startTime) })} className={cn(fieldClass, "dark:[color-scheme:dark]")} />
              </div>
              <div>
                <label htmlFor={ids.startTime} className={cn(labelClass, "hidden sm:invisible sm:block")}>
                  {e.starts}
                </label>
                <input id={ids.startTime} aria-label={e.starts} type="time" step={300} value={startTime} onChange={(event) => event.target.value && set({ startsAt: istInstant(startDate, event.target.value) })} className={cn(fieldClass, "dark:[color-scheme:dark]")} />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-fg">{e.endDate}</span>
              <Switch
                checked={draft.endsAt !== null}
                onChange={(on) => set({ endsAt: on ? istInstant(istDate(Math.max(now, Date.parse(draft.startsAt)) + 7 * DAY), "23:59") : null })}
                label={e.endDate}
              />
            </div>
            {draft.endsAt ? (
              <div className="mt-3 grid max-w-md grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={ids.endDate} className={labelClass}>
                    {e.ends}
                  </label>
                  <input id={ids.endDate} type="date" value={istDate(draft.endsAt)} onChange={(event) => event.target.value && set({ endsAt: istInstant(event.target.value, istTime(draft.endsAt ?? "")) })} className={cn(fieldClass, "dark:[color-scheme:dark]")} />
                </div>
                <div>
                  <label htmlFor={ids.endTime} className={cn(labelClass, "hidden sm:invisible sm:block")}>
                    {e.ends}
                  </label>
                  <input id={ids.endTime} aria-label={e.ends} type="time" step={300} value={istTime(draft.endsAt)} onChange={(event) => event.target.value && set({ endsAt: istInstant(istDate(draft.endsAt ?? ""), event.target.value) })} className={cn(fieldClass, "dark:[color-scheme:dark]")} />
                </div>
              </div>
            ) : null}
          </Panel>

          <Panel title={e.limits} text={e.limitsHint}>
            <div className="grid max-w-md grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={ids.maxUses} className={labelClass}>
                  {e.maxUses}
                </label>
                <input id={ids.maxUses} inputMode="numeric" placeholder={e.noLimit} value={draft.maxUses ?? ""} onChange={(event) => set({ maxUses: wholeNumber(event.target.value, 1_000_000) || null })} className={fieldClass} />
              </div>
              <div>
                <label htmlFor={ids.perClient} className={labelClass}>
                  {e.perClient}
                </label>
                <input id={ids.perClient} inputMode="numeric" placeholder={e.noLimit} value={draft.perClient ?? ""} onChange={(event) => set({ perClient: wholeNumber(event.target.value, 1000) || null })} className={fieldClass} />
              </div>
            </div>
          </Panel>

          <Panel title={e.banner} text={e.bannerHint} actions={<Switch checked={draft.banner} onChange={(banner) => set({ banner })} label={e.banner} disabled={draft.audience !== "all"} />}>
            <div className="flex items-start justify-between gap-4 border-t border-border pt-4">
              <div>
                <p className="text-sm font-medium text-fg">{e.paused}</p>
                <p className={hintClass}>{e.pausedHint}</p>
              </div>
              <Switch checked={draft.paused} onChange={(paused) => set({ paused })} label={e.paused} />
            </div>
          </Panel>

          {overlap ? (
            <p className="flex items-start gap-2 rounded-2xl bg-accent/10 px-4 py-3 text-sm text-fg">
              <Info className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
              {fillTemplate(e.overlap, { offer: overlap.name })}
            </p>
          ) : null}
          <p className="flex items-start gap-2 px-1 text-xs text-muted">
            <Info className="mt-px size-3.5 shrink-0" aria-hidden />
            {e.gatewayNote}
          </p>

          {showProblems && problems.length > 0 ? (
            <ul role="alert" className="space-y-1 rounded-2xl bg-rose-600/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
              {problems.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          ) : null}
          {problem ? (
            <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
              {problem}
            </p>
          ) : null}

          {offer ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {load.use.uses > 0 || offer.archivedAt ? (
                  offer.archivedAt ? null : (
                    <Button variant="ghost" onClick={() => setAsking("archive")} disabled={busy !== null}>
                      {busy === "archive" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Archive className="size-4" aria-hidden />}
                      {e.archive}
                    </Button>
                  )
                ) : (
                  <Button variant="ghost" onClick={() => setAsking("delete")} disabled={busy !== null}>
                    {busy === "delete" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
                    {e.delete}
                  </Button>
                )}
              </div>
              <AnimatePresence>
                {asking === "archive" ? <Ask text={e.archiveConfirm} yes={e.yesArchive} no={e.keep} onYes={() => void finish("archive")} onNo={() => setAsking(null)} danger /> : null}
                {asking === "delete" ? <Ask text={e.deleteConfirm} yes={e.yesDelete} no={e.keep} onYes={() => void finish("delete")} onNo={() => setAsking(null)} danger /> : null}
              </AnimatePresence>
            </div>
          ) : null}
        </div>

        <div className="space-y-5 xl:sticky xl:top-8 xl:self-start">
          <Panel title={e.preview} text={e.previewHint}>
            {sample ? (
              <div onClickCapture={stopLinks} className="mx-auto max-w-sm">
                <ConsultationCard
                  card={sample.card}
                  labels={cardLabels}
                  locale="en"
                  sale={draft.kind === "sale" && sample.off > 0 ? { pricePaise: sample.pay, offer: { name: draft.name.trim() || e.newTitle, endsAt: draft.endsAt } } : null}
                />
                {draft.kind === "code" ? <p className={hintClass}>{e.previewCode}</p> : null}
              </div>
            ) : (
              <p className="text-sm text-muted">{e.noPreview}</p>
            )}
          </Panel>

          {shareLink && offer?.code ? (
            <Panel title={e.share} text={e.shareHint}>
              <p className="break-all rounded-2xl bg-subtle px-3 py-2 font-mono text-xs text-fg">{shareLink}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => void copyLink()}>
                  <Copy className="size-4" aria-hidden />
                  {e.copy}
                </Button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(fillTemplate(e.shareMessage, { name: offer.name, code: offer.code, link: shareLink }))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-whatsapp px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <MessageCircle className="size-4" aria-hidden />
                  {e.whatsapp}
                </a>
              </div>
            </Panel>
          ) : null}

          {offer ? (
            <Panel title={e.stats}>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3">
                {(
                  [
                    [e.statLabels.uses, String(load.use.uses)],
                    [e.statLabels.off, formatPaise(load.use.discountPaise, "en")],
                    [e.statLabels.paid, formatPaise(load.use.paidPaise, "en")],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="rounded-2xl bg-subtle/70 p-3 last:odd:col-span-2 sm:last:odd:col-span-1 xl:last:odd:col-span-2 2xl:last:odd:col-span-1">
                    <dt className="text-xs font-medium text-muted">{label}</dt>
                    <dd className="mt-1 font-display text-lg font-semibold tabular-nums text-fg">{value}</dd>
                  </div>
                ))}
              </dl>
              <h3 className="mt-5 text-sm font-semibold text-fg">{e.usedBy.title}</h3>
              {load.offer ? <OfferBookings offerId={load.offer.id} labels={e.usedBy} /> : <p className="mt-3 text-sm text-muted">{e.usedBy.empty}</p>}
            </Panel>
          ) : (
            <p className="flex items-start gap-2 px-1 text-xs text-muted">
              <Sparkles className="mt-px size-3.5 shrink-0 text-accent-ink" aria-hidden />
              {o.text}
            </p>
          )}
        </div>
      </div>

      <SaveBar
        open={dirty}
        saving={busy === "save"}
        canSave={problems.length === 0 || !showProblems}
        onSave={() => void save()}
        onDiscard={() => (offer ? setDraft(saved) : router.push("/dashboard/offers/"))}
        labels={content.common}
      />
    </div>
  );
}
