# Visitor tracking controls and Insights clean-up (plan)

Status: **planned 2026-12-17, all decisions taken, nothing built.** Asked: "in Settings give me options to stop visitors tracking as it can violate the rules of storing the data … also an option to clean up the insights … Siddhesh can choose where to send the dump". When built, the rules move into [SKILL.md](SKILL.md) and [insights-tracking.md](insights-tracking.md) and this page is removed.

## Decisions

1. **Tracking switch:** Settings → Visitor tracking: **On / India only / Off**.
2. **What a clean-up deletes:** picked per clean-up: **visit details** (each visit, its pages and steps, city, links to signed-in clients; always), **bookings' copied journeys** (optional: bookings keep only their source, e.g. Instagram), **daily totals** (optional: Insights' long-term charts start again). Bookings, clients, plans, payments and money are never touched.
3. **Period:** everything **before a date** (today by default = everything so far).
4. **The dump:** CSV files in one `.zip`, made before anything is deleted; Siddhesh can **download it** and/or **email a private download link** (works 7 days, then the file is deleted) to himself, another owner or an address he types.
5. **Safety:** **owners only**; "Make a copy first" ticked by default (can be unticked); confirmed by typing the number of visits being deleted; each clean-up logged (who, when, what, the date) and listed in Settings.
6. **Automatic tidy:** visit details kept **30, 60 or 90 days** (Settings; 90 by default).

## Design

### The setting

- `tracking_settings`: one row: `mode` (`on` / `india` / `off`), `keep_days` (30 / 60 / 90), `changed_by`, `changed_at`; no row = on, 90 (today's behaviour). Owners change it through the backend (like `payment_settings`); `tracking_changes` keeps each change (who, when, from → to) so Insights can say since when.
- `current_tracking()` (anyone; only the mode): the website's build reads it (`scripts/content.mjs` → `src/generated/tracking.json`, like `payments.json`). Saving calls the deploy hook, so browsers follow within minutes.

### What each mode does

| | Browser (after the rebuild) | Backend and database (at once on save) |
|---|---|---|
| **On** | As today | As today |
| **India only** | As today (only the network knows the country) | `/api/e` stores nothing for a beacon whose country (from the Worker) isn't `IN`, or is unknown; `link_visit()` only links visits that exist, so foreign visitors are never linked. The random ID still sits in the foreign visitor's browser, but nothing about them reaches us |
| **Off** | The tracker doesn't load; the browser's `vl-journey` is removed; WhatsApp messages carry no website code (an offer code still shows) | `/api/e` and `link_visit()` store nothing; no new daily totals |

- **Insights while not On:** a note on the pages that use visits (Home card, Live now, Website, Journey, a person's journey, came back, a client's Website visits): "Visitor tracking is off since 18 Dec" / "India only since 18 Dec: visitors outside India aren't counted". Bookings, money, consultations, clients and payments keep working (they come from bookings, not visits). Charts show the gap.
- **Privacy policy** (en/hi/mr): one line for India only ("Visitors outside India aren't tracked"), and "kept up to 90 days" wording so any `keep_days` stays true. Off needs no change (the policy describes what may happen).

### Automatic tidy (30 / 60 / 90)

`tidy_insights()` deletes visits and `visit_people` older than `keep_days`. Every place that says or assumes 90 days reads the setting: Website ref lookup (`visit_by_ref()`), journeys copied to bookings (last `keep_days − 1` days), a client's Website visits, a person's journey, Recent visitors, Insights' exact-vs-daily-totals boundary and its "last 90 days" words, the privacy policy.

### The clean-up

Settings → **Insights data** → **Clean up…** (owners):

1. **Before** (date, today by default) and the ticks (visit details always; bookings' journeys; daily totals). A preview counts what goes: `insights_cleanup_preview(before, parts)` ("2,340 visits, 41 client links, 12 bookings' journeys, 85 days of totals").
2. **Make a copy first** (ticked): download now, and/or email a link to: owners (checkboxes) + one typed address.
3. Type the visit count to confirm → **Delete**.

How it runs (built so Supabase's free-tier function limits never matter):
- The **dashboard** builds the dump in the browser: it reads the rows a page at a time through owner-only functions (1,000 rows per call, like every list), writes CSV files (`visits.csv` with pages and steps, `client-links.csv` with the client's name and email, `journeys.csv`, `daily-totals.csv`, `README.txt` saying what each column means) and zips them (`fflate`, small, free).
- Download: saved straight from the browser. Email: the zip is uploaded to a private bucket `insights-exports` (owners only), then `POST /api/admin/insights/export-link` emails a 7-day signed link (Brevo) to the chosen addresses; the sweep deletes exports older than 7 days.
- Only after the copy is made (and uploaded, if emailing) does the dashboard call `insights_cleanup(before, parts, expected_visits)`: one transaction, refuses if the visit count changed from what was confirmed, deletes, writes `insights_cleanups` (who, when, before, parts, counts, where the copy went) and returns the counts.
- The Settings page lists past clean-ups and active download links.

### Defaults I chose (say if you want otherwise)

- The dump includes linked clients' names and emails (it's Siddhesh's own record); the emailed link expires in 7 days and the email says it holds personal data.
- Changing the switch and the period is owners only; the team sees the current mode as a note.
- The Monday email and urgent pushes say nothing about visits while tracking is Off.

## Parts

1. **Switch + enforcement:** migration (`tracking_settings`, `tracking_changes`, `current_tracking()`, checks in `record_visit_events()` / `visit_left()` / `visit_seen()` / `link_visit()`), backend route + country check in `/api/e`, Settings card, build reads the mode, tracker off, WhatsApp code off, deploy hook on save.
2. **Insights notes** while India only / Off, and the privacy line.
3. **Keep 30 / 60 / 90 days** and every 90-day place.
4. **Clean-up:** preview, the dump in the browser, private bucket + emailed link + 7-day expiry in the sweep, `insights_cleanup()`, the log.

Each part: database tests (PGlite), backend tests, component logic tests, docs (dashboard, insights-tracking, supabase, backend, legal) updated. Migrations pushed to test and deployed only with your OK.
