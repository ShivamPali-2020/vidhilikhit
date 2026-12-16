import type { BackendEnv } from "./env.ts";
import type { Fetch } from "./http.ts";

/** A refused database request; `code` is Postgres's (e.g. 23P01 = overlapping booking). */
export class DbError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "DbError";
  }
}

/** Postgres: an exclusion constraint refused the row (two live bookings at the same time). */
export const OVERLAP = "23P01";

/** Postgres: a unique key refused the row (it's already there). */
export const UNIQUE = "23505";

/** The most rows Supabase's API returns for one request (`max_rows`). */
const PAGE = 1000;

/**
 * The backend's own database access through Supabase's REST API, with the
 * secret key (row-level security doesn't apply). Plain `fetch`, so it runs
 * anywhere; paths are PostgREST's (`bookings?id=eq.…`).
 */
export const createDb = (env: BackendEnv, fetcher: Fetch) => {
  const key = env.supabaseSecretKey;
  // New-style secret keys aren't JWTs and go in `apikey` only; a legacy service-role key also goes in Authorization.
  const auth: Record<string, string> = key.startsWith("sb_secret_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };

  const call = async <T>(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<T> => {
    const response = await fetcher(`${env.supabaseUrl}/rest/v1/${path}`, {
      method: init.method ?? "GET",
      headers: { ...auth, "Content-Type": "application/json", ...(init.prefer ? { Prefer: init.prefer } : {}) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const text = await response.text();
    const body: unknown = text ? JSON.parse(text) : null;
    if (!response.ok) {
      const error = (body ?? {}) as { code?: string; message?: string };
      throw new DbError(response.status, error.code ?? "", error.message ?? text);
    }
    return body as T;
  };

  return {
    /** Rows matching a PostgREST query, e.g. `bookings?select=*&id=eq.<id>`. At most 1,000 come back (the API's limit): use `selectAll` for a list that could be longer. */
    select: <T>(query: string) => call<T[]>(query),
    /** Every row matching a query, read 1,000 at a time; the query needs an `order` so the pages don't overlap. */
    selectAll: async <T>(query: string): Promise<T[]> => {
      const rows: T[] = [];
      for (let offset = 0; ; offset += PAGE) {
        const page = await call<T[]>(`${query}&limit=${PAGE}&offset=${offset}`);
        rows.push(...page);
        if (page.length < PAGE) return rows;
      }
    },
    /** Inserts one row and returns it. */
    insert: async <T>(table: string, row: object): Promise<T> => {
      const [created] = await call<T[]>(table, { method: "POST", body: row, prefer: "return=representation" });
      if (!created) throw new Error(`insert into ${table} returned nothing`);
      return created;
    },
    /** Inserts several rows at once (nothing returned); rows already there by `onConflict` are left as they are. */
    insertMany: (table: string, rows: object[], onConflict?: string) =>
      rows.length === 0
        ? Promise.resolve(null)
        : call<unknown>(onConflict ? `${table}?on_conflict=${onConflict}` : table, {
            method: "POST",
            body: rows,
            prefer: onConflict ? "resolution=ignore-duplicates,return=minimal" : "return=minimal",
          }),
    /** Inserts or replaces a row by its primary key. */
    upsert: (table: string, row: object) =>
      call<unknown>(table, { method: "POST", body: row, prefer: "resolution=merge-duplicates,return=minimal" }),
    /** Updates the rows matching `query` and returns them (empty when none matched). */
    update: <T>(query: string, patch: object) => call<T[]>(query, { method: "PATCH", body: patch, prefer: "return=representation" }),
    /** Deletes the rows matching `query`. */
    remove: (query: string) => call<unknown>(query, { method: "DELETE" }),
    /** Calls a database function. */
    rpc: <T>(name: string, args: object = {}) => call<T>(`rpc/${name}`, { method: "POST", body: args }),
    /** Storage, with the secret key (private buckets too). */
    storage: {
      /** A stored file's bytes; null when it isn't there. */
      download: async (bucket: string, path: string): Promise<Uint8Array | null> => {
        const response = await fetcher(`${env.supabaseUrl}/storage/v1/object/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`, { headers: auth });
        if (response.status === 404 || response.status === 400) return null;
        if (!response.ok) throw new DbError(response.status, "", await response.text());
        return new Uint8Array(await response.arrayBuffer());
      },
      /** What's directly in a folder ("" for the top): files and folders, by name. */
      list: async (bucket: string, folder: string): Promise<{ name: string; folder: boolean }[]> => {
        const response = await fetcher(`${env.supabaseUrl}/storage/v1/object/list/${bucket}`, {
          method: "POST",
          headers: { ...auth, "Content-Type": "application/json" },
          body: JSON.stringify({ prefix: folder, limit: 1000 }),
        });
        if (!response.ok) throw new DbError(response.status, "", await response.text());
        return ((await response.json()) as { name: string; id: string | null }[]).map((item) => ({ name: item.name, folder: item.id === null }));
      },
      /** Deletes files (paths in the bucket); missing ones are ignored. */
      remove: async (bucket: string, paths: string[]): Promise<void> => {
        if (paths.length === 0) return;
        const response = await fetcher(`${env.supabaseUrl}/storage/v1/object/${bucket}`, {
          method: "DELETE",
          headers: { ...auth, "Content-Type": "application/json" },
          body: JSON.stringify({ prefixes: paths }),
        });
        if (!response.ok) throw new DbError(response.status, "", await response.text());
      },
    },
  };
};

export type Db = ReturnType<typeof createDb>;

/** A refused Supabase Auth admin request; `code` is Auth's (e.g. `email_exists`). */
export class AuthAdminError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AuthAdminError";
  }
}

/** A sign-in account as Supabase Auth's admin API gives it (the parts the backend reads). */
export type AuthAccount = { id: string; email: string; last_sign_in_at: string | null };

/**
 * Supabase Auth's admin API, with the secret key: the backend makes, moves and
 * removes sign-in accounts for clients the team adds (docs/supabase/SKILL.md →
 * Profiles and the team's clients). Nobody is emailed by any of these.
 */
export const createAuthAdmin = (env: BackendEnv, fetcher: Fetch) => {
  const key = env.supabaseSecretKey;
  const auth: Record<string, string> = key.startsWith("sb_secret_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };

  const call = async <T>(path: string, method: string, body?: unknown): Promise<T> => {
    const response = await fetcher(`${env.supabaseUrl}/auth/v1/admin/${path}`, {
      method,
      headers: { ...auth, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    const parsed: unknown = text ? JSON.parse(text) : null;
    if (!response.ok) {
      const error = (parsed ?? {}) as { error_code?: string; code?: string | number; msg?: string; message?: string };
      throw new AuthAdminError(response.status, error.error_code ?? String(error.code ?? ""), error.msg ?? error.message ?? text);
    }
    return parsed as T;
  };

  return {
    /** A new account with its email already proven (no email sent, no password): its profile is made by the database (`handle_new_user`). */
    createUser: (input: { email: string; name: string; locale: string }) =>
      call<AuthAccount>("users", "POST", { email: input.email, email_confirm: true, user_metadata: { full_name: input.name, name: input.name, locale: input.locale } }),
    getUser: (id: string) => call<AuthAccount>(`users/${encodeURIComponent(id)}`, "GET"),
    /** Moves an account to another email, proven at once (no email sent). */
    updateEmail: (id: string, email: string) => call<AuthAccount>(`users/${encodeURIComponent(id)}`, "PUT", { email, email_confirm: true }),
    deleteUser: (id: string) => call<unknown>(`users/${encodeURIComponent(id)}`, "DELETE"),
  };
};

export type AuthAdmin = ReturnType<typeof createAuthAdmin>;

/** Who sent a request, from their access token (checked by Supabase Auth); null when it isn't valid. */
export const visitorFrom = async (env: BackendEnv, fetcher: Fetch, token: string): Promise<{ id: string; email: string } | null> => {
  const response = await fetcher(`${env.supabaseUrl}/auth/v1/user`, {
    headers: { apikey: env.supabasePublishableKey, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return null;
  const user = (await response.json()) as { id?: string; email?: string };
  return user.id ? { id: user.id, email: user.email ?? "" } : null;
};

/** Whether the token's owner is an admin (`is_admin()`, asked as them, so the database decides). */
export const isAdmin = async (env: BackendEnv, fetcher: Fetch, token: string): Promise<boolean> => {
  const response = await fetcher(`${env.supabaseUrl}/rest/v1/rpc/is_admin`, {
    method: "POST",
    headers: { apikey: env.supabasePublishableKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  return response.ok && (await response.json()) === true;
};

/** The token owner's role (`my_role()`, asked as them): owners do everything, team members (`admin`) run sessions and the website. */
export const roleOf = async (env: BackendEnv, fetcher: Fetch, token: string): Promise<"owner" | "admin" | "client"> => {
  const response = await fetcher(`${env.supabaseUrl}/rest/v1/rpc/my_role`, {
    method: "POST",
    headers: { apikey: env.supabasePublishableKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!response.ok) return "client";
  const role: unknown = await response.json();
  return role === "owner" || role === "admin" ? role : "client";
};
