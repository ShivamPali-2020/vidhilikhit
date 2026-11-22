"use client";

import { Check, Crown, Gift, Loader2, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useState, type FormEvent } from "react";
import { Button, buttonClasses } from "@/components/common/Button";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { PlanCard } from "@/components/common/plans/PlanCard";
import { useDebounced } from "@/hooks/use-debounced";
import { ApiError, api } from "@/lib/api/client";
import { loadClientsPage } from "@/lib/dashboard/clients-data";
import { loadClientSubscriptions, loadPlans } from "@/lib/dashboard/subscriptions-data";
import { istDate, lastDayOf, planEndsAt, planWorthPaise, totalCredits } from "@/lib/subscriptions/plans";
import { fillTemplate, formatLongDate, formatPaise } from "@/lib/format";
import { looksLikeEmail } from "@/lib/account/auth";
import { cn } from "@/lib/utils/cn";
import type { ClientSubscription, ClientSummary, Locale, PlanLabels, OfferLabels, SubscriptionPlan } from "@/types";
import { useDashboard } from "../DashboardShell";
import { DirectPaymentFields, type DirectPaymentDraft } from "../DirectPaymentFields";
import { ChoiceChips, PageHeader, Panel, Segmented } from "../ui/controls";
import { useToast } from "../ui/Toaster";
import { consultationsText, validityText } from "./plan-words";
import { PlanBadge } from "./PlanBadge";

const LOCALES: readonly Locale[] = ["en", "hi", "mr"];
const istToday = () => istDate(Date.now());

/** The website's words for the preview card, in the chosen language. */
export type AssignPreviewLabels = Record<Locale, { plans: PlanLabels; offers: OfferLabels; names: Record<string, string> }>;

/**
 * Giving a client a plan (`/dashboard/subscription/new/`, owners): find a
 * past client or type a new email; pick a plan; set the first and last day
 * and the credits per line for this client; paid to Siddhesh (an amount) or
 * complimentary; a note; and whether to email them their plan. It's theirs
 * at once. `?plan=` starts with that plan.
 */
