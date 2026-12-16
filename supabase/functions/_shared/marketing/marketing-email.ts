import { taggedLink, type LinkTags } from "../../../../src/lib/marketing/links.ts";
import { parseNote } from "../../../../src/lib/notes/markdown.ts";
import type { NoteLine } from "../../../../src/types/notes.ts";
import type { BookingLocale } from "../emails/booking-emails.ts";
import { EMAIL_BRAND, EMAIL_FONTS, escapeHtml, fill } from "../emails/brand.ts";
import type { RenderedEmail } from "../emails/welcome-email.ts";
import { MARKETING_COPY, TEST_BANNER, type CampaignKindKey } from "./marketing-copy.ts";

const C = EMAIL_BRAND.colors;

/** Web addresses in the text become links (the notes editor has no link button). */
const URL_PATTERN = /https?:\/\/[^\s<>()"']+[^\s<>()"'.,;:!?]/g;

/** What a link's address becomes (`tag`: our website's links get the campaign's tags; the text shown stays as written). */
type Tagger = (href: string) => string;
const asWritten: Tagger = (href) => href;

const linked = (text: string, tag: Tagger): string => {
  let html = "";
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const at = match.index ?? 0;
    html += escapeHtml(text.slice(last, at));
    html += `<a href="${escapeHtml(tag(match[0]))}" target="_blank" style="color:${C.accentInk};font-weight:600">${escapeHtml(match[0])}</a>`;
    last = at + match[0].length;
  }
  return html + escapeHtml(text.slice(last));
};

const inline = (line: NoteLine, tag: Tagger): string =>
  line
    .map((run) => {
      let html = linked(run.text, tag);
      if (run.italic) html = `<em>${html}</em>`;
      if (run.bold) html = `<strong>${html}</strong>`;
      return html;
    })
    .join("");

const plain = (line: NoteLine): string => line.map((run) => run.text).join("");

const P = `margin:0 0 16px;font-family:${EMAIL_FONTS.body};font-size:15px;line-height:25px;color:${C.fg}`;
/** The email's text column is 560 wide less 32 on each side. */
const COLUMN = 496;

/**
 * The campaign's text (the notes editor's marks, with pictures, buttons,
 * dividers and highlighted cards) as email HTML and as plain text. Tables and
 * inline styles, so it looks the same in Gmail, Outlook and phone mail apps.
 * `tagLink` changes where links go (buttons, and addresses in the text).
 */
