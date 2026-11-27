import { BadgeCheck, Mail, MapPin, MessageCircle, Phone, type LucideIcon } from "lucide-react";
import { Container } from "@/components/common/Container";
import { Reveal } from "@/components/common/motion/Reveal";
import { StaggerGroup, StaggerItem } from "@/components/common/motion/Stagger";
import { siteConfig } from "@/config/site.config";
import { whatsappHref } from "@/lib/booking";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { ContactContent, SectionProps } from "@/types";
import { WhatsAppComposer } from "./WhatsAppComposer";

/**
 * Ways to reach Siddhesh (WhatsApp, phone, email, address), the business
 * details (firm and astrologer's full name, as payment gateways look for) and a
 * message composer that opens WhatsApp. The contact form that stores messages arrives
 * with Supabase in Phase 3.
 */
export async function Contact({ id, content, locale }: SectionProps<ContactContent>) {
  const dict = await getDictionary(locale);
  const { contact } = siteConfig;
  const { address } = contact;
  const addressLine = `${address.street}, ${address.city}, ${address.region} ${address.postalCode}`;

  const methods: { key: keyof ContactContent["methods"]; icon: LucideIcon; detail: string; href: string }[] = [
    { key: "whatsapp", icon: MessageCircle, detail: contact.phoneDisplay, href: whatsappHref(dict.booking.general) },
    { key: "call", icon: Phone, detail: contact.phoneDisplay, href: `tel:${contact.phoneE164}` },
    { key: "email", icon: Mail, detail: contact.email, href: `mailto:${contact.email}` },
    {
      key: "visit",
      icon: MapPin,
      detail: addressLine,
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressLine)}`,
    },
  ];

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 py-16 md:py-24">
      <Container className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_1.15fr]">
        <div>
          <h2 id={`${id}-title`} className="font-display text-3xl font-semibold text-fg md:text-4xl">
            {content.title}
          </h2>
          {content.subtitle ? <p className="mt-3 text-muted">{content.subtitle}</p> : null}
          <StaggerGroup className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {methods.map(({ key, icon: Icon, detail, href }) => {
              const method = content.methods[key];
              const external = href.startsWith("https://");
              return (
                <StaggerItem key={key}>
                  <a
                    href={href}
                    {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="group flex h-full gap-4 rounded-3xl border border-border bg-surface p-5 transition duration-300 hover:-translate-y-0.5 hover:border-accent-ink/50"
                  >
                    <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-subtle text-accent-ink ring-1 ring-border">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-fg">{method.title}</span>
                      <span className="mt-0.5 block text-sm text-muted">{method.text}</span>
                      <span className="mt-2 block break-words text-sm font-medium text-fg">{detail}</span>
                      <span className="mt-1 block text-sm font-semibold text-accent-ink group-hover:underline">
                        {method.action}
                      </span>
                    </span>
                  </a>
                </StaggerItem>
              );
            })}
          </StaggerGroup>
          <Reveal>
            <div className="mt-3 flex gap-4 rounded-3xl border border-border bg-subtle p-5">
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-surface text-accent-ink ring-1 ring-border">
                <BadgeCheck className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="font-semibold text-fg">{content.business.title}</h3>
                <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
                  <dt className="text-muted">{content.business.firmLabel}</dt>
                  <dd className="font-medium text-fg">{siteConfig.practice}</dd>
                  <dt className="text-muted">{content.business.astrologerLabel}</dt>
                  <dd className="font-medium text-fg">{siteConfig.astrologer.fullName}</dd>
                </dl>
              </div>
            </div>
          </Reveal>
        </div>
        <Reveal>
          <WhatsAppComposer form={content.form} email={contact.email} />
        </Reveal>
      </Container>
    </section>
  );
}
