"use client";

import { Check, Loader2, Search, Ticket, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useState, type FormEvent } from "react";
import { Button } from "@/components/common/Button";
import { isFeatureOn } from "@/config/features.config";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { useDebounced } from "@/hooks/use-debounced";
import { looksLikeEmail } from "@/lib/account/auth";
import { ApiError, api } from "@/lib/api/client";
import { loadClientsPage } from "@/lib/dashboard/clients-data";
import { fillTemplate, formatLongDate, formatPaise, formatWeekdayDateTime } from "@/lib/format";
import { istDate, istMidnight, planEndsAt, planWorthPaise, totalCredits } from "@/lib/subscriptions/plans";
import { cn } from "@/lib/utils/cn";
import type { ClientSummary, Locale, PlanLine } from "@/types";
import { useDashboard } from "../DashboardShell";
import { DirectPaymentFields, type DirectPaymentDraft } from "../DirectPaymentFields";
import { ChoiceChips, PageHeader, Panel, Segmented } from "../ui/controls";
import { useToast } from "../ui/Toaster";
import type { PlanService } from "./PlanEditor";
import { PlanLinesEditor } from "./PlanLinesEditor";

const LOCALES: readonly Locale[] = ["en", "hi", "mr"];
const PRESETS = [1, 3, 6, 12] as const;
/** How long a payment link stays open, in hours (2 days unless changed). */
const PAY_WITHIN = [1, 24, 48, 72, 168] as const;
const HOUR_MS = 3_600_000;
/** A link's time to pay by, that many hours from now. */
const payByIn = (hours: number) => new Date(Date.now() + hours * HOUR_MS).toISOString();
const istToday = () => istDate(Date.now());
/** The last day of a preset length from the first day (12 May + 3 months → 11 August). */
const lastDayAfter = (start: string, months: number) => istDate(planEndsAt(start, { count: months, unit: "months" }) - 1);

/**
 * Giving a client credits without a plan (`/dashboard/subscription/credits/`,
 * owners and the team): find a client or type a new email; the consultations
 * and how many (one consultation, or a pool); an optional label; the first and
 * last day they can be used (quick picks of 1, 3, 6 or 12 months, or any
 * date); paid directly or complimentary (the team: complimentary only), or
 * (owners, online booking) a payment link open 1 hour to 7 days: theirs once
 * paid, and Siddhesh goes to the client's page to copy or WhatsApp the link;
 * a note; and whether to email them. Otherwise they're theirs at once.
 * `?email=` starts with that client.
 */
