"use client";

import { Check, Loader2 } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { BirthFields, completeBirth, emptyBirth, type BirthDraft } from "@/components/common/astro/BirthFields";
import { Button } from "@/components/common/Button";
import { answersFrom, ComboFields, type ComboDraft } from "@/components/common/combo/ComboFields";
import { PhoneField } from "@/components/common/form/PhoneField";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { loadBookingDetails } from "@/lib/account/account-data";
import { checkAnswers, type ComboSnapshot } from "@/lib/combos/combo";
import { completePhone, emptyPhone, phoneDraft } from "@/lib/phone/phone";
import { cn } from "@/lib/utils/cn";
import type { AccountContent, BookingAsks, BookingDetailsInput, ComboFormItem, Locale, PhoneDraft, UiDictionary } from "@/types";

type EditBookingDetailsProps = {
  bookingId: string;
  content: AccountContent["account"]["bookings"]["edit"];
  formLabels: UiDictionary["tools"]["form"];
  phoneLabels: UiDictionary["phone"];
  locale: Locale;
  /** Saves what was changed (it throws when the backend refuses). */
  onSubmit: (body: { details: BookingDetailsInput; phone: string }) => Promise<void>;
  onClose: () => void;
  /**
   * The dashboard's editor: the consultation's own form (`asks`), nothing
   * required (like New booking), and no WhatsApp number (owners change
   * contact details on the client's page).
   */
  team?: { asks: BookingAsks };
};

type Draft = {
  asks: BookingAsks;
  birth: BirthDraft;
  partner: BirthDraft;
  address: string;
  question: string;
  phone: PhoneDraft;
  /** A combo: its form as booked; a single consultation: its extra questions as booked. And the answers to either. */
  combo: ComboSnapshot | null;
  questions: ComboFormItem[] | null;
  answers: ComboDraft;
};

const errorClass = "mt-1.5 text-xs text-red-700 dark:text-red-300";
const textareaClass = cn(fieldClass, "min-h-24 resize-y leading-relaxed");

/** What the booking's form asked for, read from what was shared (the backend checks it against the consultation). */
const asksOf = (details: BookingDetailsInput): BookingAsks =>
  details.partner ? "couple" : details.birth ? "birth" : details.address ? "property" : "question";

const draftOf = (details: BookingDetailsInput, phone: string, combo: ComboSnapshot | null, questions: ComboFormItem[] | null, asks?: BookingAsks): Draft => ({
  asks: asks ?? asksOf(details),
  birth: details.birth ? { ...details.birth } : emptyBirth(),
  partner: details.partner ? { ...details.partner } : emptyBirth(),
  address: details.address ?? "",
  question: details.question ?? "",
  phone: phone ? phoneDraft(phone) : emptyPhone(),
  combo,
  questions,
  answers: combo || questions ? ((details.answers ?? {}) as ComboDraft) : {},
});

/** Birth details started but not finished (the team may leave them empty, not half done). */
const halfBirth = (draft: BirthDraft) => !completeBirth(draft) && Boolean(draft.name.trim() || draft.date || draft.place);

/** The draft as the booking's details, or null while something it needs is missing (`optional`: only what's half done). */
const detailsOf = (draft: Draft, optional: boolean): BookingDetailsInput | null => {
  if (draft.combo) {
    const checked = checkAnswers(draft.combo.form, answersFrom(draft.answers), { requireAll: !optional });
    return checked.ok ? { answers: checked.answers } : null;
  }
  const own = ownDetailsOf(draft, optional);
  if (!own || !draft.questions) return own;
  const extra = checkAnswers(draft.questions, answersFrom(draft.answers), { requireAll: !optional });
  return extra.ok ? { ...own, ...(Object.keys(extra.answers).length > 0 ? { answers: extra.answers } : {}) } : null;
};

