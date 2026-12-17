"use client";

import { answersFrom, ComboFields, type ComboDraft, type ComboFieldLabels } from "@/components/common/combo/ComboFields";
import { checkAnswers } from "@/lib/combos/combo";
import { Check, Crown, Loader2, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useState, type FormEvent } from "react";
import { BirthFields, completeBirth, emptyBirth, type BirthDraft } from "@/components/common/astro/BirthFields";
import { Button } from "@/components/common/Button";
import { PhoneField } from "@/components/common/form/PhoneField";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { TimePicker } from "@/components/section/booking/TimePicker";
import { isFeatureOn } from "@/config/features.config";
import { useDebounced } from "@/hooks/use-debounced";
import { looksLikeEmail } from "@/lib/account/auth";
import { ApiError, api } from "@/lib/api/client";
import { loadClientRecord } from "@/lib/dashboard/client-data";
import { loadClientsPage } from "@/lib/dashboard/clients-data";
import { loadLatestBooking } from "@/lib/dashboard/dashboard-data";
import { lookUpWebsiteRef } from "@/lib/dashboard/insights-data";
import { loadClientSubscriptions } from "@/lib/dashboard/subscriptions-data";
import { istTime } from "@/lib/dashboard/hours";
import { fillTemplate, formatDateTime, formatInr, formatWeekdayDateTime } from "@/lib/format";
import { findRef } from "@/lib/insights/journey";
import { completePhone, emptyPhone, phoneDraft } from "@/lib/phone/phone";
import { pickCredit } from "@/lib/subscriptions/credits";
import { cn } from "@/lib/utils/cn";
import type {
  AvailabilityDay,
  ClientSubscription,
  BirthDetails,
  BirthJson,
  BookableService,
  BookingDetailsInput,
  ClientSummary,
  Locale,
  OwnerBookingPayment,
  PhoneDraft,
  UiDictionary,
  WebsiteRefVisit,
} from "@/types";
import { useDashboard } from "../DashboardShell";
import { DirectPaymentFields, type DirectPaymentDraft } from "../DirectPaymentFields";
import { IST, Notice } from "../parts";
import { ChoiceChips, PageHeader, Panel, Segmented } from "../ui/controls";
import { useToast } from "../ui/Toaster";

type Kind = OwnerBookingPayment["kind"];
type Hours = "1" | "3" | "12" | "24" | "48";
const HOURS: readonly Hours[] = ["1", "3", "12", "24", "48"];
const MINUTE = 60_000;
const LOCALES: readonly Locale[] = ["en", "hi", "mr"];

type Draft = {
  name: string;
  email: string;
  phone: PhoneDraft;
  locale: Locale;
  service: string;
  /** One of the open times (ISO), or a time typed in (IST date and `HH:MM`). */
  other: boolean;
  slot: string | null;
  date: string;
  time: string;
  showDetails: boolean;
  birth: BirthDraft;
  partner: BirthDraft;
  address: string;
  question: string;
  kind: Kind;
  /** Rupees, as typed. */
  amount: string;
  /** Already paid: how, and its reference (for invoices). */
  direct: DirectPaymentDraft;
  hours: Hours;
  note: string;
  notify: boolean;
};

type Times = { status: "idle" } | { status: "loading" } | { status: "error" } | { status: "ready"; days: AvailabilityDay[] };

const emptyDraft = (): Draft => ({
  name: "",
  email: "",
  phone: emptyPhone(),
  locale: "en",
  service: "",
  other: false,
  slot: null,
  date: "",
  time: "",
  showDetails: false,
  birth: emptyBirth(),
  partner: emptyBirth(),
  address: "",
  question: "",
  kind: "outside",
  amount: "",
  direct: { method: "upi", reference: "" },
  hours: "24",
  note: "",
  notify: true,
});

const birthJson = (birth: BirthDetails): BirthJson => ({
  name: birth.name,
  date: birth.date,
  time: birth.time,
  place: { name: birth.place.name, latitude: birth.place.latitude, longitude: birth.place.longitude, timeZone: birth.place.timeZone },
});

