# SEO growth plan: more visitors from Google and ChatGPT (plan)

Status: **planned 2026-12-17; batch 1 (parts 1, 2, 3, 4 and 6) built 2026-12-17 and released (v1.7.0); part 5 (Rashifal 2027, engine only) built 2026-12-17, not released** - their rules are in [SKILL.md](SKILL.md). Left: part 7 (measuring), and the off-site steps under decision 4. Asked: "make the SEO more powerful so that I should get more visitors both on Google & ChatGPT". Decisions are taken one at a time (below); when a part is built, its rules move into [SKILL.md](SKILL.md) and this page is removed.

## What the data says (Search Console, last 28 days, 2026-12-17)

- **Rashifal brings nearly all the search visitors**, and it's growing fast (+1,600% to +6,500% on the top queries). Top: "virgo horoscope today in marathi" 198 clicks, "tula rashi today" 69, "aaj ka dhanu rashifal" 58, "मिथुन राशि टुडे इन हिंदी" 43, then कन्या, धनु, सिंह, कर्क, makar.
- **People search in a mix of scripts and words:** Latin letters for Indian words ("tula rashi today", "aaj ka dhanu rashifal"), Devanagari ("धनु राशीचे आजचे भविष्य"), mixed ("kanya rashi today मराठी"), English sign names with a language ("virgo horoscope today in marathi"), and the periods today / tomorrow / weekly ("साप्ताहिक", "this week").
- **"rashi" is searched more than "rashifal"** in Latin letters; Marathi uses "राशी भविष्य", Hindi "राशिफल".
- ChatGPT already sends visitors (Insights → Website shows `chatgpt.com`).

## What's already there

Pre-rendered pages in en/hi/mr, 48 Rashifal pages per language with their own titles, hreflang, canonical, sitemap (216 URLs), JSON-LD (business, person, services, breadcrumbs, FAQ, tools), Lighthouse SEO 100. AI crawlers (GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot) get the pages (200).

## Gaps found

1. **Stale readings for search engines.** There's no daily rebuild, so the HTML Google and ChatGPT read holds the reading of the last deploy's day; only visitors' browsers recalculate today's. A "today" page that says another day's reading loses to fresher pages.
2. **Titles and headings miss how people search.** hi/mr titles are Devanagari only ("आजचे कन्या राशीभविष्य - Virgo दैनिक भविष्य"); nothing says "Kanya rashi today", "in Marathi", or today's date. English says "Kanya Rashifal Today", not "rashi".
3. **No date on the page** in the title, heading or structured data (`datePublished` / `dateModified`), which daily-horoscope results rely on.
4. **No `llms.txt`**, and robots.txt doesn't name the AI search bots. ChatGPT search leans on **Bing's index**: no IndexNow, so Bing learns about fresh pages slowly.
5. **Thin "answer" text for AI assistants:** no short, quotable summary at the top of a reading ("Today, 17 December 2026, Tula rashi: …"), and no FAQs on Rashifal pages.
6. **Seasonal gap:** "rashi bhavishya 2027" / "rashifal 2027" peak from December to January, and the site has no yearly pages.
7. The free tools' titles (Kundli, Milan, Manglik, Panchang) are also single-script.

## Parts (proposed order)

1. **Fresh every day.** A daily rebuild at 00:05 IST (Supabase cron → the Cloudflare deploy hook already used by Publish) so today's and tomorrow's pages carry the real day's reading; the sitemap's `lastmod` for them is that day; `dateModified` in their JSON-LD. Cost: one build a day (within Workers Builds' free minutes).
2. **Titles, headings and descriptions that match the searches,** per language: the sign in Devanagari, in Latin letters and in English, the language's own word and today's date. For example:
   - mr: "Tula Rashi Today in Marathi | आजचे तूळ राशी भविष्य, 17 डिसेंबर 2026"
   - hi: "Aaj Ka Tula Rashifal | आज का तुला राशिफल, 17 दिसंबर 2026 (Libra)"
   - en: "Tula Rashi Today: Libra Horoscope for 17 December 2026"
   A short opening line on the page says the same in plain words (no keyword lists).
3. **Answer-first readings and FAQs:** a two-sentence summary at the top of each reading (quotable by Google and ChatGPT), and a few real FAQs per sign and period ("What is Tula rashi's lucky colour today?") with `FAQPage` JSON-LD; `Article`-style JSON-LD with the date and Siddhesh as author/reviewer.
4. **AI search:** `/llms.txt` and `/llms-full.txt` generated from config (who Siddhesh is, consultations and prices, how booking works, the free tools, Rashifal's URL pattern, policies); robots.txt naming the AI search bots as allowed; **IndexNow** on every build (Bing, and through it ChatGPT search); Bing Webmaster checked.
5. **Rashifal 2027 (yearly)**: `/horoscope/2027/<rashi>/` in all three languages from the engine's yearly transits (Jupiter, Saturn, Rahu/Ketu), linked from every sign page and the hub. Time-sensitive: worth most if live in December.
6. **The free tools and Home** get the same mixed-script titles ("Kundli in Marathi", "Kundli Milan", "aaj ka panchang").
7. **Measure:** Search Console's queries and pages checked monthly against this plan; Insights already shows Google and ChatGPT visits and what they did next.

Each part: no new paid services; tests where there's logic (titles, dates, llms.txt, IndexNow); Lighthouse stays at 100.

## Decisions

1. ~~Which parts, and in what order~~ → **Rashifal first, in the order above** (2026-12-17): daily rebuild, titles, answer-first + FAQs, AI search, 2027, tools and Home.
2. ~~Title style (part 2)~~ → **mixed + date** (2026-12-17): the Latin-letter name first, then Devanagari, the English sign and the date ("Tula Rashi Today in Marathi | आजचे तूळ राशी भविष्य, 17 डिसेंबर 2026"); the page heading stays in its language with the date (and "Tula (Libra)") under it. Tomorrow, weekly and monthly pages the same way with their own words and dates.
3. ~~Yearly 2027 pages (part 5)~~ → **engine only** (2026-12-18; first agreed 2026-12-17 as engine + Siddhesh's note, then the note was dropped): the engine writes each sign's 2027 reading from the year's transits (Jupiter, Saturn, Rahu/Ketu sign changes with dates; career, money, love, health; best months). 36 pages (12 signs × en/hi/mr).
4. ~~Siddhesh's public profiles for `sameAs`~~ → **he has them; the user adds them in Dashboard → Settings → social profiles and publishes** (2026-12-17). They flow into `sameAs` on the business and `Person` JSON-LD and into `llms.txt` (part 4). If there's no Google Business Profile yet, make a free one for Nakshatra Astrology, Pusad (Maps and "astrologer near me"). Check after publishing: the Home page's JSON-LD `sameAs` isn't empty.

All decisions are taken. **Built (batch 1):** parts 1, 2, 3, 4 and 6. Differences from the text above: the daily rebuild runs from the 5-minute sweep (not a separate cron job); the Rashifal heading's date is the reading's live date line right under the heading, with "Tula (Libra)" under the `<h1>`; the `Article` JSON-LD's author is the practice, since the engine writes the readings. **Part 5 built 2026-12-17 (batch 2, not released):** the yearly pages, engine only (2026-12-18 the user dropped Siddhesh's note: nothing from the dashboard), for this year and next, moving on by themselves each 1 January, retired years redirecting to the current one (2026-12-18); rules in [SKILL.md](SKILL.md) → Rashifal of the year. Left: part 7 (measuring).

## Not doing

- Keyword-stuffed text, doorway pages per city, or AI-written filler: they hurt rankings and trust.
- Paid SEO tools or ads.