export function GiveCredits({ services }: { services: PlanService[] }) {
  const { token, content, isOwner } = useDashboard();
  const a = content.assign;
  const g = content.credits;
  const router = useRouter();
  const toast = useToast();
  const ids = { search: useId(), email: useId(), name: useId(), label: useId(), start: useId(), end: useId(), amount: useId(), note: useId() };

  const [picked, setPicked] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [locale, setLocale] = useState<Locale>("en");
  const [lines, setLines] = useState<PlanLine[]>([{ id: "l1", services: [], credits: 1 }]);
  const [label, setLabel] = useState("");
  const [startDate, setStartDate] = useState(istToday);
  const [lastDate, setLastDate] = useState(() => lastDayAfter(istToday(), 3));
  const [kind, setKind] = useState<"outside" | "free" | "link">("free");
  const [within, setWithin] = useState<(typeof PAY_WITHIN)[number]>(48);
  const [amount, setAmount] = useState("");
  const [direct, setDirect] = useState<DirectPaymentDraft>({ method: "upi", reference: "" });
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [query, setQuery] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const pick = (client: ClientSummary) => {
    setPicked(client.email);
    setEmail(client.email);
    setName(client.name);
    setLocale(LOCALES.find((item) => item === client.locale) ?? "en");
    setQuery("");
  };

  // `?email=` (from a client's page) starts with that client.
  const startWith = useEffectEvent(() => {
    const wanted = new URLSearchParams(window.location.search).get("email")?.trim().toLowerCase();
    if (!wanted) return;
    loadClientsPage({ query: wanted }, 0, 5).then(
      ({ rows }) => {
        const found = rows.find((client) => client.email === wanted);
        if (found) pick(found);
        else setEmail(wanted);
      },
      () => setEmail(wanted),
    );
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => startWith());
    return () => cancelAnimationFrame(frame);
  }, []);

  // Clients matching the search.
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

  const payKind = isOwner ? kind : "free";
  const prices = new Map(services.map((service) => [service.slug, service.priceInr * 100]));
  const chosen = lines.filter((line) => line.services.length > 0);
  const count = totalCredits(chosen);
  const worth = planWorthPaise(chosen, prices);
  const amountPaise = Math.round(Number(amount) * 100);
  const datesOk = Boolean(startDate) && Boolean(lastDate) && lastDate >= startDate && lastDate >= istToday();
  const linesOk = lines.length > 0 && lines.every((line) => line.services.length > 0);
  const missing: string[] = [];
  if (!looksLikeEmail(email)) missing.push(a.missingItems.email);
  if (!linesOk) missing.push(g.missingLines);
  if (!datesOk) missing.push(a.missingItems.dates);
  if (payKind === "outside" && !(amountPaise >= 0)) missing.push(a.missingItems.amount);
  if (payKind === "link" && !(amountPaise >= 100)) missing.push(a.missingItems.amount);
  // A link must close before the last day ends (the credits couldn't be used after paying otherwise).
  const [opened] = useState(() => Date.now());
  const payBy = opened + within * HOUR_MS;
  const linkTooLate = payKind === "link" && datesOk && payBy > istMidnight(lastDate) + 24 * HOUR_MS;
  const linkOn = isOwner && isFeatureOn("booking");

  const changeStart = (value: string) => {
    // Keep the same length when the first day moves.
    const length = Date.parse(lastDate) - Date.parse(startDate);
    setStartDate(value);
    if (value && Number.isFinite(length) && length >= 0) setLastDate(new Date(Date.parse(value) + length).toISOString().slice(0, 10));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (missing.length > 0 || linkTooLate) return;
    setBusy(true);
    setProblem(null);
    try {
      const { subscriptionId } = await api.giveCredits(
        {
          email: email.trim().toLowerCase(),
          name: name.trim() || undefined,
          locale,
          label: label.trim() || undefined,
          lines,
          startDate,
          lastDate,
          payment:
            payKind === "free"
              ? { kind: "free" }
              : payKind === "link"
                ? { kind: "link", amountPaise, payBy: payByIn(within) }
                : { kind: "outside", amountPaise, method: direct.method, ...(direct.reference.trim() ? { reference: direct.reference.trim() } : {}) },
          note: note.trim() || undefined,
          notify,
        },
        token,
      );
      if (subscriptionId) {
        toast({ text: g.done });
        router.replace(`/dashboard/subscription/?id=${subscriptionId}`);
      } else {
        // A payment link: the client's page shows it, to copy or send on WhatsApp.
        toast({ text: g.link.done });
        router.replace(`/dashboard/client/?email=${encodeURIComponent(email.trim().toLowerCase())}`);
      }
    } catch (error) {
      setProblem(error instanceof ApiError && error.message ? error.message : a.error);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <PageHeader
        back={{ href: "/dashboard/plans/", label: a.back }}
        title={
          <span className="flex items-center gap-2">
            <Ticket className="size-7 text-accent-ink" aria-hidden />
            {g.title}
          </span>
        }
        text={g.text}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <Panel title={a.client.title}>
            {picked ? (
              <p className="flex flex-wrap items-center gap-2 rounded-2xl bg-accent/10 px-4 py-3">
                <Check className="size-4 shrink-0 text-accent-ink" aria-hidden />
                <span className="min-w-0 flex-1 font-medium text-fg">
                  {name || email} <span className="text-muted">· {email}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPicked(null);
                    setEmail("");
                    setName("");
                  }}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline"
                >
                  <X className="size-3.5" aria-hidden />
                  {a.client.change}
                </button>
              </p>
            ) : (
              <div className="space-y-4">
                <div>
                  <label htmlFor={ids.search} className={labelClass}>
                    {a.client.find}
                  </label>
                  <div className="relative mt-1.5">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                    <input id={ids.search} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={a.client.findHint} className={cn(fieldClass, "pl-10")} />
                  </div>
                  {results && results.length > 0 ? (
                    <ul className="mt-2 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
                      {results.map((client) => (
                        <li key={client.email}>
                          <button type="button" onClick={() => pick(client)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium text-fg">{client.name || client.email}</span>
                              <span className="block truncate text-xs text-muted">{client.email}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor={ids.email} className={labelClass}>
                      {a.client.email}
                    </label>
                    <input id={ids.email} type="email" value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={(tried && !looksLikeEmail(email)) || undefined} className={cn(fieldClass, "[overflow-wrap:anywhere]")} />
                    <p className={hintClass}>{a.client.emailHint}</p>
                  </div>
                  <div>
                    <label htmlFor={ids.name} className={labelClass}>
                      {a.client.name}
                    </label>
                    <input id={ids.name} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} className={fieldClass} />
                  </div>
                </div>
              </div>
            )}
            <div className="mt-4">
              <p className={labelClass}>{a.client.language}</p>
              <ChoiceChips label={a.client.language} value={locale} choices={LOCALES.map((item) => ({ value: item, label: content.booking.languages[item] }))} onChange={setLocale} />
            </div>
          </Panel>

          <Panel title={g.lines.title} text={g.lines.text}>
            <PlanLinesEditor lines={lines} onChange={setLines} services={services} prices={prices} labels={content.plan.lines} />
            {tried && !linesOk ? <p className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">{content.plan.lines.pickOne}</p> : null}
            <div className="mt-5">
              <label htmlFor={ids.label} className={labelClass}>
                {g.label.label}
              </label>
              <input id={ids.label} value={label} onChange={(event) => setLabel(event.target.value)} maxLength={80} placeholder={g.label.placeholder} className={fieldClass} />
              <p className={hintClass}>{g.label.hint}</p>
            </div>
          </Panel>

          <Panel title={g.dates.title}>
            <div className="space-y-4">
              <div>
                <p className={labelClass}>{g.dates.quick}</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {PRESETS.map((months) => {
                    const target = startDate ? lastDayAfter(startDate, months) : "";
                    const on = Boolean(target) && target === lastDate;
                    return (
                      <button
                        key={months}
                        type="button"
                        aria-pressed={on}
                        disabled={!startDate}
                        onClick={() => setLastDate(target)}
                        className={cn(
                          "inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40",
                          on ? "border-primary bg-primary text-on-primary" : "border-border bg-surface text-fg hover:border-accent-ink/50",
                        )}
                      >
                        {months === 1 ? g.dates.monthOne : fillTemplate(g.dates.months, { count: months })}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor={ids.start} className={labelClass}>
                    {a.dates.start}
                  </label>
                  <input id={ids.start} type="date" value={startDate} onChange={(event) => changeStart(event.target.value)} className={cn(fieldClass, "dark:[color-scheme:dark]")} />
                </div>
                <div>
                  <label htmlFor={ids.end} className={labelClass}>
                    {a.dates.end}
                  </label>
                  <input
                    id={ids.end}
                    type="date"
                    value={lastDate}
                    min={startDate}
                    required
                    onChange={(event) => setLastDate(event.target.value)}
                    aria-invalid={(tried && !datesOk) || undefined}
                    className={cn(fieldClass, "dark:[color-scheme:dark]")}
                  />
                  <p className={hintClass}>{g.dates.endHint}</p>
                </div>
              </div>
            </div>
          </Panel>

          <Panel title={a.payment.title}>
            {isOwner ? (
              <div className="space-y-4">
                <Segmented
                  label={a.payment.title}
                  value={kind}
                  onChange={setKind}
                  options={[
                    { value: "free" as const, label: a.payment.free },
                    { value: "outside" as const, label: a.payment.outside },
                    ...(linkOn ? [{ value: "link" as const, label: g.link.option }] : []),
                  ]}
                />
                <p className="text-sm text-muted">{kind === "free" ? a.payment.freeText : kind === "link" ? g.link.text : a.payment.outsideText}</p>
                {kind === "link" ? (
                  <>
                    <div className="sm:w-56">
                      <label htmlFor={ids.amount} className={labelClass}>
                        {g.link.amount}
                      </label>
                      <span className="mt-1.5 flex items-center overflow-hidden rounded-2xl border border-border bg-bg focus-within:border-accent-ink focus-within:ring-2 focus-within:ring-accent/40">
                        <span className="shrink-0 pl-4 text-lg text-muted">₹</span>
                        <input
                          id={ids.amount}
                          inputMode="decimal"
                          value={amount}
                          onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ""))}
                          aria-invalid={(tried && !(amountPaise >= 100)) || undefined}
                          className="h-12 min-w-0 flex-1 bg-transparent px-2 text-lg font-semibold tabular-nums text-fg focus:outline-none"
                        />
                      </span>
                    </div>
                    <div>
                      <p className={labelClass}>{g.link.within}</p>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {PAY_WITHIN.map((hours) => (
                          <button
                            key={hours}
                            type="button"
                            aria-pressed={within === hours}
                            onClick={() => setWithin(hours)}
                            className={cn(
                              "inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                              within === hours ? "border-primary bg-primary text-on-primary" : "border-border bg-surface text-fg hover:border-accent-ink/50",
                            )}
                          >
                            {hours === 1 ? g.link.hourOne : hours === 24 ? g.link.dayOne : fillTemplate(g.link.days, { count: hours / 24 })}
                          </button>
                        ))}
                      </div>
                      <p className={linkTooLate ? "mt-1.5 text-xs text-rose-700 dark:text-rose-300" : hintClass}>
                        {linkTooLate ? g.link.tooLate : fillTemplate(g.link.payBy, { time: formatWeekdayDateTime(new Date(payBy).toISOString(), "en", "Asia/Kolkata") })}
                      </p>
                    </div>
                  </>
                ) : null}
                {kind === "outside" ? (
                  <>
                    <div className="sm:w-56">
                      <label htmlFor={ids.amount} className={labelClass}>
                        {a.payment.amount}
                      </label>
                      <span className="mt-1.5 flex items-center overflow-hidden rounded-2xl border border-border bg-bg focus-within:border-accent-ink focus-within:ring-2 focus-within:ring-accent/40">
                        <span className="shrink-0 pl-4 text-lg text-muted">₹</span>
                        <input id={ids.amount} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ""))} className="h-12 min-w-0 flex-1 bg-transparent px-2 text-lg font-semibold tabular-nums text-fg focus:outline-none" />
                      </span>
                    </div>
                    <DirectPaymentFields value={direct} onChange={setDirect} labels={content.directPayment} />
                  </>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-muted">{g.teamPayment}</p>
            )}
          </Panel>

          <Panel title={a.note.label}>
            <textarea id={ids.note} value={note} onChange={(event) => setNote(event.target.value)} placeholder={a.note.hint} rows={2} maxLength={500} className={cn(fieldClass, "min-h-16 resize-y")} />
            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-border p-4">
              <input type="checkbox" checked={notify} onChange={(event) => setNotify(event.target.checked)} className="mt-0.5 size-4 shrink-0 accent-primary" />
              <span>
                <span className="block text-sm font-semibold text-fg">{payKind === "link" ? g.link.notify : g.notify}</span>
                <span className="block text-xs text-muted">{payKind === "link" ? g.link.notifyHint : g.notifyHint}</span>
              </span>
            </label>
          </Panel>

          {tried && missing.length > 0 ? <p role="alert" className="rounded-2xl bg-rose-600/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">{fillTemplate(a.missing, { items: missing.join(", ") })}</p> : null}
          {problem ? <p role="alert" className="rounded-2xl bg-rose-600/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">{problem}</p> : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto">
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Ticket className="size-4" aria-hidden />}
              {busy ? g.submitting : payKind === "link" ? g.link.submit : g.submit}
            </Button>
          </div>
        </div>

        <aside className="xl:sticky xl:top-8 xl:self-start">
          <Panel title={g.summary.title}>
            <p className="inline-flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-brand-gold to-accent px-3 py-1 text-sm font-semibold text-brand-indigo">
                <Ticket className="size-4" aria-hidden />
                {label.trim() || g.summary.unnamed}
              </span>
              <span className="rounded-full bg-brand-indigo px-2.5 py-0.5 text-xs font-semibold text-brand-gold">{g.mark}</span>
            </p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{g.lines.title}</dt>
                <dd className="font-semibold tabular-nums text-fg">{fillTemplate(g.summary.sessions, { count })}</dd>
              </div>
              {datesOk ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{g.dates.title}</dt>
                  <dd className="text-right text-fg">{fillTemplate(g.summary.dates, { start: formatLongDate(startDate, "en"), end: formatLongDate(lastDate, "en") })}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{a.payment.title}</dt>
                <dd className="font-semibold text-fg">
                  {payKind === "free"
                    ? a.payment.free
                    : payKind === "link"
                      ? fillTemplate(g.link.summary, { amount: formatPaise(amountPaise || 0, "en") })
                      : `${a.payment.outside} · ${formatPaise(amountPaise || 0, "en")}`}
                </dd>
              </div>
            </dl>
            {worth !== null ? <p className="mt-3 text-xs text-muted">{fillTemplate(g.summary.worth, { worth: formatPaise(worth, "en") })}</p> : null}
          </Panel>
        </aside>
      </div>
    </form>
  );
}
