import { lastWeek, weeklyDue } from "../../../../src/lib/insights/weekly.ts";
import type { WeeklyInsights, WeeklyLocale, WeeklyRange } from "../../../../src/types/weekly.ts";
import { weeklyEmail } from "../emails/weekly-email.ts";
import type { RenderedEmail } from "../emails/welcome-email.ts";
import type { createDb } from "../supabase.ts";

type Db = ReturnType<typeof createDb>;
type Send = (to: string, email: RenderedEmail, key: string) => Promise<boolean>;
type OwnerRow = { email: string; is_owner: boolean; weekly_email: boolean | null; weekly_locale: string | null };

const localeOf = (value: string | null | undefined): WeeklyLocale => (value === "hi" || value === "mr" ? value : "en");

/**
 * The Monday Insights email (docs/dashboard/SKILL.md → Insights → The Monday
 * email). The sweep calls `sendDue()` every 5 minutes: on Monday from 8:00
 * India time it emails each owner with the Monday email on (Team page), in
 * their language, about last week. Each owner's week is claimed first
 * (`claim_insights_alert('weekly', '<monday>|<email>')`), so it goes once
 * however often the sweep runs, and is given back when sending fails so the
 * next sweep tries again (that Monday only). `sendTest()` emails one owner
 * now (Team → Send me a test), claiming nothing. Never throws from the
 * sweep: an email mustn't stop it.
 */
export const createWeekly = (db: Db, send: Send, siteUrl: string, now: () => number) => {
  const weekOf = (range: WeeklyRange) => db.rpc<WeeklyInsights>("insights_weekly", { p_from: range.from, p_to: range.to });

  const sendDue = async (): Promise<number> => {
    if (!weeklyDue(now())) return 0;
    let sent = 0;
    try {
      const owners = (await db.select<OwnerRow>("admin_emails?select=email,is_owner,weekly_email,weekly_locale&is_owner=eq.true")).filter(
        (row) => row.is_owner && row.weekly_email !== false,
      );
      if (owners.length === 0) return 0;
      const range = lastWeek(now());
      let week: WeeklyInsights | undefined;
      for (const owner of owners) {
        const key = `${range.monday}|${owner.email}`;
        if (!(await db.rpc<boolean>("claim_insights_alert", { p_kind: "weekly", p_key: key }))) continue;
        try {
          week ??= await weekOf(range);
          const ok = await send(owner.email, weeklyEmail({ week, range, locale: localeOf(owner.weekly_locale), siteUrl }), `weekly-${key}`);
          if (!ok) throw new Error("the email service refused it");
          sent += 1;
        } catch (error) {
          console.error(`Monday email to ${owner.email} not sent; trying again next sweep`, error);
          await db.rpc("release_insights_alert", { p_kind: "weekly", p_key: key }).catch(() => undefined);
        }
      }
    } catch (error) {
      console.error("Monday emails not sent", error);
    }
    return sent;
  };

  /** Last week's email to one owner now, marked as a test (whether or not their Monday email is on). Resolves false when it couldn't go. */
  const sendTest = async (email: string): Promise<boolean> => {
    const [owner] = await db.select<OwnerRow>(`admin_emails?select=email,is_owner,weekly_email,weekly_locale&email=eq.${encodeURIComponent(email)}`);
    if (!owner?.is_owner) return false;
    const range = lastWeek(now());
    const week = await weekOf(range);
    return send(email, weeklyEmail({ week, range, locale: localeOf(owner.weekly_locale), siteUrl, test: true }), `weekly-test-${email}-${now()}`);
  };

  return { sendDue, sendTest };
};
