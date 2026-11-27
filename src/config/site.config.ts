import publishedSite from "@/generated/site.json";
import { applySiteSettings } from "@/lib/content/site-settings";
import type { SiteConfig } from "@/types";

/**
 * Brand and business facts as first set up (from the old Wix site). Siddhesh
 * edits the contact details and social profiles on the
 * dashboard's Settings page; `siteConfig` below is this with his published
 * changes laid over it.
 */
export const baseSiteConfig = {
  name: "Vidhilikhit",
  practice: "Nakshatra Astrology",
  alternateNames: ["Vidhilikhit by Nakshatra Astrology", "विधिलिखित", "Vidhi Likhit", "Nakshatra Astrology Pusad"],
  astrologer: {
    name: "Siddhesh",
    fullName: "Siddhesh Sharad Joshi",
    yearsOfPractice: 10,
  },
  contact: {
    phoneDisplay: "+91 83295 59951",
    phoneE164: "+918329559951",
    whatsapp: "918329559951",
    email: "support@vidhilikhit.in",
    address: {
      street: "Mahaveer Ward",
      city: "Pusad",
      region: "Maharashtra",
      postalCode: "445204",
      country: "IN",
    },
  },
  phoneCountries: {
    default: "IN",
    popular: ["IN", "AE", "US", "GB", "CA", "AU", "NZ", "SG", "SA", "QA", "KW", "OM"],
  },
  // Empty until Siddhesh shares his profiles; typed so code can read it before then.
  social: [] as SiteConfig["social"],
  since: 2026,
  credit: { name: "Shivam Ramesh Pali", url: "https://www.linkedin.com/in/shivam-pali/" },
} as const satisfies SiteConfig;

/** Brand and business facts with the dashboard's published changes (fetched before the build). */
export const siteConfig: SiteConfig = applySiteSettings(baseSiteConfig, publishedSite);
