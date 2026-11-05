import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/common/Container";
import { UnsubscribeView } from "@/components/section/unsubscribe/UnsubscribeView";
import { isLocale } from "@/config/i18n.config";
import { getDictionary } from "@/lib/i18n/dictionary";
import { buildPageMetadata } from "@/lib/seo/metadata";

export async function generateMetadata({ params }: PageProps<"/[lang]/unsubscribe">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { unsubscribe } = await getDictionary(lang);
  const metadata = buildPageMetadata(lang, "/unsubscribe/", { title: unsubscribe.title, description: unsubscribe.description });
  return { ...metadata, robots: { index: false, follow: false } };
}

/** Where marketing emails' unsubscribe link goes (`?t=…&c=…`). Private, never indexed. */
export default async function UnsubscribeRoute({ params }: PageProps<"/[lang]/unsubscribe">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);

  return (
    <section className="relative isolate min-h-[70vh] pb-20 pt-28 md:pb-28 md:pt-36">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[28rem] bg-[radial-gradient(60%_60%_at_50%_0%,rgb(var(--c-accent)/0.14),transparent_70%)]"
      />
      <Container className="max-w-xl">
        <UnsubscribeView labels={dict.unsubscribe} locale={lang} />
      </Container>
    </section>
  );
}
