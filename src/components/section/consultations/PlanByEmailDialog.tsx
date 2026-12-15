"use client";

import { Check, Crown, Loader2, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { BirthFields, completeBirth, emptyBirth, type BirthDraft } from "@/components/common/astro/BirthFields";
import { Button, ButtonLink } from "@/components/common/Button";
import { answersFrom, ComboFields, type ComboDraft } from "@/components/common/combo/ComboFields";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { PhoneField } from "@/components/common/form/PhoneField";
import { TimePicker } from "@/components/section/booking/TimePicker";
import { useSession } from "@/hooks/use-session";
import { loadProfile } from "@/lib/account/account-data";
import { ApiError, api } from "@/lib/api/client";
import { checkAnswers } from "@/lib/combos/combo";
import { fillTemplate } from "@/lib/format";
import { localizedHref } from "@/lib/i18n/paths";
import { completePhone, emptyPhone, phoneDraft } from "@/lib/phone/phone";
import { cn } from "@/lib/utils/cn";
import type { AvailabilityDay, BirthDetails, BirthJson, BookingAsks, BookingDetailsInput, ComboFormItem, Locale, PhoneDraft, UiDictionary } from "@/types";
import { journeyFields, track } from "@/lib/insights/tracker";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const birthJson = (birth: BirthDetails): BirthJson => ({
  name: birth.name,
  date: birth.date,
  time: birth.time,
  place: { name: birth.place.name, latitude: birth.place.latitude, longitude: birth.place.longitude, timeZone: birth.place.timeZone },
});

type Covered = { days: AvailabilityDay[]; asks: BookingAsks | null; form: ComboFormItem[]; planName: string };
type Stage = { step: "ask" } | { step: "checking" } | { step: "none" } | { step: "error" } | { step: "noTimes"; covered: Covered } | { step: "ready"; covered: Covered } | { step: "booked"; id: string };

/** The label groups the dialog needs, assembled on the server (ui dictionary + booking page content). */
export type PlanByEmailLabels = {
  labels: UiDictionary["booking"]["planCredit"];
  formLabels: UiDictionary["tools"]["form"];
  phoneLabels: UiDictionary["phone"];
  timeLabels: Parameters<typeof TimePicker>[0]["labels"];
  detailLabels: { required: string; optional: string; filled: string; address: string; question: string; note: string };
};

/**
 * Book a free consultation with a plan's credit, **without signing in**
 * (docs/subscriptions/SKILL.md → Public plans): the client types the email
 * their plan is on, and if a plan covers this consultation they pick a time
 * and send a request (no payment). A dialog opened from a consultation. The
 * email identifies the plan (anyone who knows it can use the credit; Siddhesh
 * still approves every request).
 */
export function PlanByEmailDialog({
  service,
  labels,
  formLabels,
  phoneLabels,
  timeLabels,
  detailLabels,
  locale,
  onClose,
}: { service: { slug: string; name: string }; locale: Locale; onClose: () => void } & PlanByEmailLabels) {
  const ids = { email: useId(), name: useId(), address: useId(), question: useId(), note: useId(), phone: useId() };
  const [stage, setStage] = useState<Stage>({ step: "ask" });
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [birth, setBirth] = useState<BirthDraft>(emptyBirth);
  const [partner, setPartner] = useState<BirthDraft>(emptyBirth);
  const [address, setAddress] = useState("");
  const [question, setQuestion] = useState("");
  const [answers, setAnswers] = useState<ComboDraft>({});
  const [phone, setPhone] = useState<PhoneDraft>(() => emptyPhone());
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // Signed in: fill the email, name, phone and the self birth chart from the account, so a client with a plan barely types anything.
  const session = useSession();
  const userId = session.status === "signed-in" ? session.session.user.id : undefined;
  const userEmail = session.status === "signed-in" ? session.session.user.email ?? "" : "";
  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadProfile(userId).then(
      (profile) => {
        if (!active) return;
        setEmail((current) => current || userEmail || profile.email);
        setName((current) => current || profile.fullName);
        if (profile.phone) setPhone((current) => (current.number ? current : phoneDraft(profile.phone)));
        const saved = profile.birthDetails;
        if (saved) setBirth((current) => (current.name || current.date || current.place ? current : { ...saved }));
      },
      () => active && setEmail((current) => current || userEmail),
    );
    return () => {
      active = false;
    };
  }, [userId, userEmail]);

  const emailOk = EMAIL.test(email.trim());

  const check = async () => {
    if (!emailOk || !name.trim()) return;
    setStage({ step: "checking" });
    try {
      const { days, form, asks, plans } = await api.creditByEmail(service.slug, email.trim());
      const covered: Covered = { days, asks: asks ?? null, form: form ?? [], planName: plans[0]?.name ?? service.name };
      const hasTimes = days.some((day) => day.slots.length > 0);
      setDate(days.find((day) => day.slots.length > 0)?.date ?? null);
      setStage(hasTimes ? { step: "ready", covered } : { step: "noTimes", covered });
    } catch (err) {
      setStage({ step: err instanceof ApiError && err.code === "no_credit" ? "none" : "error" });
    }
  };

  const asks = stage.step === "ready" || stage.step === "noTimes" ? stage.covered.asks : null;
  const form = stage.step === "ready" || stage.step === "noTimes" ? stage.covered.form : [];
  const phoneValue = completePhone(phone);

  const formOk = (() => {
    if (form.length > 0 && !checkAnswers(form, answersFrom(answers)).ok) return false;
    switch (asks) {
      case "birth":
        return Boolean(completeBirth(birth));
      case "couple":
        return Boolean(completeBirth(birth) && completeBirth(partner));
      case "property":
        return address.trim().length > 0;
      case "question":
        return question.trim().length > 0;
      default:
        return true; // a combo (asks null) only has its own form, checked above
    }
  })();
  const detailsOk = formOk && Boolean(phoneValue);

  const details = (): BookingDetailsInput => {
    if (asks === null) return { answers: checkAnswers(form, answersFrom(answers)).answers };
    const note = question.trim() || undefined;
    const extra = form.length > 0 ? { answers: checkAnswers(form, answersFrom(answers)).answers } : {};
    switch (asks) {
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

  const send = async () => {
    setTried(true);
    if (!slot || !detailsOk) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.bookWithCreditByEmail({ service: service.slug, startsAt: slot, locale, contact: { name: name.trim(), phone: phoneValue! }, details: details(), email: email.trim(), ...journeyFields() });
      track("booked", service.slug);
      setStage({ step: "booked", id: result.bookingId });
    } catch (err) {
      setError(err instanceof ApiError && err.code === "no_credit" ? labels.usedUp : labels.error);
      setBusy(false);
    }
  };

  const comboLabels = { form: formLabels, required: detailLabels.required, optional: detailLabels.optional, filled: detailLabels.filled };
  const covered = stage.step === "ready" || stage.step === "noTimes";

  // Rendered into <body> so the overlay sits above the whole page (the consultations
  // section is `isolate`, which would otherwise trap its z-index below the header).
  const overlay = (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-indigo/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={labels.title}>
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-bg shadow-2xl sm:rounded-3xl">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-[radial-gradient(80%_120%_at_0%_0%,rgb(var(--c-accent)/0.12),transparent_60%)] px-5 py-4">
          <p className="flex min-w-0 items-center gap-2 font-display text-lg font-semibold text-fg">
            <Crown className="size-5 shrink-0 text-accent-ink" aria-hidden />
            <span className="truncate">{labels.title}</span>
          </p>
          <button type="button" onClick={onClose} aria-label={labels.close} className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <X className="size-5" aria-hidden />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {stage.step === "booked" ? (
            <div className="py-6 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                <Check className="size-7" aria-hidden />
              </span>
              <p className="mt-4 text-pretty text-fg">{labels.booked}</p>
              <ButtonLink href={`${localizedHref(locale, "/book/status/")}?id=${stage.id}`} locale={locale} className="mt-5">
                {labels.viewBooking}
              </ButtonLink>
            </div>
          ) : !covered ? (
            <div className="space-y-4">
              <p className="text-sm text-muted">{labels.intro}</p>
              <p className="text-sm font-medium text-fg">{service.name}</p>
              <div>
                <label htmlFor={ids.email} className={labelClass}>
                  {labels.email}
                </label>
                <input id={ids.email} type="email" inputMode="email" value={email} onChange={(event) => setEmail(event.target.value)} className={fieldClass} />
              </div>
              <div>
                <label htmlFor={ids.name} className={labelClass}>
                  {labels.name}
                </label>
                <input id={ids.name} value={name} onChange={(event) => setName(event.target.value.slice(0, 80))} maxLength={80} className={fieldClass} />
              </div>
              {stage.step === "none" ? <p className="rounded-2xl bg-subtle p-4 text-sm text-fg">{labels.none}</p> : null}
              {stage.step === "error" ? <p role="alert" className="rounded-2xl bg-rose-600/10 p-4 text-sm text-rose-800 dark:text-rose-200">{labels.error}</p> : null}
            </div>
          ) : (
            <div className="space-y-6">
              <p className="rounded-2xl bg-accent/10 px-4 py-3 text-sm font-medium text-accent-ink">{fillTemplate(labels.covered, { plan: stage.covered.planName })}</p>
              {stage.step === "noTimes" ? (
                <p className="rounded-2xl bg-subtle p-5 text-center text-sm text-fg">{labels.noTimes}</p>
              ) : (
                <>
                  <div>
                    <p className="mb-2 font-display font-semibold text-fg">{labels.time}</p>
                    <TimePicker days={stage.covered.days} date={date} onDate={(value) => { setDate(value); setSlot(null); }} slot={slot} onSlot={setSlot} labels={timeLabels} locale={locale} visitorZone={null} />
                    {tried && !slot ? <p className="mt-1.5 text-xs text-red-700 dark:text-red-300">{detailLabels.required}</p> : null}
                  </div>
                  <div>
                    <p className="mb-2 font-display font-semibold text-fg">{labels.details}</p>
                    <div className="space-y-5">
                      {asks === "birth" ? <BirthFields value={birth} onChange={setBirth} labels={formLabels} locale={locale} showErrors={tried} /> : null}
                      {asks === "couple"
                        ? ([[formLabels.boy, birth, setBirth], [formLabels.girl, partner, setPartner]] as const).map(([label, value, setValue]) => (
                            <fieldset key={label} className="min-w-0 rounded-2xl border border-border p-4">
                              <legend className="px-1 font-display font-semibold text-fg">{label}</legend>
                              <BirthFields value={value} onChange={setValue} labels={formLabels} locale={locale} showErrors={tried} compact />
                            </fieldset>
                          ))
                        : null}
                      {asks === "property" ? (
                        <div>
                          <label htmlFor={ids.address} className={labelClass}>
                            {detailLabels.address}
                          </label>
                          <textarea id={ids.address} value={address} onChange={(event) => setAddress(event.target.value)} maxLength={500} rows={3} aria-invalid={(tried && !address.trim()) || undefined} className={cn(fieldClass, "min-h-20 resize-y")} />
                        </div>
                      ) : null}
                      {asks === "question" ? (
                        <div>
                          <label htmlFor={ids.question} className={labelClass}>
                            {detailLabels.question}
                          </label>
                          <textarea id={ids.question} value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={1000} rows={4} aria-invalid={(tried && !question.trim()) || undefined} className={cn(fieldClass, "min-h-24 resize-y")} />
                        </div>
                      ) : null}
                      {form.length > 0 ? <ComboFields form={form} value={answers} onChange={setAnswers} labels={comboLabels} locale={locale} showErrors={tried} /> : null}
                      {asks !== null && asks !== "question" ? (
                        <div>
                          <label htmlFor={ids.note} className={labelClass}>
                            {detailLabels.note}
                          </label>
                          <textarea id={ids.note} value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={1000} rows={3} className={cn(fieldClass, "min-h-16 resize-y")} />
                        </div>
                      ) : null}
                      <div>
                        <label htmlFor={ids.phone} className={labelClass}>
                          {labels.phone}
                        </label>
                        <PhoneField id={ids.phone} value={phone} onChange={setPhone} labels={phoneLabels} locale={locale} showErrors={tried} />
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {stage.step !== "booked" ? (
          <footer className="border-t border-border px-5 py-4">
            {error ? <p role="alert" className="mb-3 rounded-xl bg-rose-600/10 px-3 py-2 text-sm text-rose-800 dark:text-rose-200">{error}</p> : null}
            {stage.step === "ready" ? (
              <Button onClick={() => void send()} disabled={busy} size="lg" className="w-full">
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Crown className="size-4" aria-hidden />}
                {busy ? labels.sending : labels.send}
              </Button>
            ) : !covered ? (
              <Button onClick={() => void check()} disabled={stage.step === "checking" || !emailOk || !name.trim()} size="lg" className="w-full">
                {stage.step === "checking" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {stage.step === "checking" ? labels.checking : labels.check}
              </Button>
            ) : null}
          </footer>
        ) : null}
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}
