/**
 * A reviewer's social media account (docs/catalogs/SKILL.md → Reviews):
 * optional, and shown with their review only when they tick the box. Shared
 * by the review form, the dashboard and the website's review cards; the
 * database checks the same (`20261105140000_review_social.sql`).
 */

export const SOCIAL_NETWORKS = ["instagram", "facebook", "youtube", "x", "linkedin"] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];

/** How each network is named (the same in every language). */
export const SOCIAL_NAMES: Record<SocialNetwork, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  youtube: "YouTube",
  x: "X",
  linkedin: "LinkedIn",
};

/** A handle: letters, numbers, dots, underscores and hyphens, up to 60. */
export const HANDLE = /^[A-Za-z0-9._-]{1,60}$/;

/** The handle in a profile address someone pasted, per network ("https://instagram.com/asha.p/" → "asha.p"). */
const FROM_LINK: Record<SocialNetwork, RegExp> = {
  instagram: /instagram\.com\/([^/?#]+)/i,
  facebook: /facebook\.com\/(?:profile\.php\?id=)?([^/?#&]+)/i,
  youtube: /youtube\.com\/@?([^/?#]+)/i,
  x: /(?:x|twitter)\.com\/([^/?#]+)/i,
  linkedin: /linkedin\.com\/in\/([^/?#]+)/i,
};

/** What someone typed as their account, made a handle: "@asha.p", a pasted profile link, spaces around. Null when it isn't one. */
export const cleanHandle = (network: SocialNetwork, typed: string): string | null => {
  const trimmed = typed.trim();
  if (!trimmed) return null;
  const fromLink = FROM_LINK[network].exec(trimmed)?.[1];
  const handle = (fromLink ?? trimmed).replace(/^@+/, "").trim();
  return HANDLE.test(handle) ? handle : null;
};

/** The profile's address. */
export const profileUrl = (network: SocialNetwork, handle: string): string => {
  const at = encodeURIComponent(handle);
  if (network === "instagram") return `https://www.instagram.com/${at}/`;
  if (network === "facebook") return `https://www.facebook.com/${at}`;
  if (network === "youtube") return `https://www.youtube.com/@${at}`;
  if (network === "x") return `https://x.com/${at}`;
  return `https://www.linkedin.com/in/${at}`;
};

export const isSocialNetwork = (value: unknown): value is SocialNetwork => (SOCIAL_NETWORKS as readonly unknown[]).includes(value);
