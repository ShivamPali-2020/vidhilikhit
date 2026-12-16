import servicesEn from "../../../../src/content/en/services.json" with { type: "json" };
import servicesHi from "../../../../src/content/hi/services.json" with { type: "json" };
import servicesMr from "../../../../src/content/mr/services.json" with { type: "json" };
import { meetingPlatform, joinWords } from "../../../../src/lib/booking-rules/meet.ts";
import { answerRows, questionsOf, snapshotOf } from "../../../../src/lib/combos/combo.ts";
import { clientEmailTags, hostOf, taggedLink } from "../../../../src/lib/marketing/links.ts";
import { parseNote } from "../../../../src/lib/notes/markdown.ts";
import type { ClientEmailName } from "../../../../src/types/marketing.ts";
import type { NoteBlock, NoteLine } from "../../../../src/types/notes.ts";
import { BOOKING_COPY } from "./booking-copy.ts";
import { EMAIL_BRAND, EMAIL_FONTS, escapeHtml, fill } from "./brand.ts";
import type { RenderedEmail } from "./welcome-email.ts";

export type BookingLocale = keyof typeof BOOKING_COPY;

/** The booking fields the emails use (a `bookings` row). */
export type EmailBooking = {
  id: string;
  reference: string;
  service_slug: string;
  starts_at: string;
  amount_paise: number;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  locale: string;
  details: Record<string, unknown>;
  /** A combo booking's snapshot (`{ consultations, form }`); its answers are in `details.answers`. */
  combo?: unknown;
  /** A single consultation's extra questions as they were; their answers are in `details.answers` too. */
  questions?: unknown;
  confirm_by: string | null;
  meet_url: string | null;
  /** online, outside (paid to Siddhesh directly), free or subscription (a plan's credit); online when not given. */
  paid_by?: string;
  /** A credit booking's plan, by name in the booking's language. */
  plan_label?: string | null;
  /** A payment link's deadline. */
  hold_expires_at?: string | null;
  /** Our offer as booked ("Diwali offer · DIWALI") and what it took off. */
  offer_label?: string | null;
  offer_discount_paise?: number;
  /** An offer at the payment gateway, and what it took off. */
  gateway_offer?: string | null;
  gateway_discount_paise?: number;
};

/** How the client's payment stands when their request goes to Siddhesh. */
export type PaidHow = "held" | "charged";

const C = EMAIL_BRAND.colors;
const INTL: Record<BookingLocale, string> = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };
const SERVICE_NAMES: Record<BookingLocale, Record<string, { name: string }>> = {
  en: servicesEn.items,
  hi: servicesHi.items,
  mr: servicesMr.items,
};

/** A supported email language ("en" for anything else). */
export const bookingLocale = (value: string | null | undefined): BookingLocale => (value === "hi" || value === "mr" ? value : "en");

/** Live consultation names by language and slug (the dashboard's published edits); the seed files otherwise. */
export type ServiceNames = Record<BookingLocale, Record<string, string>>;

/** The consultation's name in a language (its slug if unknown). */
export const serviceName = (slug: string, locale: BookingLocale, names?: ServiceNames): string =>
  names?.[locale][slug] ?? SERVICE_NAMES[locale][slug]?.name ?? slug;

/** "Tuesday, 3 November 2026 at 10:30 am IST", in the email's language (Western digits). */
export const formatWhen = (iso: string, locale: BookingLocale): string =>
  `${new Intl.DateTimeFormat(INTL[locale], {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
    numberingSystem: "latn",
  }).format(new Date(iso))} ${BOOKING_COPY[locale].zone}`;

/** "₹2,199" (paise shown only when there are some). */
export const formatAmount = (paise: number, locale: BookingLocale): string =>
  new Intl.NumberFormat(INTL[locale], {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
    numberingSystem: "latn",
  }).format(paise / 100);

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

type Birth = { name?: string; date?: string; time?: string; place?: { name?: string } };

/** "Asha Patil · 2 Jun 1998, 20:30 · Pusad, Maharashtra" for the owner. */
const birthLine = (value: unknown, locale: BookingLocale): string | null => {
  const birth = value as Birth | undefined;
  if (!birth?.date || !birth.time) return null;
  const date = new Intl.DateTimeFormat(INTL[locale], { dateStyle: "medium", timeZone: "UTC", numberingSystem: "latn" }).format(
    new Date(`${birth.date}T00:00:00Z`),
  );
  return [birth.name, `${date}, ${birth.time}`, birth.place?.name].filter(Boolean).join(" · ");
};

type Layout = {
  locale: BookingLocale;
  subject: string;
  preview: string;
  badge: string;
  title: string;
  paragraphs: string[];
  /** A headed bullet list between the paragraphs and the note (e.g. a plan's included consultations). */
  list?: { heading: string; items: string[] };
  /** A note in a card under the paragraphs, as it was formatted (session notes). */
  note?: NoteBlock[];
  /** Body paragraphs after the list/note (e.g. a plan's how-to-book and renewal lines). */
  afterNote?: string[];
  facts: [string, string][];
  button?: { label: string; href: string };
  link?: { label: string; href: string };
};

/**
 * One booking email: the night-sky band with the badge and title, a few
 * lines, a card of facts, then a button. Tables and inline styles only, like
 * the welcome email, so it looks the same in every inbox.
 */
const BODY_TEXT = `font-family:${EMAIL_FONTS.body};font-size:15px;line-height:24px;color:${C.fg}`;

/** A line's runs as HTML: bold and italic as written, everything else escaped. */
const runsHtml = (line: NoteLine): string =>
  line
    .map((run) => {
      let html = escapeHtml(run.text);
      if (run.italic) html = `<em>${html}</em>`;
      if (run.bold) html = `<strong>${html}</strong>`;
      return html;
    })
    .join("");

/** A note as email HTML: headings, lists, paragraphs (the account page's `NoteView`, in inline styles). */
const noteHtml = (blocks: NoteBlock[]): string =>
  blocks
    .map((block) => {
      if (block.type === "heading") {
        return `<p style="margin:6px 0 8px;font-family:${EMAIL_FONTS.display};font-size:16px;font-weight:700;line-height:22px;color:${C.fg}">${runsHtml(block.text)}</p>`;
      }
      if (block.type === "bullets" || block.type === "numbers") {
        const items = block.items.map((item) => `<li style="margin:0 0 4px">${runsHtml(item)}</li>`).join("");
        return block.type === "bullets"
          ? `<ul style="margin:0 0 12px;padding-left:22px;${BODY_TEXT}">${items}</ul>`
          : `<ol start="${block.start}" style="margin:0 0 12px;padding-left:22px;${BODY_TEXT}">${items}</ol>`;
      }
      // Pictures, buttons and cards are campaign emails' only (not parsed here).
      if (block.type !== "paragraph") return "";
      return `<p style="margin:0 0 12px;${BODY_TEXT}">${block.lines.map(runsHtml).join("<br>")}</p>`;
    })
    .join("");

/** A note as plain text, for the email's text part. */
const noteText = (blocks: NoteBlock[]): string[] => {
  const plain = (line: NoteLine) => line.map((run) => run.text).join("");
  return blocks.flatMap((block) => {
    if (block.type === "heading") return [plain(block.text), ""];
    if (block.type === "bullets") return [...block.items.map((item) => `• ${plain(item)}`), ""];
    if (block.type === "numbers") return [...block.items.map((item, at) => `${block.start + at}. ${plain(item)}`), ""];
    if (block.type !== "paragraph") return [];
    return [...block.lines.map(plain), ""];
  });
};

