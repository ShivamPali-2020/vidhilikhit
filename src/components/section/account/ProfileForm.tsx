"use client";

import { Check, Loader2, UserRound } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { BirthFields, completeBirth, emptyBirth, type BirthDraft } from "@/components/common/astro/BirthFields";
import { isEmptyDraft, saveDrafts } from "@/components/common/astro/saved-birth";
import { SAVED_KEYS } from "@/components/common/astro/use-saved-drafts";
import { Button } from "@/components/common/Button";
import { NativeSelect } from "@/components/common/form/NativeSelect";
import { PhoneField } from "@/components/common/form/PhoneField";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { updateProfile } from "@/lib/account/account-data";
import { completePhone, phoneDraft } from "@/lib/phone/phone";
import { cn } from "@/lib/utils/cn";
import type { AccountContent, AccountProfile, Gender, Locale, PhoneDraft, UiDictionary } from "@/types";

type ProfileFormProps = {
  profile: AccountProfile;
  content: AccountContent["account"]["profile"];
  formLabels: UiDictionary["tools"]["form"];
  phoneLabels: UiDictionary["phone"];
  locale: Locale;
  languages: { value: Locale; label: string }[];
  /** Called with the profile as saved. */
  onSaved: (profile: AccountProfile) => void;
};

const GENDERS: readonly Gender[] = ["male", "female"];

/**
 * The person's details: name, gender, WhatsApp number (with its country
 * code, saved as "+919876543210"), language for emails,
 * and their own birth details. Saving also fills this device's tool forms with
 * the birth details (the same entry Kundli, Manglik and the Quick Kundli card
 * use); gender tells Kundli Milan which side is theirs.
 */
export function ProfileForm({ profile, content, formLabels, phoneLabels, locale, languages, onSaved }: ProfileFormProps) {
  const ids = { name: useId(), gender: useId(), genderHint: useId(), phone: useId(), language: useId() };
  const [fullName, setFullName] = useState(profile.fullName);
  const [gender, setGender] = useState<Gender | null>(profile.gender);
  const [phone, setPhone] = useState<PhoneDraft>(() => phoneDraft(profile.phone));
  const [language, setLanguage] = useState<Locale>(profile.locale);
  const [birth, setBirth] = useState<BirthDraft>(profile.birthDetails ?? emptyBirth());
  const [showErrors, setShowErrors] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const edit = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    if (status !== "saving") setStatus("idle");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const birthDetails = isEmptyDraft(birth) ? null : completeBirth({ ...birth, name: fullName.trim() });
    const savedPhone = completePhone(phone);
    if ((!isEmptyDraft(birth) && !birthDetails) || savedPhone === null) {
      setShowErrors(true);
      return;
    }
    setStatus("saving");
    try {
      const changes = { fullName, phone: savedPhone, locale: language, birthDetails, gender };
      await updateProfile(profile.id, changes);
      if (birthDetails) saveDrafts(SAVED_KEYS.self, { self: birthDetails });
      onSaved({ ...profile, ...changes, fullName: fullName.trim() });
      setPhone(phoneDraft(savedPhone));
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  };

  return (
    <section aria-labelledby="account-profile" className="rounded-[2rem] border border-border bg-surface p-5 md:p-7">
      <h2 id="account-profile" className="flex items-center gap-2 font-display text-2xl font-semibold text-fg">
        <UserRound className="size-5 text-accent-ink" aria-hidden />
        {content.title}
      </h2>
      <p className="mt-1 text-sm text-muted">{content.text}</p>

      <form onSubmit={submit} className="mt-5 space-y-5" noValidate>
        <div>
          <label htmlFor={ids.name} className={labelClass}>
            {content.name}
          </label>
          <input
            id={ids.name}
            value={fullName}
            onChange={(event) => edit(setFullName)(event.target.value)}
            autoComplete="name"
            maxLength={80}
            className={fieldClass}
          />
        </div>
        <div>
          <p id={ids.gender} className={labelClass}>
            {content.gender}
          </p>
          <div
            role="group"
            aria-labelledby={ids.gender}
            aria-describedby={ids.genderHint}
            className="mt-1.5 grid h-12 grid-cols-2 gap-1 rounded-2xl border border-border bg-bg p-1"
          >
            {GENDERS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={gender === option}
                // A second tap clears it: gender is optional.
                onClick={() => edit(setGender)(gender === option ? null : option)}
                className={cn(
                  "rounded-xl text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  gender === option ? "bg-primary text-on-primary shadow-sm" : "text-muted hover:text-fg",
                )}
              >
                {content.genders[option]}
              </button>
            ))}
          </div>
          <p id={ids.genderHint} className={hintClass}>
            {content.genderHint}
          </p>
        </div>
        <div>
          <label htmlFor={ids.phone} className={labelClass}>
            {content.phone}
          </label>
          <PhoneField
            id={ids.phone}
            value={phone}
            onChange={edit(setPhone)}
            labels={phoneLabels}
            locale={locale}
            placeholder={content.phonePlaceholder}
            showErrors={showErrors}
          />
        </div>
        <div>
          <p id={ids.language} className={labelClass}>
            {content.language}
          </p>
          <NativeSelect
            label={content.language}
            value={language}
            options={languages}
            onChange={(value) => edit(setLanguage)(value as Locale)}
            className="mt-1.5"
          />
        </div>

        <fieldset className="min-w-0 border-t border-border pt-5">
          <legend className="sr-only">{content.birthTitle}</legend>
          <p className="font-display text-lg font-semibold text-fg">{content.birthTitle}</p>
          <p className={hintClass}>{content.birthText}</p>
          <div className="mt-4">
            <BirthFields
              value={birth}
              onChange={edit(setBirth)}
              labels={formLabels}
              locale={locale}
              showErrors={showErrors}
              withName={false}
              compact
            />
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" disabled={status === "saving"}>
            {status === "saving" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {status === "saving" ? content.saving : content.save}
          </Button>
          <p role="status" className="text-sm empty:hidden">
            {status === "saved" ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                <Check className="size-4" aria-hidden />
                {content.saved}
              </span>
            ) : status === "error" ? (
              <span className="text-red-700 dark:text-red-300">{content.error}</span>
            ) : null}
          </p>
        </div>
      </form>
    </section>
  );
}
