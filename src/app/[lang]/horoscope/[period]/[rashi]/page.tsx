import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { JsonLd } from "@/components/common/JsonLd";
import { SectionRenderer } from "@/components/common/SectionRenderer";
import { RashifalDetail } from "@/components/section/rashifal-detail/RashifalDetail";
import { rashifalDetailSchema } from "@/components/section/rashifal-detail/rashifal-detail.schema";
import { isFeatureOn } from "@/config/features.config";
import { rashifalPeriods, rashiSlugs } from "@/config/horoscope.config";
import { isLocale } from "@/config/i18n.config";
import { horoscopeRashiPageConfig } from "@/config/pages/horoscope.config";
import { buildRashifal } from "@/lib/astro/rashifal-build";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { getPageContent } from "@/lib/content/get-page-content";
import { fillTemplate } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";
import { breadcrumbJsonLd } from "@/lib/seo/json-ld";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { at } from "@/lib/utils/at";
import type { Breadcrumbs, Locale, RashifalPeriod } from "@/types";

/** Only the four periods × twelve rashis exist. */
export const dynamicParams = false;

/** 48 pages per language: `/horoscope/today/mesh/` … `/horoscope/monthly/meen/`. */
export function generateStaticParams() {
  return rashifalPeriods.flatMap((period) => rashiSlugs.map((rashi) => ({ period, rashi })));
}

type Params = PageProps<"/[lang]/horoscope/[period]/[rashi]">["params"];

/** Validates the route and the page's words, or 404s / fails the build. */
const load = async (params: Params) => {
  const { lang, period, rashi: slug } = await params;
  const rashi = (rashiSlugs as readonly string[]).indexOf(slug);
  // Also "not found" while Rashifal is switched off in the dashboard.
  if (!isLocale(lang) || rashi < 0 || !(rashifalPeriods as readonly string[]).includes(period) || !isFeatureOn("horoscope")) notFound();
  const locale: Locale = lang;
  const [page, names] = await Promise.all([getPageContent("horoscopeRashi", locale), getAstroNames(locale)]);
  const parsed = rashifalDetailSchema.safeParse(page.sections.reading);
  if (!parsed.success) {
    throw new Error(`Invalid src/content/${locale}/horoscope-rashi.json → reading:\n${z.prettifyError(parsed.error)}`);
  }
  const name = at(names.rashis, rashi);
  const fill = (text: string) => fillTemplate(text, { rashi: name.name, western: name.western });
  return { locale, rashi, slug, period: period as RashifalPeriod, page, reading: parsed.data, names, fill };
};

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug, period, reading, fill } = await load(params);
  return buildPageMetadata(locale, `/horoscope/${period}/${slug}/`, {
    title: fill(reading.metaTitles[period]),
    description: fill(reading.metaDescriptions[period]),
  });
}

/** One rashi's Rashifal for one period, baked at build time and refreshed in the browser. */
export default async function RashifalPage({ params }: { params: Params }) {
  const { locale, rashi, slug, period, page, reading, names, fill } = await load(params);
  const [dict, readings] = await Promise.all([getDictionary(locale), buildRashifal(period, locale)]);
  const path = `/horoscope/${period}/${slug}/`;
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
      <JsonLd data={[breadcrumbJsonLd(locale, breadcrumbs.items, path)]} />
      <RashifalDetail
        rashi={rashi}
        period={period}
        reading={at(readings, rashi)}
        content={reading}
        names={names}
        dict={dict}
        breadcrumbs={breadcrumbs}
        locale={locale}
      />
      <SectionRenderer sections={horoscopeRashiPageConfig.sections} content={page.sections} locale={locale} />
    </>
  );
}
