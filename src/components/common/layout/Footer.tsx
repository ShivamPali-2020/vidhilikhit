import { ArrowUpRight, BadgeCheck, Heart, Languages, Lock, Mail, MapPin, MessageCircle, Phone, ShieldCheck, Video, type LucideIcon } from "lucide-react";
import { isFeatureOn } from "@/config/features.config";
import { rashiSlugs } from "@/config/horoscope.config";
import { navigationConfig } from "@/config/navigation.config";
import { siteConfig } from "@/config/site.config";
import { whatsappHref } from "@/lib/booking";
import { fillTemplate } from "@/lib/format";
import { gatewayName, PUBLISHED_GATEWAY, trustGateway } from "@/lib/payments/names";
import { getSingleServices } from "@/lib/catalog/get-catalog";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { visibleNavItems } from "@/lib/navigation";
import { at } from "@/lib/utils/at";
import type { BadgeIcon, FooterBadge, Locale, UiDictionary } from "@/types";
import { InstallApp } from "../app/InstallApp";
import { Container } from "../Container";
import { LocalizedLink } from "../LocalizedLink";
import { Logo } from "../logo/Logo";
import { GatewayMark } from "../payments/GatewayMark";
import { StaggerGroup, StaggerItem } from "../motion/Stagger";

const BADGE_ICONS: Record<BadgeIcon, LucideIcon> = {
  lock: Lock,
  video: Video,
  shield: ShieldCheck,
  languages: Languages,
};

type FooterProps = {
  locale: Locale;
  dict: UiDictionary;
};

type FooterLink = { label: string; href: string };

/**
 * Site footer: brand, contact details (the `#contact` anchor: the firm
 * with its astrologer, then phone, WhatsApp, email and address), link columns
 * from `navigation.config.ts` (empty columns are skipped, so tool links appear
 * as the tools go live), "Get the app", trust badges, copyright and the "Made with love by"
 * credit (`siteConfig.credit`). (The GeoNames credit
 * for birth places is under the place field, where its data is used.)
 */
