import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/common/Container";
import { CreditLinkPay } from "@/components/section/consultations/CreditLinkPay";
import { isLocale } from "@/config/i18n.config";
import { getServices } from "@/lib/catalog/get-catalog";
import { getDictionary } from "@/lib/i18n/dictionary";

export async function generateMetadata({ params }: PageProps<"/[lang]/plans/pay">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dictionary = await getDictionary(lang);
  return { title: dictionary.plans.payLink.metaTitle, robots: { index: false, follow: false } };
}

/**
 * A payment link for credits (`?id=` from Siddhesh's email or WhatsApp
 * message; docs/subscriptions/SKILL.md → Credit packs → Payment link).
 * Private, never indexed, built whatever the booking mode: links already sent
 * stay payable until their time.
 */
export default async function CreditLinkPayRoute({ params }: PageProps<"/[lang]/plans/pay">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dictionary = await getDictionary(lang);
  const serviceNames = Object.fromEntries(getServices(lang).map((service) => [service.slug, service.name]));

  return (
    <section className="relative isolate min-h-[70vh] pb-20 pt-28 md:pb-28 md:pt-36">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[28rem] bg-[radial-gradient(60%_60%_at_50%_0%,rgb(var(--c-accent)/0.14),transparent_70%)]" />
      <Container className="max-w-2xl">
        <CreditLinkPay labels={dictionary.plans} serviceNames={serviceNames} locale={lang} />
      </Container>
    </section>
  );
}