/**
 * `name`: which email to a client it is (`ClientEmailName`). Its links to the
 * website get `utm_source=email`, `utm_medium=email` and the name as
 * `utm_campaign`, so Insights shows which email brought them back. Emails to
 * the team leave it out (their links go to the dashboard). Other sites' links
 * (Meet, WhatsApp, a gateway) are never tagged.
 */
const render = ({ locale, subject, preview, badge, title, paragraphs, list, note, afterNote = [], facts, button: buttonAsGiven, link: linkAsGiven }: Layout, siteUrl: string, name?: ClientEmailName): RenderedEmail => {
  const host = hostOf(siteUrl);
  const tagged = <T extends { href: string }>(target: T | undefined): T | undefined =>
    target && name ? { ...target, href: taggedLink(target.href, clientEmailTags(name), host) } : target;
  const button = tagged(buttonAsGiven);
  const link = tagged(linkAsGiven);
  const copy = BOOKING_COPY[locale];
  const latin = locale === "en";
  const factRows = facts
    .map(
      ([label, value], at) => `
<tr>
  <td valign="top" style="padding:10px 0;${at === 0 ? "" : `border-top:1px solid ${C.border};`}font-family:${EMAIL_FONTS.body};font-size:13px;line-height:20px;color:${C.muted};width:38%">${escapeHtml(label)}</td>
  <td valign="top" style="padding:10px 0 10px 12px;${at === 0 ? "" : `border-top:1px solid ${C.border};`}font-family:${EMAIL_FONTS.body};font-size:14px;font-weight:600;line-height:21px;color:${C.fg};word-break:break-word">${escapeHtml(value)}</td>
</tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(subject)}</title>
<style>
  :root { color-scheme: light only; }
  @media (max-width: 520px) { .vl-pad { padding-left: 22px !important; padding-right: 22px !important; } }
</style>
</head>
<body style="margin:0;padding:0;background:${C.ivory};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.ivory}">${escapeHtml(preview)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ivory}" style="background:${C.ivory}">
  <tr>
    <td align="center" style="padding:28px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.surface}" style="max-width:560px;border-radius:28px;overflow:hidden;border:1px solid ${C.border}">
        <tr>
          <td class="vl-pad" align="center" bgcolor="${C.indigo}" style="padding:30px 32px 32px;background-color:${C.indigo};background-image:radial-gradient(60% 70% at 50% 0%,rgba(246,172,11,0.26),rgba(22,0,59,0) 70%)">
            ${siteUrl ? `<img src="${siteUrl}/email/mandala-gold.png" width="56" height="56" alt="" style="display:block;margin:0 auto 12px;width:56px;height:56px;border:0">` : ""}
            <p style="margin:0;font-family:${EMAIL_FONTS.display};font-size:12px;font-weight:700;color:${C.gold}"><span style="letter-spacing:4px">VIDHILIKHIT</span></p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:16px auto 0">
              <tr>
                <td style="border:1px solid rgba(246,172,11,0.55);border-radius:999px;padding:5px 14px;font-family:${EMAIL_FONTS.body};font-size:12px;font-weight:600;color:${C.gold}${latin ? ";letter-spacing:1px;text-transform:uppercase" : ""}">${escapeHtml(badge)}</td>
              </tr>
            </table>
            <h1 style="margin:14px 0 0;font-family:${EMAIL_FONTS.display};font-size:28px;font-weight:700;line-height:36px;color:${C.ivory}">${escapeHtml(title)}</h1>
          </td>
        </tr>
        <tr>
          <td class="vl-pad" style="padding:28px 32px 8px">
            ${paragraphs.map((text) => `<p style="margin:0 0 14px;font-family:${EMAIL_FONTS.body};font-size:15px;line-height:24px;color:${C.fg}">${escapeHtml(text)}</p>`).join("")}
            ${
              list?.items.length
                ? `<p style="margin:0 0 8px;font-family:${EMAIL_FONTS.display};font-size:13px;font-weight:700;line-height:18px;letter-spacing:0.5px;text-transform:uppercase;color:${C.accentInk}">${escapeHtml(list.heading)}</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.subtle}" style="margin:0 0 16px;background:${C.subtle};border-radius:20px">
              <tr><td style="padding:14px 20px">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  ${list.items
                    .map(
                      (item) => `<tr>
                    <td valign="top" width="16" style="width:16px;padding:5px 0;font-family:${EMAIL_FONTS.body};font-size:16px;line-height:24px;color:${C.gold}">&bull;</td>
                    <td valign="top" style="padding:5px 0 5px 4px;${BODY_TEXT}">${escapeHtml(item)}</td>
                  </tr>`,
                    )
                    .join("")}
                </table>
              </td></tr>
            </table>`
                : ""
            }
            ${
              note?.length
                ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ivory}" style="margin:2px 0 16px;background:${C.ivory};border:1px solid ${C.border};border-radius:20px">
              <tr><td style="padding:18px 20px 6px;word-break:break-word">${noteHtml(note)}</td></tr>
            </table>`
                : ""
            }
            ${afterNote.map((text) => `<p style="margin:0 0 14px;font-family:${EMAIL_FONTS.body};font-size:15px;line-height:24px;color:${C.fg}">${escapeHtml(text)}</p>`).join("")}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.subtle}" style="margin:8px 0 0;background:${C.subtle};border-radius:20px">
              <tr><td style="padding:6px 20px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${factRows}</table></td></tr>
            </table>
          </td>
        </tr>
        ${
          button
            ? `<tr><td class="vl-pad" align="center" style="padding:20px 32px 6px">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
              <td bgcolor="${C.primary}" style="border-radius:999px;background:${C.primary}">
                <a href="${escapeHtml(button.href)}" target="_blank" style="display:inline-block;padding:13px 28px;font-family:${EMAIL_FONTS.body};font-size:15px;font-weight:600;line-height:20px;color:${C.ivory};text-decoration:none;border-radius:999px">${escapeHtml(button.label)}</a>
              </td>
            </tr></table>
          </td></tr>`
            : ""
        }
        ${
          link
            ? `<tr><td class="vl-pad" align="center" style="padding:10px 32px 0"><a href="${escapeHtml(link.href)}" target="_blank" style="font-family:${EMAIL_FONTS.body};font-size:14px;font-weight:600;color:${C.accentInk};text-decoration:none">${escapeHtml(link.label)}&nbsp;&rarr;</a></td></tr>`
            : ""
        }
        <tr>
          <td class="vl-pad" align="center" style="padding:26px 32px 28px">
            <p style="margin:0;font-family:${EMAIL_FONTS.body};font-size:12px;line-height:18px;color:${C.muted}">${escapeHtml(copy.footer)}</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;

  const text = [
    title,
    "",
    ...paragraphs.flatMap((line) => [line, ""]),
    ...(list?.items.length ? [`${list.heading}:`, ...list.items.map((item) => `• ${item}`), ""] : []),
    ...(note?.length ? noteText(note) : []),
    ...afterNote.flatMap((line) => [line, ""]),
    ...facts.map(([label, value]) => `${label}: ${value}`),
    "",
    ...(button ? [`${button.label}: ${button.href}`] : []),
    ...(link ? [`${link.label}: ${link.href}`] : []),
    "",
    copy.footer,
  ].join("\n");

  return { subject, html, text };
};

