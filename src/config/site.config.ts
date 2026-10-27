import type { SiteConfig } from "@/types";

/**
 * Brand and business facts. Seed values from the old Wix site; Siddhesh will
 * edit these from his dashboard once the content store exists (Phase 5).
 */
export const siteConfig = {
  name: "Vidhilikhit",
  practice: "Nakshatra Astrology",
  alternateNames: ["Vidhilikhit by Nakshatra Astrology", "विधिलिखित", "Vidhi Likhit", "Nakshatra Astrology Pusad"],
  astrologer: {
    name: "Siddhesh",
    yearsOfPractice: 10,
  },
  contact: {
    phoneDisplay: "+91 83295 59951",
    phoneE164: "+918329559951",
    whatsapp: "918329559951",
    email: "nakshatraastrology106@gmail.com",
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
} as const satisfies SiteConfig;
