"use client";

import { ArrowRight, Heart, Sparkles, Sun, type LucideIcon } from "lucide-react";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { rashiSlugs } from "@/config/horoscope.config";
import { useMe } from "@/hooks/use-me";
import { writeBirth } from "@/lib/astro/birth-link";
import { at } from "@/lib/utils/at";
import type { AccountContent, BirthDetails, Locale } from "@/types";

type AccountForYouProps = {
  birth: BirthDetails | null;
  content: AccountContent["account"]["forYou"];
  /** Rashi names in this language, Mesh first. */
  rashiNames: string[];
  locale: Locale;
  /** Switches to the details tab when birth details aren't saved yet. */
  onAddBirth?: () => void;
};

/**
 * "For you": the person's rashi (from the birth details in their profile)
 * with a tap to today's reading for it, their own Kundli and Kundli Milan.
 * Without birth details it points to the profile form instead.
 */
export function AccountForYou({ birth, content, rashiNames, locale, onAddBirth }: AccountForYouProps) {
  const me = useMe();
  const moonSign = birth ? (me?.moonSign ?? null) : null;

  const kundliHref = (() => {
    if (!birth) return "/kundli/";
    const params = new URLSearchParams();
    writeBirth(params, birth);
    return `/kundli/#${params.toString()}`;
  })();

  const links: { href: string; label: string; Icon: LucideIcon }[] =
    moonSign === null
      ? []
      : [
          { href: `/horoscope/today/${at(rashiSlugs, moonSign)}/`, label: content.today, Icon: Sun },
          { href: kundliHref, label: content.kundli, Icon: Sparkles },
          { href: "/kundli-matching/", label: content.milan, Icon: Heart },
        ];

  return (
    <section
      aria-labelledby="account-for-you"
      className="relative isolate flex h-full flex-col justify-between overflow-hidden rounded-[2rem] border border-border bg-surface p-5 md:p-6"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-20 -top-24 -z-10 size-64 rounded-full bg-[radial-gradient(closest-side,rgb(var(--c-accent)/0.22),transparent)]"
      />
      <div>
        <h2 id="account-for-you" className="font-display text-xl font-semibold text-fg md:text-2xl">
          {content.title}
        </h2>

        {moonSign === null ? (
          <div className="mt-4 rounded-2xl bg-subtle/80 p-4">
            <p className="text-sm leading-relaxed text-muted">{content.empty}</p>
            {onAddBirth ? (
              <button
                type="button"
                onClick={onAddBirth}
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {content.emptyCta}
                <ArrowRight className="size-4" aria-hidden />
              </button>
            ) : (
              <a
                href="#account-profile"
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink underline-offset-4 hover:underline"
              >
                {content.emptyCta}
                <ArrowRight className="size-4" aria-hidden />
              </a>
            )}
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-4 motion-safe:animate-rise">
            <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-brand-indigo text-brand-gold shadow-[0_12px_30px_-14px_rgb(var(--c-primary)/0.8)]">
              <RashiGlyph rashi={moonSign} className="size-9" />
            </span>
            <div className="min-w-0">
              <p className="text-sm text-muted">{content.rashi}</p>
              <p className="truncate font-display text-2xl font-semibold text-fg">{at(rashiNames, moonSign)}</p>
            </div>
          </div>
        )}
      </div>

      {links.length > 0 ? (
        <ul className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {links.map(({ href, label, Icon }) => (
            <li key={label}>
              <LocalizedLink
                href={href}
                locale={locale}
                className="group flex h-full items-center gap-2.5 rounded-2xl border border-border bg-bg px-3.5 py-3 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Icon className="size-4 shrink-0 text-accent-ink" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                <ArrowRight
                  className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </LocalizedLink>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
