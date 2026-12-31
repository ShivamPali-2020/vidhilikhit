import type { Context } from "hono";
import { hmacHex } from "./crypto.ts";
import type { BackendEnv } from "./env.ts";
import { failure } from "./http.ts";
import type { Db } from "./supabase.ts";

type Limit = { calls: number; seconds: number };

/**
 * How often the public payment routes may be called (docs/backend/SKILL.md →
 * Rate limits). `each` is per booking, order or email; `address` is per IP
 * address and generous, because many phones share one address on Indian
 * mobile networks. The payment check asks every 4 seconds, so its limit
 * leaves room for two open tabs.
 */
export const RATE_LIMITS = {
  /** Making a booking or plan order (a new order at the gateway each time). */
  order: { each: { calls: 12, seconds: 600 }, address: { calls: 60, seconds: 600 } },
  /** Opening the payment window (again). */
  checkout: { each: { calls: 12, seconds: 60 }, address: { calls: 120, seconds: 60 } },
  /** Asking how a payment stands, or checking the window's result. */
  check: { each: { calls: 40, seconds: 60 }, address: { calls: 400, seconds: 60 } },
  /** The browser's own reports of a window closed or not opened. */
  problem: { each: { calls: 10, seconds: 600 }, address: { calls: 120, seconds: 600 } },
} as const satisfies Record<string, { each: Limit; address: Limit }>;

export type RateRule = keyof typeof RATE_LIMITS;

/** The caller's address: Cloudflare's own header (Supabase sits behind it; a caller can't set it), else the proxy's first. */
export const callerAddress = (header: (name: string) => string | undefined): string | null =>
  header("cf-connecting-ip")?.trim() || header("x-forwarded-for")?.split(",")[0]?.trim() || null;

/**
 * Counts a call and answers `429 too_many` (with `Retry-After`) when it's over
 * a limit, or null to go ahead. Counted in the database, since each copy of
 * the function has its own memory. Addresses, emails and ids are kept only as
 * keyed hashes. If the count itself can't be read, the call goes ahead: a
 * limiter that's down mustn't stop anyone from paying.
 */
export const createRateLimiter = (env: BackendEnv, db: Db) => {
  const keyOf = async (rule: RateRule, kind: "each" | "address", value: string) => `${rule}:${kind}:${(await hmacHex(env.supabaseSecretKey || "vidhilikhit", value.toLowerCase())).slice(0, 40)}`;

  const wait = async (rule: RateRule, subject: string, address: string | null): Promise<number> => {
    const limits = RATE_LIMITS[rule];
    // The address first: past its limit, made-up ids add nothing to the table.
    const counts = [...(address ? [{ kind: "address" as const, value: address }] : []), { kind: "each" as const, value: subject }];
    try {
      const seconds = await db.rpc<number>("take_rate_limit", {
        p_keys: await Promise.all(counts.map(({ kind, value }) => keyOf(rule, kind, value))),
        p_limits: counts.map(({ kind }) => limits[kind].calls),
        p_seconds: counts.map(({ kind }) => limits[kind].seconds),
      });
      return Number(seconds) || 0;
    } catch (error) {
      console.error("rate limit not counted", error);
      return 0;
    }
  };

  return async (c: Context, rule: RateRule, subject: string): Promise<Response | null> => {
    const seconds = await wait(rule, subject, callerAddress((name) => c.req.header(name)));
    if (seconds <= 0) return null;
    c.header("Retry-After", String(seconds));
    return c.json(failure("too_many", "Too many tries. Please wait a few minutes and try again."), 429);
  };
};

export type RateLimiter = ReturnType<typeof createRateLimiter>;