/** The website ref in what's typed: "VL-7K2QM8" (any case) or just its 6 characters (4 for an older one); null when there's none. */
const refOf = (typed: string): string | null => findRef(/^(?:[0-9a-z]{6}|[0-9a-z]{4})$/i.test(typed.trim()) ? `VL-${typed.trim()}` : typed);

/** A moment's date in IST, `YYYY-MM-DD` (the earliest a typed-in time can be on). */
const istDate = (instant: number) => new Date(instant + 330 * MINUTE).toISOString().slice(0, 10);

/**
 * A booking the team makes for a client who called or wrote
 * (`/dashboard/booking/new/`): who (a past client from the search, or a new
 * one), which consultation (hidden ones too), when (an open time, or any
 * other time that doesn't clash), what they've shared so far (optional), and
 * how they pay - already paid to Siddhesh, free, or a payment link with a
 * deadline. Paid or free bookings are confirmed at once; a link confirms
 * itself when paid. The backend checks it all again.
 */
export function NewBooking({ services, formLabels, comboLabels }: { services: BookableService[]; formLabels: UiDictionary["tools"]["form"]; comboLabels: ComboFieldLabels }) {
  const { token, content } = useDashboard();
  const t = content.newBooking;
  const router = useRouter();
  const toast = useToast();
  const ids = { search: useId(), name: useId(), email: useId(), phone: useId(), service: useId(), date: useId(), time: useId(), address: useId(), question: useId(), amount: useId(), hours: useId(), note: useId(), notify: useId(), ref: useId() };
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  // A combo's answers (its own form; all optional here: the client can add the rest later).
  const [answers, setAnswers] = useState<ComboDraft>({});
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [times, setTimes] = useState<Times>({ status: "idle" });
  const [timesAttempt, setTimesAttempt] = useState(0);
  const [day, setDay] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The clock, read after the first paint and every half minute (deadlines and "today" follow it).
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const frame = requestAnimationFrame(tick);
    const timer = window.setInterval(tick, 30_000);
    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
  }, []);

  const set = (change: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...change }));
    setProblem(null);
  };
  const service = services.find((item) => item.slug === draft.service);
  // The picked client's active plans (for the Plan credit option); loaded when a past client is picked.
  const [plans, setPlans] = useState<ClientSubscription[]>([]);

  /** A past client: their details now, and what they last shared (else what the team saved about them) once it comes. */
  const pick = (client: ClientSummary) => {
    setPicked(client.email);
    setQuery("");
    setPlans([]);
    loadClientSubscriptions(client.email).then(
      (rows) => setPlans(rows.filter((row) => row.status === "active")),
      () => setPlans([]),
    );
    set({
      name: client.name,
      email: client.email,
      phone: client.phone ? phoneDraft(client.phone) : emptyPhone(),
      locale: LOCALES.find((locale) => locale === client.locale) ?? "en",
      birth: emptyBirth(),
      partner: emptyBirth(),
      address: "",
      showDetails: false,
    });
    Promise.all([loadLatestBooking(client.email), loadClientRecord(client.email).catch(() => null)]).then(
      ([latest, record]) => {
        const birth = latest?.birth ?? record?.birth ?? null;
        if (!latest && !birth) return;
        setDraft((current) =>
          current.email !== client.email
            ? current
            : {
                ...current,
                birth: birth ? { ...birth } : emptyBirth(),
                partner: latest?.partner ? { ...latest.partner } : emptyBirth(),
                address: latest?.address ?? "",
                showDetails: Boolean(birth || latest?.address),
              },
        );
      },
      () => undefined,
    );
  };

  // `?startsAt=` (a time tapped on the Calendar) starts at that time: one of the open times once a
  // consultation is chosen and the time is open for it, else as "Another time".
  const [wanted, setWanted] = useState<string | null>(null);
  // `?email=` (from a client's page) starts with that client.
  const startWith = useEffectEvent(() => {
    const params = new URLSearchParams(window.location.search);
    const at = params.get("startsAt");
    if (at && !Number.isNaN(Date.parse(at))) {
      const instant = new Date(Date.parse(at)).toISOString();
      setWanted(instant);
      set({ other: true, date: istDate(Date.parse(instant)), time: istTime(instant) });
    }
    const serviceParam = params.get("service");
    const wantedService = serviceParam ? services.find((item) => item.slug === serviceParam) : undefined;
    if (wantedService) set({ service: wantedService.slug, amount: String(wantedService.priceInr) });
    const email = params.get("email")?.toLowerCase();
    if (!email) return;
    loadClientsPage({ query: email }, 0, 5).then(
      ({ rows }) => {
        const found = rows.find((client) => client.email === email);
        if (found) pick(found);
      },
      () => undefined,
    );
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => startWith());
    return () => cancelAnimationFrame(frame);
  }, []);

  // Past clients matching the search, from the database (name, email, phone, a booking's reference).
  const search = useDebounced(query.trim());
  const [found, setFound] = useState<{ search: string; clients: ClientSummary[] } | null>(null);
  useEffect(() => {
    if (search.length < 2) return;
    let active = true;
    loadClientsPage({ query: search }, 0, 6).then(
      ({ rows }) => active && setFound({ search, clients: rows }),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [search]);
  const results = found && found.search === search && query.trim().length >= 2 ? found.clients : null;

  // The website ref from the end of the client's WhatsApp message ("Website code: VL-7K2QM8"): links this booking
  // to their visits. Pasting their message anywhere on the page fills it in; it's looked up as typing pauses.
  const [websiteRef, setWebsiteRef] = useState("");
  const refTyped = useDebounced(websiteRef.trim());
  const [refLook, setRefLook] = useState<{ ref: string; visit: WebsiteRefVisit | null; failed?: boolean } | null>(null);
  useEffect(() => {
    const ref = refOf(refTyped);
    if (!ref) return;
    let active = true;
    lookUpWebsiteRef(ref).then(
      (visit) => active && setRefLook({ ref, visit }),
      () => active && setRefLook({ ref, visit: null, failed: true }),
    );
    return () => {
      active = false;
    };
  }, [refTyped]);
  const fillRef = (text: string) => {
    const ref = websiteRef.trim() ? null : findRef(text);
    if (ref) setWebsiteRef(ref);
  };
  const refLine = (() => {
    const typed = websiteRef.trim();
    const ref = refOf(typed);
    if (!typed) return { text: t.client.refHint, bad: false };
    if (!ref) return { text: refTyped === typed ? t.client.refBad : t.client.refHint, bad: refTyped === typed };
    if (refLook?.ref !== ref) return { text: t.client.refChecking, bad: false };
    if (refLook.failed) return { text: t.client.refHint, bad: false };
    const visit = refLook.visit;
    if (!visit) return { text: t.client.refNotFound, bad: true };
    const source = visit.source === "direct" ? content.insights.direct : visit.source ? visit.source.charAt(0).toUpperCase() + visit.source.slice(1) : content.insights.unknown;
    const visits = visit.visits === 1 ? t.client.refVisit : fillTemplate(t.client.refVisits, { count: visit.visits });
    return { text: fillTemplate(t.client.refFound, { visits, source, when: formatDateTime(visit.at, "en", IST) }), bad: false };
  })();

  // Open times for the chosen consultation (as the owner: from now on, further ahead).
  useEffect(() => {
    if (!draft.service) return;
    let active = true;
    api.ownerServiceTimes(draft.service, token).then(
      ({ days }) => {
        if (!active) return;
        setTimes({ status: "ready", days });
        const open = wanted ? days.find((item) => item.slots.includes(wanted)) : undefined;
        if (open && wanted) {
          setDay(open.date);
          setDraft((current) => ({ ...current, other: false, slot: wanted }));
        } else {
          setDay(days.find((item) => item.slots.length > 0)?.date ?? null);
        }
      },
      () => active && setTimes({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [draft.service, token, timesAttempt, wanted]);

  const chooseService = (slug: string) => {
    const next = services.find((item) => item.slug === slug);
    setTimes(slug ? { status: "loading" } : { status: "idle" });
    set({ service: slug, slot: null, amount: next ? String(next.priceInr) : "" });
  };


  // What would be sent, and what's still missing.
  const startsAt = draft.other ? (draft.date && draft.time ? new Date(`${draft.date}T${draft.time}:00+05:30`).toISOString() : null) : draft.slot;
  const start = startsAt ? Date.parse(startsAt) : 0;
  const phoneEmpty = draft.phone.number.trim() === "";
  const phone = phoneEmpty ? "" : completePhone(draft.phone);
  const amountPaise = Math.round(Number(draft.amount) * 100);
  // A plan credit for the chosen consultation at the chosen time (the backend picks the plan ending soonest).
  const creditSources = plans.map((plan) => ({ id: plan.id, status: plan.status, startsAt: plan.startsAt, endsAt: plan.endsAt, lines: plan.lines }));
  const creditPick = service && startsAt ? pickCredit(creditSources, service.slug, startsAt) : { reason: "no_plan" as const };
  const creditPlan = "choice" in creditPick ? plans.find((plan) => plan.id === creditPick.choice.subscriptionId) ?? null : null;
  const creditLeft = creditPlan ? creditPlan.lines.filter((line) => service && line.services.includes(service.slug)).reduce((sum, line) => sum + line.left, 0) : 0;
  // Offer Plan credit when the client has any active plan covering the chosen consultation (with a credit left, ignoring the time).
  const hasCredit = Boolean(service) && plans.some((plan) => plan.lines.some((line) => service && line.services.includes(service.slug) && line.left > 0));
  const deadline = start && now ? Math.min(now + Number(draft.hours) * 60 * MINUTE, start - 60 * MINUTE) : 0;
  const deadlineOk = deadline >= now + 10 * MINUTE;
  const capped = start > 0 && deadline === start - 60 * MINUTE;
  const missing: string[] = [];
  if (!draft.name.trim()) missing.push(t.missing.name);
  if (!looksLikeEmail(draft.email)) missing.push(t.missing.email);
  if (phone === null) missing.push(t.missing.phone);
  if (!service) missing.push(t.missing.service);
  if (!startsAt || Number.isNaN(start)) missing.push(t.missing.time);
  if (draft.kind !== "free" && draft.kind !== "subscription" && !(amountPaise >= 100)) missing.push(t.missing.amount);
  if (draft.kind === "subscription" && !creditPlan) missing.push(t.payment.subscriptionText);
  if (draft.kind === "link" && start && !deadlineOk) missing.push(t.missing.payBy);

  const detailsOf = (): BookingDetailsInput => {
    if (!draft.showDetails || !service) return {};
    if (service.comboForm) return { answers: checkAnswers(service.comboForm, answersFrom(answers), { requireAll: false }).answers };
    const birth = completeBirth(draft.birth);
    const partner = completeBirth(draft.partner);
    const question = draft.question.trim();
    const extra = service.questions ? checkAnswers(service.questions, answersFrom(answers), { requireAll: false }).answers : {};
    return {
      ...((service.asks === "birth" || service.asks === "couple") && birth ? { birth: birthJson(birth) } : {}),
      ...(service.asks === "couple" && partner ? { partner: birthJson(partner) } : {}),
      ...(service.asks === "property" && draft.address.trim() ? { address: draft.address.trim() } : {}),
      ...(question ? { question } : {}),
      ...(Object.keys(extra).length > 0 ? { answers: extra } : {}),
    };
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (missing.length > 0 || !service || !startsAt) return;
    const payment: OwnerBookingPayment =
      draft.kind === "free"
        ? { kind: "free" }
        : draft.kind === "subscription"
          ? { kind: "subscription" }
          : draft.kind === "outside"
            ? { kind: "outside", amountPaise, method: draft.direct.method, ...(draft.direct.reference.trim() ? { reference: draft.direct.reference.trim() } : {}) }
            : { kind: "link", amountPaise, payBy: new Date(deadline).toISOString() };
    setBusy(true);
    setProblem(null);
    try {
      const result = await api.createOwnerBooking(
        {
          service: service.slug,
          startsAt,
          locale: draft.locale,
          contact: { name: draft.name.trim(), email: draft.email.trim(), phone: phone ?? "" },
          details: detailsOf(),
          payment,
          note: draft.note.trim() || undefined,
          notify: draft.notify,
          websiteRef: (refOf(websiteRef) ?? websiteRef.trim()) || undefined,
        },
        token,
      );
      const done = draft.kind === "link" ? t.done.link : result.calendar === "added" ? t.done.confirmed : t.done.confirmedNoMeet;
      toast({ text: result.websiteRef === "not_found" ? `${done} ${t.done.refNotFound}` : done });
      router.push(`/dashboard/booking/?id=${result.booking.id}`);
    } catch (error) {
      const code = error instanceof ApiError ? error.code : "";
      setProblem(code in t.errors ? t.errors[code as keyof typeof t.errors] : t.errors.generic);
      setBusy(false);
    }
  };

  const textArea = cn(fieldClass, "min-h-20 resize-y leading-relaxed");
  const errorLine = (show: boolean, text: string) => (show ? <p className="mt-1.5 text-xs text-red-700 dark:text-red-300">{text}</p> : null);

  return (
    <form onSubmit={submit} onPaste={(event) => fillRef(event.clipboardData.getData("text"))} noValidate className="space-y-6">
      <PageHeader back={{ href: "/dashboard/bookings/", label: t.back }} title={t.title} text={t.text} />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-5">
          <Panel title={t.client.title}>
        <div className="mt-4 space-y-4">
          {picked ? (
            <p className="flex flex-wrap items-center gap-2 rounded-2xl bg-accent/10 px-4 py-3 text-sm text-fg">
              <Check className="size-4 text-accent-ink" aria-hidden />
              <span className="min-w-0 flex-1">{fillTemplate(t.client.picked, { name: draft.name })}</span>
              <button
                type="button"
                onClick={() => {
                  setPicked(null);
                  setPlans([]);
                  if (draft.kind === "subscription") set({ kind: "outside" });
                  set({ name: "", email: "", phone: emptyPhone(), birth: emptyBirth(), partner: emptyBirth(), address: "", showDetails: false });
                }}
                className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline"
              >
                <X className="size-3.5" aria-hidden />
                {t.client.clear}
              </button>
            </p>
          ) : (
            <div>
              <label htmlFor={ids.search} className={labelClass}>
                {t.client.search}
              </label>
              <div className="relative mt-1.5">
                <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                <input id={ids.search} type="search" value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" className={cn(fieldClass, "pl-10")} />
              </div>
              <p className={hintClass}>{t.client.searchHint}</p>
              {results ? (
                results.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{t.client.noMatch}</p>
                ) : (
                  <ul className="mt-2 divide-y divide-border overflow-hidden rounded-2xl border border-border">
                    {results.map((client) => (
                      <li key={client.email}>
                        <button type="button" onClick={() => pick(client)} className="w-full px-4 py-2.5 text-left transition-colors hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none">
                          <span className="block font-medium text-fg">{client.name}</span>
                          <span className="block truncate text-xs text-muted">{[client.email, client.phone].filter(Boolean).join(" · ")}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              ) : null}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={ids.name} className={labelClass}>
                {t.client.name}
              </label>
              <input id={ids.name} value={draft.name} onChange={(event) => set({ name: event.target.value })} maxLength={80} autoComplete="off" aria-invalid={(tried && !draft.name.trim()) || undefined} className={fieldClass} />
              {errorLine(tried && !draft.name.trim(), t.missing.name)}
            </div>
            <div>
              <label htmlFor={ids.email} className={labelClass}>
                {t.client.email}
              </label>
              <input id={ids.email} type="email" inputMode="email" value={draft.email} onChange={(event) => set({ email: event.target.value })} maxLength={254} autoComplete="off" aria-invalid={(tried && !looksLikeEmail(draft.email)) || undefined} className={fieldClass} />
              {tried && !looksLikeEmail(draft.email) ? errorLine(true, t.missing.email) : <p className={hintClass}>{t.client.emailHint}</p>}
            </div>
          </div>
          <div>
            <label htmlFor={ids.phone} className={labelClass}>
              {t.client.phone}
            </label>
            <PhoneField id={ids.phone} value={draft.phone} onChange={(value) => set({ phone: value })} labels={content.phone} locale="en" showErrors={tried && !phoneEmpty} />
          </div>
          <ChoiceChips
            label={t.client.language}
            value={draft.locale}
            choices={LOCALES.map((locale) => ({ value: locale, label: content.booking.languages[locale] }))}
            onChange={(locale) => set({ locale })}
          />
          <div>
            <label htmlFor={ids.ref} className={labelClass}>
              {t.client.ref}
            </label>
            <input id={ids.ref} value={websiteRef} onChange={(event) => setWebsiteRef(event.target.value)} maxLength={40} autoComplete="off" spellCheck={false} placeholder="VL-7K2QM8" className={cn(fieldClass, "max-w-xs uppercase placeholder:normal-case")} />
            <p aria-live="polite" className={cn(hintClass, refLine.bad && "text-amber-800 dark:text-amber-300")}>
              {refLine.text}
            </p>
          </div>
        </div>
      </Panel>

      <Panel title={t.service.title}>
        <div className="mt-4">
          <label htmlFor={ids.service} className={labelClass}>
            {t.service.label}
          </label>
          <select id={ids.service} value={draft.service} onChange={(event) => chooseService(event.target.value)} aria-invalid={(tried && !service) || undefined} className={cn(fieldClass, "cursor-pointer pr-9 dark:[color-scheme:dark]")}>
            <option value="">{t.service.choose}</option>
            {services.map((item) => (
              <option key={item.slug} value={item.slug}>
                {`${item.name} · ${fillTemplate(t.service.facts, { price: formatInr(item.priceInr, "en"), minutes: item.durationMinutes })}${item.hidden ? ` ${t.service.hidden}` : ""}`}
              </option>
            ))}
          </select>
          {errorLine(tried && !service, t.missing.service)}
        </div>
      </Panel>

      <Panel title={t.time.title} text={draft.other ? t.time.otherText : t.time.text}>
        <div className="mt-4 space-y-4">
          <Segmented
            label={t.time.title}
            value={draft.other ? "other" : "open"}
            options={[
              { value: "open", label: t.time.open },
              { value: "other", label: t.time.other },
            ]}
            onChange={(value) => set({ other: value === "other" })}
          />
          {draft.other ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={ids.date} className={labelClass}>
                  {t.time.date}
                </label>
                <input id={ids.date} type="date" min={now ? istDate(now) : undefined} value={draft.date} onChange={(event) => set({ date: event.target.value })} className={cn(fieldClass, "dark:[color-scheme:dark]")} />
              </div>
              <div>
                <label htmlFor={ids.time} className={labelClass}>
                  {t.time.start}
                </label>
                <input id={ids.time} type="time" step={300} value={draft.time} onChange={(event) => set({ time: event.target.value })} className={cn(fieldClass, "dark:[color-scheme:dark]")} />
              </div>
            </div>
          ) : !service ? (
            <p className="text-sm text-muted">{t.time.pickService}</p>
          ) : times.status === "loading" || times.status === "idle" ? (
            <p role="status" className="flex items-center gap-2 py-4 text-sm text-muted">
              <Loader2 className="size-4 animate-spin text-accent-ink" aria-hidden />
              {content.time.loading}
            </p>
          ) : times.status === "error" ? (
            <div>
              <p role="alert" className="text-sm text-fg">
                {content.time.error}
              </p>
              <Button
                variant="secondary"
                className="mt-3"
                onClick={() => {
                  setTimes({ status: "loading" });
                  setTimesAttempt((count) => count + 1);
                }}
              >
                {content.time.retry}
              </Button>
            </div>
          ) : times.days.every((item) => item.slots.length === 0) ? (
            <p className="text-sm text-muted">{content.time.noneAtAll}</p>
          ) : (
            <TimePicker
              days={times.days}
              date={day}
              onDate={(next) => {
                setDay(next);
                set({ slot: null });
              }}
              slot={draft.slot}
              onSlot={(slot) => set({ slot })}
              labels={content.time}
              locale="en"
              visitorZone={null}
            />
          )}
          {startsAt && !Number.isNaN(start) ? (
            <p className="text-sm font-semibold text-fg">{fillTemplate(t.time.chosen, { time: formatWeekdayDateTime(startsAt, "en", IST) })}</p>
          ) : (
            errorLine(tried, t.missing.time)
          )}
        </div>
      </Panel>

      {service ? (
        <Panel
          title={t.details.title}
          text={t.details.text}
          actions={
            <Button variant="ghost" onClick={() => set({ showDetails: !draft.showDetails })}>
              {draft.showDetails ? t.details.hide : t.details.show}
            </Button>
          }
        >
          {draft.showDetails && service.comboForm ? (
            <div className="mt-4">
              <ComboFields form={service.comboForm} value={answers} onChange={setAnswers} labels={comboLabels} locale="en" allOptional />
            </div>
          ) : draft.showDetails ? (
            <div className="mt-4 space-y-5">
              {service.asks === "birth" ? <BirthFields value={draft.birth} onChange={(birth) => set({ birth })} labels={formLabels} locale="en" /> : null}
              {service.asks === "couple"
                ? (
                    [
                      [formLabels.boy, draft.birth, (birth: BirthDraft) => set({ birth })],
                      [formLabels.girl, draft.partner, (partner: BirthDraft) => set({ partner })],
                    ] as const
                  ).map(([label, value, onChange]) => (
                    <fieldset key={label} className="min-w-0 rounded-2xl border border-border p-4">
                      <legend className="px-1 font-display font-semibold text-fg">{label}</legend>
                      <BirthFields value={value} onChange={onChange} labels={formLabels} locale="en" compact />
                    </fieldset>
                  ))
                : null}
              {service.asks === "property" ? (
                <div>
                  <label htmlFor={ids.address} className={labelClass}>
                    {t.details.address}
                  </label>
                  <textarea id={ids.address} value={draft.address} onChange={(event) => set({ address: event.target.value })} maxLength={500} rows={2} className={textArea} />
                </div>
              ) : null}
              {service.questions ? (
                <fieldset className="min-w-0 rounded-2xl border border-border p-4">
                  <legend className="px-1 font-display font-semibold text-fg">{t.details.extra}</legend>
                  <ComboFields form={service.questions} value={answers} onChange={setAnswers} labels={comboLabels} locale="en" allOptional />
                </fieldset>
              ) : null}
              <div>
                <label htmlFor={ids.question} className={labelClass}>
                  {service.asks === "question" ? t.details.question : t.details.note}
                </label>
                <textarea id={ids.question} value={draft.question} onChange={(event) => set({ question: event.target.value })} maxLength={1000} rows={3} className={textArea} />
              </div>
            </div>
          ) : null}
        </Panel>
      ) : null}

      <Panel title={t.payment.title}>
        <div className="mt-4 space-y-4">
          <Segmented
            label={t.payment.label}
            value={draft.kind}
            options={[
              ...(isFeatureOn("booking") ? (["outside", "free", "link"] as const) : (["outside", "free"] as const)),
              ...(hasCredit ? (["subscription"] as const) : []),
            ].map((kind) => ({ value: kind, label: t.payment.kinds[kind] }))}
            onChange={(kind) => set({ kind })}
          />
          <p className="text-sm text-muted">
            {draft.kind === "outside" ? t.payment.outsideText : draft.kind === "free" ? t.payment.freeText : draft.kind === "subscription" ? t.payment.subscriptionText : t.payment.linkText}
          </p>
          {draft.kind === "subscription" && creditPlan ? (
            <p className="flex items-center gap-2 rounded-2xl bg-accent/10 px-4 py-2.5 text-sm font-medium text-fg">
              <Crown className="size-4 shrink-0 text-accent-ink" aria-hidden />
              {fillTemplate(t.payment.plan, { plan: creditPlan.plan.name.en, left: creditLeft })}
            </p>
          ) : null}
          {draft.kind !== "free" && draft.kind !== "subscription" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={ids.amount} className={labelClass}>
                  {t.payment.amount}
                </label>
                <input
                  id={ids.amount}
                  type="number"
                  inputMode="decimal"
                  min={1}
                  step="any"
                  value={draft.amount}
                  onChange={(event) => set({ amount: event.target.value })}
                  aria-invalid={(tried && !(amountPaise >= 100)) || undefined}
                  className={cn(fieldClass, "tabular-nums")}
                />
                {tried && !(amountPaise >= 100) ? errorLine(true, t.missing.amount) : <p className={hintClass}>{t.payment.amountHint}</p>}
              </div>
              {draft.kind === "link" ? (
                <div>
                  <label htmlFor={ids.hours} className={labelClass}>
                    {t.payment.payBy}
                  </label>
                  <select id={ids.hours} value={draft.hours} onChange={(event) => set({ hours: event.target.value as Hours })} className={cn(fieldClass, "cursor-pointer pr-9 dark:[color-scheme:dark]")}>
                    {HOURS.map((hours) => (
                      <option key={hours} value={hours}>
                        {t.payment.hours[hours]}
                      </option>
                    ))}
                  </select>
                  {start && deadlineOk ? (
                    <p className={hintClass}>{fillTemplate(capped ? t.payment.capped : t.payment.until, { time: formatWeekdayDateTime(new Date(deadline).toISOString(), "en", IST) })}</p>
                  ) : (
                    errorLine(Boolean(start), t.missing.payBy)
                  )}
                </div>
              ) : null}
            </div>
          ) : null}
          {draft.kind === "outside" ? <DirectPaymentFields value={draft.direct} onChange={(direct) => set({ direct })} labels={content.directPayment} /> : null}
          <div>
            <label htmlFor={ids.note} className={labelClass}>
              {t.payment.note}
            </label>
            <textarea id={ids.note} value={draft.note} onChange={(event) => set({ note: event.target.value })} placeholder={t.payment.notePlaceholder} maxLength={400} rows={2} className={textArea} />
          </div>
          <label htmlFor={ids.notify} className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border p-4">
            <input id={ids.notify} type="checkbox" checked={draft.notify} onChange={(event) => set({ notify: event.target.checked })} className="mt-0.5 size-4 shrink-0 accent-primary" />
            <span>
              <span className="block text-sm font-semibold text-fg">{t.notify}</span>
              <span className="block text-xs text-muted">{t.notifyHint}</span>
            </span>
          </label>
        </div>
      </Panel>

      {tried && missing.length > 0 ? <Notice text={missing.join(" ")} error /> : null}
      {problem ? <Notice text={problem} error /> : null}
      <div className="flex flex-wrap items-center gap-3 pb-4 xl:hidden">
        <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
          {busy ? t.working : t.submit[draft.kind]}
        </Button>
        {service && startsAt && !Number.isNaN(start) ? (
          <p className="text-sm text-muted">
            {service.name} · {formatWeekdayDateTime(startsAt, "en", IST)} ·{" "}
            {draft.kind === "free" || draft.kind === "subscription" ? (draft.kind === "subscription" ? t.payment.kinds.subscription : content.booking.payment.free) : formatInr(amountPaise / 100 || 0, "en")}
          </p>
        ) : null}
      </div>
        </div>

        <aside className="hidden space-y-4 rounded-3xl border border-border/85 bg-surface p-5 shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] xl:sticky xl:top-8 xl:block">
          <p className="font-display text-lg font-semibold text-fg">{t.submit[draft.kind]}</p>
          <dl className="divide-y divide-border text-sm">
            <div className="flex items-start justify-between gap-3 py-2.5 first:pt-0">
              <dt className="text-muted">{t.client.title}</dt>
              <dd className="min-w-0 text-right font-medium text-fg [overflow-wrap:anywhere]">{draft.name.trim() || "—"}</dd>
            </div>
            <div className="flex items-start justify-between gap-3 py-2.5">
              <dt className="text-muted">{t.service.title}</dt>
              <dd className="min-w-0 text-right font-medium text-fg">{service?.name || "—"}</dd>
            </div>
            <div className="flex items-start justify-between gap-3 py-2.5">
              <dt className="text-muted">{t.time.title}</dt>
              <dd className="min-w-0 text-right font-medium text-fg">{startsAt && !Number.isNaN(start) ? formatWeekdayDateTime(startsAt, "en", IST) : "—"}</dd>
            </div>
            <div className="flex items-start justify-between gap-3 py-2.5 last:pb-0">
              <dt className="text-muted">{t.payment.title}</dt>
              <dd className="min-w-0 text-right font-semibold tabular-nums text-fg">
                {draft.kind === "free" || draft.kind === "subscription"
                  ? draft.kind === "subscription"
                    ? t.payment.kinds.subscription
                    : content.booking.payment.free
                  : `${t.payment.kinds[draft.kind]} · ${formatInr(amountPaise / 100 || 0, "en")}`}
              </dd>
            </div>
          </dl>
          <Button type="submit" size="lg" disabled={busy} className="w-full">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
            {busy ? t.working : t.submit[draft.kind]}
          </Button>
        </aside>
      </div>
    </form>
  );
}
