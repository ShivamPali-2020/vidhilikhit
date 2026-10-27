"use client";

import { ArrowRight, ChevronDown, ShieldCheck, Sparkles } from "lucide-react";
import { usePathname } from "next/navigation";
import { useId } from "react";
import { localizedHref } from "@/lib/i18n/paths";
import { cn } from "@/lib/utils/cn";
import type { Locale, NavItem, UiDictionary } from "@/types";
import { usePopover } from "../form/use-popover";
import { LocalizedLink } from "../LocalizedLink";
import { NAV_ICONS } from "./nav-icons";

type ToolsMenuProps = {
  locale: Locale;
  dict: UiDictionary;
  tools: NavItem[];
  /** The gold "Book Now" link, offered as the panel's last tile. */
  cta: NavItem | null;
  /** Classes of the header's other links, so this trigger looks the same. */
  linkClassName: string;
};

/**
 * "Free tools ▾" in the desktop header: one word in the bar instead of five,
 * opening a panel of tool tiles (icon, name, a line on what it does) with
 * booking as the last tile. Click to open; Escape or a click outside closes it.
 */
export function ToolsMenu({ locale, dict, tools, cta, linkClassName }: ToolsMenuProps) {
  const { open, setOpen, wrapperRef, triggerRef } = usePopover();
  const pathname = usePathname();
  const panelId = useId();
  const current = tools.some((tool) => pathname.startsWith(localizedHref(locale, tool.href)));

  return (
    <div ref={wrapperRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-current={current ? "page" : undefined}
        className={cn(linkClassName, "inline-flex items-center gap-1", open && "text-fg after:scale-x-100")}
      >
        {dict.nav.tools}
        <ChevronDown className={cn("size-4 transition-transform duration-300", open && "rotate-180")} aria-hidden />
      </button>

      {open ? (
        <div
          id={panelId}
          className="absolute left-1/2 top-full z-50 mt-4 w-[36rem] -translate-x-1/2 rounded-[1.75rem] border border-border bg-surface p-3 shadow-[0_30px_80px_-30px_rgb(var(--c-primary)/0.55)] motion-safe:animate-rise motion-safe:[animation-duration:300ms]"
        >
          <ul className="grid grid-cols-2 gap-1">
            {tools.map((tool, index) => {
              const Icon = tool.icon ? NAV_ICONS[tool.icon] : Sparkles;
              const hint = dict.menu.toolHints[tool.label as keyof UiDictionary["menu"]["toolHints"]];
              return (
                <li
                  key={tool.href}
                  className="motion-safe:animate-rise motion-safe:[animation-duration:400ms]"
                  // Computed per tile, so they arrive one after another.
                  style={{ animationDelay: `${index * 35}ms` }}
                >
                  <LocalizedLink
                    href={tool.href}
                    locale={locale}
                    onClick={() => setOpen(false)}
                    aria-current={pathname.startsWith(localizedHref(locale, tool.href)) ? "page" : undefined}
                    className="group flex items-start gap-3 rounded-2xl p-3 transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent aria-[current=page]:bg-subtle"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-indigo text-brand-gold transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-fg">{dict.nav[tool.label]}</span>
                      {hint ? <span className="block text-sm text-muted">{hint}</span> : null}
                    </span>
                  </LocalizedLink>
                </li>
              );
            })}
            {cta ? (
              <li className="motion-safe:animate-rise motion-safe:[animation-delay:175ms] motion-safe:[animation-duration:400ms]">
                <LocalizedLink
                  href={cta.href}
                  locale={locale}
                  onClick={() => setOpen(false)}
                  className="group flex h-full items-center justify-between gap-3 rounded-2xl bg-brand-indigo p-3 pl-4 text-brand-ivory ring-1 ring-brand-gold/25 transition-colors hover:bg-brand-indigo/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span>
                    <span className="block font-semibold">{dict.nav[cta.label]}</span>
                    <span className="block text-sm text-brand-lavender">{dict.menu.talk}</span>
                  </span>
                  <ArrowRight className="size-5 shrink-0 text-brand-gold transition-transform group-hover:translate-x-1" aria-hidden />
                </LocalizedLink>
              </li>
            ) : null}
          </ul>
          <p className="mt-2 flex items-center gap-2 border-t border-border px-3 pb-1 pt-3 text-xs text-muted">
            <ShieldCheck className="size-4 shrink-0 text-accent-ink" aria-hidden />
            {dict.menu.toolsNote}
          </p>
        </div>
      ) : null}
    </div>
  );
}
