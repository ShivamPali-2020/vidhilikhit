"use client";

import { Check, Loader2 } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { BirthFields, completeBirth, emptyBirth, type BirthDraft } from "@/components/common/astro/BirthFields";
import { Button } from "@/components/common/Button";
import { answersFrom, ComboFields, type ComboDraft } from "@/components/common/combo/ComboFields";
import { PhoneField } from "@/components/common/form/PhoneField";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { loadBookingDetails } from "@/lib/account/account-data";
import { api } from "@/lib/api/client";
import { checkAnswers, type ComboSnapshot } from "@/lib/combos/combo";
import { completePhone, emptyPhone, phoneDraft } from "@/lib/phone/phone";
import { cn } from "@/lib/utils/cn";
import type { AccountContent, BookingAsks, BookingDetailsInput, Locale, PhoneDraft, PublicBooking, UiDictionary } from "@/types";

type EditBookingDetailsProps = {
  bookingId: string;
  content: AccountContent["account"]["bookings"]["edit"];
  formLabels: UiDictionary["tools"]["form"];
  phoneLabels: UiDictionary["phone"];
  locale: Locale;
  token: string;
  onSaved: (booking: PublicBooking) => void;
  onClose: () => void;
};

type Draft = {
  asks: BookingAsks;
  birth: BirthDraft;
  partner: BirthDraft;
  address: string;
  question: string;
  phone: PhoneDraft;
  /** A combo: its form as booked, and the answers. */
  combo: ComboSnapshot | null;
  answers: ComboDraft;
};

const errorClass = "mt-1.5 text-xs text-red-700 dark:text-red-300";
const textareaClass = cn(fieldClass, "min-h-24 resize-y leading-relaxed");

/** What the booking's form asked for, read from what was shared (the backend checks it against the consultation). */
const asksOf = (details: BookingDetailsInput): BookingAsks =>
  details.partner ? "couple" : details.birth ? "birth" : details.address ? "property" : "question";

const draftOf = (details: BookingDetailsInput, phone: string, combo: ComboSnapshot | null): Draft => ({
  asks: asksOf(details),
  birth: details.birth ? { ...details.birth } : emptyBirth(),
  partner: details.partner ? { ...details.partner } : emptyBirth(),
  address: details.address ?? "",
  question: details.question ?? "",
  phone: phone ? phoneDraft(phone) : emptyPhone(),
  combo,
  answers: combo ? ((details.answers ?? {}) as ComboDraft) : {},
});

/** The draft as the booking's details, or null while something it needs is missing. */
const detailsOf = (draft: Draft): BookingDetailsInput | null => {
  if (draft.combo) {
    const checked = checkAnswers(draft.combo.form, answersFrom(draft.answers));
    return checked.ok ? { answers: checked.answers } : null;
  }
  const birth = completeBirth(draft.birth);
  const partner = completeBirth(draft.partner);
  const note = draft.question.trim() || undefined;
  switch (draft.asks) {
    case "birth":
      return birth ? { birth, question: note } : null;
    case "couple":
      return birth && partner ? { birth, partner, question: note } : null;
    case "property":
      return draft.address.trim() ? { address: draft.address.trim(), question: note } : null;
    case "question":
      return note ? { question: note } : null;
  }
};

/**
 * Changing a booking's details before the session, on the account page:
 * what the form asked for (birth details, both people's, the property or the
 * question; a combo's own questions), anything else for Siddhesh, and the
 * WhatsApp number. Saving
 * tells Siddhesh (an email, and a note on the booking). The time changes
 * through WhatsApp, as before.
 */
export function EditBookingDetails({ bookingId, content, formLabels, phoneLabels, locale, token, onSaved, onClose }: EditBookingDetailsProps) {
  const ids = { address: useId(), question: useId(), phone: useId() };
  const [draft, setDraft] = useState<Draft | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState(false);

  useEffect(() => {
    let active = true;
    loadBookingDetails(bookingId).then(
      ({ details, phone, combo }) => active && setDraft(draftOf(details, phone, combo)),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [bookingId]);

  if (failed) {
    return (
      <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
        {content.error}
      </p>
    );
  }
  if (!draft) {
    return (
      <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted">
        <Loader2 className="size-4 animate-spin text-accent-ink" aria-hidden />
        {content.loading}
      </p>
    );
  }

  const set = (change: Partial<Draft>) => {
    setDraft({ ...draft, ...change });
    setProblem(false);
  };
  const details = detailsOf(draft);
  const phone = completePhone(draft.phone);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!details || !phone) return;
    setBusy(true);
    setProblem(false);
    try {
      const result = await api.updateBookingDetails(bookingId, { details, phone }, token);
      onSaved(result.booking);
    } catch {
      setProblem(true);
    } finally {
      setBusy(false);
    }
  };

  const textField = (id: string, label: string, value: string, onChange: (value: string) => void, required: boolean, max: number) => (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <textarea id={id} value={value} onChange={(event) => onChange(event.target.value)} maxLength={max} rows={3} aria-invalid={(tried && required && !value.trim()) || undefined} className={textareaClass} />
      {tried && required && !value.trim() ? <p className={errorClass}>{content.required}</p> : null}
    </div>
  );

  return (
    <form onSubmit={save} className="mt-3 space-y-5 rounded-2xl border border-accent-ink/25 bg-accent/[0.05] p-4">
      <div>
        <p className="font-display text-lg font-semibold text-fg">{content.title}</p>
        <p className={hintClass}>{content.text}</p>
      </div>

      {draft.combo ? (
        <ComboFields
          form={draft.combo.form}
          value={draft.answers}
          onChange={(answers) => set({ answers })}
          labels={{ form: formLabels, required: content.required, optional: content.optional, filled: content.filled }}
          locale={locale}
          showErrors={tried}
        />
      ) : null}
      {draft.combo ? null : draft.asks === "birth" ? <BirthFields value={draft.birth} onChange={(birth) => set({ birth })} labels={formLabels} locale={locale} showErrors={tried} /> : null}
      {draft.asks === "couple"
        ? (
            [
              [formLabels.boy, draft.birth, (birth: BirthDraft) => set({ birth })],
              [formLabels.girl, draft.partner, (partner: BirthDraft) => set({ partner })],
            ] as const
          ).map(([label, value, onChange]) => (
            <fieldset key={label} className="min-w-0 rounded-2xl border border-border p-4">
              <legend className="px-1 font-display font-semibold text-fg">{label}</legend>
              <BirthFields value={value} onChange={onChange} labels={formLabels} locale={locale} showErrors={tried} compact />
            </fieldset>
          ))
        : null}
      {draft.asks === "property" ? textField(ids.address, content.address, draft.address, (address) => set({ address }), true, 500) : null}
      {draft.combo ? null : textField(ids.question, draft.asks === "question" ? content.question : content.note, draft.question, (question) => set({ question }), draft.asks === "question", 1000)}

      <div>
        <label htmlFor={ids.phone} className={labelClass}>
          {content.phone}
        </label>
        <PhoneField id={ids.phone} value={draft.phone} onChange={(value) => set({ phone: value })} labels={phoneLabels} locale={locale} showErrors={tried} />
      </div>

      {problem ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {content.error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
          {busy ? content.saving : content.save}
        </Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
          {content.close}
        </Button>
      </div>
    </form>
  );
}