type Context = { booking: EmailBooking; siteUrl: string; names?: ServiceNames };

const values = ({ booking, names }: Context, locale: BookingLocale, extra: Record<string, string> = {}) => ({
  name: firstName(booking.contact_name),
  service: serviceName(booking.service_slug, locale, names),
  date: formatWhen(booking.starts_at, locale),
  amount: formatAmount(booking.amount_paise, locale),
  deadline: booking.confirm_by ? formatWhen(booking.confirm_by, locale) : "",
  ...extra,
});

/** What offers took off, as fact rows: ours ("Diwali offer · DIWALI (−₹500)") and the gateway's. */
const offerFacts = (booking: EmailBooking, locale: BookingLocale): [string, string][] => {
  const f = BOOKING_COPY[locale].facts;
  const rows: [string, string][] = [];
  if (booking.offer_label && booking.offer_discount_paise) rows.push([f.offer, `${booking.offer_label} (−${formatAmount(booking.offer_discount_paise, locale)})`]);
  if (booking.gateway_discount_paise) rows.push([f.offer, `${booking.gateway_offer ?? f.gatewayOffer} (−${formatAmount(booking.gateway_discount_paise, locale)})`]);
  return rows;
};

const clientFacts = ({ booking, names }: Context, locale: BookingLocale, amountPaise = booking.amount_paise): [string, string][] => {
  const f = BOOKING_COPY[locale].facts;
  return [
    [f.service, serviceName(booking.service_slug, locale, names)],
    [f.when, formatWhen(booking.starts_at, locale)],
    [f.reference, booking.reference],
    booking.paid_by === "subscription"
      ? [BOOKING_COPY[locale].plan.fact, fill(BOOKING_COPY[locale].plan.value, { plan: booking.plan_label ?? "" })]
      : [f.amount, booking.paid_by === "free" ? f.free : formatAmount(amountPaise, locale)],
    ...offerFacts(booking, locale),
  ];
};

const statusPage = ({ booking, siteUrl }: Context, locale: BookingLocale) => `${siteUrl}/${locale}/book/status/?id=${booking.id}`;

/** The booking in the owner's dashboard (English only, so no language in the address). */
const dashboardPage = ({ booking, siteUrl }: Context) => `${siteUrl}/dashboard/booking/?id=${booking.id}`;

/**
 * To the client once their request is in: the money held until Siddhesh
 * confirms (Razorpay), already paid and all of it back if he can't take it
 * (Cashfree), or nothing to pay (an offer made it free).
 */
export const bookingReceivedEmail = (context: Context & { paid?: PaidHow }): RenderedEmail => {
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].received;
  const v = values(context, locale, { offer: context.booking.offer_label ?? "" });
  const plan = BOOKING_COPY[locale].plan;
  const money =
    context.booking.paid_by === "subscription"
      ? [fill(plan.received, { ...v, plan: context.booking.plan_label ?? "" }), plan.ifNot]
      : context.booking.paid_by === "free"
        ? [fill(c.free, v), c.ifNotFree]
        : context.paid === "charged"
          ? [fill(c.charged, v), c.ifNotCharged]
          : [fill(c.held, v), c.ifNot];
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: c.preview,
      badge: c.badge,
      title: c.title,
      paragraphs: [fill(c.intro, v), ...money],
      facts: clientFacts(context, locale),
      button: { label: c.button, href: statusPage(context, locale) },
    },
    context.siteUrl,
    "booking-received",
  );
};

/** A session's "Join" button for its link: Google Meet's own words, "Join Zoom", or "Join the meeting" for any other link. */
const joinLabel = (url: string, meetLabel: string, locale: BookingLocale) => {
  const other = BOOKING_COPY[locale].joinOther;
  return joinWords(url, { meet: meetLabel, on: other.buttonOn, link: other.button });
};

/** A line about joining: the Google Meet one for a Meet link, else `other` (said without naming Google Meet). */
const joinLine = (url: string, meetLine: string, other: string) => (meetingPlatform(url) === "meet" ? meetLine : other);

/**
 * To the client once Siddhesh confirms: the Meet link (Google also sends the
 * invitation). `previous` when he confirmed it at another time than asked.
 */
export const bookingConfirmedEmail = (context: Context & { previous?: string }): RenderedEmail => {
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].confirmed;
  const v = values(context, locale, { previous: context.previous ? formatWhen(context.previous, locale) : "" });
  const meet = context.booking.meet_url;
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: c.preview,
      badge: c.badge,
      title: fill(c.title, v),
      paragraphs: [c.intro, ...(context.previous ? [fill(c.moved, v)] : []), meet ? joinLine(meet, c.meet, BOOKING_COPY[locale].joinOther.line) : c.noMeet, c.prepare],
      facts: clientFacts(context, locale),
      button: meet ? { label: joinLabel(meet, c.button, locale), href: meet } : { label: c.status, href: statusPage(context, locale) },
      link: meet ? { label: c.status, href: statusPage(context, locale) } : undefined,
    },
    context.siteUrl,
    "booking-confirmed",
  );
};

/**
 * To the client when Siddhesh booked a session for them in the dashboard and
 * sent a payment link: pay by the deadline to confirm it (then the usual
 * confirmation follows, with the Meet link).
 */
export const paymentLinkEmail = (context: Context): RenderedEmail => {
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].payLink;
  const payBy = context.booking.hold_expires_at ? formatWhen(context.booking.hold_expires_at, locale) : "";
  const v = values(context, locale, { payBy });
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: c.preview,
      badge: c.badge,
      title: fill(c.title, v),
      paragraphs: [fill(c.intro, v), ...(payBy ? [fill(c.deadline, v)] : []), c.after],
      facts: clientFacts(context, locale),
      button: { label: c.button, href: statusPage(context, locale) },
    },
    context.siteUrl,
    "payment-link",
  );
};

/**
 * To the client when a meeting link is added after confirming (the calendar
 * wasn't connected then, or making the event failed): "Siddhesh will send you
 * the meeting link" in the confirmation, kept.
 */
export const meetLinkEmail = (context: Context): RenderedEmail => {
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].meetLink;
  const v = values(context, locale);
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: c.preview,
      badge: c.badge,
      title: fill(c.title, v),
      paragraphs: [context.booking.meet_url ? joinLine(context.booking.meet_url, c.intro, BOOKING_COPY[locale].joinOther.intro) : c.intro, c.prepare],
      facts: clientFacts(context, locale),
      button: context.booking.meet_url
        ? { label: joinLabel(context.booking.meet_url, c.button, locale), href: context.booking.meet_url }
        : { label: c.status, href: statusPage(context, locale) },
      link: { label: c.status, href: statusPage(context, locale) },
    },
    context.siteUrl,
    "meeting-link",
  );
};

/** To the client when Siddhesh changes a session's meeting link: the new link, to use instead of the earlier one. */
export const meetChangedEmail = (context: Context): RenderedEmail => {
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].meetChanged;
  const v = values(context, locale);
  const meet = context.booking.meet_url;
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: c.preview,
      badge: c.badge,
      title: fill(c.title, v),
      paragraphs: [c.intro, c.prepare],
      facts: clientFacts(context, locale),
      button: meet ? { label: joinLabel(meet, BOOKING_COPY[locale].meetLink.button, locale), href: meet } : { label: c.status, href: statusPage(context, locale) },
      link: { label: c.status, href: statusPage(context, locale) },
    },
    context.siteUrl,
    "meeting-link-changed",
  );
};

