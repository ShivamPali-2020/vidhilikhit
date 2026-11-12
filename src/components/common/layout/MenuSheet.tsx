"use client";

import { ArrowRight, CalendarCheck, ChevronRight, LayoutDashboard, Menu, MessageCircle, Phone, Sparkles, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { i18nConfig } from "@/config/i18n.config";
import { rashiSlugs } from "@/config/horoscope.config";
import { siteConfig } from "@/config/site.config";
import { useMe } from "@/hooks/use-me";
import { useMyRashi } from "@/hooks/use-my-rashi";
import { whatsappHref } from "@/lib/booking";
import { fillTemplate } from "@/lib/format";
import { localizedHref, switchLocaleInPath } from "@/lib/i18n/paths";
import { rememberLocale } from "@/lib/i18n/remember-locale";
import { at } from "@/lib/utils/at";
import { cn } from "@/lib/utils/cn";
import type { Locale, NavItem, UiDictionary } from "@/types";
import { InstallApp } from "../app/InstallApp";
import { buttonClasses } from "../Button";
import { LocalizedLink } from "../LocalizedLink";
import { ThemeToggle } from "../ThemeToggle";
import { onOpenMenu } from "./menu-events";
import { NAV_ICONS } from "./nav-icons";

type MenuSheetProps = {
  locale: Locale;
  dict: UiDictionary;
  tools: NavItem[];
  extras: NavItem[];
  cta: NavItem | null;
  /** Rashi names in this language, Mesh first (the signed-in "your rashi today" link). */
  rashiNames: string[];
  /** Where the header's menu button shows (phones open the sheet from the tab bar instead). */
  triggerClassName?: string;
};

/** Small heading over a group in the sheet; spaced capitals in English only (spacing breaks Devanagari). */
const groupLabel = "px-1 text-xs font-semibold text-muted [:lang(en)_&]:uppercase [:lang(en)_&]:tracking-[0.18em]";

/**
 * The menu, as a sheet instead of a full page: it slides up from the bottom on
 * phones (where thumbs are; the tab bar's "Menu" opens it) and in from the
 * right on tablets. It holds, top to bottom: the visitor (a greeting and their
 * rashi today, or "Sign in"), the free tools as tiles with booking last, more
 * links, WhatsApp and call, and language and theme.
 *
 * Built on `<dialog>`: the browser handles focus, Escape and hiding the page
 * from screen readers; a tap on the dimmed page closes it.
 */
export function MenuSheet({ locale, dict, tools, extras, cta, rashiNames, triggerClassName }: MenuSheetProps) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const me = useMe();
  const myRashi = useMyRashi().rashi;
  const close = () => setOpen(false);

  useEffect(() => onOpenMenu(() => setOpen(true)), []);

  // Keep the dialog and page scrolling in step with `open`.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    document.documentElement.classList.toggle("overflow-hidden", open);
    return () => document.documentElement.classList.remove("overflow-hidden");
  }, [open]);

  // A tap on the dimmed page lands on the dialog itself (the sheet's content is inside it).
  const onBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) close();
  };

  const isCurrent = (href: string) => (href === "/" ? false : pathname.startsWith(localizedHref(locale, href)));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={dict.a11y.openMenu}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(
          "size-10 items-center justify-center rounded-full text-fg transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          triggerClassName,
        )}
      >
        <Menu className="size-5" aria-hidden />
      </button>

      <dialog
        ref={dialogRef}
        onClose={close}
        onClick={onBackdrop}
        aria-label={dict.menu.title}
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-none w-full max-w-none border-0 bg-transparent p-0 text-fg backdrop:bg-brand-indigo/45 backdrop:backdrop-blur-[3px] md:inset-y-0 md:left-auto md:h-dvh md:w-[26rem]"
      >
        <div className="flex max-h-[88dvh] flex-col overflow-hidden rounded-t-[1.75rem] border-t border-border bg-bg shadow-[0_-30px_80px_-40px_rgb(var(--c-primary)/0.6)] motion-safe:animate-sheet-up md:h-full md:max-h-none md:rounded-l-[1.75rem] md:rounded-tr-none md:border-l md:border-t-0 md:motion-safe:animate-sheet-left">
          {/* The grab handle says "this slides"; the sheet closes with the X, Escape or a tap outside. */}
          <span aria-hidden className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border md:hidden" />

          <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-5 pt-3 sm:px-6 md:pt-6">
            <div className="flex items-start gap-3">
              {me ? (
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-gold font-display text-lg font-bold text-brand-indigo ring-4 ring-brand-gold/15">
                    {me.initial}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-semibold text-fg">
                      {me.firstName ? fillTemplate(dict.menu.greeting, { name: me.firstName }) : dict.menu.myAccount}
                    </p>
                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <LocalizedLink
                        href="/account/"
                        locale={locale}
                        onClick={close}
                        className="inline-flex items-center gap-1 text-sm font-medium text-accent-ink hover:underline"
                      >
                        {dict.menu.myAccount}
                        <ArrowRight className="size-3.5" aria-hidden />
                      </LocalizedLink>
                      {/* Siddhesh and his team: straight to the dashboard (English, no language in its address). */}
                      {me.staff ? (
                        <Link href="/dashboard/" onClick={close} className="inline-flex items-center gap-1 text-sm font-medium text-accent-ink hover:underline">
                          <LayoutDashboard className="size-3.5" aria-hidden />
                          {dict.menu.dashboard}
                        </Link>
                      ) : null}
                    </span>
                  </div>
                </div>
              ) : (
                <LocalizedLink
                  href="/account/"
                  locale={locale}
                  onClick={close}
                  className="group flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-border bg-surface px-3 py-2.5 transition-colors hover:border-accent-ink/40"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-subtle text-accent-ink">
                    <UserRound className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-fg">{dict.menu.signIn}</span>
                    <span className="block text-xs text-muted">{dict.menu.signInText}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                </LocalizedLink>
              )}
              <button
                type="button"
                onClick={close}
                aria-label={dict.a11y.closeMenu}
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-subtle text-fg transition-colors hover:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            {myRashi !== null ? (
              <LocalizedLink
                href={`/horoscope/today/${at(rashiSlugs, myRashi)}/`}
                locale={locale}
                onClick={close}
                className="group mt-3 flex items-center gap-3 rounded-2xl bg-brand-indigo px-4 py-3 text-brand-ivory ring-1 ring-brand-gold/20"
              >
                <RashiGlyph rashi={myRashi} className="size-6 shrink-0 text-brand-gold" />
                <span className="flex-1 text-sm font-medium">
                  {fillTemplate(dict.menu.rashiToday, { rashi: at(rashiNames, myRashi) })}
                </span>
                <ArrowRight className="size-4 shrink-0 text-brand-gold transition-transform group-hover:translate-x-0.5" aria-hidden />
              </LocalizedLink>
            ) : null}

            <nav aria-label={dict.a11y.mainNavigation} className="mt-6">
              <p className={groupLabel}>{dict.nav.tools}</p>
              <ul className="mt-2 grid grid-cols-3 gap-2">
                {tools.map((tool, index) => {
                  const Icon = tool.icon ? NAV_ICONS[tool.icon] : Sparkles;
                  return (
                    <li
                      key={tool.href}
                      className="motion-safe:animate-rise motion-safe:[animation-duration:500ms]"
                      // Computed per tile, so they arrive one after another.
                      style={{ animationDelay: `${80 + index * 40}ms` }}
                    >
                      <LocalizedLink
                        href={tool.href}
                        locale={locale}
                        onClick={close}
                        aria-current={isCurrent(tool.href) ? "page" : undefined}
                        className="flex h-full flex-col items-center gap-2 rounded-2xl border border-border bg-surface px-1.5 py-3 text-center text-[13px] font-medium leading-tight text-fg transition-colors hover:border-accent-ink/40 aria-[current=page]:border-accent-ink/60 aria-[current=page]:bg-accent/10"
                      >
                        <span className="grid size-11 place-items-center rounded-2xl bg-brand-indigo text-brand-gold">
                          <Icon className="size-5" aria-hidden />
                        </span>
                        {dict.nav[tool.label]}
                      </LocalizedLink>
                    </li>
                  );
                })}
                {cta ? (
                  <li
                    className="motion-safe:animate-rise motion-safe:[animation-duration:500ms]"
                    style={{ animationDelay: `${80 + tools.length * 40}ms` }}
                  >
                    <LocalizedLink
                      href={cta.href}
                      locale={locale}
                      onClick={close}
                      className="flex h-full flex-col items-center gap-2 rounded-2xl bg-brand-gold px-1.5 py-3 text-center text-[13px] font-semibold leading-tight text-brand-indigo transition-transform hover:-translate-y-0.5"
                    >
                      <span className="grid size-11 place-items-center rounded-2xl bg-brand-indigo text-brand-gold">
                        <CalendarCheck className="size-5" aria-hidden />
                      </span>
                      {dict.nav[cta.label]}
                    </LocalizedLink>
                  </li>
                ) : null}
              </ul>

              {extras.length > 0 ? (
                <>
                  <p className={cn(groupLabel, "mt-6")}>{dict.menu.more}</p>
                  <ul className="mt-1 grid grid-cols-2 gap-x-2">
                    {extras.map((item) => (
                      <li key={item.href}>
                        <LocalizedLink
                          href={item.href}
                          locale={locale}
                          onClick={close}
                          aria-current={isCurrent(item.href) ? "page" : undefined}
                          className="flex h-11 items-center justify-between gap-2 rounded-xl px-2 text-[15px] font-medium text-fg transition-colors hover:bg-subtle aria-[current=page]:text-accent-ink"
                        >
                          <span className="truncate">{dict.nav[item.label]}</span>
                          <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                        </LocalizedLink>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </nav>

            <div className="mt-5 rounded-2xl border border-border bg-surface p-3">
              <p className="px-1 text-sm font-semibold text-fg">{dict.menu.talk}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <a
                  href={whatsappHref(dict.booking.general)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(buttonClasses({ variant: "secondary" }), "w-full")}
                >
                  <MessageCircle className="size-4" aria-hidden />
                  {dict.footer.whatsapp}
                </a>
                <a href={`tel:${siteConfig.contact.phoneE164}`} className={cn(buttonClasses({ variant: "secondary" }), "w-full")}>
                  <Phone className="size-4" aria-hidden />
                  {dict.menu.call}
                </a>
              </div>
            </div>
            <InstallApp labels={dict.app} look="row" className="mt-3 border border-border bg-surface" />
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            <ul aria-label={dict.language.label} className="flex gap-1 rounded-full bg-subtle p-1">
              {i18nConfig.locales.map((option) => (
                <li key={option}>
                  {/* Full page load so the new language's fonts and `lang` apply cleanly. */}
                  <a
                    href={switchLocaleInPath(pathname, option)}
                    hrefLang={option}
                    lang={option}
                    aria-current={option === locale ? "true" : undefined}
                    onClick={() => rememberLocale(option)}
                    className={cn(
                      "inline-flex h-8 items-center rounded-full px-2.5 text-xs font-medium transition-colors sm:h-9 sm:px-3 sm:text-sm",
                      option === locale ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg",
                    )}
                  >
                    {i18nConfig.settings[option].label}
                  </a>
                </li>
              ))}
            </ul>
            <ThemeToggle labels={dict.theme} look="segmented" />
          </div>
        </div>
      </dialog>
    </>
  );
}
