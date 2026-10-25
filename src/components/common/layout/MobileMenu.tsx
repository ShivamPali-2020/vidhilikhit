"use client";

import { Menu, MessageCircle, Phone, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { i18nConfig } from "@/config/i18n.config";
import { siteConfig } from "@/config/site.config";
import { whatsappHref } from "@/lib/booking";
import { switchLocaleInPath } from "@/lib/i18n/paths";
import { rememberLocale } from "@/lib/i18n/remember-locale";
import { cn } from "@/lib/utils/cn";
import type { Locale, NavItem, UiDictionary } from "@/types";
import { ButtonLink, buttonClasses } from "../Button";
import { LocalizedLink } from "../LocalizedLink";
import { Logo } from "../logo/Logo";
import { StarField } from "../StarField";
import { ThemeToggle } from "../ThemeToggle";

type MobileMenuProps = {
  locale: Locale;
  dict: UiDictionary;
  links: NavItem[];
  extras: NavItem[];
  cta: NavItem | null;
};

/**
 * Full-screen menu for phones and tablets (the header's links are hidden below
 * `lg`). Built on `<dialog>`, so the browser handles focus, Escape and hiding
 * the page behind it from screen readers.
 */
export function MobileMenu({ locale, dict, links, extras, cta }: MobileMenuProps) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const close = () => setOpen(false);

  // Keep the dialog and page scrolling in step with `open`.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    document.documentElement.classList.toggle("overflow-hidden", open);
    return () => document.documentElement.classList.remove("overflow-hidden");
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={dict.a11y.openMenu}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex size-10 items-center justify-center rounded-full text-fg transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:hidden"
      >
        <Menu className="size-5" aria-hidden />
      </button>

      <dialog
        ref={dialogRef}
        onClose={close}
        aria-label={dict.menu.title}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-bg text-fg backdrop:bg-transparent open:flex open:flex-col"
      >
        <StarField className="-z-10 opacity-60" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-80 bg-[radial-gradient(70%_60%_at_50%_0%,rgb(var(--c-accent)/0.18),transparent_70%)]"
        />

        <div className="flex h-16 shrink-0 items-center justify-between px-4 sm:px-6">
          <Logo variant="lockup" className="h-8 w-auto" />
          <button
            type="button"
            onClick={close}
            aria-label={dict.a11y.closeMenu}
            className="inline-flex size-10 items-center justify-center rounded-full text-fg transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <nav aria-label={dict.a11y.mainNavigation} className="flex-1 px-4 pb-6 pt-4 sm:px-6">
          <ul className="space-y-1">
            {links.map((item, index) => (
              <li
                key={item.href}
                className="motion-safe:animate-rise"
                // Computed per item, so links cascade in one after another.
                style={{ animationDelay: `${60 + index * 50}ms` }}
              >
                <LocalizedLink
                  href={item.href}
                  locale={locale}
                  onClick={close}
                  aria-current={pathname.endsWith(item.href) ? "page" : undefined}
                  className="block rounded-xl py-2 font-display text-3xl font-semibold text-fg transition-colors hover:text-accent-ink aria-[current=page]:text-accent-ink"
                >
                  {dict.nav[item.label]}
                </LocalizedLink>
              </li>
            ))}
          </ul>

          {extras.length > 0 ? (
            <ul className="mt-6 flex flex-wrap gap-2 motion-safe:animate-rise motion-safe:[animation-delay:300ms]">
              {extras.map((item) => (
                <li key={item.href}>
                  <LocalizedLink
                    href={item.href}
                    locale={locale}
                    onClick={close}
                    className="inline-flex h-10 items-center rounded-full border border-border bg-surface/70 px-4 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50"
                  >
                    {dict.nav[item.label]}
                  </LocalizedLink>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-8 rounded-3xl border border-border bg-surface/80 p-5 motion-safe:animate-rise motion-safe:[animation-delay:360ms]">
            <p className="font-display text-xl font-semibold">{dict.menu.talk}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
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
            {cta ? (
              <ButtonLink href={cta.href} locale={locale} onClick={close} className="mt-2 w-full">
                {dict.nav[cta.label]}
              </ButtonLink>
            ) : null}
          </div>
        </nav>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-4 sm:px-6">
          <ul aria-label={dict.language.label} className="flex gap-1">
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
                    "inline-flex h-10 items-center rounded-full px-3 text-sm font-medium transition-colors",
                    option === locale ? "bg-subtle text-fg" : "text-muted hover:text-fg",
                  )}
                >
                  {i18nConfig.settings[option].label}
                </a>
              </li>
            ))}
          </ul>
          <ThemeToggle labels={dict.theme} />
        </div>
      </dialog>
    </>
  );
}