export async function Footer({ locale, dict }: FooterProps) {
  const names = await getAstroNames(locale);
  const { contact } = siteConfig;
  const { address } = contact;

  const contactItems: { icon: LucideIcon; label: string; value: string; detail?: string; href: string | null }[] = [
    {
      icon: BadgeCheck,
      label: dict.footer.business,
      value: siteConfig.practice,
      detail: `${dict.footer.astrologer}: ${siteConfig.astrologer.fullName}`,
      href: null,
    },
    { icon: Phone, label: dict.footer.phone, value: contact.phoneDisplay, href: `tel:${contact.phoneE164}` },
    { icon: MessageCircle, label: dict.footer.whatsapp, value: contact.phoneDisplay, href: whatsappHref(dict.booking.general) },
    { icon: Mail, label: dict.footer.email, value: contact.email, href: `mailto:${contact.email}` },
    {
      icon: MapPin,
      label: dict.footer.address,
      value: `${address.street}, ${address.city}, ${address.region} ${address.postalCode}`,
      href: null,
    },
  ];

  const columns = navigationConfig.footer.columns
    .map((column) => ({
      title: dict.footer.columns[column.title],
      links:
        column.links === "services"
          ? isFeatureOn("services")
            ? getSingleServices(locale).map<FooterLink>((service) => ({
                label: service.name,
                href: `/services/${service.slug}/`,
              }))
            : []
          : column.links === "rashis"
            ? isFeatureOn("horoscope")
              ? names.rashis.map<FooterLink>((rashi, index) => ({
                  label: rashi.name,
                  href: `/horoscope/today/${at(rashiSlugs, index)}/`,
                }))
              : []
            : visibleNavItems(column.links).map<FooterLink>((item) => ({
                label: dict.nav[item.label],
                href: item.href,
              })),
    }))
    .filter((column) => column.links.length > 0);

  const badges = navigationConfig.footer.badges.filter((badge: FooterBadge) => isFeatureOn(badge.feature));
  // "Made with love by {name}": the name is a link, wherever the language puts it.
  const [madeBefore = "", madeAfter = ""] = dict.footer.madeBy.split("{name}");

  return (
    <footer className="relative border-t border-border bg-subtle">
      <Container className="grid gap-12 py-16 md:grid-cols-[1.1fr_1fr] md:py-20">
        <div className="max-w-sm">
          <Logo variant="full" className="h-28 w-auto" />
          <p className="mt-6 font-display text-2xl text-fg">{dict.brand.tagline}</p>
          <InstallApp labels={dict.app} className="mt-6" />
          {siteConfig.social.length > 0 ? (
            <div className="mt-6">
              <p className="text-xs uppercase tracking-wider text-muted">{dict.footer.follow}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {siteConfig.social.map((profile) => (
                  <li key={profile.url}>
                    <a
                      href={profile.url}
                      target="_blank"
                      rel="noopener noreferrer me"
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50 hover:text-accent-ink"
                    >
                      {dict.footer.social[profile.platform as keyof typeof dict.footer.social] ?? profile.platform}
                      <ArrowUpRight className="size-3.5" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <section id="contact" aria-labelledby="footer-contact-heading" className="min-w-0 scroll-mt-28">
          <h2 id="footer-contact-heading" className="font-display text-2xl font-semibold text-fg">
            {dict.footer.contactHeading}
          </h2>
          <StaggerGroup className="mt-6 space-y-4">
            {contactItems.map(({ icon: Icon, label, value, detail, href }) => (
              <StaggerItem key={label} className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-accent-ink ring-1 ring-border">
                  <Icon className="size-4" aria-hidden />
                </span>
                {/* Long values (the email address) may break anywhere, so the smallest phones never scroll sideways. */}
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="block text-xs uppercase tracking-wider text-muted">{label}</span>
                  {href ? (
                    <LocalizedLink
                      href={href}
                      locale={locale}
                      className="text-fg underline-offset-4 transition-colors hover:text-accent-ink hover:underline"
                    >
                      {value}
                    </LocalizedLink>
                  ) : (
                    <span className="text-fg">{value}</span>
                  )}
                  {detail ? <span className="block text-sm text-muted">{detail}</span> : null}
                </span>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </section>
      </Container>

      {columns.length > 0 ? (
        <Container>
          <nav
            aria-label={dict.a11y.footerNavigation}
            className="grid grid-cols-2 gap-x-6 gap-y-10 border-t border-border py-12 md:grid-cols-3 lg:grid-cols-5"
          >
            {columns.map((column) => (
              <div key={column.title}>
                <h2 className="text-sm font-semibold text-fg">{column.title}</h2>
                <ul className="mt-4 space-y-2.5 text-sm">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <LocalizedLink
                        href={link.href}
                        locale={locale}
                        className="text-muted transition-colors hover:text-accent-ink"
                      >
                        {link.label}
                      </LocalizedLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </Container>
      ) : null}

      {badges.length > 0 ? (
        <Container>
          <ul className="flex flex-wrap gap-2 border-t border-border py-6">
            {badges.map((badge) => {
              const Icon = BADGE_ICONS[badge.icon];
              // Online payments with PhonePe name it ("Secure payments by PhonePe"); other gateways keep the generic words.
              const gateway = badge.label === "payments" ? trustGateway(PUBLISHED_GATEWAY) : null;
              return (
                <li
                  key={badge.label}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/70 px-3 py-1.5 text-xs font-medium text-muted"
                >
                  {gateway ? <GatewayMark id={gateway} /> : <Icon className="size-3.5 text-accent-ink" aria-hidden />}
                  {gateway ? fillTemplate(dict.footer.paymentsBy, { gateway: gatewayName(gateway) }) : dict.footer.badges[badge.label]}
                </li>
              );
            })}
          </ul>
        </Container>
      ) : null}

      <div className="border-t border-border">
        {/* Extra bottom/right padding keeps the floating WhatsApp button off the copyright line. */}
        <Container className="flex flex-col gap-x-6 gap-y-2 pb-24 pt-6 text-sm text-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:pr-20 md:pb-6">
          <p>
            © {new Date().getFullYear()} {siteConfig.name} · {siteConfig.practice}. {dict.footer.rights}
          </p>
          <p>{dict.brand.byline}</p>
          <p className="text-xs sm:basis-full">
            {madeBefore}
            <a
              href={siteConfig.credit.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-fg underline-offset-4 transition-colors hover:text-accent-ink hover:underline"
            >
              {siteConfig.credit.name}
            </a>
            {madeAfter}
            <Heart className="ml-1 inline-block size-3 fill-rose-600 text-rose-600 dark:fill-rose-400 dark:text-rose-400" aria-hidden />
          </p>
        </Container>
      </div>
    </footer>
  );
}
