import { z } from "zod";
import { faqSchema } from "@/components/section/faq/faq.schema";
import { legalSchema } from "@/components/section/legal/legal.schema";
import { getPublicEnv } from "@/config/env";
import { isFeatureOn } from "@/config/features.config";
import { rashiSlugs } from "@/config/horoscope.config";
import { rashifalYears } from "@/lib/astro/rashifal-years";
import { siteConfig } from "@/config/site.config";
import rawWords from "@/content/llms.json";
import { getSingleServices } from "@/lib/catalog/get-catalog";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { getPageContent } from "@/lib/content/get-page-content";
import { fillTemplate, formatInr } from "@/lib/format";
import { localizedHref } from "@/lib/i18n/paths";
import type { FeatureKey, PageKey } from "@/types";

/**
 * `/llms.txt` and `/llms-full.txt` (https://llmstxt.org/; docs/seo/SKILL.md →
 * AI search): a plain-text guide to the site for AI assistants, in English,
 * built from the same config and content as the pages (so it never drifts).
 * The framing words are in `src/content/llms.json`.
 */

const wordsSchema = z.object({
  languages: z.string().min(1),
  headings: z.object({
    consultations: z.string().min(1),
    booking: z.string().min(1),
    tools: z.string().min(1),
    rashifal: z.string().min(1),
    about: z.string().min(1),
    policies: z.string().min(1),
    contact: z.string().min(1),
    faq: z.string().min(1),
    details: z.string().min(1),
    policyText: z.string().min(1),
  }),
  consultation: z.string().min(1),
  booking: z.object({ online: z.string().min(1), whatsapp: z.string().min(1) }),
  rashifal: z.object({ pattern: z.string().min(1), fresh: z.string().min(1), year: z.string().min(1) }),
  contact: z.object({ phone: z.string().min(1), email: z.string().min(1), address: z.string().min(1), profiles: z.string().min(1) }),
  includes: z.string().min(1),
  full: z.string().min(1),
});

const words = wordsSchema.parse(rawWords);

type Linked = { page: PageKey; path: string; feature?: FeatureKey };

const TOOLS: Linked[] = [
  { page: "kundli", path: "/kundli/", feature: "kundli" },
  { page: "kundliMatching", path: "/kundli-matching/", feature: "kundliMatching" },
  { page: "manglik", path: "/manglik-dosha/", feature: "manglik" },
  { page: "panchang", path: "/panchang/", feature: "panchang" },
];
const ABOUT: Linked[] = [
  { page: "about", path: "/about/", feature: "about" },
  { page: "reviews", path: "/reviews/", feature: "reviews" },
  { page: "remedies", path: "/remedies/", feature: "remedies" },
];
const POLICIES: Linked[] = [
  { page: "terms", path: "/terms/" },
  { page: "refund", path: "/refund-policy/" },
  { page: "privacy", path: "/privacy/" },
  { page: "disclaimer", path: "/disclaimer/" },
];
/** Pages whose questions and answers go into the full version. */
const FAQ_PAGES: PageKey[] = ["home", "services", "service", "kundli", "kundliMatching", "manglik", "panchang", "horoscope", "contact"];

const url = (path: string) => `${getPublicEnv().siteUrl}${localizedHref("en", path)}`;
const live = (items: Linked[]) => items.filter((item) => isFeatureOn(item.feature));

/** `- [Title](url): description` for pages, from their own titles and descriptions. */
const pageLinks = async (items: Linked[]): Promise<string[]> =>
  Promise.all(
    live(items).map(async (item) => {
      const { meta } = await getPageContent(item.page, "en");
      return `- [${meta.title}](${url(item.path)}): ${meta.description}`;
    }),
  );

const section = (heading: string, lines: string[]) => (lines.length > 0 ? [`## ${heading}`, "", ...lines, ""] : []);

