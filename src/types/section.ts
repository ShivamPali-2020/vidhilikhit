/**
 * Types for the section system (`src/components/section/`).
 *
 * A page is an ordered list of `SectionConfig`s. Each section type has a zod
 * schema for its content and a component that renders it; both are registered
 * in `src/components/section/registry.ts`. See `docs/sections/SKILL.md`.
 */
import type { ComponentType } from "react";
import type { ZodType } from "zod";
import type { AccountContent } from "@/components/section/account/account.schema";
import type { ConsultationsContent } from "@/components/section/consultations/consultations.schema";
import type { ContactContent } from "@/components/section/contact/contact.schema";
import type { FaqContent } from "@/components/section/faq/faq.schema";
import type { FinalCtaContent } from "@/components/section/final-cta/final-cta.schema";
import type { HeroContent } from "@/components/section/hero/hero.schema";
import type { JourneyContent } from "@/components/section/journey/journey.schema";
import type { KundliToolContent } from "@/components/section/kundli-tool/kundli-tool.schema";
import type { LegalContent } from "@/components/section/legal/legal.schema";
import type { ManglikToolContent } from "@/components/section/manglik-tool/manglik-tool.schema";
import type { MilanToolContent } from "@/components/section/milan-tool/milan-tool.schema";
import type { PanchangToolContent } from "@/components/section/panchang-tool/panchang-tool.schema";
import type { RashifalHubContent } from "@/components/section/rashifal-hub/rashifal-hub.schema";
import type { RashifalWheelContent } from "@/components/section/rashifal-wheel/rashifal-wheel.schema";
import type { SkyTodayContent } from "@/components/section/sky-today/sky-today.schema";
import type { ToolkitContent } from "@/components/section/toolkit/toolkit.schema";
import type { MeetSiddheshContent } from "@/components/section/meet-siddhesh/meet-siddhesh.schema";
import type { PageHeroContent } from "@/components/section/page-hero/page-hero.schema";
import type { RemediesContent } from "@/components/section/remedies/remedies.schema";
import type { ReviewFormContent } from "@/components/section/review-form/review-form.schema";
import type { ReviewsContent } from "@/components/section/reviews/reviews.schema";
import type { Locale } from "./i18n";

/**
 * Every section type and the shape of its content. Add a new section here
 * first — TypeScript then requires it to be registered in `registry.ts`.
 */
export type SectionContentMap = {
  hero: HeroContent;
  "page-hero": PageHeroContent;
  consultations: ConsultationsContent;
  "meet-siddhesh": MeetSiddheshContent;
  journey: JourneyContent;
  reviews: ReviewsContent;
  "review-form": ReviewFormContent;
  remedies: RemediesContent;
  faq: FaqContent;
  "final-cta": FinalCtaContent;
  contact: ContactContent;
  legal: LegalContent;
  "kundli-tool": KundliToolContent;
  "manglik-tool": ManglikToolContent;
  "milan-tool": MilanToolContent;
  "panchang-tool": PanchangToolContent;
  "rashifal-hub": RashifalHubContent;
  "rashifal-wheel": RashifalWheelContent;
  "sky-today": SkyTodayContent;
  toolkit: ToolkitContent;
  account: AccountContent;
};

/** Every section type the site knows about. */
export type SectionType = keyof SectionContentMap;

/** One entry in a page's section list (e.g. `src/config/pages/home.config.ts`). */
export type SectionConfig = {
  /** Unique within the page; also the key of this section's content and the HTML `id`. */
  id: string;
  type: SectionType;
  /** Visual variant; must be one the section declares. Defaults to its first variant. */
  variant?: string;
  /** Hidden sections stay configured but are not rendered. */
  enabled: boolean;
};

/** A page's layout: which sections appear, in which order. */
export type PageConfig = {
  sections: SectionConfig[];
};

/** Props every section component receives. */
export type SectionProps<TContent> = {
  /** HTML id (from `SectionConfig.id`) so the section can be linked to with `#id`. */
  id: string;
  /** Content already validated against the section's schema. */
  content: TContent;
  variant: string;
  locale: Locale;
};

/** Registry entry tying a section type to its schema, variants and component. */
export type SectionDefinition<TContent = unknown> = {
  schema: ZodType<TContent>;
  /** Allowed variants; the first is the default. */
  variants: readonly [string, ...string[]];
  component: ComponentType<SectionProps<TContent>>;
  /**
   * Made to open a page: it leaves room for the fixed header itself. When a
   * page starts with any other section (its first one hidden), the page adds
   * that room.
   */
  top?: boolean;
};

export type {
  AccountContent,
  ConsultationsContent,
  ContactContent,
  FaqContent,
  FinalCtaContent,
  HeroContent,
  JourneyContent,
  KundliToolContent,
  LegalContent,
  ManglikToolContent,
  MeetSiddheshContent,
  MilanToolContent,
  PageHeroContent,
  PanchangToolContent,
  RashifalHubContent,
  RashifalWheelContent,
  RemediesContent,
  ReviewFormContent,
  ReviewsContent,
  SkyTodayContent,
  ToolkitContent,
};
