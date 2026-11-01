import Link from "next/link";
import type { ComponentProps } from "react";
import { localizedHref } from "@/lib/i18n/paths";
import { isPathOn } from "@/lib/navigation";
import type { Locale } from "@/types";

type LocalizedLinkProps = Omit<ComponentProps<"a">, "href"> & {
  /** Language-free site path (`/kundli/`), `#anchor`, or external `https:`/`tel:`/`mailto:` link. */
  href: string;
  locale: Locale;
};

/**
 * A link that works with content-written hrefs: site paths get the current
 * language prefix and client-side navigation; external links open in a new tab.
 * A link to a page switched off in the dashboard keeps its words but stops
 * being a link (`ButtonLink` hides altogether).
 */
export function LocalizedLink({ href, locale, ...props }: LocalizedLinkProps) {
  if (!isPathOn(href)) {
    const { children, className } = props;
    return <span className={className}>{children}</span>;
  }
  if (href.startsWith("/")) {
    return <Link href={localizedHref(locale, href)} {...props} />;
  }
  const opensNewTab = href.startsWith("https://");
  return (
    <a
      href={href}
      {...(opensNewTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...props}
    />
  );
}
