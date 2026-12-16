/**
 * Tagged links (docs/dashboard/insights-tracking.md → Where a visit came
 * from): the `utm_*` words added to a link to our website so Insights knows
 * where a visit came from. Shared by the backend (campaign emails tag their
 * links when sent) and the dashboard's Marketing page (saved links). Relative
 * imports only: the backend bundles this file.
 */
import type { ClientEmailName, LinkFields, MarketingLink } from "../../types/marketing.ts";
import { cleanWord } from "../insights/visits.ts";

/** A link's tags: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` and `utm_id` (the saved link). */
export type LinkTags = {
  source: string;
  medium?: string | null;
  campaign?: string | null;
  content?: string | null;
  id?: string | null;
};

const bareHost = (host: string): string => host.toLowerCase().replace(/^www\./, "");

/**
 * `href` with the tags added, when it's a link to `ownHost` (our website)
 * that has none yet (a link tagged by hand is left as it is). Anything else
 * (another site, a `mailto:`, text that isn't a link) is returned unchanged.
 */
export const taggedLink = (href: string, tags: LinkTags, ownHost: string): string => {
  if (!ownHost) return href;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (!/^https?:$/.test(url.protocol) || bareHost(url.host) !== bareHost(ownHost)) return href;
  if ([...url.searchParams.keys()].some((name) => name.startsWith("utm_"))) return href;
  const words: [string, string | null | undefined][] = [
    ["utm_source", tags.source],
    ["utm_medium", tags.medium],
    ["utm_campaign", tags.campaign],
    ["utm_content", tags.content],
    ["utm_id", tags.id],
  ];
  for (const [name, value] of words) if (value) url.searchParams.set(name, value);
  return url.toString();
};

/** An email campaign's link ID (its `utm_id`): "em-" and the start of its ID, so its results can be found. */
export const emailLinkId = (campaignId: string): string => `em-${campaignId.replace(/-/g, "").slice(0, 8).toLowerCase()}`;

/**
 * An email campaign's `utm_campaign`: its subject as a word, without the
 * `{name}`-style blanks ("Diwali offers, {name}!" → "diwali-offers"); "email"
 * when nothing's left (a subject in Devanagari: its link ID still tells it apart).
 */
export const campaignWord = (subject: string): string => cleanWord(subject.replace(/\{[a-z]+\}/gi, " ")) ?? "email";

/** The tags every link to our website in an email campaign gets when it's sent. */
export const emailTags = (campaign: { id: string; subject: string }): LinkTags => ({
  source: "email",
  medium: "email",
  campaign: campaignWord(campaign.subject),
  id: emailLinkId(campaign.id),
});

/**
 * The tags every link to our website in an email to a client gets (a
 * booking's, a plan's, the welcome…): "email", and which email it is as the
 * campaign ("session-reminder").
 */
export const clientEmailTags = (name: ClientEmailName): LinkTags => ({ source: "email", medium: "email", campaign: name });

/** The host of a site address ("https://vidhilikhit.in" → "vidhilikhit.in"); "" when it isn't one (nothing gets tagged). */
export const hostOf = (siteUrl: string): string => {
  try {
    return new URL(siteUrl).host;
  } catch {
    return "";
  }
};

/**
 * A saved link's address (the Marketing page): its page in its language, its
 * tags with its ID as `utm_id`, and its offer code (`?code=`, which the
 * website fills in at the pay step and keeps out of the address-bar cleaning).
 */
export const linkUrl = (link: Pick<MarketingLink, "id"> & Pick<LinkFields, "source" | "medium" | "content" | "campaign" | "page" | "lang" | "offerCode">, siteUrl: string): string => {
  const url = new URL(`/${link.lang}${link.page}`, siteUrl);
  const words: [string, string | null][] = [
    ["utm_source", link.source],
    ["utm_medium", link.medium],
    ["utm_campaign", link.campaign],
    ["utm_content", link.content],
    ["utm_id", link.id],
    ["code", link.offerCode],
  ];
  for (const [name, value] of words) if (value) url.searchParams.set(name, value);
  return url.toString();
};
