import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isFeatureOn } from "@/config/features.config";
import { isLocale } from "@/config/i18n.config";
import { getPageContent } from "@/lib/content/get-page-content";
import { applyLayout } from "@/lib/content/page-layout";
import { layoutKey } from "@/lib/content/page-seeds";
import { publishedChanges } from "@/lib/content/published";
import { getDictionary } from "@/lib/i18n/dictionary";
import { featureOfPath } from "@/lib/navigation";
import { getSectionDefinition } from "@/components/section/registry";
import { breadcrumbJsonLd } from "@/lib/seo/json-ld";
import { buildPageMetadata } from "@/lib/seo/metadata";
import type { Breadcrumbs, Locale, PageConfig, PageContent, PageKey } from "@/types";
import { JsonLd } from "../JsonLd";
import { SectionRenderer } from "../SectionRenderer";

/** Route params every page under `[lang]` receives. */
type LangParams = { params: Promise<{ lang: string }> };

type SectionPageOptions = {
  /** Content file: `src/content/<lang>/<page>.json`. */
  page: PageKey;
  /** Language-free path, e.g. "/about/" (canonical URL, hreflang, breadcrumbs). */
  path: string;
  /** Sections in order (`src/config/pages/<page>.config.ts`). */
  config: PageConfig;
  /** Extra structured data for this page (business, person…). */
  jsonLd?: (locale: Locale, content: PageContent) => object[];
  /** Keep the page out of search results (the account page); it is also left out of the sitemap. */
  noindex?: boolean;
};

/**
 * Gives the first page-hero section the breadcrumb trail. Breadcrumbs are
 * derived from the page title, so content files never repeat them.
 */
const withBreadcrumbs = (
  sections: Record<string, unknown>,
  config: PageConfig,
  breadcrumbs: Breadcrumbs,
): Record<string, unknown> => {
  const hero = config.sections.find((section) => section.enabled && section.type === "page-hero");
  const heroContent = hero ? sections[hero.id] : undefined;
  if (!hero || !heroContent || typeof heroContent !== "object") return sections;
  return { ...sections, [hero.id]: { ...heroContent, breadcrumbs } };
};

/**
 * Builds a config-driven page: metadata (title, description, canonical,
 * hreflang), breadcrumbs (visible + structured data) and its sections, in the
 * order and visibility published from the dashboard.
 * Each route file then only says which content and config to use:
 *
 * ```ts
 * const page = createSectionPage({ page: "about", path: "/about/", config: aboutPageConfig });
 * export const generateMetadata = page.generateMetadata;
 * export default page.Page;
 * ```
 */
export const createSectionPage = ({ page, path, config, jsonLd, noindex }: SectionPageOptions) => {
  // A page switched off in the dashboard (its feature) shows "not found".
  const shown = isFeatureOn(featureOfPath(path));

  const generateMetadata = async ({ params }: LangParams): Promise<Metadata> => {
    const { lang } = await params;
    if (!isLocale(lang) || !shown) return {};
    const { meta } = await getPageContent(page, lang);
    const metadata = buildPageMetadata(lang, path, meta);
    return noindex ? { ...metadata, robots: { index: false, follow: false } } : metadata;
  };

  async function Page({ params }: LangParams) {
    const { lang } = await params;
    if (!isLocale(lang) || !shown) notFound();
    const [content, dict] = await Promise.all([getPageContent(page, lang), getDictionary(lang)]);

    const isHome = path === "/";
    const trail: Breadcrumbs = {
      label: dict.a11y.breadcrumb,
      items: [{ label: dict.nav.home, href: "/" }, { label: content.meta.breadcrumb ?? content.meta.title }],
    };
    // The dashboard can reorder and hide sections (published as `layout:<page>`).
    const layout = { sections: applyLayout(config.sections, publishedChanges(layoutKey(page))) };
    const sections = isHome ? content.sections : withBreadcrumbs(content.sections, layout, trail);
    const structuredData = [
      ...(isHome ? [] : [breadcrumbJsonLd(lang, trail.items, path)]),
      ...(jsonLd ? jsonLd(lang, content) : []),
    ];

    // A page whose opening section is hidden starts below the fixed header (h-16, md:h-20) instead of under it.
    const first = layout.sections.find((section) => section.enabled);
    const room = first !== undefined && !getSectionDefinition(first.type).top;

    return (
      <>
        {structuredData.length > 0 ? <JsonLd data={structuredData} /> : null}
        {room ? <div aria-hidden className="h-20 md:h-24" /> : null}
        <SectionRenderer sections={layout.sections} content={sections} locale={lang} />
      </>
    );
  }

  return { generateMetadata, Page };
};