/** To the client when Siddhesh refunds some or all of a payment and the booking stays as it is (with his note). */
export const refundIssuedEmail = (context: Context & { refundPaise: number; note?: string }): RenderedEmail => {
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].refunded;
  const v = values(context, locale, { amount: formatAmount(context.refundPaise, locale), note: context.note ?? "" });
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: fill(c.preview, v),
      badge: c.badge,
      title: c.title,
      paragraphs: [fill(c.intro, v), ...(context.note ? [fill(c.note, v)] : []), c.timing],
      facts: clientFacts(context, locale).slice(0, 3),
      button: { label: c.button, href: statusPage(context, locale) },
    },
    context.siteUrl,
    "refund",
  );
};

/** To the team when a client changes what they shared (or their WhatsApp number) before the session. */
export const ownerDetailsChangedEmail = (context: Context & { locale: BookingLocale }): RenderedEmail => {
  const { locale, booking } = context;
  const c = BOOKING_COPY[locale].owner;
  const f = BOOKING_COPY[locale].facts;
  const v = values(context, locale, { name: booking.contact_name });
  return render(
    {
      locale,
      subject: fill(c.changedSubject, v),
      preview: fill(c.changedIntro, v),
      badge: c.changedTitle,
      title: c.changedTitle,
      paragraphs: [fill(c.changedIntro, v)],
      facts: [
        [f.client, booking.contact_name],
        [f.phone, booking.contact_phone],
        ...sharedFacts(booking, locale),
        [f.when, formatWhen(booking.starts_at, locale)],
        [f.reference, booking.reference],
      ],
      button: { label: c.changedButton, href: dashboardPage(context) },
    },
    context.siteUrl,
  );
};

/**
 * To the client when Siddhesh shares notes from their session: the note
 * itself, as he formatted it, and the names of the files attached to this
 * email (the files aren't kept anywhere else).
 */
export const sessionNotesEmail = (context: Context & { note: string; files: string[] }): RenderedEmail => {
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].notes;
  const v = values(context, locale);
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: c.preview,
      badge: c.badge,
      title: c.title,
      paragraphs: [fill(c.intro, v)],
      note: parseNote(context.note.trim()),
      afterNote: context.files.length > 0 ? [fill(c.files, { names: context.files.join(", ") })] : [],
      // The consultation, its time and reference (not the amount: this isn't about money).
      facts: clientFacts(context, locale).slice(0, 3),
      button: { label: c.button, href: `${context.siteUrl}/${locale}/account/` },
    },
    context.siteUrl,
    "session-notes",
  );
};

/**
 * To the client the day before a confirmed session: how to get ready, the
 * Meet link, and WhatsApp (`whatsapp`: digits with the country code) if they
 * need another time.
 */
export const sessionReminderEmail = (context: Context & { whatsapp: string }): RenderedEmail => {
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].reminder;
  const v = values(context, locale);
  const meet = context.booking.meet_url;
  const whatsapp = `https://wa.me/${context.whatsapp}?text=${encodeURIComponent(fill(c.whatsappText, { reference: context.booking.reference }))}`;
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: c.preview,
      badge: c.badge,
      title: fill(c.title, v),
      paragraphs: [fill(c.intro, v), c.ready, meet ? joinLine(meet, c.meet, BOOKING_COPY[locale].joinOther.line) : c.noMeet, c.change],
      facts: clientFacts(context, locale).slice(0, 3),
      button: meet ? { label: joinLabel(meet, c.button, locale), href: meet } : { label: c.status, href: statusPage(context, locale) },
      link: { label: c.whatsapp, href: whatsapp },
    },
    context.siteUrl,
    "session-reminder",
  );
};

/**
 * To the client a few hours after their session: would they share a few
 * words? The review page's link already holds their first name, consultation
 * and booking reference (so the review shows they booked).
 */
export const reviewRequestEmail = (context: Context): RenderedEmail => {
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].review;
  const v = values(context, locale);
  const query = new URLSearchParams({ name: v.name, for: context.booking.service_slug, ref: context.booking.reference });
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: c.preview,
      badge: c.badge,
      title: fill(c.title, v),
      paragraphs: [fill(c.intro, v), c.ask, c.private],
      facts: clientFacts(context, locale).slice(0, 2),
      button: { label: c.button, href: `${context.siteUrl}/${locale}/review/?${query.toString()}` },
    },
    context.siteUrl,
    "review-request",
  );
};

/** To the client when Siddhesh moves a confirmed session (agreed with them): the new time, the same Meet link. */
export const bookingMovedEmail = (context: Context & { previous: string }): RenderedEmail => {
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].moved;
  const v = values(context, locale, { previous: formatWhen(context.previous, locale) });
  const meet = context.booking.meet_url;
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: c.preview,
      badge: c.badge,
      title: c.title,
      paragraphs: [fill(c.intro, v), fill(c.previous, v), meet ? joinLine(meet, c.meet, BOOKING_COPY[locale].joinOther.same) : c.noMeet],
      facts: clientFacts(context, locale),
      button: meet ? { label: joinLabel(meet, c.button, locale), href: meet } : { label: c.status, href: statusPage(context, locale) },
      link: meet ? { label: c.status, href: statusPage(context, locale) } : undefined,
    },
    context.siteUrl,
    "booking-moved",
  );
};

/**
 * To the client when a booking won't go ahead: declined by Siddhesh (with
 * his note), or not confirmed in time. `refundPaise` when the payment had
 * been charged (all of it, part, or 0 when he cancelled without a refund);
 * otherwise the hold is released.
 */
/** The declined email's money line: the hold released, all or part refunded, or nothing back. */
const declinedMoney = (c: (typeof BOOKING_COPY)[BookingLocale]["declined"], refundPaise: number | undefined, amountPaise: number) =>
  refundPaise === undefined ? c.release : refundPaise === 0 ? c.noRefund : refundPaise >= amountPaise ? c.refund : c.partRefund;

export const bookingDeclinedEmail = (context: Context & { note?: string; late?: boolean; refundPaise?: number }): RenderedEmail => {
  const paidBy = context.booking.paid_by ?? "online";
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].declined;
  const v = values(context, locale, {
    note: context.note ?? "",
    amount: formatAmount(context.refundPaise ?? context.booking.amount_paise, locale),
  });
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: c.preview,
      badge: c.badge,
      title: c.title,
      paragraphs: [
        fill(c.intro, v),
        ...(context.late ? [c.late] : []),
        ...(context.note ? [fill(c.note, v)] : []),
        // Paid to Siddhesh directly: he settles it; free: nothing to say about money.
        ...(paidBy === "outside"
          ? [c.outside]
          : paidBy === "free"
            ? []
            : paidBy === "subscription"
              ? [fill(BOOKING_COPY[locale].plan.back, { plan: context.booking.plan_label ?? "" })]
              : [fill(declinedMoney(c, context.refundPaise, context.booking.amount_paise), v)]),
      ],
      facts: clientFacts(context, locale),
      button: { label: c.button, href: `${context.siteUrl}/${locale}/book/${context.booking.service_slug}/` },
    },
    context.siteUrl,
    "booking-declined",
  );
};

