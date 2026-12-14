"use client";

import { Check, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { BirthFields, completeBirth, emptyBirth, type BirthDraft } from "@/components/common/astro/BirthFields";
import { Button } from "@/components/common/Button";
import { PhoneField } from "@/components/common/form/PhoneField";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { looksLikeEmail } from "@/lib/account/auth";
import { ApiError, api } from "@/lib/api/client";
import { fillTemplate } from "@/lib/format";
import { completePhone, emptyPhone } from "@/lib/phone/phone";
import { cn } from "@/lib/utils/cn";
import type { BirthDetails, BirthJson, Locale, PhoneDraft, UiDictionary } from "@/types";
import { useDashboard } from "../DashboardShell";
import { Notice } from "../parts";
import { ChoiceChips, PageHeader, Panel } from "../ui/controls";
import { useToast } from "../ui/Toaster";

const LOCALES: readonly Locale[] = ["en", "hi", "mr"];
type Gender = "none" | "male" | "female";

type Draft = {
  name: string;
  email: string;
  phone: PhoneDraft;
  locale: Locale;
  gender: Gender;
  birth: BirthDraft;
  note: string;
  notify: boolean;
};

const emptyDraft = (): Draft => ({ name: "", email: "", phone: emptyPhone(), locale: "en", gender: "none", birth: emptyBirth(), note: "", notify: false });

const birthJson = (birth: BirthDetails): BirthJson => ({
  name: birth.name,
  date: birth.date,
  time: birth.time,
  place: { name: birth.place.name, latitude: birth.place.latitude, longitude: birth.place.longitude, timeZone: birth.place.timeZone },
});

/** Birth details someone started filling in (a date or a place; the time starts filled). */
const birthStarted = (birth: BirthDraft) => Boolean(birth.date || birth.place || birth.name.trim());

/**
 * Add client (`/dashboard/client/new/`, owners and the team): someone the
 * team knows of, saved under their email so they're on the Clients list at
 * once. Name and email are required; WhatsApp number, language, gender, birth
 * details and a team note are optional. "Email them a welcome" (off by
 * default) sends a short email with a Sign in button. An email that's already
 * a client opens their page instead. The backend checks it all again.
 */
export function AddClient({ formLabels }: { formLabels: UiDictionary["tools"]["form"] }) {
  const { token, content } = useDashboard();
  const t = content.clients.add;
  const router = useRouter();
  const toast = useToast();
  const ids = { name: useId(), email: useId(), phone: useId(), note: useId(), notify: useId() };
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);

  const set = (change: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...change }));
    setProblem(false);
  };

  const phone = completePhone(draft.phone);
  const birth = completeBirth(draft.birth);
  const birthHalfDone = birthStarted(draft.birth) && !birth;
  const nameOk = draft.name.trim().length > 0;
  const emailOk = looksLikeEmail(draft.email);
  const valid = nameOk && emailOk && phone !== null && !birthHalfDone;
  const errorLine = (show: boolean, text: string) => (show ? <p className="mt-1.5 text-xs text-red-700 dark:text-red-300">{text}</p> : null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!valid || phone === null) return;
    const email = draft.email.trim().toLowerCase();
    const note = draft.note.trim();
    setBusy(true);
    setProblem(false);
    try {
      const result = await api.addClient(
        {
          name: draft.name.trim(),
          email,
          phone,
          locale: draft.locale,
          gender: draft.gender === "none" ? null : draft.gender,
          birth: birth ? birthJson(birth) : null,
          ...(note ? { note } : {}),
          notify: draft.notify,
        },
        token,
      );
      toast({ text: fillTemplate(t.saved, { name: draft.name.trim() }) });
      router.push(`/dashboard/client/?email=${encodeURIComponent(result.email)}`);
    } catch (error) {
      if (error instanceof ApiError && error.code === "already_client") {
        toast({ text: fillTemplate(t.exists, { email }) });
        router.push(`/dashboard/client/?email=${encodeURIComponent(email)}`);
        return;
      }
      setProblem(true);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-3xl space-y-6">
      <PageHeader back={{ href: "/dashboard/clients/", label: t.back }} title={t.title} text={t.text} />

      <Panel title={t.contact}>
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={ids.name} className={labelClass}>
                {t.name}
              </label>
              <input id={ids.name} value={draft.name} onChange={(event) => set({ name: event.target.value })} maxLength={80} autoComplete="off" aria-invalid={(tried && !nameOk) || undefined} className={fieldClass} />
              {errorLine(tried && !nameOk, t.invalidName)}
            </div>
            <div>
              <label htmlFor={ids.email} className={labelClass}>
                {t.email}
              </label>
              <input
                id={ids.email}
                type="email"
                inputMode="email"
                value={draft.email}
                onChange={(event) => set({ email: event.target.value })}
                maxLength={254}
                autoComplete="off"
                aria-invalid={(tried && !emailOk) || undefined}
                className={fieldClass}
              />
              {tried && !emailOk ? errorLine(true, t.invalidEmail) : <p className={hintClass}>{t.emailHint}</p>}
            </div>
          </div>
          <div>
            <label htmlFor={ids.phone} className={labelClass}>
              {t.phone}
            </label>
            <PhoneField id={ids.phone} value={draft.phone} onChange={(value) => set({ phone: value })} labels={content.phone} locale="en" showErrors={tried} />
            {errorLine(tried && phone === null, t.invalidPhone)}
          </div>
          <div>
            <p className={labelClass}>{t.language}</p>
            <ChoiceChips
              className="mt-1.5"
              label={t.language}
              value={draft.locale}
              choices={LOCALES.map((locale) => ({ value: locale, label: content.booking.languages[locale] }))}
              onChange={(locale) => set({ locale })}
            />
            <p className={hintClass}>{t.languageHint}</p>
          </div>
          <div>
            <p className={labelClass}>{t.gender.label}</p>
            <ChoiceChips
              className="mt-1.5"
              label={t.gender.label}
              value={draft.gender}
              choices={(["none", "female", "male"] as const).map((value) => ({ value, label: t.gender[value] }))}
              onChange={(gender) => set({ gender })}
            />
          </div>
        </div>
      </Panel>

      <Panel title={t.birth} text={t.birthText}>
        <div className="mt-4">
          <BirthFields value={draft.birth} onChange={(value) => set({ birth: value })} labels={formLabels} locale="en" showErrors={tried && birthHalfDone} />
        </div>
      </Panel>

      <Panel title={t.note}>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor={ids.note} className="sr-only">
              {t.note}
            </label>
            <textarea
              id={ids.note}
              value={draft.note}
              onChange={(event) => set({ note: event.target.value })}
              placeholder={t.notePlaceholder}
              maxLength={4000}
              rows={3}
              className={cn(fieldClass, "min-h-20 resize-y leading-relaxed")}
            />
            <p className={hintClass}>{t.noteHint}</p>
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

      {problem ? <Notice text={t.error} error /> : null}
      <div className="pb-4">
        <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
          {busy ? t.saving : t.save}
        </Button>
      </div>
    </form>
  );
}
