import { getPublicEnv } from "@/config/env";
import { i18nConfig } from "@/config/i18n.config";
import { siteConfig } from "@/config/site.config";
import { getServiceConfigs } from "@/lib/catalog/get-catalog";
import { localizedHref } from "@/lib/i18n/paths";
import type { BreadcrumbItem, Locale, Service } from "@/types";

/**
 * schema.org structured data builders (rendered with `<JsonLd>`). They help
 * search engines and AI agents understand who Siddhesh is, what he offers and
 * at what price. Facts come from config, so they never drift from the page.
 */

const CONTEXT = "https://schema.org";

/** Absolute URL for a site path. */
const absolute = (path: string): string => `${getPublicEnv().siteUrl}${path}`;

/** Stable ids so the objects on different pages refer to the same business and person. */
const businessId = () => absolute("/#business");
const personId = () => absolute("/#siddhesh");

// The consultations' own prices (combos have no page, so they stay out of search data).
const prices = getServiceConfigs()
  .filter((service) => !service.hidden && !service.combo)
  .map((service) => service.priceInr);

/** The practice itself: contact details, address and price range. */
export const businessJsonLd = (locale: Locale) => {
  const { contact } = siteConfig;
  return {
    "@context": CONTEXT,
    "@type": "ProfessionalService",
    "@id": businessId(),
    name: `${siteConfig.name} by ${siteConfig.practice}`,
    legalName: siteConfig.practice,
    alternateName: siteConfig.alternateNames,
    url: absolute(localizedHref(locale, "/")),
    logo: absolute("/brand/logo-full.svg"),
    image: absolute("/images/siddhesh.webp"),
    telephone: contact.phoneE164,
    email: contact.email,
    priceRange: `₹${Math.min(...prices)}–₹${Math.max(...prices)}`,
    currenciesAccepted: "INR",
    address: {
      "@type": "PostalAddress",
      streetAddress: contact.address.street,
      addressLocality: contact.address.city,
      addressRegion: contact.address.region,
      postalCode: contact.address.postalCode,
      addressCountry: contact.address.country,
    },
    areaServed: { "@type": "Country", name: "India" },
    availableLanguage: ["English", "Hindi", "Marathi"],
    founder: { "@id": personId() },
    sameAs: siteConfig.social.map((profile) => profile.url),
  };
};

/** The website, in the page's language. `name` + `alternateName` are what Google shows as the site name. */
export const websiteJsonLd = (locale: Locale) => ({
  "@context": CONTEXT,
  "@type": "WebSite",
  name: siteConfig.name,
  alternateName: siteConfig.alternateNames,
  url: absolute(localizedHref(locale, "/")),
  inLanguage: i18nConfig.settings[locale].intl,
  publisher: { "@id": businessId() },
});

/** Siddhesh, for the About page. */
export const personJsonLd = (description: string) => ({
  "@context": CONTEXT,
  "@type": "Person",
  "@id": personId(),
  name: siteConfig.astrologer.fullName,
  alternateName: siteConfig.astrologer.name,
  jobTitle: "Vedic Astrologer",
  description,
  image: absolute("/images/siddhesh.webp"),
  worksFor: { "@id": businessId() },
  knowsLanguage: ["en", "hi", "mr"],
  address: {
    "@type": "PostalAddress",
    addressLocality: siteConfig.contact.address.city,
    addressRegion: siteConfig.contact.address.region,
    addressCountry: siteConfig.contact.address.country,
  },
});

/** Breadcrumb trail for an inner page. */
export const breadcrumbJsonLd = (locale: Locale, items: BreadcrumbItem[], currentPath: string) => ({
  "@context": CONTEXT,
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.label,
    item: absolute(localizedHref(locale, item.href ?? currentPath)),
  })),
});

/** One consultation with its price, for its own page. */
export const serviceJsonLd = (locale: Locale, service: Service) => ({
  "@context": CONTEXT,
  "@type": "Service",
  name: service.name,
  description: service.summary,
  serviceType: "Vedic astrology consultation",
  url: absolute(localizedHref(locale, `/services/${service.slug}/`)),
  provider: { "@id": businessId() },
  areaServed: { "@type": "Country", name: "India" },
  availableChannel: { "@type": "ServiceChannel", serviceUrl: absolute(localizedHref(locale, "/services/")) },
  offers: {
    "@type": "Offer",
    price: service.priceInr,
    priceCurrency: "INR",
    availability: "https://schema.org/InStock",
  },
});

/** Questions and answers shown on the page. */
export const faqJsonLd = (items: { question: string; answer: string }[]) => ({
  "@context": CONTEXT,
  "@type": "FAQPage",
  mainEntity: items.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: { "@type": "Answer", text: item.answer },
  })),
});

/** The practice as an author or publisher, named (Google wants a name, not only an `@id`). */
const practice = (locale: Locale) => ({
  "@type": "Organization",
  "@id": businessId(),
  name: `${siteConfig.name} by ${siteConfig.practice}`,
  url: absolute(localizedHref(locale, "/")),
  logo: absolute("/brand/logo-full.svg"),
});

/**
 * One Rashifal reading as a dated article (docs/seo/SKILL.md → Rashifal
 * pages): when it was written (the build, remade each morning) and for which
 * days. Written by the practice's engine, so the practice is its author.
 */
export const rashifalArticleJsonLd = (
  locale: Locale,
  path: string,
  page: { headline: string; description: string; about: string },
  dates: { published: string; modified: string },
) => ({
  "@context": CONTEXT,
  "@type": "Article",
  headline: page.headline,
  description: page.description,
  about: page.about,
  url: absolute(localizedHref(locale, path)),
  mainEntityOfPage: absolute(localizedHref(locale, path)),
  inLanguage: i18nConfig.settings[locale].intl,
  datePublished: dates.published,
  dateModified: dates.modified,
  image: absolute("/brand/logo-full.svg"),
  author: practice(locale),
  publisher: practice(locale),
  isAccessibleForFree: true,
});

/** A free tool page (Kundli, Milan, Manglik, Panchang): a free web application by the practice. */
export const toolJsonLd = (locale: Locale, path: string, name: string, description: string) => ({
  "@context": CONTEXT,
  "@type": "WebApplication",
  name,
  description,
  url: absolute(localizedHref(locale, path)),
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Any",
  inLanguage: i18nConfig.settings[locale].intl,
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: 0, priceCurrency: "INR" },
  provider: { "@id": businessId() },
});
