import type { PlanWords } from "../../types/subscription.ts";

/**
 * Loyalty badges (docs/dashboard/SKILL.md → Client types): which badges a
 * client has earned (or received/lost by owner override), and how far they
 * are from the next one. Pure and self-contained, so the website's account
 * page and the dashboard agree.
 */

/** The automatic badges. */
export type BadgeKind = "regular" | "loyal" | "premium" | "longterm";
export const BADGE_KINDS: readonly BadgeKind[] = ["regular", "loyal", "premium", "longterm"];

/** Per-client manual overrides for the four automatic badges (`true` = granted, `false` = revoked). */
export type BadgeOverrides = Partial<Record<BadgeKind, boolean>>;

/** A colour from the fixed set (`badge_color`), safe in light and dark. */
export type BadgeColor = "gold" | "indigo" | "emerald" | "violet" | "rose" | "sky" | "amber";

/** One automatic badge's settings. */
export type BadgeSetting = { kind: BadgeKind; enabled: boolean; name: PlanWords; color: BadgeColor; threshold: number | null };

/** What a client has, to work out their automatic badges. */
export type ClientStanding = {
  /** Sessions held (completed, or confirmed and over). */
  sessions: number;
  /** An active plan they paid for (not complimentary). */
  paidPlan: boolean;
  /** Months they've held a plan in total (any plan), rounded down. */
  planMonths: number;
  /** They've had more than one plan (a renewal). */
  renewed: boolean;
};

/** A badge a client has, ready to show. */
export type EarnedBadge = { kind: BadgeKind | "tag"; name: string; color: BadgeColor };

const MONTH = 30 * 86_400_000;

/**
 * Computes a client's automatic-badge standing from their session count and
 * subscription history. Credits given without a plan (credit packs) don't
 * count: Premium and Long-term are about plans.
 */
export const standingFromPlans = (
  sessions: number,
  subscriptions: readonly { status: string; paidBy: string; startsAt: string; endsAt: string; kind?: string }[],
  now: number,
): ClientStanding => {
  const plans = subscriptions.filter((plan) => plan.kind !== "credits");
  const paidPlan = plans.some(
    (plan) => plan.status === "active" && plan.paidBy !== "free" && Date.parse(plan.endsAt) > now && Date.parse(plan.startsAt) <= now,
  );
  const planMonths = Math.floor(
    plans.reduce((total, plan) => total + Math.max(0, Math.min(Date.parse(plan.endsAt), now) - Date.parse(plan.startsAt)), 0) / MONTH,
  );
  return { sessions, paidPlan, planMonths, renewed: plans.length > 1 };
};

/** The default sessions/months a badge needs when its setting has no threshold. */
const DEFAULT_THRESHOLD: Record<BadgeKind, number | null> = { regular: 3, loyal: 10, premium: null, longterm: 12 };

/** Whether a client qualifies by the automatic rule alone (ignoring manual overrides). */
export const meetsBadgeRule = (kind: BadgeKind, standing: ClientStanding, threshold: number | null): boolean => {
  const need = threshold ?? DEFAULT_THRESHOLD[kind];
  switch (kind) {
    case "regular":
    case "loyal":
      return standing.sessions >= (need ?? 0);
    case "premium":
      return standing.paidPlan;
    case "longterm":
      return standing.renewed || standing.planMonths >= (need ?? 12);
  }
};

/** Whether a client has one automatic badge (an explicit override wins over the rule). */
export const hasBadge = (kind: BadgeKind, standing: ClientStanding, threshold: number | null, override?: boolean): boolean =>
  override === true || override === false ? override : meetsBadgeRule(kind, standing, threshold);

const pick = (words: PlanWords, locale: string) => (locale === "hi" || locale === "mr" ? words[locale]?.trim() : undefined) || words.en.trim();

/**
 * The badges a client has earned or been assigned, in order, from the settings
 * (disabled ones left out), per-client overrides, and any shown tags.
 */
export const earnedBadges = (
  settings: readonly BadgeSetting[],
  standing: ClientStanding,
  tags: readonly { name: PlanWords; color: BadgeColor }[],
  locale: string,
  overrides: BadgeOverrides = {},
): EarnedBadge[] => {
  const earned: EarnedBadge[] = [];
  for (const kind of BADGE_KINDS) {
    const setting = settings.find((item) => item.kind === kind);
    if (setting?.enabled && hasBadge(kind, standing, setting.threshold, overrides[kind])) {
      earned.push({ kind, name: pick(setting.name, locale), color: setting.color });
    }
  }
  for (const tag of tags) earned.push({ kind: "tag", name: pick(tag.name, locale), color: tag.color });
  return earned;
};

/** A badge a client is working towards: the next count badge they haven't earned, with how far they are. */
export type NextBadge = { name: string; color: BadgeColor; have: number; need: number };

/**
 * The next session-counted badge (Regular, then Loyal) the client hasn't
 * earned yet and isn't manually overridden for, for a progress ring; null when
 * they've earned them all (or the ones that count sessions are off).
 */
export const nextBadge = (
  settings: readonly BadgeSetting[],
  standing: ClientStanding,
  locale: string,
  overrides: BadgeOverrides = {},
): NextBadge | null => {
  const counted = (["regular", "loyal"] as const)
    .map((kind) => settings.find((item) => item.kind === kind))
    .filter((setting): setting is BadgeSetting => Boolean(setting?.enabled) && overrides[setting!.kind] === undefined)
    .map((setting) => ({ setting, need: setting.threshold ?? DEFAULT_THRESHOLD[setting.kind] ?? 0 }))
    .filter(({ need }) => standing.sessions < need)
    .sort((a, b) => a.need - b.need)[0];
  return counted ? { name: pick(counted.setting.name, locale), color: counted.setting.color, have: standing.sessions, need: counted.need } : null;
};

/** The badge colours as Tailwind classes (filled pill), for light and dark. */
export const BADGE_CLASS: Record<BadgeColor, string> = {
  gold: "bg-gradient-to-r from-brand-gold to-accent text-brand-indigo",
  indigo: "bg-brand-indigo text-brand-gold",
  emerald: "bg-emerald-600/15 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
  violet: "bg-violet-600/15 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200",
  rose: "bg-rose-600/15 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200",
  sky: "bg-sky-600/15 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200",
  amber: "bg-amber-500/20 text-amber-800 dark:bg-amber-500/25 dark:text-amber-100",
};