/** To the client after they cancel: the hold released, what is refunded under the policy, or that nothing is (too late). */
export const bookingCancelledEmail = (context: Context & { terms: { kind: "release" | "refund"; percent: number; amountPaise: number } }): RenderedEmail => {
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].cancelled;
  const v = values(context, locale, {
    amount: formatAmount(context.terms.amountPaise, locale),
    percent: String(context.terms.percent),
  });
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: c.preview,
      badge: c.badge,
      title: c.title,
      // Free (an offer): nothing to say about money.
      paragraphs: [
        fill(c.intro, v),
        ...(context.booking.paid_by === "free"
          ? []
          : context.booking.paid_by === "subscription"
            ? [fill(BOOKING_COPY[locale].plan.back, { plan: context.booking.plan_label ?? "" })]
            : [fill(context.terms.kind === "release" ? c.release : context.terms.amountPaise > 0 ? c.refund : c.none, v)]),
      ],
      facts: clientFacts(context, locale),
      button: { label: c.button, href: `${context.siteUrl}/${locale}/book/${context.booking.service_slug}/` },
    },
    context.siteUrl,
    "booking-cancelled",
  );
};

/** To the owner: a paid request to confirm, with everything the client gave; `taken` when the time is already confirmed for someone else. */
/** What the client shared (birth details, partner, property, question), as fact rows. */
const sharedFacts = ({ details, combo, questions }: Pick<EmailBooking, "details" | "combo" | "questions">, locale: BookingLocale): [string, string][] => {
  const f = BOOKING_COPY[locale].facts;
  // A combo: how many consultations, then each answer under its question (a section's name first).
  const snapshot = snapshotOf(combo);
  if (snapshot) {
    return [
      [f.combo, fill(f.comboCount, { count: String(snapshot.consultations) })],
      ...answerRows(snapshot.form, details.answers, locale).map((row): [string, string] => [row.section ? `${row.section} · ${row.label}` : row.label, row.value]),
    ];
  }
  const rows: [string, string][] = [];
  const birth = birthLine(details.birth, locale);
  const partner = birthLine(details.partner, locale);
  if (birth) rows.push([f.birth, birth]);
  if (partner) rows.push([f.partner, partner]);
  if (typeof details.address === "string" && details.address) rows.push([f.property, details.address]);
  if (typeof details.question === "string" && details.question) rows.push([f.question, details.question]);
  // Then the answers to Siddhesh's extra questions, each under its question.
  const extra = questionsOf(questions);
  if (extra) rows.push(...answerRows(extra, details.answers, locale).map((row): [string, string] => [row.section ? `${row.section} · ${row.label}` : row.label, row.value]));
  return rows;
};

export const ownerNewBookingEmail = (context: Context & { locale: BookingLocale; taken?: boolean; paid?: PaidHow }): RenderedEmail => {
  const { locale, booking } = context;
  const c = BOOKING_COPY[locale].owner;
  const f = BOOKING_COPY[locale].facts;
  const v = values(context, locale, { name: booking.contact_name, offer: booking.offer_label ?? "" });
  const lapse =
    booking.paid_by === "subscription"
      ? fill(BOOKING_COPY[locale].plan.owner, { plan: booking.plan_label ?? "" })
      : booking.paid_by === "free"
        ? c.lapseFree
        : context.paid === "charged"
          ? c.lapseCharged
          : c.lapseHeld;
  const facts: [string, string][] = [
    [f.service, serviceName(booking.service_slug, locale, context.names)],
    [f.when, formatWhen(booking.starts_at, locale)],
    [f.confirmBy, v.deadline],
    [f.client, booking.contact_name],
    [f.phone, booking.contact_phone],
    [f.email, booking.contact_email],
    ...sharedFacts(booking, locale),
  ];
  facts.push(
    [f.reference, booking.reference],
    booking.paid_by === "subscription"
      ? [BOOKING_COPY[locale].plan.fact, fill(BOOKING_COPY[locale].plan.value, { plan: booking.plan_label ?? "" })]
      : [f.amount, booking.paid_by === "free" ? f.free : v.amount],
    ...offerFacts(booking, locale),
  );
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: fill(c.preview, v),
      badge: c.badge,
      title: c.title,
      paragraphs: [`${fill(c.intro, v)} ${fill(lapse, v)}`, ...(context.taken ? [c.taken] : [])],
      facts,
      button: { label: c.button, href: dashboardPage(context) },
    },
    context.siteUrl,
  );
};

/** To the team: the client paid the payment link Siddhesh sent, so the session confirmed itself. */
export const ownerPaidEmail = (context: Context & { locale: BookingLocale }): RenderedEmail => {
  const { locale, booking } = context;
  const c = BOOKING_COPY[locale].owner;
  const f = BOOKING_COPY[locale].facts;
  const v = values(context, locale, { name: booking.contact_name });
  return render(
    {
      locale,
      subject: fill(c.paidSubject, v),
      preview: fill(c.paidIntro, v),
      badge: c.paidTitle,
      title: c.paidTitle,
      paragraphs: [fill(c.paidIntro, v)],
      facts: [
        [f.service, serviceName(booking.service_slug, locale, context.names)],
        [f.when, formatWhen(booking.starts_at, locale)],
        [f.client, booking.contact_name],
        ...(booking.contact_phone ? ([[f.phone, booking.contact_phone]] as [string, string][]) : []),
        [f.reference, booking.reference],
        [f.amount, v.amount],
      ],
      button: { label: c.changedButton, href: dashboardPage(context) },
    },
    context.siteUrl,
  );
};

/** To the owner: a client cancelled (and what goes back to them). */
export const ownerCancelledEmail = (context: Context & { locale: BookingLocale; returnedPaise: number }): RenderedEmail => {
  const { locale, booking } = context;
  const c = BOOKING_COPY[locale].owner;
  const v = values(context, locale, { name: booking.contact_name, amount: formatAmount(context.returnedPaise, locale) });
  return render(
    {
      locale,
      subject: fill(c.cancelledSubject, v),
      preview: fill(c.cancelledIntro, v),
      badge: BOOKING_COPY[locale].cancelled.badge,
      title: c.cancelledTitle,
      paragraphs: [
        fill(c.cancelledIntro, v),
        booking.paid_by === "subscription"
          ? fill(BOOKING_COPY[locale].plan.ownerBack, { plan: booking.plan_label ?? "" })
          : context.returnedPaise > 0
            ? fill(c.cancelledRefund, v)
            : c.cancelledNone,
      ],
      facts: clientFacts(context, locale),
      button: { label: c.open, href: dashboardPage(context) },
    },
    context.siteUrl,
  );
};

/** A plan as its email needs it (a `client_subscriptions` row, read). */
export type EmailSubscription = {
  contact_name: string;
  email: string;
  locale: string;
  /** The plan's name in the client's language, and its lines with the consultations' names in it. */
  plan: string;
  lines: { credits: number; services: string[] }[];
  starts_at: string;
  ends_at: string;
  source: "purchased" | "assigned";
  paid_by: "online" | "outside" | "free";
  amount_paise: number;
  created_at: string;
  /** Siddhesh's note to the client, when he wrote one. */
  note?: string | null;
};

/** "12 November 2026" in India time. */
const formatDay = (iso: string, locale: BookingLocale) =>
  new Intl.DateTimeFormat(INTL[locale], { dateStyle: "long", timeZone: "Asia/Kolkata", numberingSystem: "latn" }).format(new Date(iso));

