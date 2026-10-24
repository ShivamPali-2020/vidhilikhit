import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SectionRenderer } from "@/components/common/SectionRenderer";
import { isLocale } from "@/config/i18n.config";
import { homePageConfig } from "@/config/pages/home.config";
import { getPageContent } from "@/lib/content/get-page-content";
import { buildPageMetadata } from "@/lib/seo/metadata";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { meta } = await getPageContent("home", lang);
  return buildPageMetadata(lang, "/", meta);
}

/** Home page: sections from `home.config.ts`, content from `src/content/<lang>/home.json`. */
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { sections } = await getPageContent("home", lang);

  return <SectionRenderer sections={homePageConfig.sections} content={sections} locale={lang} />;
}
