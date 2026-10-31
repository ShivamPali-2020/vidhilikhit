"use client";

import { ChevronDown } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { i18nConfig } from "@/config/i18n.config";
import { siteConfig } from "@/config/site.config";
import { fillTemplate } from "@/lib/format";
import { PHONE_COUNTRIES } from "@/lib/phone/countries";
import { completePhone, digitsHint, flagOf, phoneCountry, splitInternational } from "@/lib/phone/phone";
import type { Locale, PhoneCountry, PhoneDraft, UiDictionary } from "@/types";

type PhoneFieldProps = {
  /** The number box's id, for its label. */
  id: string;
  value: PhoneDraft;
  onChange: (value: PhoneDraft) => void;
  labels: UiDictionary["phone"];
  locale: Locale;
  placeholder?: string;
  /** Show the "check the number" line now (the form tried to save), not only after leaving the field. */
  showErrors?: boolean;
};

/**
 * A phone number with its country code: the flag and code in front (the
 * phone's own country list; the usual countries first), then the number.
 * Typing or pasting "+44…" picks the country by itself, so autofill and
 * copied numbers just work. Save `completePhone(value)`.
 */
export function PhoneField({ id, value, onChange, labels, locale, placeholder, showErrors }: PhoneFieldProps) {
  const errorId = useId();
  const [left, setLeft] = useState(false);
  const country = phoneCountry(value.country);

  const { popular, all, nameOf } = useMemo(() => {
    const names = new Intl.DisplayNames([i18nConfig.settings[locale].intl], { type: "region", fallback: "code" });
    const name = (iso: string) => names.of(iso) ?? iso;
    const option = ([iso, code]: PhoneCountry) => ({ value: iso, label: `${flagOf(iso)} ${name(iso)} (+${code})` });
    const collator = new Intl.Collator(i18nConfig.settings[locale].intl);
    const byName = [...PHONE_COUNTRIES].sort((a, b) => collator.compare(name(a[0]), name(b[0])));
    return {
      popular: siteConfig.phoneCountries.popular.map((iso) => option(phoneCountry(iso))),
      all: byName.map(option),
      nameOf: name,
    };
  }, [locale]);

  const invalid = (left || showErrors) && completePhone(value) === null;

  const type = (text: string) => {
    const typed = text.replace(/[^\d+() -]/g, "");
    onChange(splitInternational(typed, value.country) ?? { ...value, number: typed });
  };

  return (
    <>
      <div
        data-invalid={invalid}
        className="mt-1.5 flex h-12 w-full overflow-hidden rounded-2xl border border-border bg-bg transition-colors focus-within:border-accent-ink focus-within:ring-2 focus-within:ring-accent/40 data-[invalid=true]:border-red-600 dark:data-[invalid=true]:border-red-400"
      >
        <div className="relative flex shrink-0 items-center gap-1.5 border-r border-border pl-3.5 pr-2 text-fg transition-colors hover:bg-subtle">
          <span aria-hidden>{flagOf(country[0])}</span>
          <span className="tabular-nums">+{country[1]}</span>
          <ChevronDown className="size-4 text-muted" aria-hidden />
          {/* The phone's own picker, laid invisibly over the flag and code. */}
          <select
            aria-label={labels.country}
            value={country[0]}
            onChange={(event) => onChange({ ...value, country: event.target.value })}
            className="absolute inset-0 cursor-pointer appearance-none text-base opacity-0 dark:[color-scheme:dark]"
          >
            <optgroup label={labels.popular}>
              {popular.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
            <optgroup label={labels.all}>
              {all.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={value.number}
          onChange={(event) => type(event.target.value)}
          onBlur={() => setLeft(true)}
          maxLength={20}
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          className="min-w-0 flex-1 bg-transparent px-3 text-base text-fg placeholder:text-muted/70 focus:outline-none"
        />
      </div>
      {invalid ? (
        <p id={errorId} className="mt-1.5 text-xs text-red-700 dark:text-red-300">
          {fillTemplate(labels.invalid, { country: nameOf(country[0]), digits: digitsHint(country[0]) })}
        </p>
      ) : null}
    </>
  );
}
