import type { SiteConfig } from "../../types/config.ts";

/**
 * Business details edited on the dashboard's Settings page (content store key
 * `site`) laid over `site.config.ts`: phone, WhatsApp, email, address and
 * social profiles. Each field is checked; anything that
 * doesn't make sense is ignored. Pure and self-contained (relative imports
 * only), so the site, its build and the backend share it.
 */

/** Social networks a profile link can be for. */
export const SOCIAL_PLATFORMS = ["instagram", "facebook", "youtube", "x", "linkedin", "threads"] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

/** The `site` document. */
export type SiteSettingsDoc = {
  contact?: {
    /** E.164, e.g. "+918329559951". */
    phone?: string;
    /** How it's shown, "+91 83295 59951" (the dashboard formats it for the number's country). */
    phoneDisplay?: string;
    /** E.164; stored without "+" in the site config, as wa.me wants. */
    whatsapp?: string;
    email?: string;
    address?: { street?: string; city?: string; region?: string; postalCode?: string };
  };
  social?: { platform: SocialPlatform; url: string }[];
};

const E164 = /^\+[1-9]\d{6,14}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= max;

/** A shown form for a number saved without one: "+918329559951" → "+91 83295 59951" (others as saved). */
export const displayPhone = (e164: string): string => {
  const india = e164.match(/^\+91(\d{5})(\d{5})$/);
  return india ? `+91 ${india[1]} ${india[2]}` : e164;
};

/** The shown form, if it is one of the number's (same digits, at most 30 characters). */
const shownAs = (display: unknown, e164: string): string | null =>
  typeof display === "string" && display.length <= 30 && `+${display.replace(/\D/g, "")}` === e164 ? display.trim() : null;

/** A profile link: https, at most 300 characters. */
export const validProfileUrl = (url: string): boolean => {
  try {
    return url.length <= 300 && new URL(url).protocol === "https:";
  } catch {
    return false;
  }
};

/** The site config with the saved business details laid over it. */
export const applySiteSettings = (base: SiteConfig, raw: unknown): SiteConfig => {
  if (!isObject(raw)) return base;
  const contact = isObject(raw.contact) ? raw.contact : {};
  const address = isObject(contact.address) ? contact.address : {};
  const phone = typeof contact.phone === "string" && E164.test(contact.phone) ? contact.phone : null;
  const whatsapp = typeof contact.whatsapp === "string" && E164.test(contact.whatsapp) ? contact.whatsapp.slice(1) : null;
  const social = Array.isArray(raw.social)
    ? raw.social.filter(
        (item): item is { platform: SocialPlatform; url: string } =>
          isObject(item) &&
          (SOCIAL_PLATFORMS as readonly unknown[]).includes(item.platform) &&
          typeof item.url === "string" &&
          validProfileUrl(item.url),
      )
    : null;
  return {
    ...base,
    contact: {
      ...base.contact,
      ...(phone ? { phoneE164: phone, phoneDisplay: shownAs(contact.phoneDisplay, phone) ?? displayPhone(phone) } : {}),
      ...(whatsapp ? { whatsapp } : {}),
      ...(typeof contact.email === "string" && EMAIL.test(contact.email) && contact.email.length <= 254 ? { email: contact.email } : {}),
      address: {
        ...base.contact.address,
        ...(text(address.street, 120) ? { street: address.street.trim() } : {}),
        ...(text(address.city, 60) ? { city: address.city.trim() } : {}),
        ...(text(address.region, 60) ? { region: address.region.trim() } : {}),
        ...(text(address.postalCode, 12) ? { postalCode: address.postalCode.trim() } : {}),
      },
    },
    ...(social ? { social: social.map(({ platform, url }) => ({ platform, url })) } : {}),
  };
};
