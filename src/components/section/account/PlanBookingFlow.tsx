"use client";

import { Check, Crown, Loader2, UserRoundPen, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { BirthFields, completeBirth, emptyBirth, type BirthDraft } from "@/components/common/astro/BirthFields";
import { PhoneField } from "@/components/common/form/PhoneField";
import { Button, ButtonLink } from "@/components/common/Button";
import { answersFrom, ComboFields, type ComboDraft } from "@/components/common/combo/ComboFields";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { TimePicker } from "@/components/section/booking/TimePicker";
import { ApiError, api } from "@/lib/api/client";
import { localizedHref } from "@/lib/i18n/paths";
import { checkAnswers } from "@/lib/combos/combo";
import { phoneToBook, profileGaps, requestGaps, savedPhoneOf, type CreditBookingGap } from "@/lib/account/credit-booking";
import { emptyPhone, phoneDraft } from "@/lib/phone/phone";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AccountContent, AvailabilityDay, BirthDetails, BirthJson, BookingDetailsInput, ClientSubscription, Locale, PhoneDraft, PlanBookableService, UiDictionary } from "@/types";
import type { BookingLabels } from "./AccountView";
import { journeyFields, track } from "@/lib/insights/tracker";

type Load = { status: "loading" } | { status: "error" } | { status: "none" } | { status: "ready"; days: AvailabilityDay[] };

const birthJson = (birth: BirthDetails): BirthJson => ({
  name: birth.name,
  date: birth.date,
  time: birth.time,
  place: { name: birth.place.name, latitude: birth.place.latitude, longitude: birth.place.longitude, timeZone: birth.place.timeZone },
});

/**
 * Booking a session with a plan's credit (docs/subscriptions/SKILL.md), as a
 * dialog over the account page: open times for the consultation while the
 * plan runs (`/subscriptions/availability`), the consultation's own form, and
 * a request to Siddhesh with no payment (`/subscriptions/book`). It works
 * whatever the site's booking mode. On success it shows a link to the
 * request's status page.
 */
