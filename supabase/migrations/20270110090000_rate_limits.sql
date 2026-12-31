-- Rate limits for the public payment routes (docs/backend/SKILL.md → Rate
-- limits; `supabase/functions/_shared/rate-limit.ts`).
--
-- * `rate_limits`: how often each key called in its current stretch of time.
--   A key is a rule and a keyed hash (of an address, an email or a booking's
--   id), never the value itself. Backend only.
-- * `take_rate_limit()`: counts one call against each key, in order, and stops
--   at the first one over its limit. Returns 0 (go ahead) or the seconds to
--   wait. One statement per key, so calls at the same moment all count. It
--   also clears a few keys that ran out long ago, so nothing needs sweeping.

create table if not exists public.rate_limits (
  key text primary key check (char_length(key) between 1 and 120),
  hits integer not null default 1,
  resets_at timestamptz not null
);

create index if not exists rate_limits_resets_at_idx on public.rate_limits (resets_at);

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.rate_limits to service_role;

create or replace function public.take_rate_limit(p_keys text[], p_limits integer[], p_seconds integer[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  counted public.rate_limits;
begin
  if coalesce(cardinality(p_keys), 0) not between 1 and 5
     or cardinality(p_limits) is distinct from cardinality(p_keys)
     or cardinality(p_seconds) is distinct from cardinality(p_keys) then
    raise exception 'bad_rate_limit' using errcode = '22023';
  end if;

  delete from public.rate_limits
   where key in (
     select r.key from public.rate_limits r
      where r.resets_at < now() - interval '10 minutes'
      order by r.resets_at
      limit 20
      for update skip locked
   );

  for i in 1 .. cardinality(p_keys) loop
    insert into public.rate_limits as r (key, hits, resets_at)
    values (p_keys[i], 1, now() + make_interval(secs => p_seconds[i]))
    on conflict (key) do update
       set hits = case when r.resets_at <= now() then 1 else least(r.hits + 1, p_limits[i] + 1) end,
           resets_at = case when r.resets_at <= now() then excluded.resets_at else r.resets_at end
    returning r.* into counted;
    if counted.hits > p_limits[i] then
      return greatest(1, ceil(extract(epoch from counted.resets_at - now()))::integer);
    end if;
  end loop;
  return 0;
end;
$$;

revoke execute on function public.take_rate_limit(text[], integer[], integer[]) from public, anon, authenticated;
grant execute on function public.take_rate_limit(text[], integer[], integer[]) to service_role;
