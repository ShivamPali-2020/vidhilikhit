import type { BookingLocale } from "../emails/booking-emails.ts";

/**
 * Words of the app's notifications (`push.ts`), short enough for a lock
 * screen. A client's are in the language of the device they turned
 * notifications on from; the team's (the dashboard) are in English.
 * `{service}` and `{when}` are filled in; the email still carries the details.
 */

export type ClientPushKind = "confirmed" | "meet" | "moved" | "declined" | "refund" | "refundSent" | "reminder" | "notes";
export type StaffPushKind = "request" | "cancelled" | "details" | "paid";

type Words = { title: string; body: string };

export const clientPushCopy: Record<BookingLocale, Record<ClientPushKind, Words>> = {
  en: {
    confirmed: { title: "Your session is confirmed", body: "{service} · {when}. Your Google Meet link is in your booking." },
    meet: { title: "Your meeting link is ready", body: "{service} · {when}" },
    moved: { title: "Your session has a new time", body: "{service} · {when}" },
    declined: { title: "About your booking", body: "{service} · {when} can't go ahead. Your email has the details." },
    refund: { title: "Your refund is on its way", body: "{service}. It reaches your account in 5–7 working days." },
    refundSent: { title: "Your refund has been sent", body: "{service}. Banks usually show it within 5–7 working days." },
    reminder: { title: "Your session is coming up", body: "{service} · {when}" },
    notes: { title: "Notes from your session", body: "Siddhesh shared notes about {service}." },
  },
  hi: {
    confirmed: { title: "आपका सत्र पक्का हो गया", body: "{service} · {when}। Google Meet लिंक आपकी बुकिंग में है।" },
    meet: { title: "आपकी मीटिंग का लिंक तैयार है", body: "{service} · {when}" },
    moved: { title: "आपके सत्र का नया समय", body: "{service} · {when}" },
    declined: { title: "आपकी बुकिंग के बारे में", body: "{service} · {when} नहीं हो पाएगा। पूरी जानकारी आपके ईमेल में है।" },
    refund: { title: "रिफ़ंड भेजा गया", body: "{service}। यह 5–7 कार्य-दिवसों में आपके खाते में आ जाएगा।" },
    refundSent: { title: "आपका रिफ़ंड भेज दिया गया", body: "{service}। बैंक में दिखने में आमतौर पर 5–7 कार्य-दिवस लगते हैं।" },
    reminder: { title: "आपका सत्र जल्द है", body: "{service} · {when}" },
    notes: { title: "आपके सत्र के नोट्स", body: "सिद्धेश ने {service} के नोट्स साझा किए हैं।" },
  },
  mr: {
    confirmed: { title: "तुमचे सत्र निश्चित झाले", body: "{service} · {when}. Google Meet लिंक तुमच्या बुकिंगमध्ये आहे." },
    meet: { title: "तुमच्या मीटिंगची लिंक तयार आहे", body: "{service} · {when}" },
    moved: { title: "तुमच्या सत्राची नवी वेळ", body: "{service} · {when}" },
    declined: { title: "तुमच्या बुकिंगबद्दल", body: "{service} · {when} होऊ शकणार नाही. संपूर्ण माहिती तुमच्या ईमेलमध्ये आहे." },
    refund: { title: "रिफंड पाठवला", body: "{service}. तो 5–7 कामकाजाच्या दिवसांत तुमच्या खात्यात येईल." },
    refundSent: { title: "तुमचा रिफंड पाठवला", body: "{service}. बँकेत दिसायला साधारण 5–7 कामकाजाचे दिवस लागतात." },
    reminder: { title: "तुमचे सत्र लवकरच आहे", body: "{service} · {when}" },
    notes: { title: "तुमच्या सत्राच्या नोंदी", body: "सिद्धेश यांनी {service} च्या नोंदी शेअर केल्या आहेत." },
  },
};

export const staffPushCopy: Record<StaffPushKind, Words> = {
  request: { title: "New request: {name}", body: "{service} · {when}. Confirm it in the dashboard." },
  cancelled: { title: "{name} cancelled", body: "{service} · {when}" },
  details: { title: "{name} changed their details", body: "{service} · {when}" },
  paid: { title: "{name} paid the payment link", body: "{service} · {when} is confirmed." },
};

/** To the team, with the "Having trouble paying?" follow-up (`{name}`, `{what}`, `{last}`: the last problem in plain words). */
export const staffTroubleCopy: Words = {
  title: "{name} couldn't pay",
  body: "{what} · {last}. They've been emailed a link to try again.",
};

/** To the owners only (it names an amount): a refund the gateway didn't take, to send by hand (`{name}`, `{amount}`, `{gateway}`). */
export const ownerByHandCopy: Words = {
  title: "Refund {name} by hand",
  body: "{amount} · {gateway} didn't take the refund. Send it, then mark it as refunded in the booking.",
};

/**
 * Insights' urgent pushes, to everyone on the team with Urgent alerts on
 * (docs/dashboard/SKILL.md → Insights → Urgent pushes). No amounts.
 * failing: `{gateway}`, `{failed}`, `{people}`; expiring: `{name}`,
 * `{service}`, `{when}`, `{deadline}`; quiet: `{days}`, `{since}`.
 */
export const urgentPushCopy: Record<"failing" | "expiring" | "quiet", Words> = {
  failing: { title: "Payments are failing at {gateway}", body: "{failed} tries from {people} people failed in the last hour, and none went through. Check Insights → Payments." },
  expiring: { title: "Confirm {name}'s request soon", body: "{service} · {when}. If it isn't confirmed by {deadline}, it's declined and refunded." },
  quiet: { title: "No bookings for {days} days", body: "Visitors keep coming, but nobody has booked since {since}. Check that booking works." },
};
