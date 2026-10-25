import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { Breadcrumbs as BreadcrumbsData, Locale } from "@/types";
import { LocalizedLink } from "./LocalizedLink";

type BreadcrumbsProps = BreadcrumbsData & { locale: Locale; className?: string };

/** "Home › Consultations › Career" trail; the last item is the current page. */
export function Breadcrumbs({ label, items, locale, className }: BreadcrumbsProps) {
  return (
    <nav aria-label={label} className={className}>
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1.5">
              {item.href && !last ? (
                <LocalizedLink href={item.href} locale={locale} className="transition-colors hover:text-fg">
                  {item.label}
                </LocalizedLink>
              ) : (
                <span aria-current={last ? "page" : undefined} className={cn(last && "text-fg")}>
                  {item.label}
                </span>
              )}
              {last ? null : <ChevronRight className="size-3.5 opacity-60" aria-hidden />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
