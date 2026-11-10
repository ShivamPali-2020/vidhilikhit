-- How clients book (Settings → How clients book; docs/booking-payments/SKILL.md):
-- the content store's `booking` document, `{ "mode": "whatsapp" | "online" }`.
-- Saved as a draft and live with Publish, like prices: the website is built
-- with it, and the backend refuses new online orders and payment links while
-- it says WhatsApp. Owners only, like prices and business details. Before an
-- owner first chooses there is no row, and the website's build variable decides.

alter table public.site_content drop constraint site_content_known_keys;
alter table public.site_content
  add constraint site_content_known_keys
  check (key in ('site', 'services', 'pages', 'booking') or key ~ '^(services|layout):[a-z0-9-]+$');

drop policy "The team starts a document; prices and business details are the owner's" on public.site_content;
create policy "The team starts a document; prices, business details and how clients book are the owner's"
  on public.site_content for insert to authenticated
  with check ((select public.is_admin()) and (key not in ('site', 'services', 'booking') or (select public.is_owner())));

drop policy "The team edits drafts; prices and business details are the owner's" on public.site_content;
create policy "The team edits drafts; prices, business details and how clients book are the owner's"
  on public.site_content for update to authenticated
  using ((select public.is_admin()) and (key not in ('site', 'services', 'booking') or (select public.is_owner())))
  with check ((select public.is_admin()) and (key not in ('site', 'services', 'booking') or (select public.is_owner())));
