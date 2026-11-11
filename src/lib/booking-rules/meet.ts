/**
 * Meeting links (docs/booking-payments/SKILL.md → Meeting links). A session
 * gets a Google Meet by itself; Siddhesh can paste or change it to any
 * https link (Google Meet, Zoom, Microsoft Teams or another), and every
 * "Join" button names the platform the link is on. Pure and self-contained
 * (the backend imports it by relative path).
 */

/** Where a meeting link opens. */
export type MeetingPlatform = "meet" | "zoom" | "teams" | "other";

/** The platform's own name, for "Join on Zoom" (brand names stay the same in every language). */
export const PLATFORM_NAMES: Record<Exclude<MeetingPlatform, "other">, string> = { meet: "Google Meet", zoom: "Zoom", teams: "Microsoft Teams" };

const MEET = /^(?:https?:\/\/)?meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})(?:[/?#]\S*)?$/i;

/**
 * A Google Meet link as it's pasted ("meet.google.com/abc-defg-hij", with or
 * without https:// or anything after the code), in its plain form; null when
 * it isn't one.
 */
export const meetLink = (input: string): string | null => {
  const match = MEET.exec(input.trim());
  return match?.[1] ? `https://meet.google.com/${match[1].toLowerCase()}` : null;
};

/** The longest link kept. */
export const MAX_MEETING_LINK = 300;

/**
 * Any meeting link as it's pasted, cleaned: a Google Meet link in its plain
 * form, else an https web address (one without a scheme gets https://);
 * null for anything else (http, other schemes, spaces, no dot in the host,
 * a user name or password in it, or too long).
 */
export const meetingLink = (input: string): string | null => {
  const meet = meetLink(input);
  if (meet) return meet;
  const text = input.trim();
  if (!text || /\s/.test(text) || text.length > MAX_MEETING_LINK) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname)) return null;
  const clean = url.toString();
  return clean.length <= MAX_MEETING_LINK ? clean : null;
};

/** The platform a link opens: Google Meet, Zoom, Microsoft Teams, or another. */
export const meetingPlatform = (url: string): MeetingPlatform => {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return "other";
  }
  const is = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  if (host === "meet.google.com") return "meet";
  if (is("zoom.us") || is("zoom.com")) return "zoom";
  if (is("teams.microsoft.com") || is("teams.live.com")) return "teams";
  return "other";
};

/** Words for a "Join" button: Google Meet's own, "Join {platform}" for Zoom or Teams, and a plain one for any other link. */
export type JoinLabels = { meet: string; on: string; link: string };

/** The "Join" button's words for a link ("Join Google Meet", "Join Zoom", "Join the meeting"). */
export const joinWords = (url: string, labels: JoinLabels): string => {
  const platform = meetingPlatform(url);
  if (platform === "meet") return labels.meet;
  if (platform === "other") return labels.link;
  return labels.on.replace("{platform}", PLATFORM_NAMES[platform]);
};