/** A plan's or credits' payment, for the facts: what was paid, or that it's a gift. */
const paymentFact = (subscription: Pick<EmailSubscription, "paid_by" | "amount_paise">, locale: BookingLocale): string => {
  const c = BOOKING_COPY[locale].subscription;
  return subscription.paid_by === "free" ? c.paymentGift : fill(c.paymentPaid, { amount: formatAmount(subscription.amount_paise, locale) });
};

/**
 * To the client when a plan is theirs (assigned by Siddhesh, or bought): its
 * name, what it includes line by line, when it was given, from when until
 * when it runs (the last day it can be used), what was paid (or that it's a
 * gift), how to book with it, and how renewing works.
 */
export const subscriptionEmail = (subscription: EmailSubscription, siteUrl: string): RenderedEmail => {
  const locale = bookingLocale(subscription.locale);
  const c = BOOKING_COPY[locale].subscription;
  const lastDay = new Date(Date.parse(subscription.ends_at) - 1).toISOString();
  const v = {
    name: firstName(subscription.contact_name),
    plan: subscription.plan,
    start: formatDay(subscription.starts_at, locale),
    end: formatDay(lastDay, locale),
    amount: formatAmount(subscription.amount_paise, locale),
    email: subscription.email,
    note: subscription.note ?? "",
  };
  const lines = subscription.lines.map((line) =>
    fill(line.services.length > 1 ? c.pool : c.line, { count: String(line.credits), services: line.services.join(", ") }),
  );
  const total = subscription.lines.reduce((sum, line) => sum + line.credits, 0);
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: c.preview,
      badge: c.badge,
      title: fill(c.title, v),
      paragraphs: [fill(subscription.source === "assigned" ? c.assigned : c.bought, v), ...(subscription.note ? [fill(c.note, v)] : [])],
      list: { heading: c.includes, items: lines },
      afterNote: [fill(c.valid, v), fill(c.how, v), c.rule, c.renew],
      facts: [
        [c.factPlan, subscription.plan],
        [c.factConsultations, String(total)],
        [c.factStarts, v.start],
        [c.factEnds, v.end],
        [c.factPayment, paymentFact(subscription, locale)],
        [c.factGot, fill(subscription.source === "assigned" ? c.gotAssigned : c.gotBought, { date: formatDay(subscription.created_at, locale) })],
      ],
      button: { label: c.button, href: `${siteUrl}/${locale}/account/#plans` },
    },
    siteUrl,
    "plan-given",
  );
};

/**
 * To a client Siddhesh added by hand, when he asks (Add client → "Email them
 * a welcome"): that he added them, what signing in with this email gives
 * them, how signing in works, and a Sign in button to their account page.
 */
export const clientAddedEmail = (client: { name: string; email: string; locale: string }, siteUrl: string): RenderedEmail => {
  const locale = bookingLocale(client.locale);
  const c = BOOKING_COPY[locale].clientAdded;
  const v = { name: firstName(client.name), email: client.email };
  return render(
    {
      locale,
      subject: c.subject,
      preview: c.preview,
      badge: c.badge,
      title: fill(c.title, v),
      paragraphs: [c.intro, c.account, c.how],
      facts: [[c.factEmail, client.email]],
      button: { label: c.button, href: `${siteUrl}/${locale}/account/` },
    },
    siteUrl,
    "client-added",
  );
};

/**
 * To the client when Siddhesh gives them credits without a plan (a credit
 * pack): from when until when they can be used, what they cover line by
 * line, how to book with them, and a card with their name (when Siddhesh
 * gave one), dates and what was paid (or that it's a gift). No renewing:
 * more come from Siddhesh.
 */
export const creditsEmail = (subscription: EmailSubscription, siteUrl: string): RenderedEmail => {
  const locale = bookingLocale(subscription.locale);
  const c = BOOKING_COPY[locale].credits;
  const p = BOOKING_COPY[locale].subscription;
  const lastDay = new Date(Date.parse(subscription.ends_at) - 1).toISOString();
  const v = {
    name: firstName(subscription.contact_name),
    plan: subscription.plan,
    start: formatDay(subscription.starts_at, locale),
    end: formatDay(lastDay, locale),
    amount: formatAmount(subscription.amount_paise, locale),
    email: subscription.email,
    note: subscription.note ?? "",
  };
  const lines = subscription.lines.map((line) => fill(line.services.length > 1 ? p.pool : p.line, { count: String(line.credits), services: line.services.join(", ") }));
  const total = subscription.lines.reduce((sum, line) => sum + line.credits, 0);
  const named = namedCredits(subscription.plan);
  return render(
    {
      locale,
      subject: c.subject,
      preview: c.preview,
      badge: c.badge,
      title: fill(c.title, v),
      paragraphs: [fill(c.given, v), ...(subscription.note ? [fill(p.note, v)] : [])],
      list: { heading: p.includes, items: lines },
      afterNote: [fill(c.how, v), p.rule],
      facts: [
        // Siddhesh's own name for them; the default one says nothing the title doesn't.
        ...(named ? [[c.factName, subscription.plan] as [string, string]] : []),
        [p.factConsultations, String(total)],
        [p.factStarts, v.start],
        [p.factEnds, v.end],
        [p.factPayment, paymentFact(subscription, locale)],
        [p.factGot, fill(p.gotAssigned, { date: formatDay(subscription.created_at, locale) })],
      ],
      button: { label: c.button, href: `${siteUrl}/${locale}/account/#plans` },
    },
    siteUrl,
    "credits-given",
  );
};

/** Whether a pack's name is Siddhesh's own, not the default "Session credits" (in any language). */
const namedCredits = (plan: string) => !(["en", "hi", "mr"] as const).some((other) => BOOKING_COPY[other].credits.defaultName === plan);

/**
 * To the client when Siddhesh sends a payment link for credits: what they
 * cover and from when until when, what to pay and by when (the link stops
 * working after), and what happens once paid, with a Pay button to the
 * link's page.
 */
export const creditsLinkEmail = (subscription: EmailSubscription & { pay_by: string }, payUrl: string, siteUrl: string): RenderedEmail => {
  const locale = bookingLocale(subscription.locale);
  const c = BOOKING_COPY[locale].credits;
  const p = BOOKING_COPY[locale].subscription;
  const lastDay = new Date(Date.parse(subscription.ends_at) - 1).toISOString();
  const v = {
    name: firstName(subscription.contact_name),
    start: formatDay(subscription.starts_at, locale),
    end: formatDay(lastDay, locale),
    amount: formatAmount(subscription.amount_paise, locale),
    deadline: formatWhen(subscription.pay_by, locale),
    email: subscription.email,
    note: subscription.note ?? "",
  };
  const lines = subscription.lines.map((line) => fill(line.services.length > 1 ? p.pool : p.line, { count: String(line.credits), services: line.services.join(", ") }));
  const total = subscription.lines.reduce((sum, line) => sum + line.credits, 0);
  return render(
    {
      locale,
      subject: c.linkSubject,
      preview: fill(c.linkPreview, v),
      badge: c.linkBadge,
      title: fill(c.linkTitle, v),
      paragraphs: [fill(c.linkIntro, v), ...(subscription.note ? [fill(p.note, v)] : [])],
      list: { heading: p.includes, items: lines },
      afterNote: [fill(c.linkPay, v), fill(c.linkAfter, v)],
      facts: [
        ...(namedCredits(subscription.plan) ? [[c.factName, subscription.plan] as [string, string]] : []),
        [p.factConsultations, String(total)],
        [p.factStarts, v.start],
        [p.factEnds, v.end],
        [c.factAmount, v.amount],
        [c.factPayBy, v.deadline],
      ],
      button: { label: fill(c.linkButton, v), href: payUrl },
    },
    siteUrl,
    "credits-payment-link",
  );
};

