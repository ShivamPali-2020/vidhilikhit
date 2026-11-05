import { parseNote } from "../../../../src/lib/notes/markdown.ts";
import type { NoteLine } from "../../../../src/types/notes.ts";
import type { BookingLocale } from "../emails/booking-emails.ts";
import { EMAIL_BRAND, EMAIL_FONTS, escapeHtml, fill } from "../emails/brand.ts";
import type { RenderedEmail } from "../emails/welcome-email.ts";
import { MARKETING_COPY, TEST_BANNER } from "./marketing-copy.ts";

const C = EMAIL_BRAND.colors;

/** Web addresses in the text become links (the notes editor has no link button). */
const URL_PATTERN = /https?:\/\/[^\s<>()"']+[^\s<>()"'.,;:!?]/g;

const linked = (text: string): string => {
  let html = "";
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const at = match.index ?? 0;
    html += escapeHtml(text.slice(last, at));
    html += `<a href="${escapeHtml(match[0])}" target="_blank" style="color:${C.accentInk};font-weight:600">${escapeHtml(match[0])}</a>`;
    last = at + match[0].length;
  }
  return html + escapeHtml(text.slice(last));
};

const inline = (line: NoteLine): string =>
  line
    .map((run) => {
      let html = linked(run.text);
      if (run.italic) html = `<em>${html}</em>`;
      if (run.bold) html = `<strong>${html}</strong>`;
      return html;
    })
    .join("");

const plain = (line: NoteLine): string => line.map((run) => run.text).join("");

const P = `margin:0 0 16px;font-family:${EMAIL_FONTS.body};font-size:15px;line-height:25px;color:${C.fg}`;

/** The campaign's text (the notes editor's marks) as email HTML and as plain text. */
export const campaignBody = (body: string): { html: string; text: string } => {
  const blocks = parseNote(body);
  const html = blocks
    .map((block) => {
      if (block.type === "heading") {
        return `<h2 style="margin:22px 0 10px;font-family:${EMAIL_FONTS.display};font-size:20px;font-weight:700;line-height:28px;color:${C.primary}">${inline(block.text)}</h2>`;
      }
      if (block.type === "paragraph") return `<p style="${P}">${block.lines.map(inline).join("<br>")}</p>`;
      const tag = block.type === "bullets" ? "ul" : "ol";
      const start = block.type === "numbers" && block.start !== 1 ? ` start="${block.start}"` : "";
      return `<${tag}${start} style="margin:0 0 16px;padding-left:22px">${block.items
        .map((item) => `<li style="margin:0 0 6px;font-family:${EMAIL_FONTS.body};font-size:15px;line-height:24px;color:${C.fg}">${inline(item)}</li>`)
        .join("")}</${tag}>`;
    })
    .join("\n");
  const text = blocks
    .map((block) => {
      if (block.type === "heading") return plain(block.text).toUpperCase();
      if (block.type === "paragraph") return block.lines.map(plain).join("\n");
      return block.items.map((item, index) => `${block.type === "bullets" ? "•" : `${(block.type === "numbers" ? block.start : 1) + index}.`} ${plain(item)}`).join("\n");
    })
    .join("\n\n");
  return { html, text };
};

export type CampaignEmail = {
  subject: string;
  body: string;
  /** The subscriber's name ("" when unknown): `{name}` becomes their first name. */
  name: string;
  locale: BookingLocale;
  /** The unsubscribe page for this subscriber (or a stand-in for a test). */
  unsubscribeUrl: string;
  siteUrl: string;
  test?: boolean;
};

/**
 * One marketing email: the brand band, the owner's text, then why the client
 * gets it and the unsubscribe link in their language. Tables and inline
 * styles only, like the booking emails.
 */
export const campaignEmail = ({ subject, body, name, locale, unsubscribeUrl, siteUrl, test }: CampaignEmail): RenderedEmail => {
  const copy = MARKETING_COPY[locale];
  const values = { name: name.trim().split(/\s+/)[0] || copy.friend };
  const filledSubject = fill(subject, values);
  const content = campaignBody(fill(body, values));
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
          </td>
        </tr>
        <tr>
          <td class="vl-pad" style="padding:28px 32px 12px">
            ${content.html}
          </td>
        </tr>
        <tr>
          <td class="vl-pad" align="center" style="padding:8px 32px 28px;border-top:1px solid ${C.border}">
            <p style="margin:18px 0 8px;font-family:${EMAIL_FONTS.body};font-size:12px;line-height:18px;color:${C.muted}">${escapeHtml(copy.reason)}</p>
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

  const text = [...(test ? [TEST_BANNER, ""] : []), content.text, "", "—", copy.reason, `${copy.unsubscribe}: ${unsubscribeUrl}`, copy.address].join("\n");
  return { subject: finalSubject, html, text };
};