export function PlanBookingFlow({
  plan,
  service,
  content,
  bookingLabels,
  contact,
  savedBirth,
  formLabels,
  phoneLabels,
  locale,
  token,
  onClose,
  onBooked,
}: {
  plan: ClientSubscription;
  service: PlanBookableService;
  content: AccountContent["account"]["plans"];
  bookingLabels: BookingLabels;
  contact: { name: string; phone: string };
  /** The account's saved birth details, to fill the chart form (name, date, time, place) for a birth consultation. */
  savedBirth?: BirthDetails | null;
  formLabels: UiDictionary["tools"]["form"];
  phoneLabels: UiDictionary["phone"];
  locale: Locale;
  token: string;
  onClose: () => void;
  onBooked: () => void;
}) {
  const f = content.flow;
  const ids = { address: useId(), question: useId(), phone: useId() };
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [form, setForm] = useState(service.form);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  // The account's own birth details fill the self chart (the partner, someone else, stays empty).
  const [birth, setBirth] = useState<BirthDraft>(() => (savedBirth ? { ...savedBirth } : emptyBirth()));
  const [partner, setPartner] = useState<BirthDraft>(emptyBirth);
  const [address, setAddress] = useState("");
  const [question, setQuestion] = useState("");
  const [answers, setAnswers] = useState<ComboDraft>({});
  // None saved (or not a complete number): the form asks for it, and the typed one is used.
  const savedPhone = savedPhoneOf(contact.phone);
  const [phone, setPhone] = useState<PhoneDraft>(() => (contact.phone ? phoneDraft(contact.phone) : emptyPhone()));
  const phoneValue = phoneToBook(savedPhone, phone);
  // What the profile lacks for this consultation: said at the top, with a way to complete the profile.
  const [gapsInProfile] = useState(() => profileGaps(service.asks, { phone: savedPhone, birth: savedBirth }));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    let active = true;
    api.creditAvailability(service.slug, token).then(
      ({ days, form: live }) => {
        if (!active) return;
        if (live) setForm(live);
        const hasTimes = days.some((day) => day.slots.length > 0);
        setLoad(hasTimes ? { status: "ready", days } : { status: "none" });
        setDate(days.find((day) => day.slots.length > 0)?.date ?? null);
      },
      (err: unknown) => active && setLoad({ status: err instanceof ApiError && err.code === "no_credit" ? "none" : "error" }),
    );
    return () => {
      active = false;
    };
  }, [service.slug, token]);

  const extraForm = service.asks === null ? form : form; // a combo's form, or a single's extra questions
  const formOk = (() => {
    if (service.asks === null) return checkAnswers(form, answersFrom(answers)).ok;
    if (extraForm.length > 0 && !checkAnswers(extraForm, answersFrom(answers)).ok) return false;
    switch (service.asks) {
      case "birth":
        return Boolean(completeBirth(birth));
      case "couple":
        return Boolean(completeBirth(birth) && completeBirth(partner));
      case "property":
        return address.trim().length > 0;
      case "question":
        return question.trim().length > 0;
    }
  })();
  const detailsOk = formOk && Boolean(phoneValue);
  const answersOk = service.asks === null ? checkAnswers(form, answersFrom(answers)).ok : extraForm.length === 0 || checkAnswers(extraForm, answersFrom(answers)).ok;
  const gaps = requestGaps({
    slot,
    asks: service.asks,
    birth: Boolean(completeBirth(birth)),
    partner: Boolean(completeBirth(partner)),
    address: address.trim().length > 0,
    question: question.trim().length > 0,
    answers: answersOk,
    phone: Boolean(phoneValue),
  });
  const list = (items: CreditBookingGap[]) => new Intl.ListFormat(locale === "en" ? "en-IN" : locale, { type: "conjunction" }).format(items.map((item) => f.items[item]));
  /** Closes the form and opens the account's Details tab (the hash switches tabs). */
  const completeProfile = () => {
    onClose();
    window.location.hash = "profile";
  };

  const details = (): BookingDetailsInput => {
    if (service.asks === null) return { answers: checkAnswers(form, answersFrom(answers)).answers };
    const note = question.trim() || undefined;
    const extra = extraForm.length > 0 ? { answers: checkAnswers(extraForm, answersFrom(answers)).answers } : {};
    switch (service.asks) {
      case "birth":
        return { birth: birthJson(completeBirth(birth)!), question: note, ...extra };
      case "couple":
        return { birth: birthJson(completeBirth(birth)!), partner: birthJson(completeBirth(partner)!), question: note, ...extra };
      case "property":
        return { address: address.trim(), question: note, ...extra };
      case "question":
        return { question: question.trim(), ...extra };
    }
  };

  const submit = async () => {
    setTried(true);
    if (!slot || !detailsOk) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.bookWithCredit(
        { service: service.slug, startsAt: slot, locale, contact: { name: contact.name || plan.contactName || service.name, phone: phoneValue! }, details: details(), ...journeyFields() },
        token,
      );
      track("booked", service.slug);
      setDone(result.bookingId);
      onBooked();
    } catch (err) {
      setError(err instanceof ApiError && err.code === "no_credit" ? f.usedUp : f.error);
      setBusy(false);
    }
  };

  const comboLabels = { form: formLabels, required: bookingLabels.details.required, optional: bookingLabels.details.optional, filled: bookingLabels.details.filled };

  // Into <body> so the overlay clears the header: the account section is `isolate`, which would trap the z-index below it.
  const overlay = (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-indigo/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={fillPlan(f.title, plan.plan.name[locale] ?? plan.plan.name.en)}>
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-bg shadow-2xl sm:rounded-3xl">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-[radial-gradient(80%_120%_at_0%_0%,rgb(var(--c-accent)/0.12),transparent_60%)] px-5 py-4">
          <p className="flex min-w-0 items-center gap-2 font-display text-lg font-semibold text-fg">
            <Crown className="size-5 shrink-0 text-accent-ink" aria-hidden />
            <span className="truncate">{fillPlan(f.title, plan.plan.name[locale] ?? plan.plan.name.en)}</span>
          </p>
          <button type="button" onClick={onClose} aria-label={f.close} className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <X className="size-5" aria-hidden />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {done ? (
            <div className="py-6 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                <Check className="size-7" aria-hidden />
              </span>
              <p className="mt-4 text-pretty text-fg">{f.booked}</p>
              <ButtonLink href={`${localizedHref(locale, "/book/status/")}?id=${done}`} locale={locale} className="mt-5">
                {f.viewBooking}
              </ButtonLink>
            </div>
          ) : load.status === "loading" ? (
            <p role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
              <Loader2 className="size-4 animate-spin text-accent-ink" aria-hidden />
              {content.loading}
            </p>
          ) : load.status === "none" ? (
            <p className="rounded-2xl bg-subtle p-5 text-center text-sm text-fg">{f.noTimes}</p>
          ) : load.status === "error" ? (
            <p role="alert" className="rounded-2xl bg-rose-600/10 p-5 text-center text-sm text-rose-800 dark:text-rose-200">{f.error}</p>
          ) : (
            <div className="space-y-6">
              <div>
                <p className="mb-2 font-display font-semibold text-fg">{f.time}</p>
                <TimePicker days={load.days} date={date} onDate={(value) => { setDate(value); setSlot(null); }} slot={slot} onSlot={setSlot} labels={bookingLabels.time} locale={locale} visitorZone={null} />
                {tried && !slot ? <p className="mt-1.5 text-xs text-red-700 dark:text-red-300">{bookingLabels.details.required}</p> : null}
              </div>
              <div>
                <p className="mb-2 font-display font-semibold text-fg">{f.details}</p>
                {gapsInProfile.length > 0 ? (
                  <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-accent-ink/30 bg-accent/[0.08] p-4 sm:flex-row sm:items-center">
                    <UserRoundPen className="size-5 shrink-0 text-accent-ink" aria-hidden />
                    <p className="min-w-0 flex-1 text-pretty text-sm text-fg">{fillTemplate(f.incomplete, { items: list(gapsInProfile) })}</p>
                    <Button variant="secondary" onClick={completeProfile} className="h-9 shrink-0 px-3 text-sm">
                      {f.completeProfile}
                    </Button>
                  </div>
                ) : null}
                <div className="space-y-5">
                  {service.asks === "birth" ? <BirthFields value={birth} onChange={setBirth} labels={formLabels} locale={locale} showErrors={tried} /> : null}
                  {service.asks === "couple"
                    ? ([[formLabels.boy, birth, setBirth], [formLabels.girl, partner, setPartner]] as const).map(([label, value, setValue]) => (
                        <fieldset key={label} className="min-w-0 rounded-2xl border border-border p-4">
                          <legend className="px-1 font-display font-semibold text-fg">{label}</legend>
                          <BirthFields value={value} onChange={setValue} labels={formLabels} locale={locale} showErrors={tried} compact />
                        </fieldset>
                      ))
                    : null}
                  {service.asks === "property" ? (
                    <div>
                      <label htmlFor={ids.address} className={labelClass}>
                        {bookingLabels.details.address}
                      </label>
                      <textarea id={ids.address} value={address} onChange={(event) => setAddress(event.target.value)} maxLength={500} rows={3} aria-invalid={(tried && !address.trim()) || undefined} className={cn(fieldClass, "min-h-20 resize-y")} />
                    </div>
                  ) : null}
                  {service.asks === "question" ? (
                    <div>
                      <label htmlFor={ids.question} className={labelClass}>
                        {bookingLabels.details.question}
                      </label>
                      <textarea id={ids.question} value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={1000} rows={4} aria-invalid={(tried && !question.trim()) || undefined} className={cn(fieldClass, "min-h-24 resize-y")} />
                    </div>
                  ) : null}
                  {extraForm.length > 0 ? (
                    <ComboFields form={extraForm} value={answers} onChange={setAnswers} labels={comboLabels} locale={locale} showErrors={tried} />
                  ) : null}
                  {service.asks !== null && service.asks !== "question" ? (
                    <div>
                      <label htmlFor={ids.question} className={labelClass}>
                        {bookingLabels.details.note}
                      </label>
                      <textarea id={ids.question} value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={1000} rows={3} className={cn(fieldClass, "min-h-16 resize-y")} />
                    </div>
                  ) : null}
                  {savedPhone ? null : (
                    <div>
                      <label htmlFor={ids.phone} className={labelClass}>
                        {f.phone}
                      </label>
                      <PhoneField id={ids.phone} value={phone} onChange={setPhone} labels={phoneLabels} locale={locale} showErrors={tried} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {!done && (load.status === "ready") ? (
          <footer className="border-t border-border px-5 py-4">
            {error ? <p role="alert" className="mb-3 rounded-xl bg-rose-600/10 px-3 py-2 text-sm text-rose-800 dark:text-rose-200">{error}</p> : null}
            {tried && !error && gaps.length > 0 ? (
              <p role="alert" className="mb-3 rounded-xl bg-rose-600/10 px-3 py-2 text-sm text-rose-800 dark:text-rose-200">
                {fillTemplate(f.missing, { items: list(gaps) })}
              </p>
            ) : null}
            <Button onClick={() => void submit()} disabled={busy} size="lg" className="w-full">
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Crown className="size-4" aria-hidden />}
              {busy ? f.sending : f.confirm}
            </Button>
          </footer>
        ) : null}
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}

const fillPlan = (template: string, plan: string) => template.replace("{plan}", plan);