/** The guide; `full` adds each consultation in detail, every page's questions and the policies in full. */
export const buildLlmsTxt = async (full: boolean): Promise<string> => {
  const home = await getPageContent("home", "en");
  const about = await getPageContent("about", "en");
  const { contact } = siteConfig;
  const services = isFeatureOn("services") ? getSingleServices("en") : [];
  const latin = await getAstroNames("en");
  const { address } = contact;

  const lines: string[] = [
    `# ${siteConfig.name} by ${siteConfig.practice}`,
    "",
    `> ${home.meta.description}`,
    "",
    about.meta.description,
    "",
    words.languages,
    "",
  ];

  if (services.length > 0) {
    const page = await getPageContent("services", "en");
    lines.push(
      ...section(words.headings.consultations, [
        `${page.meta.description} [${page.meta.title}](${url("/services/")})`,
        "",
        ...services.map(
          (service) =>
            `- [${service.name}](${url(`/services/${service.slug}/`)}): ${service.summary} (${fillTemplate(words.consultation, {
              price: formatInr(service.priceInr, "en"),
              minutes: service.durationMinutes,
            })})`,
        ),
      ]),
      ...section(words.headings.booking, [
        fillTemplate(isFeatureOn("booking") ? words.booking.online : words.booking.whatsapp, { phone: contact.phoneDisplay }),
      ]),
    );
  }

  lines.push(...section(words.headings.tools, await pageLinks(TOOLS)));

  if (isFeatureOn("horoscope")) {
    const hub = await getPageContent("horoscope", "en");
    const rashis = rashiSlugs.map((slug, index) => `${slug} (${latin.rashis[index]?.western ?? slug})`).join(", ");
    lines.push(
      ...section(words.headings.rashifal, [
        `- [${hub.meta.title}](${url("/horoscope/")}): ${hub.meta.description}`,
        `- ${fillTemplate(words.rashifal.pattern, { url: url("/horoscope/{period}/{rashi}/"), rashis })}`,
        `- ${words.rashifal.fresh}`,
        ...rashifalYears.map((year) => `- ${fillTemplate(words.rashifal.year, { year, url: url(`/horoscope/${year}/{rashi}/`) })}`),
      ]),
    );
  }

  lines.push(
    ...section(words.headings.about, await pageLinks(ABOUT)),
    ...section(words.headings.policies, await pageLinks(POLICIES)),
    ...section(words.headings.contact, [
      `- ${fillTemplate(words.contact.phone, { phone: contact.phoneDisplay })}`,
      `- ${fillTemplate(words.contact.email, { email: contact.email })}`,
      `- ${fillTemplate(words.contact.address, {
        address: `${address.street}, ${address.city}, ${address.region} ${address.postalCode}, India`,
      })}`,
      ...(siteConfig.social.length > 0
        ? [`- ${fillTemplate(words.contact.profiles, { profiles: siteConfig.social.map((profile) => profile.url).join(", ") })}`]
        : []),
    ]),
  );

  if (!full) {
    lines.push(fillTemplate(words.full, { url: `${getPublicEnv().siteUrl}/llms-full.txt` }), "");
    return lines.join("\n");
  }

  lines.push(
    ...section(
      words.headings.details,
      services.flatMap((service) => [
        `### ${service.name}`,
        "",
        ...service.description.flatMap((paragraph) => [paragraph, ""]),
        `${words.includes}:`,
        ...service.includes.map((item) => `- ${item}`),
        "",
      ]),
    ),
  );

  const faqs = await Promise.all(
    FAQ_PAGES.map(async (page) => {
      const parsed = faqSchema.safeParse((await getPageContent(page, "en")).sections.faq);
      return parsed.success ? parsed.data.items : [];
    }),
  );
  const seen = new Set<string>();
  lines.push(
    ...section(
      words.headings.faq,
      faqs.flat().flatMap((item) => {
        if (seen.has(item.question)) return [];
        seen.add(item.question);
        return [`### ${item.question}`, "", item.answer, ""];
      }),
    ),
  );

  const policies = await Promise.all(
    POLICIES.map(async (item) => {
      const { meta, sections } = await getPageContent(item.page, "en");
      const policy = legalSchema.parse(sections.policy);
      return [
        `### ${meta.title}`,
        "",
        ...(policy.intro ? [policy.intro, ""] : []),
        ...policy.sections.flatMap((part) => [
          `#### ${part.heading}`,
          "",
          ...part.paragraphs.flatMap((paragraph) => [paragraph, ""]),
          ...(part.list.length > 0 ? [...part.list.map((entry) => `- ${entry}`), ""] : []),
        ]),
      ];
    }),
  );
  lines.push(...section(words.headings.policyText, policies.flat()));
  return lines.join("\n");
};