/** To the owners: a client paid a payment link for credits (they're theirs now, and emailed). */
export const ownerCreditsPaidEmail = (
  paid: { locale: BookingLocale; contact_name: string; email: string; plan: string; amount_paise: number; subscription_id: string; total: number },
  siteUrl: string,
): RenderedEmail => {
  const { locale } = paid;
  const c = BOOKING_COPY[locale].credits;
  const f = BOOKING_COPY[locale].facts;
  const v = { name: paid.contact_name || paid.email, plan: paid.plan, amount: formatAmount(paid.amount_paise, locale) };
  return render(
    {
      locale,
      subject: fill(c.ownerPaidSubject, v),
      preview: fill(c.ownerPaidIntro, v),
      badge: c.ownerPaidTitle,
      title: c.ownerPaidTitle,
      paragraphs: [fill(c.ownerPaidIntro, v)],
      facts: [
        [f.client, paid.contact_name || paid.email],
        [f.email, paid.email],
        [c.factName, paid.plan],
        [BOOKING_COPY[locale].subscription.factConsultations, String(paid.total)],
        [f.amount, v.amount],
      ],
      button: { label: c.ownerPaidButton, href: `${siteUrl}/dashboard/subscription/?id=${paid.subscription_id}` },
    },
    siteUrl,
  );
};

/**
 * A payment that didn't go through, as the follow-up emails need it
 * (docs/dashboard/SKILL.md → Insights → Payment problems). `what`: the
 * consultation's, plan's or credits' name in the client's language; `open`
 * says what's still there: a link to pay by `deadline`, a time still free to
 * book again (`when`), or a plan.
 */
export type PaymentTrouble = {
  locale: BookingLocale;
  name: string;
  email: string;
  what: string;
  /** A payment link still open, the same time still free, that time gone but others open, or a plan still there. */
  open: "link" | "time" | "another" | "plan";
  when: string | null;
  deadline: string | null;
  tries: number;
  category: keyof (typeof BOOKING_COPY)["en"]["trouble"]["categories"];
  reason: string | null;
  payUrl: string;
  whatsapp: string | null;
};

/** To the client, once, an hour after a payment that didn't go through: what's still open, Try again, and WhatsApp. */
export const paymentTroubleEmail = (trouble: PaymentTrouble, siteUrl: string): RenderedEmail => {
  const { locale } = trouble;
  const c = BOOKING_COPY[locale].trouble;
  const v = {
    name: firstName(trouble.name),
    what: trouble.what,
    when: trouble.when ? formatWhen(trouble.when, locale) : "",
    deadline: trouble.deadline ? formatWhen(trouble.deadline, locale) : "",
  };
  const open = { link: c.openLink, time: c.openTime, another: c.openAnother, plan: c.openPlan }[trouble.open];
  const whatsapp = trouble.whatsapp ? `https://wa.me/${trouble.whatsapp}?text=${encodeURIComponent(fill(c.whatsappText, v))}` : null;
  return render(
    {
      locale,
      subject: c.subject,
      preview: fill(c.preview, v),
      badge: c.badge,
      title: fill(c.title, v),
      paragraphs: [fill(c.intro, v), fill(open, v)],
      afterNote: [c.money, c.help],
      facts: [
        [c.factFor, trouble.what],
        ...(trouble.when ? [[c.factWhen, v.when] as [string, string]] : []),
        ...(trouble.open === "link" && trouble.deadline ? [[c.factPayBy, v.deadline] as [string, string]] : []),
      ],
      button: { label: c.button, href: trouble.payUrl },
      link: whatsapp ? { label: c.whatsapp, href: whatsapp } : undefined,
    },
    siteUrl,
    "payment-trouble",
  );
};

/** To the owners, with the client's follow-up: who couldn't pay, for what, how many tries and the last problem. */
export const ownerPaymentTroubleEmail = (trouble: PaymentTrouble & { dashboardUrl: string }, locale: BookingLocale, siteUrl: string): RenderedEmail => {
  const c = BOOKING_COPY[locale].trouble;
  const f = BOOKING_COPY[locale].facts;
  const last = c.categories[trouble.category] + (trouble.reason ? ` · ${trouble.reason}` : "");
  const v = { name: trouble.name || trouble.email, what: trouble.what, tries: String(trouble.tries) };
  return render(
    {
      locale,
      subject: fill(c.ownerSubject, v),
      preview: fill(c.ownerIntro, v),
      badge: c.badge,
      title: c.ownerTitle,
      paragraphs: [fill(c.ownerIntro, v), c.ownerEmailed],
      facts: [
        [f.client, trouble.name || trouble.email],
        [f.email, trouble.email],
        [c.factFor, trouble.what],
        ...(trouble.when ? [[c.factWhen, formatWhen(trouble.when, locale)] as [string, string]] : []),
        [c.factTries, String(trouble.tries)],
        [c.factLast, last],
      ],
      button: { label: c.ownerButton, href: trouble.dashboardUrl },
    },
    siteUrl,
  );
};

/** A subscription expiry notice as its email needs it. */
export type EmailPlanNotice = {
  contact_name: string;
  locale: string;
  plan: string;
  ends_at: string;
  credits_left: number;
  notice: "ending" | "nudge" | "ended";
  /** A credit pack's notices speak of sessions and credits, and offer no renewal. */
  kind?: "plan" | "credits";
};

/** A credit pack's expiry notice: "ending soon", an "unused credits" nudge, or "ended" (no renewing; more come from Siddhesh). */
const creditsNoticeEmail = (notice: EmailPlanNotice, siteUrl: string): RenderedEmail => {
  const locale = bookingLocale(notice.locale);
  const c = BOOKING_COPY[locale].credits;
  const n = BOOKING_COPY[locale].planNotice;
  const lastDay = new Date(Date.parse(notice.ends_at) - 1).toISOString();
  const v = { name: firstName(notice.contact_name), plan: notice.plan, date: formatDay(lastDay, locale), count: String(notice.credits_left) };
  const account = { label: c.button, href: `${siteUrl}/${locale}/account/#plans` };
  if (notice.notice === "ended") {
    return render(
      {
        locale,
        subject: c.endedSubject,
        preview: c.endedPreview,
        badge: c.endedBadge,
        title: fill(c.endedTitle, v),
        paragraphs: [fill(c.endedIntro, v), c.endedMore],
        facts: [],
        button: { label: c.endedButton, href: `${siteUrl}/${locale}/services/` },
      },
      siteUrl,
      "credits-ended",
    );
  }
  if (notice.notice === "nudge") {
    return render(
      { locale, subject: c.nudgeSubject, preview: c.nudgePreview, badge: n.nudgeBadge, title: fill(n.nudgeTitle, v), paragraphs: [fill(c.nudgeIntro, v), n.nudgeHow], facts: [], button: account },
      siteUrl,
      "credits-unused",
    );
  }
  return render(
    {
      locale,
      subject: fill(c.endingSubject, v),
      preview: c.endingPreview,
      badge: n.endingBadge,
      title: fill(c.endingTitle, v),
      paragraphs: [fill(c.endingIntro, v), ...(notice.credits_left > 0 ? [fill(n.endingLeft, v)] : []), c.endingMore],
      facts: [],
      button: account,
    },
    siteUrl,
    "credits-ending",
  );
};

