import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { JsonLd } from "@/components/common/JsonLd";
import { SectionRenderer } from "@/components/common/SectionRenderer";
import { RashifalDetail } from "@/components/section/rashifal-detail/RashifalDetail";
import { rashifalDetailSchema } from "@/components/section/rashifal-detail/rashifal-detail.schema";
import { isFeatureOn } from "@/config/features.config";
import { rashifalPeriods, rashiSlugs } from "@/config/horoscope.config";
import { rashifalYears } from "@/lib/astro/rashifal-years";
import { isLocale } from "@/config/i18n.config";
import { horoscopeRashiPageConfig } from "@/config/pages/horoscope.config";
import { buildRashifal } from "@/lib/astro/rashifal-build";
import { rashifalFaq, rashifalValues, type RashiNames } from "@/lib/astro/rashifal-faq";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { getPageContent } from "@/lib/content/get-page-content";
import { fillTemplate } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";
import { freshLastModified, istDay } from "@/lib/seo/fresh-pages";
import { breadcrumbJsonLd, faqJsonLd, rashifalArticleJsonLd } from "@/lib/seo/json-ld";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { at } from "@/lib/utils/at";
import type { Breadcrumbs, Locale, RashifalPeriod } from "@/types";
import { isRashifalYear } from "@/lib/astro/rashifal-years";
import { YearPage, yearMetadata } from "./year-page";

/** Only the four periods and the year × twelve rashis exist. */
export const dynamicParams = false;

/**
 * 60 pages per language: `/horoscope/today/mesh/` … `/horoscope/monthly/meen/`,
 * and the year's `/horoscope/2027/mesh/` … (`year-page.tsx`).
 */
export function generateStaticParams() {
  return [...rashifalPeriods, ...rashifalYears.map(String)].flatMap((period) => rashiSlugs.map((rashi) => ({ period, rashi })));
}

type Params = PageProps<"/[lang]/horoscope/[period]/[rashi]">["params"];

/** Validates the route and the page's words, or 404s / fails the build. */
const load = async (params: Params) => {
  const { lang, period, rashi: slug } = await params;
  const rashi = (rashiSlugs as readonly string[]).indexOf(slug);
  // Also "not found" while Rashifal is switched off in the dashboard.
  if (!isLocale(lang) || rashi < 0 || !(rashifalPeriods as readonly string[]).includes(period) || !isFeatureOn("horoscope")) notFound();
  const locale: Locale = lang;
  const [page, names, latinNames, readings] = await Promise.all([
    getPageContent("horoscopeRashi", locale),
    getAstroNames(locale),
    // The Latin-letter names ("Tula") are the English content's.
    getAstroNames("en"),
    buildRashifal(period as RashifalPeriod, locale),
  ]);
  const parsed = rashifalDetailSchema.safeParse(page.sections.reading);
  if (!parsed.success) {
    throw new Error(`Invalid src/content/${locale}/horoscope-rashi.json → reading:\n${z.prettifyError(parsed.error)}`);
  }
  const name = at(names.rashis, rashi);
  const rashiNames: RashiNames = { rashi: name.name, latin: at(latinNames.rashis, rashi).name, western: name.western };
  const builtReading = at(readings, rashi);
  // Titles and descriptions carry the build day's dates (the site is rebuilt each morning).
  const values = rashifalValues(rashiNames, builtReading, locale);
  const fill = (text: string) => fillTemplate(text, values);
  return { locale, rashi, slug, period: period as RashifalPeriod, page, reading: parsed.data, names, rashiNames, builtReading, fill };
};

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang, period: segment, rashi } = await params;
  if (isRashifalYear(segment)) return yearMetadata(lang, Number(segment), rashi);
  const { locale, slug, period, reading, fill } = await load(params);
  return buildPageMetadata(locale, `/horoscope/${period}/${slug}/`, {
    title: fill(reading.metaTitles[period]),
    description: fill(reading.metaDescriptions[period]),
  });
}

/** One rashi's Rashifal for one period, baked at build time and refreshed in the browser. */
export default async function RashifalPage({ params }: { params: Params }) {
  const { lang, period: segment, rashi: rashiSlug } = await params;
  if (isRashifalYear(segment)) return <YearPage lang={lang} year={Number(segment)} slug={rashiSlug} />;
  const { locale, rashi, slug, period, page, reading, names, rashiNames, builtReading, fill } = await load(params);
  const dict = await getDictionary(locale);
  const path = `/horoscope/${period}/${slug}/`;
  const builtAt = new Date();
  const breadcrumbs: Breadcrumbs = {
    label: dict.a11y.breadcrumb,
    items: [
      { label: dict.nav.home, href: "/" },
      { label: dict.nav.horoscope, href: "/horoscope/" },
      { label: fill(reading.titles[period]) },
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
            {
              headline: fill(reading.metaTitles[period]),
              description: fill(reading.metaDescriptions[period]),
              about: `${rashiNames.rashi} (${rashiNames.western})`,
            },
            {
              published: freshLastModified(path, istDay(builtAt.getTime())) ?? istDay(builtAt.getTime()),
              modified: builtAt.toISOString(),
            },
          ),
          faqJsonLd(rashifalFaq(reading, rashiNames, builtReading, dict.horoscope, locale)),
        ]}
      />
      <RashifalDetail
        rashi={rashi}
        period={period}
        reading={builtReading}
        content={reading}
        names={names}
        rashiNames={rashiNames}
        dict={dict}
        breadcrumbs={breadcrumbs}
        locale={locale}
      />
      <SectionRenderer sections={horoscopeRashiPageConfig.sections} content={page.sections} locale={locale} />
    </>
  );
}
