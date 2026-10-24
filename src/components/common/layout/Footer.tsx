import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { siteConfig } from "@/config/site.config";
import type { Locale, UiDictionary } from "@/types";
import { Container } from "../Container";
import { LocalizedLink } from "../LocalizedLink";
import { Logo } from "../logo/Logo";
import { StaggerGroup, StaggerItem } from "../motion/Stagger";

type FooterProps = {
  locale: Locale;
  dict: UiDictionary;
};

/**
 * Site footer: brand, contact details (the `#contact` anchor) and copyright.
 * More link columns are added as features go live (docs/PLAN.md §5).
 */
export function Footer({ locale, dict }: FooterProps) {
  const { contact } = siteConfig;
  const { address } = contact;

  const contactItems = [
    { icon: Phone, label: dict.footer.phone, value: contact.phoneDisplay, href: `tel:${contact.phoneE164}` },
    { icon: MessageCircle, label: dict.footer.whatsapp, value: contact.phoneDisplay, href: `https://wa.me/${contact.whatsapp}` },
    { icon: Mail, label: dict.footer.email, value: contact.email, href: `mailto:${contact.email}` },
    {
      icon: MapPin,
      label: dict.footer.address,
      value: `${address.street}, ${address.city}, ${address.region} ${address.postalCode}`,
      href: null,
    },
  ];

  return (
    <footer className="relative border-t border-border bg-subtle">
      <Container className="grid gap-12 py-16 md:grid-cols-[1.2fr_1fr] md:py-20">
        <div className="max-w-sm">
          <Logo variant="full" className="h-28 w-auto" />
          <p className="mt-6 font-display text-2xl text-fg">{dict.brand.tagline}</p>
        </div>

        <section id="contact" aria-labelledby="footer-contact-heading" className="scroll-mt-28">
          <h2 id="footer-contact-heading" className="font-display text-2xl font-semibold text-fg">
            {dict.footer.contactHeading}
          </h2>
          <StaggerGroup className="mt-6 space-y-4">
            {contactItems.map(({ icon: Icon, label, value, href }) => (
              <StaggerItem key={label} className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-accent-ink ring-1 ring-border">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span>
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
                </span>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </section>
      </Container>

      <div className="border-t border-border">
        <Container className="flex flex-col gap-2 py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {siteConfig.name} · {siteConfig.practice}. {dict.footer.rights}
          </p>
          <p>{dict.brand.byline}</p>
        </Container>
      </div>
    </footer>
  );
}