/**
 * To the client about their plan nearing its end: "ending soon" (with the
 * last day and credits left), an "unused credits" nudge, or "ended". Each
 * points them to their account or the plans page to renew.
 */
export const subscriptionNoticeEmail = (notice: EmailPlanNotice, siteUrl: string): RenderedEmail => {
  if (notice.kind === "credits") return creditsNoticeEmail(notice, siteUrl);
  const locale = bookingLocale(notice.locale);
  const c = BOOKING_COPY[locale].planNotice;
  const lastDay = new Date(Date.parse(notice.ends_at) - 1).toISOString();
  const v = { name: firstName(notice.contact_name), plan: notice.plan, date: formatDay(lastDay, locale), count: String(notice.credits_left) };
  const account = `${siteUrl}/${locale}/account/#plans`;
  const plans = `${siteUrl}/${locale}/plans/`;
  if (notice.notice === "ended") {
    return render(
      { locale, subject: fill(c.endedSubject, v), preview: c.endedPreview, badge: c.endedBadge, title: fill(c.endedTitle, v), paragraphs: [fill(c.endedIntro, v), c.endedRenew], facts: [], button: { label: c.renewButton, href: plans } },
      siteUrl,
      "plan-ended",
    );
  }
  if (notice.notice === "nudge") {
    return render(
      { locale, subject: fill(c.nudgeSubject, v), preview: c.nudgePreview, badge: c.nudgeBadge, title: fill(c.nudgeTitle, v), paragraphs: [fill(c.nudgeIntro, v), c.nudgeHow], facts: [], button: { label: c.button, href: account } },
      siteUrl,
      "plan-unused",
    );
  }
  return render(
    {
      locale,
      subject: fill(c.endingSubject, v),
      preview: c.endingPreview,
      badge: c.endingBadge,
      title: fill(c.endingTitle, v),
      paragraphs: [fill(c.endingIntro, v), ...(notice.credits_left > 0 ? [fill(c.endingLeft, v)] : []), c.endingRenew],
      facts: [],
      button: { label: c.button, href: account },
      link: { label: c.renewButton, href: plans },
    },
    siteUrl,
    "plan-ending",
  );
};

/** A refund Siddhesh sent by hand, as its email needs it (`day`: the India date, "2026-12-15"). */
export type SentRefund = {
  amountPaise: number;
  day: string;
  via: keyof (typeof BOOKING_COPY)["en"]["refundSent"]["vias"] | null;
  reference: string | null;
  note: string | null;
};

/** "15 December 2026": a refund's India date in the email's language. */
const refundDay = (day: string, locale: BookingLocale) => formatDay(`${day}T12:00:00+05:30`, locale);

/** A refund's facts: how much, the day, how it went back and its reference (when given). */
const refundFacts = (refund: SentRefund, locale: BookingLocale): [string, string][] => {
  const c = BOOKING_COPY[locale].refundSent;
  return [
    [c.factAmount, formatAmount(refund.amountPaise, locale)],
    [c.factDay, refundDay(refund.day, locale)],
    ...(refund.via ? ([[c.factHow, c.vias[refund.via]]] as [string, string][]) : []),
    ...(refund.reference ? ([[c.factReference, refund.reference]] as [string, string][]) : []),
  ];
};

/**
 * To the client when Siddhesh records a refund he sent by hand (on the
 * gateway's own dashboard, or by UPI, bank or cash): how much, on which day,
 * how and its reference, his note, and how long banks take.
 */
export const refundSentEmail = (context: Context & { refund: SentRefund }): RenderedEmail => {
  const locale = bookingLocale(context.booking.locale);
  const c = BOOKING_COPY[locale].refundSent;
  const f = BOOKING_COPY[locale].facts;
  const { refund } = context;
  const v = values(context, locale, { amount: formatAmount(refund.amountPaise, locale), day: refundDay(refund.day, locale), note: refund.note ?? "" });
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: fill(c.preview, v),
      badge: c.badge,
      title: c.title,
      paragraphs: [fill(c.intro, v), ...(refund.note ? [fill(c.note, v)] : []), refund.reference ? c.timing : c.timingNoReference],
      facts: [...refundFacts(refund, locale), [f.service, v.service], [f.reference, context.booking.reference]],
      button: { label: c.button, href: statusPage(context, locale) },
    },
    context.siteUrl,
    "refund-sent",
  );
};

/** To the client when Siddhesh records a refund of their plan or credits sent by hand; says so when the plan ended with it. */
export const planRefundSentEmail = (
  plan: { contact_name: string; locale: string; plan: string; cancelled: boolean },
  refund: SentRefund,
  siteUrl: string,
): RenderedEmail => {
  const locale = bookingLocale(plan.locale);
  const c = BOOKING_COPY[locale].refundSent;
  const v = { name: firstName(plan.contact_name), plan: plan.plan, amount: formatAmount(refund.amountPaise, locale), day: refundDay(refund.day, locale), note: refund.note ?? "" };
  return render(
    {
      locale,
      subject: fill(c.planSubject, v),
      preview: fill(c.preview, v),
      badge: c.badge,
      title: c.title,
      paragraphs: [fill(c.planIntro, v), ...(plan.cancelled ? [fill(c.cancelled, v)] : []), ...(refund.note ? [fill(c.note, v)] : []), refund.reference ? c.timing : c.timingNoReference],
      facts: [...refundFacts(refund, locale), [BOOKING_COPY[locale].subscription.factPlan, plan.plan]],
      button: { label: c.planButton, href: `${siteUrl}/${locale}/account/#plans` },
    },
    siteUrl,
    "plan-refund-sent",
  );
};

/** Why a refund was owed, for the owners' email (`refunds.reason`). */
export type OwedReason = keyof (typeof BOOKING_COPY)["en"]["byHand"]["reasons"];

/**
 * To the owners when a gateway didn't take a refund the site owed: the
 * booking went ahead, the client was told it's on its way, and the refund is
 * theirs to send by hand (with the gateway's order and payment ids to find it
 * there), then to mark in the booking.
 */
export const ownerRefundByHandEmail = (
  context: Context & { locale: BookingLocale; refundPaise: number; gateway: string; orderId: string; paymentId: string | null; reason: OwedReason; said: string | null },
): RenderedEmail => {
  const { locale, booking } = context;
  const c = BOOKING_COPY[locale].byHand;
  const f = BOOKING_COPY[locale].facts;
  const v = values(context, locale, { name: booking.contact_name, amount: formatAmount(context.refundPaise, locale), gateway: context.gateway });
  return render(
    {
      locale,
      subject: fill(c.subject, v),
      preview: fill(c.preview, v),
      badge: c.badge,
      title: c.title,
      paragraphs: [fill(c.intro, v), fill(c.how, v)],
      facts: [
        [c.factAmount, v.amount],
        [f.client, booking.contact_name],
        [c.factWhy, c.reasons[context.reason]],
        ...(context.said ? ([[fill(c.factSaid, v), context.said]] as [string, string][]) : []),
        [c.factGateway, context.gateway],
        [c.factOrder, context.orderId],
        ...(context.paymentId ? ([[c.factPayment, context.paymentId]] as [string, string][]) : []),
        [f.service, v.service],
        [f.reference, booking.reference],
      ],
      button: { label: c.button, href: dashboardPage(context) },
    },
    context.siteUrl,
  );
};