export function AssignPlan({ prices, previews }: { prices: Record<string, number>; previews: AssignPreviewLabels }) {
  const { token, content } = useDashboard();
  const a = content.assign;
  const router = useRouter();
  const toast = useToast();
  const ids = { search: useId(), email: useId(), name: useId(), start: useId(), end: useId(), amount: useId(), note: useId() };

  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [locale, setLocale] = useState<Locale>("en");
  const [startDate, setStartDate] = useState(istToday);
  const [lastDate, setLastDate] = useState("");
  const [credits, setCredits] = useState<Record<string, number>>({});
  const [kind, setKind] = useState<"outside" | "free">("free");
  const [amount, setAmount] = useState("");
  // Paid directly: how, and its reference (for invoices).
  const [direct, setDirect] = useState<DirectPaymentDraft>({ method: "upi", reference: "" });
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [subsFor, setSubsFor] = useState<{ email: string; rows: ClientSubscription[] } | null>(null);
  const [query, setQuery] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadPlans().then(
      (rows) => active && setPlans(rows.filter((plan) => plan.active && !plan.archivedAt)),
      () => active && setPlans([]),
    );
    return () => {
      active = false;
    };
  }, []);

  const readParams = useEffectEvent(() => {
    const planParam = new URLSearchParams(window.location.search).get("plan");
    if (planParam) setPlanId(planParam);
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readParams());
    return () => cancelAnimationFrame(frame);
  }, []);

  const plan = plans?.find((item) => item.id === planId) ?? null;
  // The plan's own last day and credits are the defaults; the fields hold only what the owner changed.
  const defaultLast = plan ? istDate(planEndsAt(startDate, plan.validity) - 1) : "";
  const lastDay = lastDate || defaultLast;
  const creditsOf = (lineId: string, fallback: number) => credits[lineId] ?? fallback;

  // Past clients matching the search.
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

  // The client's running plans, to catch giving the same one twice (a renewal, starting later, is fine).
  useEffect(() => {
    const value = email.trim().toLowerCase();
    if (!looksLikeEmail(value)) return;
    let active = true;
    loadClientSubscriptions(value).then(
      (rows) => active && setSubsFor({ email: value, rows: rows.filter((row) => row.status === "active" && Date.parse(row.endsAt) > Date.now()) }),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [email]);
  // Only trust the loaded plans while they match the email on screen (ignore a past email's, or an invalid one).
  const activeSubs = subsFor && subsFor.email === email.trim().toLowerCase() && looksLikeEmail(email) ? subsFor.rows : [];

  const pick = (client: ClientSummary) => {
    setPicked(client.email);
    setEmail(client.email);
    setName(client.name);
    setLocale(LOCALES.find((item) => item === client.locale) ?? "en");
    setQuery("");
  };

  const amountPaise = Math.round(Number(amount) * 100);
  const worth = plan ? planWorthPaise(plan.lines, new Map(Object.entries(prices).map(([slug, rupees]) => [slug, rupees * 100]))) : null;
  const datesOk = Boolean(startDate) && Boolean(lastDay) && lastDay >= startDate;
  const missing: string[] = [];
  if (!looksLikeEmail(email)) missing.push(a.missingItems.email);
  if (!plan) missing.push(a.missingItems.plan);
  if (!datesOk) missing.push(a.missingItems.dates);
  if (kind === "outside" && !(amountPaise >= 0)) missing.push(a.missingItems.amount);

  // Already running the same plan (still active at the chosen start) - block it; a renewal starting later is fine.
  const startAt = Date.parse(startDate || istToday());
  const clash = plan ? activeSubs.find((row) => row.planId === plan.id && Date.parse(row.endsAt) > startAt) : undefined;
  const otherActive = plan ? activeSubs.filter((row) => row.planId !== plan.id).length : activeSubs.length;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (missing.length > 0 || !plan || clash) return;
    setBusy(true);
    setProblem(null);
    try {
      const { subscriptionId } = await api.assignSubscription(
        {
          email: email.trim().toLowerCase(),
          name: name.trim() || undefined,
          locale,
          planId: plan.id,
          startDate,
          ...(lastDay && lastDay !== defaultLast ? { lastDate: lastDay } : {}),
          credits: plan.lines.filter((line) => creditsOf(line.id, line.credits) !== line.credits).map((line) => ({ lineId: line.id, credits: creditsOf(line.id, line.credits) })),
          payment:
            kind === "free"
              ? { kind: "free" }
              : { kind: "outside", amountPaise, method: direct.method, ...(direct.reference.trim() ? { reference: direct.reference.trim() } : {}) },
          note: note.trim() || undefined,
          notify,
        },
        token,
      );
      toast({ text: a.done });
      router.replace(`/dashboard/subscription/?id=${subscriptionId}`);
    } catch (error) {
      setProblem(error instanceof ApiError && error.message ? error.message : a.error);
      setBusy(false);
    }
  };

  const preview = previews[locale];

  return (
    <form onSubmit={submit} className="space-y-6">
      <PageHeader
        back={{ href: "/dashboard/plans/", label: a.back }}
        title={
          <span className="flex items-center gap-2">
            <Gift className="size-7 text-accent-ink" aria-hidden />
            {a.title}
          </span>
        }
        text={a.text}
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
            {clash ? (
              <p role="alert" className="mt-3 rounded-xl bg-rose-600/10 px-3 py-2.5 text-sm text-rose-800 dark:text-rose-200">
                <span className="font-semibold">{a.clash.has}.</span> {fillTemplate(a.clash.text, { name: name.trim() || email, date: formatLongDate(lastDayOf(clash.endsAt), "en") })}
              </p>
            ) : looksLikeEmail(email) && otherActive > 0 ? (
              <p className="mt-3 rounded-xl bg-accent/10 px-3 py-2 text-sm text-muted">{fillTemplate(a.clash.other, { name: name.trim() || email, count: otherActive })}</p>
            ) : null}
          </Panel>

          <Panel title={a.plan.title}>
            {plans === null ? (
              <p className="text-sm text-muted">{content.plans.loading}</p>
            ) : plans.length === 0 ? (
              <p className="text-sm text-muted">
                {a.plan.none}{" "}
                <Link href="/dashboard/plan/?new=1" className="font-semibold text-accent-ink hover:underline">
                  {a.plan.make}
                </Link>
              </p>
            ) : (
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {plans.map((item) => {
                  const on = item.id === planId;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          setPlanId(item.id);
                          setCredits({});
                          setLastDate("");
                        }}
                        className={cn("flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent", on ? "border-primary bg-primary/[0.06]" : "border-border hover:border-accent-ink/50")}
                      >
                        <span className="min-w-0 flex-1">
                          <PlanBadge name={item.name.en} />
                          <span className="mt-1.5 block text-sm text-muted">{consultationsText(totalCredits(item.lines), content.plans)} · {formatPaise(item.pricePaise, "en")}</span>
                        </span>
                        {on ? <Check className="size-5 shrink-0 text-accent-ink" aria-hidden /> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          {plan ? (
            <>
              <Panel title={a.dates.title}>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor={ids.start} className={labelClass}>
                      {a.dates.start}
                    </label>
                    <input id={ids.start} type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className={cn(fieldClass, "dark:[color-scheme:dark]")} />
                  </div>
                  <div>
                    <label htmlFor={ids.end} className={labelClass}>
                      {a.dates.end}
                    </label>
                    <input id={ids.end} type="date" value={lastDay} min={startDate} onChange={(event) => setLastDate(event.target.value)} aria-invalid={(tried && !datesOk) || undefined} className={cn(fieldClass, "dark:[color-scheme:dark]")} />
                    <p className={hintClass}>{a.dates.endHint}</p>
                  </div>
                </div>
              </Panel>

              <Panel title={a.credits.title} text={a.credits.text}>
                <ul className="space-y-3">
                  {plan.lines.map((line) => (
                    <li key={line.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-bg p-3">
                      <span className="min-w-0 text-sm font-medium text-fg">{line.services.map((slug) => preview.names[slug] ?? slug).join(", ")}</span>
                      <div className="inline-flex items-center rounded-full border border-border bg-surface">
                        <button type="button" aria-label="−1" disabled={creditsOf(line.id, line.credits) <= 1} onClick={() => setCredits((current) => ({ ...current, [line.id]: creditsOf(line.id, line.credits) - 1 }))} className="grid size-9 place-items-center rounded-full text-fg disabled:opacity-30">
                          −
                        </button>
                        <span className="w-8 text-center font-display text-lg font-semibold tabular-nums text-fg">{creditsOf(line.id, line.credits)}</span>
                        <button type="button" aria-label="+1" disabled={creditsOf(line.id, line.credits) >= 100} onClick={() => setCredits((current) => ({ ...current, [line.id]: creditsOf(line.id, line.credits) + 1 }))} className="grid size-9 place-items-center rounded-full text-fg disabled:opacity-30">
                          +
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>

              <Panel title={a.payment.title}>
                <div className="space-y-4">
                  <Segmented label={a.payment.title} value={kind} onChange={setKind} options={[{ value: "free" as const, label: a.payment.free }, { value: "outside" as const, label: a.payment.outside }]} />
                  <p className="text-sm text-muted">{kind === "free" ? a.payment.freeText : a.payment.outsideText}</p>
                  {kind === "outside" ? (
                    <div className="sm:w-56">
                      <label htmlFor={ids.amount} className={labelClass}>
                        {a.payment.amount}
                      </label>
                      <span className="mt-1.5 flex items-center overflow-hidden rounded-2xl border border-border bg-bg focus-within:border-accent-ink focus-within:ring-2 focus-within:ring-accent/40">
                        <span className="shrink-0 pl-4 text-lg text-muted">₹</span>
                        <input id={ids.amount} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ""))} className="h-12 min-w-0 flex-1 bg-transparent px-2 text-lg font-semibold tabular-nums text-fg focus:outline-none" />
                      </span>
                    </div>
                  ) : null}
                  {kind === "outside" ? <DirectPaymentFields value={direct} onChange={setDirect} labels={content.directPayment} /> : null}
                </div>
              </Panel>

              <Panel title={a.note.label}>
                <textarea id={ids.note} value={note} onChange={(event) => setNote(event.target.value)} placeholder={a.note.hint} rows={2} maxLength={500} className={cn(fieldClass, "min-h-16 resize-y")} />
                <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-border p-4">
                  <input type="checkbox" checked={notify} onChange={(event) => setNotify(event.target.checked)} className="mt-0.5 size-4 shrink-0 accent-primary" />
                  <span>
                    <span className="block text-sm font-semibold text-fg">{a.notify}</span>
                    <span className="block text-xs text-muted">{a.notifyHint}</span>
                  </span>
                </label>
              </Panel>
            </>
          ) : null}

          {tried && missing.length > 0 ? <p role="alert" className="rounded-2xl bg-rose-600/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">{fillTemplate(a.missing, { items: missing.join(", ") })}</p> : null}
          {problem ? <p role="alert" className="rounded-2xl bg-rose-600/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">{problem}</p> : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" disabled={busy || Boolean(clash)} className="w-full sm:w-auto">
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Gift className="size-4" aria-hidden />}
              {busy ? a.submitting : a.submit}
            </Button>
          </div>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-8 xl:self-start">
          {plan ? (
            <>
              <PlanCard
                name={plan.name.en}
                description={plan.description?.en}
                ribbon={plan.ribbon?.en}
                pricePaise={kind === "free" ? 0 : plan.pricePaise}
                worthPaise={worth}
                validity={plan.validity}
                lines={plan.lines.map((line) => ({ ...line, credits: creditsOf(line.id, line.credits) }))}
                names={preview.names}
                labels={preview.plans}
                offerLabels={preview.offers}
                locale={locale}
              />
              {datesOk ? (
                <p className="rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-muted">
                  {fillTemplate(a.dates.start, {})}: {formatLongDate(startDate, "en")} · {validityText(plan.validity, content.plans)}
                  <span className="mt-1 block">{formatLongDate(startDate, "en")} → {formatLongDate(lastDay, "en")}</span>
                </p>
              ) : null}
            </>
          ) : (
            <Panel title={a.plan.make} text={plans && plans.length === 0 ? a.plan.none : undefined}>
              <Link href="/dashboard/plan/?new=1" className={cn(buttonClasses({ variant: "secondary" }), "w-full")}>
                <Crown className="size-4" aria-hidden />
                {a.plan.make}
              </Link>
            </Panel>
          )}
        </aside>
      </div>
    </form>
  );
}
