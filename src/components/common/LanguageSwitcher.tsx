"use client";

import { Check, ChevronDown, Languages } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { i18nConfig } from "@/config/i18n.config";
import { switchLocaleInPath } from "@/lib/i18n/paths";
import { cn } from "@/lib/utils/cn";
import type { Locale } from "@/types";
import { EASE_OUT_SOFT } from "./motion/presets";

type LanguageSwitcherProps = {
  locale: Locale;
  /** Accessible name, e.g. "Language". */
  label: string;
  className?: string;
};

/** Remembers the choice so `/` sends the visitor straight to their language next time. */
const rememberLocale = (locale: Locale) => {
  try {
    window.localStorage.setItem(i18nConfig.storageKey, locale);
  } catch {
    // Storage can be blocked (private mode); the switch still works without it.
  }
};

/**
 * Compact language menu (EN / हिं / मरा). Switching keeps the visitor on the
 * same page in the new language.
 */
export function LanguageSwitcher({ locale, label, className }: LanguageSwitcherProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  // Close on outside click or Escape while the menu is open.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`${label}: ${i18nConfig.settings[locale].label}`}
        className={cn(
          "inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-fg transition-colors",
          "hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        )}
      >
        <Languages className="size-4" aria-hidden />
        <span>{i18nConfig.settings[locale].shortLabel}</span>
        <ChevronDown
          className={cn("size-3.5 transition-transform duration-300", open && "rotate-180")}
          aria-hidden
        />
      </button>

      <AnimatePresence>
        {open ? (
          <m.ul
            id={menuId}
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.2, ease: EASE_OUT_SOFT }}
            className="absolute right-0 top-full z-50 mt-2 min-w-40 origin-top-right overflow-hidden rounded-2xl border border-border bg-surface p-1.5 shadow-xl shadow-black/10"
          >
            {i18nConfig.locales.map((option) => {
              const active = option === locale;
              return (
                <li key={option}>
                  {/* A full page load, so the new language's fonts and `lang` attribute apply cleanly. */}
                  <a
                    href={switchLocaleInPath(pathname, option)}
                    hrefLang={option}
                    lang={option}
                    aria-current={active ? "true" : undefined}
                    onClick={() => rememberLocale(option)}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                      active ? "bg-subtle font-semibold text-fg" : "text-muted hover:bg-subtle hover:text-fg",
                    )}
                  >
                    {i18nConfig.settings[option].label}
                    {active ? <Check className="size-4 text-accent-ink" aria-hidden /> : null}
                  </a>
                </li>
              );
            })}
          </m.ul>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
