-- Campaign emails with pictures and attached files (docs/dashboard/SKILL.md →
-- Campaigns), keeping as little as possible:
--
-- • Pictures (`campaign-images`, public): an email shows a picture by its
--   link each time it's opened, so they stay. The dashboard shrinks them
--   first (about 150 KB). `<campaign id>/<name>.jpg`. Owners add and remove;
--   anyone can view (the link is what the email uses). A draft's pictures go
--   when it's deleted, and the ones taken out of the text go when it's sent.
-- • Attached files (`campaign-files`, private): travel inside each email, so
--   they're kept only while the campaign goes out, then deleted by the
--   backend. `<campaign id>/<file name>`. Owners add and remove; the backend
--   reads them. email_campaigns.attachments keeps their names and sizes.
-- • email_campaign_sends: now cleared the day after a campaign finishes (it's
--   only needed to send each email once and to count today's emails).
-- • A campaign that emailed anyone can no longer be deleted, so its pictures
--   keep working in the emails it sent.

alter table public.email_campaigns
  add column attachments jsonb not null default '[]'::jsonb
    check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 5);

comment on column public.email_campaigns.attachments is
  'Files attached to the campaign''s emails: [{ name, size, type }]. The files are in Storage `campaign-files` only until it has gone out.';
comment on table public.email_campaign_sends is
  'One row per recipient while a campaign goes out (batches, never twice); cleared the day after it finishes.';

grant update (attachments) on table public.email_campaigns to authenticated;

drop policy "Owners remove drafts" on public.email_campaigns;
create policy "Owners remove drafts" on public.email_campaigns for delete to authenticated
  using ((select public.is_owner()) and (status = 'draft' or (status = 'cancelled' and sent = 0 and failed = 0)));

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('campaign-images', 'campaign-images', true, 1048576, array['image/jpeg', 'image/png']),
  ('campaign-files', 'campaign-files', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'text/plain'])
on conflict (id) do nothing;

create policy "Owners add campaign pictures"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'campaign-images' and (select public.is_owner()));
create policy "Owners see campaign pictures"
  on storage.objects for select to authenticated
  using (bucket_id = 'campaign-images' and (select public.is_owner()));
create policy "Owners remove campaign pictures"
  on storage.objects for delete to authenticated
  using (bucket_id = 'campaign-images' and (select public.is_owner()));

create policy "Owners manage campaign files"
  on storage.objects for all to authenticated
  using (bucket_id = 'campaign-files' and (select public.is_owner()))
  with check (bucket_id = 'campaign-files' and (select public.is_owner()));