/** The built-in form's part of the details (a single consultation's), or null while something it needs is missing. */
const ownDetailsOf = (draft: Draft, optional: boolean): BookingDetailsInput | null => {
  const birth = completeBirth(draft.birth);
  const partner = completeBirth(draft.partner);
  const note = draft.question.trim() || undefined;
  if (optional) {
    if (halfBirth(draft.birth) || (draft.asks === "couple" && halfBirth(draft.partner))) return null;
    const address = draft.asks === "property" ? draft.address.trim() || undefined : undefined;
    return { ...(birth && draft.asks !== "property" && draft.asks !== "question" ? { birth } : {}), ...(partner && draft.asks === "couple" ? { partner } : {}), ...(address ? { address } : {}), ...(note ? { question: note } : {}) };
  }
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
 * question, then any extra questions it was booked with; a combo's own
 * questions), anything else for Siddhesh, and the
 * WhatsApp number. Saving
 * tells Siddhesh (an email, and a note on the booking). The time changes
 * through WhatsApp, as before. The dashboard uses it too (`team`), to
 * correct or add what a client shared.
 */
export function EditBookingDetails({ bookingId, content, formLabels, phoneLabels, locale, onSubmit, onClose, team }: EditBookingDetailsProps) {
  const ids = { address: useId(), question: useId(), phone: useId() };
  const [draft, setDraft] = useState<Draft | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState(false);

  useEffect(() => {
    let active = true;
    loadBookingDetails(bookingId).then(
      ({ details, phone, combo, questions }) => active && setDraft(draftOf(details, phone, combo, questions, team?.asks)),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [bookingId, team?.asks]);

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
  const details = detailsOf(draft, Boolean(team));
  // The team's editor leaves the number as it is.
  const phone = team ? "" : completePhone(draft.phone);
  // What's shown as missing: everything the form needs, or for the team only what's half done.
  const birthErrors = (value: BirthDraft) => tried && (!team || halfBirth(value));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!details || (!team && !phone)) return;
    setBusy(true);
    setProblem(false);
    try {
      await onSubmit({ details, phone: phone ?? "" });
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
      <textarea id={id} value={value} onChange={(event) => onChange(event.target.value)} maxLength={max} rows={3} aria-invalid={(tried && required && !team && !value.trim()) || undefined} className={textareaClass} />
      {tried && required && !team && !value.trim() ? <p className={errorClass}>{content.required}</p> : null}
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
          allOptional={Boolean(team)}
        />
      ) : null}
      {draft.combo ? null : draft.asks === "birth" ? <BirthFields value={draft.birth} onChange={(birth) => set({ birth })} labels={formLabels} locale={locale} showErrors={birthErrors(draft.birth)} /> : null}
      {draft.asks === "couple"
        ? (
            [
              [formLabels.boy, draft.birth, (birth: BirthDraft) => set({ birth })],
              [formLabels.girl, draft.partner, (partner: BirthDraft) => set({ partner })],
            ] as const
          ).map(([label, value, onChange]) => (
            <fieldset key={label} className="min-w-0 rounded-2xl border border-border p-4">
              <legend className="px-1 font-display font-semibold text-fg">{label}</legend>
              <BirthFields value={value} onChange={onChange} labels={formLabels} locale={locale} showErrors={birthErrors(value)} compact />
            </fieldset>
          ))
        : null}
      {draft.asks === "property" ? textField(ids.address, content.address, draft.address, (address) => set({ address }), true, 500) : null}
      {draft.questions ? (
        <fieldset className="min-w-0 rounded-2xl border border-border p-4">
          <legend className="px-1 font-display font-semibold text-fg">{content.extra}</legend>
          <ComboFields
            form={draft.questions}
            value={draft.answers}
            onChange={(answers) => set({ answers })}
            labels={{ form: formLabels, required: content.required, optional: content.optional, filled: content.filled }}
            locale={locale}
            showErrors={tried}
            allOptional={Boolean(team)}
          />
        </fieldset>
      ) : null}
      {draft.combo ? null : textField(ids.question, draft.asks === "question" ? content.question : content.note, draft.question, (question) => set({ question }), draft.asks === "question", 1000)}

      {team ? null : (
        <div>
          <label htmlFor={ids.phone} className={labelClass}>
            {content.phone}
          </label>
          <PhoneField id={ids.phone} value={draft.phone} onChange={(value) => set({ phone: value })} labels={phoneLabels} locale={locale} showErrors={tried} />
        </div>
      )}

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
