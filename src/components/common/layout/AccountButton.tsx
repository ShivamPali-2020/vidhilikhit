"use client";

import { UserRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { useMe } from "@/hooks/use-me";
import { fillTemplate } from "@/lib/format";
import { localizedHref } from "@/lib/i18n/paths";
import { cn } from "@/lib/utils/cn";
import type { Locale, UiDictionary } from "@/types";
import { LocalizedLink } from "../LocalizedLink";

type AccountButtonProps = {
  locale: Locale;
  dict: UiDictionary;
  className?: string;
};

/**
 * The header's way to the account: a person icon, or once signed in, a gold
 * circle with the person's initial (their name in its tooltip).
 */
export function AccountButton({ locale, dict, className }: AccountButtonProps) {
  const me = useMe();
  const pathname = usePathname();
  const label = me?.firstName ? `${fillTemplate(dict.menu.greeting, { name: me.firstName })} · ${dict.menu.myAccount}` : dict.nav.account;

  return (
    <LocalizedLink
      href="/account/"
      locale={locale}
      aria-label={label}
      title={label}
      aria-current={pathname.startsWith(localizedHref(locale, "/account/")) ? "page" : undefined}
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent aria-[current=page]:text-accent-ink",
        className,
      )}
    >
      {me ? (
        <span className="grid size-8 place-items-center rounded-full bg-brand-gold font-display text-sm font-bold text-brand-indigo ring-2 ring-brand-gold/30 motion-safe:animate-rise motion-safe:[animation-duration:400ms]">
          {me.initial}
        </span>
      ) : (
        <UserRound className="size-5" aria-hidden />
      )}
    </LocalizedLink>
  );
}
