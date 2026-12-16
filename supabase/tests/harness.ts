import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

/**
 * A throwaway Postgres (PGlite, in memory) shaped like a Supabase project, so
 * the migrations and their row-level security can be tested in `npm test`
 * without Docker or the real database.
 *
 * It recreates only what the migrations rely on: the `anon`, `authenticated`
 * and `service_role` roles, `auth.users`, `auth.uid()` (read from the request's
 * JWT `sub`, as Supabase does), Storage's buckets and objects (with
 * `storage.foldername()`), Realtime's `send()` and `messages`, and Supabase's default grants, which give the
 * API roles everything on new tables - so the tests also prove the migrations
 * take those grants back. `pg_trgm` is loaded as on Supabase (the search indexes).
 */

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    email_confirmed_at timestamptz,
    last_sign_in_at timestamptz,
    raw_user_meta_data jsonb default '{}'::jsonb,
    -- Supabase allows a phone number on one account only.
    phone text unique
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;

  -- Storage, as far as the migrations use it: buckets, objects under row-level security, foldername().
  create schema storage;
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null,
    owner uuid,
    created_at timestamptz default now()
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
  $$;
  grant usage on schema storage to anon, authenticated, service_role;
  grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
  grant select on storage.buckets to anon, authenticated, service_role;
  grant execute on function storage.foldername(text) to anon, authenticated, service_role;

  -- Realtime's broadcast from the database: send() stores a message; who may hear a private topic is row-level security on messages.
  create schema realtime;
  create table realtime.messages (
    id bigserial primary key,
    topic text not null,
    extension text not null default 'broadcast',
    payload jsonb,
    event text,
    private boolean default true,
    inserted_at timestamptz not null default now()
  );
  alter table realtime.messages enable row level security;
  create function realtime.topic() returns text language sql stable as $$
    select nullif(current_setting('realtime.topic', true), '')
  $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$
    insert into realtime.messages (payload, event, topic, private) values (payload, event, topic, private)
  $$;
  grant usage on schema realtime to anon, authenticated, service_role;
  grant select on realtime.messages to anon, authenticated;
  grant execute on function realtime.topic() to anon, authenticated, service_role;

  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

const MIGRATIONS = join(import.meta.dirname, "..", "migrations");

/** A fresh database with every migration in `supabase/migrations/` applied, in order. */
export const createTestDatabase = async () => {
  const db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(SUPABASE_STUB);
  for (const file of readdirSync(MIGRATIONS).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }

  /** Runs as the database owner (like the SQL editor or the backend's secret key): no row-level security. */
  const asOwner = async () => {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  };

  /** Runs as a signed-in visitor, the way the website's requests arrive. */
  const asUser = async (id: string) => {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${id}', false); set role authenticated;`);
  };

  /** Runs as a visitor who isn't signed in. */
  const asAnon = async () => {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;");
  };

  /** Creates an account the way Supabase Auth does; `confirmed` = the email is proven. */
  const createUser = async (email: string, options: { confirmed?: boolean; meta?: object } = {}) => {
    await asOwner();
    const { rows } = await db.query<{ id: string }>(
      "insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values ($1, $2, $3) returning id",
      [email, options.confirmed === false ? null : new Date().toISOString(), JSON.stringify(options.meta ?? {})],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error("user not created");
    return id;
  };

  // Each test booking gets its own hour, since live bookings can't overlap.
  let bookingCount = 0;

  /** Adds a booking the way the backend does: as a guest unless `userId` is given. */
  const createBooking = async (email: string, userId: string | null = null) => {
    await asOwner();
    bookingCount += 1;
    const { rows } = await db.query<{ id: string }>(
      `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, amount_paise, user_id)
       values ('match-making', now() + make_interval(days => 2, hours => $3), now() + make_interval(days => 2, hours => $3, mins => 30),
               'Guest', $1, 219900, $2)
       returning id`,
      [email, userId, bookingCount],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error("booking not created");
    return id;
  };

  return { db, asOwner, asUser, asAnon, createUser, createBooking };
};

export type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>;
