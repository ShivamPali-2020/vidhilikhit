import { clientEmailTags, hostOf, taggedLink } from "../../../../src/lib/marketing/links.ts";
import { EMAIL_BRAND, EMAIL_FONTS, escapeHtml, fill } from "./brand.ts";
import { WELCOME_COPY } from "./welcome-copy.ts";

export type EmailLocale = keyof typeof WELCOME_COPY;

export type WelcomeEmailInput = {
  /** First name, or "" when the account has none yet. */
  firstName: string;
  email: string;
  locale: EmailLocale;
  /** The website without a trailing slash, for links and the mandala image. */
  siteUrl: string;
  /** Siddhesh's WhatsApp number as published from the dashboard (digits, no "+"); the seed's otherwise. */
  whatsapp?: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

const C = EMAIL_BRAND.colors;

/** A button that works everywhere (a padded link inside a table cell; Outlook ignores padding on links). */
const button = (href: string, label: string, colors: { bg: string; fg: string; border?: string }) => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate">
  <tr>
    <td bgcolor="${colors.bg}" style="border-radius:999px;background:${colors.bg};${colors.border ? `border:1px solid ${colors.border};` : ""}">
      <a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:13px 26px;font-family:${EMAIL_FONTS.body};font-size:15px;font-weight:600;line-height:20px;color:${colors.fg};text-decoration:none;border-radius:999px">${escapeHtml(label)}</a>
    </td>
  </tr>
</table>`;

/**
 * The welcome email: a night-sky header with the gold mandala and a personal
 * greeting, three free tools to start with, what the account keeps, a way to
 * talk to Siddhesh, and his sign-off. Tables and inline styles only, so it
 * looks the same in Gmail, Apple Mail and Outlook; `color-scheme: light`
 * stops phones from inverting it in dark mode.
 */
export const welcomeEmail = ({ firstName, email, locale, siteUrl, whatsapp: number = EMAIL_BRAND.whatsapp }: WelcomeEmailInput): RenderedEmail => {
  const copy = WELCOME_COPY[locale];
  // Letter-spacing pulls Devanagari letters apart, so spaced capitals are for English only.
  const latin = locale === "en";
  const name = firstName.trim();
  // Our pages, tagged as this email (`utm_source=email`, `utm_campaign=welcome`) so Insights shows what it brought.
  const page = (path: string) => taggedLink(`${siteUrl}/${locale}${path}`, clientEmailTags("welcome"), hostOf(siteUrl));
  const whatsapp = `https://wa.me/${number}?text=${encodeURIComponent(copy.whatsappText)}`;
  const subject = name ? fill(copy.subject, { name }) : copy.subjectNoName;
  const greeting = name ? fill(copy.greeting, { name: escapeHtml(name) }) : copy.greetingNoName;

  const tools = copy.tools
    .map(
      (tool, index) => `
<tr>
  <td style="padding:0 0 12px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.subtle}" style="background:${C.subtle};border-radius:20px">
      <tr>
        <td width="64" valign="top" style="padding:20px 0 20px 20px">
          <div style="width:44px;height:44px;border-radius:14px;background:${C.indigo};color:${C.gold};font-family:${EMAIL_FONTS.display};font-size:18px;font-weight:700;line-height:44px;text-align:center">0${index + 1}</div>
        </td>
        <td valign="top" style="padding:20px 20px 20px 14px">
          <p style="margin:0;font-family:${EMAIL_FONTS.display};font-size:17px;font-weight:700;line-height:24px;color:${C.fg}">${escapeHtml(tool.title)}</p>
          <p style="margin:4px 0 0;font-family:${EMAIL_FONTS.body};font-size:14px;line-height:21px;color:${C.muted}">${escapeHtml(tool.text)}</p>
          <p style="margin:10px 0 0"><a href="${escapeHtml(page(tool.path))}" target="_blank" style="font-family:${EMAIL_FONTS.body};font-size:14px;font-weight:600;color:${C.accentInk};text-decoration:none">${escapeHtml(tool.cta)}&nbsp;&rarr;</a></p>
        </td>
      </tr>
    </table>
  </td>
</tr>`,
    )
    .join("");

  const keeps = copy.keeps
    .map(
      (line) => `
<tr>
  <td width="28" valign="top" style="padding:6px 0;font-family:${EMAIL_FONTS.body};font-size:15px;line-height:22px;color:${C.gold}">&#10022;</td>
  <td valign="top" style="padding:6px 0;font-family:${EMAIL_FONTS.body};font-size:15px;line-height:22px;color:${C.fg}">${escapeHtml(line)}</td>
</tr>`,
    )
    .join("");

  // A faint constellation above the mandala: stars of a few sizes and brightnesses.
  const stars = [
    [C.gold, 10, 1],
    [C.lavender, 7, 0.6],
    [C.ivory, 12, 0.9],
    [C.lavender, 6, 0.5],
    [C.gold, 16, 1],
    [C.lavender, 6, 0.5],
    [C.ivory, 12, 0.9],
    [C.lavender, 7, 0.6],
    [C.gold, 10, 1],
  ]
    .map(
      ([color, size, opacity]) =>
        `<span style="display:inline-block;margin:0 9px;font-size:${size}px;line-height:16px;color:${color};opacity:${opacity}">&#10022;</span>`,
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
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;700&family=Poppins:wght@400;500;600&display=swap" rel="stylesheet">
<style>
  :root { color-scheme: light only; }
  @media (max-width: 520px) {
    .vl-pad { padding-left: 22px !important; padding-right: 22px !important; }
    .vl-hero h1 { font-size: 30px !important; line-height: 38px !important; }
    .vl-stack, .vl-stack td { display: block !important; width: 100% !important; }
    .vl-stack .vl-gap { padding: 10px 0 0 !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.ivory};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.ivory}">${escapeHtml(copy.preview)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ivory}" style="background:${C.ivory}">
  <tr>
    <td align="center" style="padding:28px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border-radius:28px;overflow:hidden;border:1px solid ${C.border}" bgcolor="${C.surface}">

        <tr>
          <td class="vl-hero vl-pad" align="center" bgcolor="${C.indigo}" style="padding:36px 36px 40px;background-color:${C.indigo};background-image:radial-gradient(60% 70% at 50% 0%,rgba(246,172,11,0.28),rgba(22,0,59,0) 70%),radial-gradient(45% 55% at 100% 100%,rgba(244,167,195,0.22),rgba(22,0,59,0) 70%)">
            <div style="padding-bottom:22px">${stars}</div>
            ${siteUrl ? `<img src="${siteUrl}/email/mandala-gold.png" width="84" height="84" alt="" style="display:block;margin:0 auto 18px;width:84px;height:84px;border:0">` : ""}
            <p style="margin:0;font-family:${EMAIL_FONTS.display};font-size:12px;font-weight:700;color:${C.gold}"><span style="letter-spacing:5px">VIDHILIKHIT</span> &middot; <span style="font-size:14px">विधिलिखित</span></p>
            <h1 style="margin:14px 0 0;font-family:${EMAIL_FONTS.display};font-size:36px;font-weight:700;line-height:44px;color:${C.ivory}">${greeting}</h1>
            <p style="margin:12px auto 0;max-width:420px;font-family:${EMAIL_FONTS.body};font-size:16px;line-height:25px;color:${C.lavender}">${escapeHtml(copy.tagline)}</p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px auto 0">
              <tr>
                <td style="border:1px solid rgba(246,172,11,0.55);border-radius:999px;padding:7px 16px;font-family:${EMAIL_FONTS.body};font-size:13px;font-weight:600;color:${C.gold}">&#10003;&nbsp; ${escapeHtml(copy.ready)}</td>
              </tr>
            </table>
          </td>
        </tr>

        <tr>
          <td class="vl-pad" style="padding:32px 36px 8px">
            <p style="margin:0;font-family:${EMAIL_FONTS.body};font-size:16px;line-height:26px;color:${C.fg}">${escapeHtml(copy.intro)}</p>
            <p style="margin:28px 0 14px;font-family:${EMAIL_FONTS.display};font-size:${latin ? "12px;letter-spacing:3px;text-transform:uppercase" : "15px"};font-weight:700;color:${C.accentInk}">${escapeHtml(copy.startTitle)}</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${tools}</table>
          </td>
        </tr>

        <tr>
          <td class="vl-pad" style="padding:16px 36px 8px">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${C.border};border-radius:20px">
              <tr>
                <td style="padding:22px 22px 16px">
                  <p style="margin:0 0 6px;font-family:${EMAIL_FONTS.display};font-size:18px;font-weight:700;color:${C.fg}">${escapeHtml(copy.keepsTitle)}</p>
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0">${keeps}</table>
                  <p style="margin:12px 0 18px;font-family:${EMAIL_FONTS.body};font-size:13px;line-height:20px;color:${C.muted}">${escapeHtml(copy.tip)}</p>
                  ${button(page("/account/"), copy.account, { bg: C.primary, fg: C.ivory })}
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <tr>
          <td class="vl-pad" style="padding:20px 36px 8px">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.indigo}" style="background:${C.indigo};border-radius:22px">
              <tr>
                <td style="padding:24px">
                  <p style="margin:0;font-family:${EMAIL_FONTS.display};font-size:20px;font-weight:700;color:${C.ivory}">${escapeHtml(copy.talkTitle)}</p>
                  <p style="margin:6px 0 18px;font-family:${EMAIL_FONTS.body};font-size:14px;line-height:22px;color:${C.lavender}">${escapeHtml(copy.talkText)}</p>
                  <table role="presentation" class="vl-stack" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td>${button(page("/services/"), copy.book, { bg: C.gold, fg: C.indigo })}</td>
                      <td class="vl-gap" style="padding-left:10px">${button(whatsapp, copy.whatsapp, { bg: C.whatsapp, fg: C.surface })}</td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <tr>
          <td class="vl-pad" style="padding:28px 36px 34px">
            <p style="margin:0;font-family:${EMAIL_FONTS.body};font-size:15px;line-height:24px;color:${C.muted}">${escapeHtml(copy.signOff)}</p>
            <p style="margin:4px 0 0;font-family:${EMAIL_FONTS.display};font-size:24px;font-weight:700;color:${C.fg}">${escapeHtml(copy.signature)} <span style="color:${C.gold}">&#10022;</span></p>
            <p style="margin:2px 0 0;font-family:${EMAIL_FONTS.body};font-size:13px;line-height:20px;color:${C.muted}">${escapeHtml(copy.practice)}</p>
          </td>
        </tr>
      </table>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
        <tr>
          <td style="padding:18px 24px 8px;text-align:center;font-family:${EMAIL_FONTS.body};font-size:12px;line-height:19px;color:${C.muted}">
            ${fill(escapeHtml(copy.why), { email: escapeHtml(email) })}
            <br><a href="${escapeHtml(page("/privacy/"))}" target="_blank" style="color:${C.muted};text-decoration:underline">${escapeHtml(copy.privacy)}</a> &middot; <a href="${escapeHtml(page("/"))}" target="_blank" style="color:${C.muted};text-decoration:underline">${escapeHtml(siteUrl.replace(/^https?:\/\//, ""))}</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;

  const text = [
    name ? fill(copy.greeting, { name }) : copy.greetingNoName,
    "",
    copy.tagline,
    "",
    copy.intro,
    "",
    `${copy.startTitle}:`,
    ...copy.tools.map((tool) => `- ${tool.title}: ${tool.text} ${page(tool.path)}`),
    "",
    `${copy.keepsTitle}:`,
    ...copy.keeps.map((line) => `- ${line}`),
    "",
    copy.tip,
    `${copy.account}: ${page("/account/")}`,
    "",
    `${copy.talkTitle}: ${copy.talkText}`,
    `${copy.book}: ${page("/services/")}`,
    `${copy.whatsapp}: ${whatsapp}`,
    "",
    copy.signOff,
    copy.signature,
    copy.practice,
    "",
    fill(copy.why, { email }),
  ].join("\n");

  return { subject, html, text };
};