export const campaignBody = (body: string, tagLink: Tagger = asWritten): { html: string; text: string } => {
  const blocks = parseNote(body, { rich: true });
  const line = (text: NoteLine) => inline(text, tagLink);
  const html = blocks
    .map((block) => {
      if (block.type === "heading") {
        return `<h2 style="margin:22px 0 10px;font-family:${EMAIL_FONTS.display};font-size:20px;font-weight:700;line-height:28px;color:${C.primary}">${line(block.text)}</h2>`;
      }
      if (block.type === "paragraph") return `<p style="${P}">${block.lines.map(line).join("<br>")}</p>`;
      if (block.type === "image") {
        return `<img src="${escapeHtml(block.src)}" width="${COLUMN}" alt="${escapeHtml(block.alt)}" style="display:block;width:100%;max-width:${COLUMN}px;height:auto;margin:6px 0 18px;border:0;border-radius:18px">`;
      }
      if (block.type === "button") {
        return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px"><tr>
  <td bgcolor="${C.primary}" style="border-radius:999px;background:${C.primary}">
    <a href="${escapeHtml(tagLink(block.href))}" target="_blank" style="display:inline-block;padding:13px 28px;font-family:${EMAIL_FONTS.body};font-size:15px;font-weight:600;line-height:20px;color:${C.ivory};text-decoration:none;border-radius:999px">${escapeHtml(block.label)}&nbsp;&rarr;</a>
  </td>
</tr></table>`;
      }
      if (block.type === "divider") {
        return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 22px"><tr><td style="border-top:1px solid ${C.border};font-size:0;line-height:0">&nbsp;</td></tr></table>`;
      }
      if (block.type === "callout") {
        return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFF6DD" style="margin:4px 0 20px;background:#FFF6DD;border:1px solid ${C.gold};border-radius:18px"><tr>
  <td style="padding:16px 20px;font-family:${EMAIL_FONTS.body};font-size:15px;line-height:24px;color:${C.indigo}">${block.lines.map(line).join("<br>")}</td>
</tr></table>`;
      }
      const tag = block.type === "bullets" ? "ul" : "ol";
      const start = block.type === "numbers" && block.start !== 1 ? ` start="${block.start}"` : "";
      return `<${tag}${start} style="margin:0 0 16px;padding-left:22px">${block.items
        .map((item) => `<li style="margin:0 0 6px;font-family:${EMAIL_FONTS.body};font-size:15px;line-height:24px;color:${C.fg}">${line(item)}</li>`)
        .join("")}</${tag}>`;
    })
    .join("\n");
  const text = blocks
    .map((block) => {
      if (block.type === "heading") return plain(block.text).toUpperCase();
      if (block.type === "paragraph" || block.type === "callout") return block.lines.map(plain).join("\n");
      if (block.type === "image") return block.alt ? `[${block.alt}]` : "";
      if (block.type === "button") return `${block.label}: ${tagLink(block.href)}`;
      if (block.type === "divider") return "-";
      return block.items.map((item, index) => `${block.type === "bullets" ? "•" : `${(block.type === "numbers" ? block.start : 1) + index}.`} ${plain(item)}`).join("\n");
    })
    .filter(Boolean)
    .join("\n\n");
  return { html, text };
};

export type CampaignEmail = {
  subject: string;
  body: string;
  /** What it is: the badge at the top, in the client's language. */
  kind?: string;
  /** The names of the files attached to it, listed under the text. */
  files?: string[];
  /** The subscriber's name ("" when unknown): `{name}` becomes their first name. */
  name: string;
  locale: BookingLocale;
  /** The unsubscribe page for this subscriber (or a stand-in for a test). */
  unsubscribeUrl: string;
  siteUrl: string;
  test?: boolean;
  /** Sent because an owner chose them, not because they said yes: the footer says so. */
  chosen?: boolean;
  /** The campaign's tags (`emailTags`), added to its links to our website (`siteUrl`) so Insights and Marketing count the visits it brings. */
  tags?: LinkTags;
};

/**
 * One marketing email: the brand band, the owner's text, then why the client
 * gets it and the unsubscribe link in their language. Tables and inline
 * styles only, like the booking emails.
 */
export const campaignEmail = ({ subject, body, kind, files = [], name, locale, unsubscribeUrl, siteUrl, test, chosen, tags }: CampaignEmail): RenderedEmail => {
  const copy = MARKETING_COPY[locale];
  // {lang} in a button's link takes the client to the website in their language.
  const values = { name: name.trim().split(/\s+/)[0] || copy.friend, lang: locale };
  const badge = kind && kind in copy.kinds ? copy.kinds[kind as CampaignKindKey] : null;
  const attached = files.length > 0 ? fill(copy.attached, { names: files.join(", ") }) : null;
  const filledSubject = fill(subject, values);
  const ownHost = (() => {
    try {
      return siteUrl ? new URL(siteUrl).host : "";
    } catch {
      return "";
    }
  })();
  const content = campaignBody(fill(body, values), tags ? (href) => taggedLink(href, tags, ownHost) : asWritten);
  const finalSubject = test ? `[Test] ${filledSubject}` : filledSubject;

  const html = `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(finalSubject)}</title>
<style>
  :root { color-scheme: light only; }
  @media (max-width: 520px) { .vl-pad { padding-left: 22px !important; padding-right: 22px !important; } }
</style>
</head>
<body style="margin:0;padding:0;background:${C.ivory};-webkit-text-size-adjust:100%">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ivory}" style="background:${C.ivory}">
  <tr>
    <td align="center" style="padding:28px 12px">
      ${test ? `<p style="max-width:560px;margin:0 auto 12px;padding:10px 16px;border-radius:14px;background:${C.gold};font-family:${EMAIL_FONTS.body};font-size:13px;line-height:19px;color:${C.indigo}">${escapeHtml(TEST_BANNER)}</p>` : ""}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.surface}" style="max-width:560px;border-radius:28px;overflow:hidden;border:1px solid ${C.border}">
        <tr>
          <td class="vl-pad" align="center" bgcolor="${C.indigo}" style="padding:26px 32px;background-color:${C.indigo};background-image:radial-gradient(60% 70% at 50% 0%,rgba(246,172,11,0.26),rgba(22,0,59,0) 70%)">
            ${siteUrl ? `<img src="${siteUrl}/email/mandala-gold.png" width="48" height="48" alt="" style="display:block;margin:0 auto 10px;width:48px;height:48px;border:0">` : ""}
            <p style="margin:0;font-family:${EMAIL_FONTS.display};font-size:12px;font-weight:700;color:${C.gold}"><span style="letter-spacing:4px">VIDHILIKHIT</span></p>
            ${
              badge
                ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:14px auto 0"><tr><td style="border:1px solid rgba(246,172,11,0.55);border-radius:999px;padding:5px 14px;font-family:${EMAIL_FONTS.body};font-size:12px;font-weight:600;color:${C.gold}${locale === "en" ? ";letter-spacing:1px;text-transform:uppercase" : ""}">${escapeHtml(badge)}</td></tr></table>`
                : ""
            }
          </td>
        </tr>
        <tr>
          <td class="vl-pad" style="padding:28px 32px 12px">
            ${content.html}
            ${attached ? `<p style="margin:4px 0 16px;font-family:${EMAIL_FONTS.body};font-size:13px;line-height:20px;color:${C.muted}">&#128206;&nbsp;${escapeHtml(attached)}</p>` : ""}
          </td>
        </tr>
        <tr>
          <td class="vl-pad" align="center" style="padding:8px 32px 28px;border-top:1px solid ${C.border}">
            <p style="margin:18px 0 8px;font-family:${EMAIL_FONTS.body};font-size:12px;line-height:18px;color:${C.muted}">${escapeHtml(chosen ? copy.chosenReason : copy.reason)}</p>
            <p style="margin:0 0 8px"><a href="${escapeHtml(unsubscribeUrl)}" target="_blank" style="font-family:${EMAIL_FONTS.body};font-size:12px;font-weight:600;color:${C.accentInk}">${escapeHtml(copy.unsubscribe)}</a></p>
            <p style="margin:0;font-family:${EMAIL_FONTS.body};font-size:12px;line-height:18px;color:${C.muted}">${escapeHtml(copy.address)}</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;

  const text = [...(test ? [TEST_BANNER, ""] : []), content.text, ...(attached ? ["", attached] : []), "", "-", chosen ? copy.chosenReason : copy.reason, `${copy.unsubscribe}: ${unsubscribeUrl}`, copy.address].join("\n");
  return { subject: finalSubject, html, text };
};
