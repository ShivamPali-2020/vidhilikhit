-- Phase 5 — the content store: what Siddhesh edits in the dashboard and
-- publishes to the website.
--
-- Each row holds one document's changes from the repo's seed files (only the
-- edited fields, as a JSON object): `draft` while being edited, `published`
-- once live. Keys: `site` (business details), `services` (consultation
-- prices, lengths, order, visibility, new ones), `services:<lang>` (their
-- words), and later `page:<page>:<lang>`.
--
-- • Admins read the drafts and save them under row-level security; they can't
--   write `published` directly.
-- • Publishing (`publish_content()`) is the backend's: it copies every changed
--   draft to `published`, logs it, and then asks Cloudflare to rebuild.
-- • The build reads what's published through `published_content()`, which
--   anyone may call (it is the public website's content); the backend reads it
--   for prices and names. See docs/dashboard/SKILL.md.

create table public.site_content (
  key text primary key check (key ~ '^[a-z][a-z0-9-]*(:[a-z0-9-]+)*$' and char_length(key) <= 80),
  draft jsonb not null default '{}'::jsonb check (jsonb_typeof(draft) = 'object' and octet_length(draft::text) <= 200000),
  published jsonb not null default '{}'::jsonb check (jsonb_typeof(published) = 'object' and octet_length(published::text) <= 200000),
  -- Saved changes that aren't live yet.
  has_changes boolean generated always as (draft is distinct from published) stored,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  published_at timestamptz
);

comment on table public.site_content is
  'Dashboard edits over the repo''s seed content: draft while editing, published once live (publish_content()).';

create trigger site_content_stamp_editor
  before insert or update of draft on public.site_content
  for each row execute function public.stamp_editor();

alter table public.site_content enable row level security;
revoke all on table public.site_content from anon, authenticated;
grant select on table public.site_content to authenticated;
grant insert (key, draft) on table public.site_content to authenticated;
grant update (draft) on table public.site_content to authenticated;

create policy "Admins see drafts and what's published"
  on public.site_content for select to authenticated
  using ((select public.is_admin()));

create policy "Admins start a document"
  on public.site_content for insert to authenticated
  with check ((select public.is_admin()));

create policy "Admins edit drafts"
  on public.site_content for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- Every publish: when, by whom, and which documents went live.
create table public.content_publishes (
  id bigint generated always as identity primary key,
  published_at timestamptz not null default now(),
  published_by uuid references auth.users (id) on delete set null,
  keys text[] not null default '{}'
);

create index content_publishes_published_at_idx on public.content_publishes (published_at desc);

alter table public.content_publishes enable row level security;
revoke all on table public.content_publishes from anon, authenticated;
grant select on table public.content_publishes to authenticated;

create policy "Admins see the publishes"
  on public.content_publishes for select to authenticated
  using ((select public.is_admin()));

-- Makes every saved draft live and logs it (even with nothing new, so a
-- rebuild is recorded too). Returns the log row: its time and the keys.
create or replace function public.publish_content(p_by uuid)
returns table (published_at timestamptz, keys text[])
language plpgsql
security definer
set search_path = ''
as $$
declare
  moment timestamptz := now();
  changed text[];
begin
  with moved as (
    update public.site_content c
    set published = c.draft, published_at = moment
    where c.has_changes
    returning c.key
  )
  select coalesce(array_agg(m.key order by m.key), '{}') into changed from moved m;

  insert into public.content_publishes (published_at, published_by, keys) values (moment, p_by, changed);
  return query select moment, changed;
end;
$$;

-- What the website shows: every document's published changes. Public, as the
-- site itself is (the build calls it with the publishable key).
create or replace function public.published_content()
returns table (key text, content jsonb, published_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.key, c.published, c.published_at
  from public.site_content c
  where c.published_at is not null
  order by c.key;
$$;

revoke execute on function public.publish_content(uuid) from public, anon, authenticated;
grant execute on function public.publish_content(uuid) to service_role;
revoke execute on function public.published_content() from public;
grant execute on function public.published_content() to anon, authenticated, service_role;
