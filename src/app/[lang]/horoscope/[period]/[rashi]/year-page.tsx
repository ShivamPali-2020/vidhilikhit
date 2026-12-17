import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { JsonLd } from "@/components/common/JsonLd";
import { SectionRenderer } from "@/components/common/SectionRenderer";
import { RashifalYear } from "@/components/section/rashifal-year/RashifalYear";
import { rashifalYearSchema } from "@/components/section/rashifal-year/rashifal-year.schema";
import { isFeatureOn } from "@/config/features.config";
import { rashiSlugs } from "@/config/horoscope.config";
import { isLocale } from "@/config/i18n.config";
import { horoscopeYearPageConfig } from "@/config/pages/horoscope.config";
import type { RashiNames } from "@/lib/astro/rashifal-faq";
import { buildRashifalYear } from "@/lib/astro/rashifal-year-build";
import { yearFaq, yearValues } from "@/lib/astro/rashifal-year-words";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { getPageContent } from "@/lib/content/get-page-content";
import { fillTemplate } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";
import { istDay } from "@/lib/seo/fresh-pages";
import { breadcrumbJsonLd, faqJsonLd, rashifalArticleJsonLd } from "@/lib/seo/json-ld";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { at } from "@/lib/utils/at";
import type { Breadcrumbs, Locale } from "@/types";

/** Validates the route and the page's words, or 404s / fails the build. */
const load = async (lang: string, year: number, slug: string) => {
  const rashi = (rashiSlugs as readonly string[]).indexOf(slug);
  if (!isLocale(lang) || rashi < 0 || !isFeatureOn("horoscope")) notFound();
  const locale: Locale = lang;
  const [page, names, latinNames, readings] = await Promise.all([
    getPageContent("horoscopeYear", locale),
    getAstroNames(locale),
    getAstroNames("en"),
    buildRashifalYear(year, locale),
  ]);
  const parsed = rashifalYearSchema.safeParse(page.sections.reading);
  if (!parsed.success) {
    throw new Error(`Invalid src/content/${locale}/horoscope-year.json → reading:\n${z.prettifyError(parsed.error)}`);
  }
  const name = at(names.rashis, rashi);
  const rashiNames: RashiNames = { rashi: name.name, latin: at(latinNames.rashis, rashi).name, western: name.western };
  const fill = (text: string) => fillTemplate(text, yearValues(rashiNames, year));
  return { locale, rashi, slug, page, content: parsed.data, names, rashiNames, reading: at(readings, rashi), fill };
};

export async function yearMetadata(lang: string, year: number, slug: string): Promise<Metadata> {
  const { locale, content, fill } = await load(lang, year, slug);
  return buildPageMetadata(locale, `/horoscope/${year}/${slug}/`, {
    title: fill(content.metaTitle),
    description: fill(content.metaDescription),
  });
}

/** One rashi's year, calculated by the engine from the year's sky. */
export async function YearPage({ lang, year, slug }: { lang: string; year: number; slug: string }) {
  const { locale, page, content, names, rashiNames, reading, fill } = await load(lang, year, slug);
  const dict = await getDictionary(locale);
  const path = `/horoscope/${year}/${slug}/`;
  const builtAt = new Date();
  const breadcrumbs: Breadcrumbs = {
    label: dict.a11y.breadcrumb,
    items: [
      { label: dict.nav.home, href: "/" },
      { label: dict.nav.horoscope, href: "/horoscope/" },
      { label: fill(content.title) },
    ],
  };

  return (
    <>
      <JsonLd
        data={[
          breadcrumbJsonLd(locale, breadcrumbs.items, path),
          rashifalArticleJsonLd(
            locale,
            path,
            { headline: fill(content.metaTitle), description: fill(content.metaDescription), about: `${rashiNames.rashi} (${rashiNames.western})` },
            { published: istDay(builtAt.getTime()), modified: builtAt.toISOString() },
          ),
          faqJsonLd(yearFaq(content, rashiNames, reading, names, locale)),
        ]}
      />
      <RashifalYear
        reading={reading}
        content={content}
        names={names}
        rashiNames={rashiNames}
        dict={dict}
        breadcrumbs={breadcrumbs}
        locale={locale}
      />
      <SectionRenderer sections={horoscopeYearPageConfig.sections} content={page.sections} locale={locale} />
    </>
  );
}
