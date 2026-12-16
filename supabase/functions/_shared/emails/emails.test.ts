import { describe, expect, it } from "vitest";
import { baseSiteConfig } from "../../../../src/config/site.config";
import { BOOKING_COPY } from "./booking-copy.ts";
import {
  bookingCancelledEmail,
  bookingConfirmedEmail,
  bookingDeclinedEmail,
  bookingMovedEmail,
  bookingReceivedEmail,
  clientAddedEmail,
  creditsEmail,
  meetLinkEmail,
  ownerNewBookingEmail,
  ownerPaidEmail,
  ownerRefundByHandEmail,
  paymentLinkEmail,
  planRefundSentEmail,
  refundIssuedEmail,
  refundSentEmail,
  reviewRequestEmail,
  serviceName,
  sessionReminderEmail,
  subscriptionEmail,
  subscriptionNoticeEmail,
  type EmailPlanNotice,
} from "./booking-emails.ts";
import { EMAIL_BRAND, escapeHtml } from "./brand.ts";
import { parseSender } from "./send.ts";
import { WELCOME_COPY } from "./welcome-copy.ts";
import { welcomeEmail } from "./welcome-email.ts";

describe("welcome email", () => {
  const base = { email: "asha@example.com", siteUrl: "https://vidhilikhit.example" };

  it("greets by first name in every language, with links to that language's pages", () => {
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = welcomeEmail({ ...base, firstName: "Asha", locale });
      expect(email.subject).toContain("Asha");
      expect(email.html).toContain(`lang="${locale}"`);
      expect(email.html).toContain(`https://vidhilikhit.example/${locale}/account/`);
      expect(email.html).toContain("https://vidhilikhit.example/email/mandala-gold.png");
      expect(email.text).toContain(`https://vidhilikhit.example/${locale}/kundli/`);
    }
  });

  it("works without a name", () => {
    const email = welcomeEmail({ ...base, firstName: " ", locale: "en" });
    expect(email.subject).toBe(WELCOME_COPY.en.subjectNoName);
    expect(email.html).toContain(">Namaste</h1>");
  });

  it("never lets a name or email inject HTML", () => {
    const email = welcomeEmail({ firstName: "<b>Asha</b>", email: "a\"<x>@example.com", locale: "en", siteUrl: base.siteUrl });
    expect(email.html).not.toContain("<b>Asha</b>");
    expect(email.html).toContain(escapeHtml("<b>Asha</b>"));
    expect(email.html).not.toContain('a"<x>@');
  });

  it("has the same three tools in every language", () => {
    const paths = (locale: keyof typeof WELCOME_COPY) => WELCOME_COPY[locale].tools.map((tool) => tool.path);
    expect(paths("hi")).toEqual(paths("en"));
    expect(paths("mr")).toEqual(paths("en"));
  });

  it("uses the site's WhatsApp number", () => {
    expect(EMAIL_BRAND.whatsapp).toBe(baseSiteConfig.contact.whatsapp);
  });
});

describe("booking emails", () => {
  const booking = {
    id: "00000000-0000-4000-8000-000000000001",
    reference: "VL-7K3Q9M",
    service_slug: "match-making",
    starts_at: "2026-11-03T04:30:00.000Z",
    amount_paise: 219_900,
    contact_name: "Asha <Patil>",
    contact_email: "asha@example.com",
    contact_phone: "+919876543210",
    locale: "mr",
    details: { birth: { name: "Asha", date: "1994-08-15", time: "06:45", place: { name: "Pusad" } }, partner: { name: "Ravi", date: "1992-01-02", time: "21:10", place: { name: "Nagpur" } } },
    confirm_by: "2026-11-02T20:00:00.000Z",
    meet_url: "https://meet.google.com/abc-defg-hij",
  };
  const siteUrl = "https://vidhilikhit.example";

  it("speaks the client's language, with the time in IST and the status page link", () => {
    const email = bookingReceivedEmail({ booking, siteUrl });
    expect(email.html).toContain('lang="mr"');
    expect(email.subject).toContain(BOOKING_COPY.mr.received.subject.split(":")[0]);
    expect(email.html).toContain("₹2,199");
    expect(email.html).toContain("IST");
    expect(email.html).toContain(`${siteUrl}/mr/book/status/?id=${booking.id}`);
  });

  it("gives the Meet link once confirmed", () => {
    const email = bookingConfirmedEmail({ booking: { ...booking, locale: "en" }, siteUrl });
    expect(email.subject).toBe("Confirmed: Match Making, Tuesday, 3 November 2026 at 10:00 am IST");
    expect(email.html).toContain('href="https://meet.google.com/abc-defg-hij"');
  });

  it("says what goes back: a released hold, a refund, or nothing when it's too late", () => {
    expect(bookingDeclinedEmail({ booking: { ...booking, locale: "en" }, siteUrl, late: true }).text).toContain("You haven't been charged");
    const cancelled = bookingCancelledEmail({ booking: { ...booking, locale: "en" }, siteUrl, terms: { kind: "refund", percent: 50, amountPaise: 109_950 } });
    expect(cancelled.text).toContain("₹1,099.50 (50% of your payment)");
    const late = bookingCancelledEmail({ booking: { ...booking, locale: "en" }, siteUrl, terms: { kind: "refund", percent: 0, amountPaise: 0 } });
    expect(late.text).toContain("no refund applies");
  });

  it("tells the client a session's new time, in their language, with the same Meet link", () => {
    const moved = bookingMovedEmail({
      booking: { ...booking, locale: "mr", meet_url: "https://meet.google.com/abc-defg-hij" },
      siteUrl,
      previous: "2026-11-03T04:30:00.000Z",
    });
    expect(moved.subject).toContain("नवी वेळ");
    expect(moved.html).toContain("https://meet.google.com/abc-defg-hij");
    expect(moved.text).toContain("आधी तो");
  });

  it("gives the owner every detail the client entered, safely escaped", () => {
    const email = ownerNewBookingEmail({ booking, siteUrl, locale: "en" });
    expect(email.html).toContain("Asha &lt;Patil&gt;");
    expect(email.html).not.toContain("Asha <Patil>");
    expect(email.html).toContain("+919876543210");
    expect(email.html).toContain("Nagpur");
    expect(email.html).toContain(`${siteUrl}/dashboard/booking/?id=${booking.id}`);
  });

  it("reminds the client the day before in their language, with the Meet link and WhatsApp for another time", () => {
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = sessionReminderEmail({ booking: { ...booking, locale }, siteUrl, whatsapp: "919422000000" });
      expect(email.html).toContain(`lang="${locale}"`);
      expect(email.subject).toContain(BOOKING_COPY[locale].reminder.subject.split(":")[0]);
      expect(email.html).toContain('href="https://meet.google.com/abc-defg-hij"');
      expect(email.html).toContain("https://wa.me/919422000000?text=");
      expect(email.text).toContain(booking.reference);
      expect(email.text).not.toMatch(/\{\w+\}/);
      expect(email.text).not.toContain("₹"); // about the session, not money
    }
    const noMeet = sessionReminderEmail({ booking: { ...booking, locale: "en", meet_url: null }, siteUrl, whatsapp: "919422000000" });
    expect(noMeet.text).toContain(BOOKING_COPY.en.reminder.noMeet);
    expect(noMeet.html).toContain(`${siteUrl}/en/book/status/?id=${booking.id}`);
  });

  it("sends the meeting link added after confirming, in the client's language", () => {
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = meetLinkEmail({ booking: { ...booking, locale }, siteUrl });
      expect(email.html).toContain(`lang="${locale}"`);
      expect(email.subject).toContain(BOOKING_COPY[locale].meetLink.subject.split(":")[0]);
      expect(email.html).toContain('href="https://meet.google.com/abc-defg-hij"');
      expect(email.html).toContain(`${siteUrl}/${locale}/book/status/?id=${booking.id}`);
      expect(email.text).not.toMatch(/\{\w+\}/);
    }
  });

  it("asks the client to pay a payment link by its deadline, in their language, with the Pay button", () => {
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = paymentLinkEmail({ booking: { ...booking, locale, hold_expires_at: "2026-11-02T14:30:00.000Z" }, siteUrl });
      expect(email.html).toContain(`lang="${locale}"`);
      expect(email.subject).toContain(BOOKING_COPY[locale].payLink.subject.split(":")[0]);
      expect(email.html).toContain(escapeHtml(BOOKING_COPY[locale].payLink.button));
      expect(email.html).toContain(`${siteUrl}/${locale}/book/status/?id=${booking.id}`);
      expect(email.text).toContain("8:00"); // 2:30 pm UTC is 8 pm IST
      expect(email.text).not.toMatch(/\{\w+\}/);
    }
  });

  it("tells the team a payment link was paid; a free session says Free instead of ₹0", () => {
    const paid = ownerPaidEmail({ booking: { ...booking, locale: "en" }, siteUrl, locale: "en" });
    expect(paid.subject).toBe("Paid: Asha <Patil>, Tuesday, 3 November 2026 at 10:00 am IST");
    expect(paid.html).toContain(`${siteUrl}/dashboard/booking/?id=${booking.id}`);
    expect(paid.html).not.toContain("<Patil>");
    const free = bookingConfirmedEmail({ booking: { ...booking, locale: "hi", amount_paise: 0, paid_by: "free" }, siteUrl });
    expect(free.html).toContain(BOOKING_COPY.hi.facts.free);
    expect(free.html).not.toContain("₹0");
  });

  it("doesn't talk about held money when Siddhesh cancels a session paid to him directly", () => {
    const email = bookingDeclinedEmail({ booking: { ...booking, locale: "en", paid_by: "outside" }, siteUrl, note: "Travelling" });
    expect(email.text).toContain(BOOKING_COPY.en.declined.outside);
    expect(email.text).not.toContain("held for this booking");
  });

  it("says how much of a cancelled session's payment goes back: all, part or nothing", () => {
    const online = { ...booking, locale: "en", paid_by: "online" };
    expect(bookingDeclinedEmail({ booking: online, siteUrl, refundPaise: booking.amount_paise }).text).toContain("refunded in full");
    expect(bookingDeclinedEmail({ booking: online, siteUrl, refundPaise: 50_000 }).text).toContain("₹500 of your payment is being refunded");
    expect(bookingDeclinedEmail({ booking: online, siteUrl, refundPaise: 0 }).text).toContain(BOOKING_COPY.en.declined.noRefund);
    expect(bookingDeclinedEmail({ booking: online, siteUrl }).text).toContain("held for this booking");
  });

  it("tells the client about a refund in their language, with Siddhesh's note and the status page", () => {
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = refundIssuedEmail({ booking: { ...booking, locale }, siteUrl, refundPaise: 75_000, note: "Sorry for the wait" });
      expect(email.text).toContain("750");
      expect(email.text).toContain("Sorry for the wait");
      expect(email.html).toContain(`${siteUrl}/${locale}/book/status/?id=${booking.id}`);
      expect(`${email.subject} ${email.text}`).not.toMatch(/\{\w+\}/);
    }
    expect(refundIssuedEmail({ booking: { ...booking, locale: "en" }, siteUrl, refundPaise: 75_000 }).text).not.toContain("His note");
  });

  it("tells the client a refund was sent by hand: how much, the day, how and its reference, in their language", () => {
    const refund = { amountPaise: 75_000, day: "2026-12-14", via: "upi" as const, reference: "UTR4123", note: "Sorry for the wait" };
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = refundSentEmail({ booking: { ...booking, locale }, siteUrl, refund });
      expect(email.html).toContain(`lang="${locale}"`);
      expect(email.text).toContain("750");
      expect(email.text).toContain("UTR4123");
      expect(email.text).toContain("Sorry for the wait");
      expect(email.text).toContain(BOOKING_COPY[locale].refundSent.vias.upi);
      expect(email.html).toContain(`${siteUrl}/${locale}/book/status/?id=${booking.id}`);
      expect(`${email.subject} ${email.text}`).not.toMatch(/\{\w+\}/);
    }
    const plain = refundSentEmail({ booking: { ...booking, locale: "en" }, siteUrl, refund: { ...refund, via: null, reference: null, note: null } });
    expect(plain.subject).toBe("Refund sent: Match Making");
    expect(plain.text).toContain("14 December 2026");
    expect(plain.text).not.toContain("UTR4123");
    expect(plain.text).toContain(BOOKING_COPY.en.refundSent.timingNoReference);
  });

  it("tells a client their plan's refund was sent, and that the plan ended with it when it did", () => {
    const refund = { amountPaise: 300_000, day: "2026-12-14", via: "bank_transfer" as const, reference: null, note: null };
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = planRefundSentEmail({ contact_name: "Asha Patil", locale, plan: "Gold", cancelled: true }, refund, siteUrl);
      expect(email.subject).toContain("Gold");
      expect(email.text).toContain("3,000");
      expect(email.text).toContain(BOOKING_COPY[locale].refundSent.vias.bank_transfer);
      expect(email.text).toContain(`${siteUrl}/${locale}/account/?utm_source=email&utm_medium=email&utm_campaign=plan-refund-sent#plans`);
      expect(`${email.subject} ${email.text}`).not.toMatch(/\{\w+\}/);
    }
    const kept = planRefundSentEmail({ contact_name: "Asha Patil", locale: "en", plan: "Gold", cancelled: false }, refund, siteUrl);
    const ended = planRefundSentEmail({ contact_name: "Asha Patil", locale: "en", plan: "Gold", cancelled: true }, refund, siteUrl);
    expect(ended.text.length).toBeGreaterThan(kept.text.length);
  });

  it("tells the owners a refund is theirs to send by hand, with the gateway's ids to find the payment", () => {
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = ownerRefundByHandEmail({
        booking: { ...booking, locale: "en" },
        siteUrl,
        locale,
        refundPaise: 219_900,
        gateway: "PhonePe",
        orderId: "vl_order_1",
        paymentId: "OM123",
        reason: "declined",
        said: "Refunds aren't enabled for this merchant",
      });
      expect(email.html).toContain(`lang="${locale}"`);
      expect(email.text).toContain("2,199");
      expect(email.text).toContain("vl_order_1");
      expect(email.text).toContain("OM123");
      expect(email.text).toContain("Refunds aren't enabled for this merchant");
      expect(email.text).toContain(BOOKING_COPY[locale].byHand.reasons.declined);
      expect(email.html).toContain(`${siteUrl}/dashboard/booking/?id=${booking.id}`);
      expect(`${email.subject} ${email.text}`).not.toMatch(/\{\w+\}/);
    }
    expect(ownerRefundByHandEmail({ booking: { ...booking, locale: "en" }, siteUrl, locale: "en", refundPaise: 219_900, gateway: "PhonePe", orderId: "o", paymentId: null, reason: "other", said: null }).subject).toBe(
      "To refund by hand: Asha <Patil>, ₹2,199",
    );
  });

  it("asks for a review with the review page already holding their name, consultation and reference", () => {
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = reviewRequestEmail({ booking: { ...booking, locale }, siteUrl });
      expect(email.html).toContain(`${siteUrl}/${locale}/review/?name=Asha&amp;for=match-making&amp;ref=VL-7K3Q9M`);
      expect(email.subject).toContain("Asha");
      expect(email.text).not.toMatch(/\{\w+\}/);
    }
  });

  it("names every consultation in every language", () => {
    for (const locale of ["en", "hi", "mr"] as const) {
      for (const slug of ["career-consultation", "match-making", "vastu-shastra-consultation"]) {
        expect(serviceName(slug, locale)).not.toBe(slug);
      }
    }
  });
});

describe("a client added by hand", () => {
  it("welcomes them in their language with a Sign in button, and the email to sign in with", () => {
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = clientAddedEmail({ name: "Meera Joshi", email: "meera@example.com", locale }, "https://vidhilikhit.example");
      expect(email.subject).toBe(BOOKING_COPY[locale].clientAdded.subject);
      expect(email.html).toContain(`https://vidhilikhit.example/${locale}/account/`);
      expect(email.html).toContain(BOOKING_COPY[locale].clientAdded.button);
      expect(email.html).toContain("meera@example.com");
      expect(email.text).toContain("Meera");
    }
  });

  it("escapes the name the team typed", () => {
    const email = clientAddedEmail({ name: "<b>Meera</b>", email: "meera@example.com", locale: "en" }, "https://vidhilikhit.example");
    expect(email.html).not.toContain("<b>Meera</b>");
    expect(email.html).toContain(escapeHtml("<b>Meera</b>"));
  });
});

describe("credits given without a plan", () => {
  const pack = {
    contact_name: "Meera Joshi",
    email: "meera@example.com",
    plan: "Session credits",
    lines: [{ credits: 2, services: ["Career"] }],
    starts_at: "2026-11-01T18:30:00.000Z",
    ends_at: "2027-01-31T18:30:00.000Z",
    source: "assigned" as const,
    paid_by: "free" as const,
    amount_paise: 0,
    created_at: "2026-11-01T05:00:00.000Z",
  };

  it("are emailed in each language with what they cover and until when, and no renewing", () => {
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = creditsEmail({ ...pack, locale }, "https://vidhilikhit.example");
      expect(email.subject).toBe(BOOKING_COPY[locale].credits.subject);
      expect(email.html).toContain("2 × Career");
      expect(email.text).toContain(`https://vidhilikhit.example/${locale}/account/?utm_source=email&utm_medium=email&utm_campaign=credits-given#plans`);
      expect(email.html).not.toContain(BOOKING_COPY[locale].subscription.renew);
    }
  });

  it("keep the payment and Siddhesh's name for them in the facts card, not the opening lines", () => {
    const plain = creditsEmail({ ...pack, locale: "en" }, "https://vidhilikhit.example");
    expect(plain.text).toContain("Siddhesh has added these sessions for you, to use from 2 November 2026 to 31 January 2027.");
    expect(plain.text).toContain("Payment: A gift from Siddhesh");
    expect(plain.text).not.toContain("Name:");
    expect(plain.text).toContain("If he can't, or the session is cancelled, it comes back to you.");

    const named = creditsEmail({ ...pack, locale: "en", plan: "Diwali gift", paid_by: "outside", amount_paise: 499_900 }, "https://vidhilikhit.example");
    expect(named.text).toContain("Name: Diwali gift");
    expect(named.text).toContain("Payment: ₹4,999, paid");
    expect(named.text).not.toContain("(Diwali gift)");
    expect(named.text).not.toMatch(/^Paid:/m);
    // Hindi's default name is a default too.
    expect(creditsEmail({ ...pack, locale: "hi", plan: BOOKING_COPY.hi.credits.defaultName }, "https://x.example").text).not.toContain(`${BOOKING_COPY.hi.credits.factName}:`);
  });

  it("a plan's email shows its payment in the facts too", () => {
    const plan = subscriptionEmail({ ...pack, locale: "en", plan: "Gold plan", source: "purchased", paid_by: "online", amount_paise: 1_000_000 }, "https://x.example");
    expect(plan.text).toContain("Payment: ₹10,000, paid");
    expect(plan.text).not.toMatch(/^Paid:/m);
  });

  it("their expiry emails speak of credits; a plan's keep the plan's words", () => {
    const notice = { contact_name: "Meera", locale: "en", plan: "Session credits", ends_at: "2027-01-31T18:30:00.000Z", credits_left: 1 };
    expect(subscriptionNoticeEmail({ ...notice, notice: "ended", kind: "credits" }, "https://x.example").subject).toBe("Your credits have ended");
    expect(subscriptionNoticeEmail({ ...notice, notice: "nudge", kind: "credits" }, "https://x.example").subject).toBe("You still have sessions to book");
    expect(subscriptionNoticeEmail({ ...notice, plan: "Gold plan", notice: "ended" }, "https://x.example").subject).toBe("Your Gold plan has ended");
  });
});

describe("parseSender", () => {
  it("reads the sender's name and address for Brevo", () => {
    expect(parseSender("Vidhilikhit <no-reply@vidhilikhit.in>")).toEqual({ name: "Vidhilikhit", email: "no-reply@vidhilikhit.in" });
    expect(parseSender("no-reply@vidhilikhit.in")).toEqual({ email: "no-reply@vidhilikhit.in" });
    expect(parseSender("<no-reply@vidhilikhit.in>")).toEqual({ email: "no-reply@vidhilikhit.in" });
  });
});

describe("links in emails say which email they came from", () => {
  const siteUrl = "https://vidhilikhit.example";
  const booking = {
    id: "00000000-0000-4000-8000-000000000002",
    reference: "VL-7K3Q9M",
    service_slug: "career",
    starts_at: "2026-11-03T04:30:00.000Z",
    amount_paise: 219_900,
    contact_name: "Asha Patil",
    contact_email: "asha@example.com",
    contact_phone: "+919876543210",
    locale: "en",
    details: {},
    confirm_by: "2026-11-02T20:00:00.000Z",
    meet_url: "https://meet.google.com/abc-defg-hij",
  };
  /** Every link in an email's HTML, as a browser reads it. */
  const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]!.replaceAll("&amp;", "&"));
  const ours = (html: string) => hrefs(html).filter((href) => href.startsWith(siteUrl));

  it("tags every link to the website in an email to a client, and only those", () => {
    const email = bookingConfirmedEmail({ booking, siteUrl });
    const status = `${siteUrl}/en/book/status/?id=${booking.id}&utm_source=email&utm_medium=email&utm_campaign=booking-confirmed`;
    expect(ours(email.html)).toEqual([status]);
    expect(email.text).toContain(status);
    // Google Meet's link is left exactly as it was.
    expect(hrefs(email.html)).toContain(booking.meet_url);
    // In the HTML, the link's & are written as &amp;.
    expect(email.html).toContain("?id=00000000-0000-4000-8000-000000000002&amp;utm_source=email");
  });

  it("names each email: the reminder, the review request (its own details kept), the payment trouble email, plans and credits", () => {
    const reminder = sessionReminderEmail({ booking, siteUrl, whatsapp: "919422000000" });
    expect(hrefs(reminder.html).filter((href) => href.startsWith("https://wa.me/")).every((href) => !href.includes("utm_"))).toBe(true);
    expect(ours(reminder.html).every((href) => href.includes("utm_campaign=session-reminder"))).toBe(true);

    const review = reviewRequestEmail({ booking, siteUrl });
    const [reviewLink] = ours(review.html);
    const url = new URL(reviewLink!);
    expect(url.pathname).toBe("/en/review/");
    expect(url.searchParams.get("utm_campaign")).toBe("review-request");
    expect([...url.searchParams.keys()].filter((key) => !key.startsWith("utm_")).length).toBeGreaterThan(0);

    const notice: EmailPlanNotice = { contact_name: "Asha Patil", locale: "en", plan: "Gold", ends_at: "2027-01-31T18:30:00.000Z", credits_left: 2, notice: "ending" };
    const named = (email: { html: string }) => [...new Set(ours(email.html).map((href) => new URL(href).searchParams.get("utm_campaign")))];
    expect(named(subscriptionNoticeEmail(notice, siteUrl))).toEqual(["plan-ending"]);
    expect(named(subscriptionNoticeEmail({ ...notice, notice: "nudge" }, siteUrl))).toEqual(["plan-unused"]);
    expect(named(subscriptionNoticeEmail({ ...notice, notice: "ended" }, siteUrl))).toEqual(["plan-ended"]);
    expect(named(subscriptionNoticeEmail({ ...notice, kind: "credits" }, siteUrl))).toEqual(["credits-ending"]);
    expect(named(subscriptionNoticeEmail({ ...notice, kind: "credits", notice: "nudge" }, siteUrl))).toEqual(["credits-unused"]);
    expect(named(subscriptionNoticeEmail({ ...notice, kind: "credits", notice: "ended" }, siteUrl))).toEqual(["credits-ended"]);
    expect(named(clientAddedEmail({ name: "Asha Patil", email: "asha@example.com", locale: "en" }, siteUrl))).toEqual(["client-added"]);
    expect(named(paymentLinkEmail({ booking, siteUrl }))).toEqual(["payment-link"]);
  });

  it("leaves the team's emails untagged: their links go to the dashboard", () => {
    for (const email of [ownerNewBookingEmail({ booking, siteUrl, locale: "en" }), ownerPaidEmail({ booking, siteUrl, locale: "en" })]) {
      expect(ours(email.html).length).toBeGreaterThan(0);
      expect(`${email.html} ${email.text}`).not.toContain("utm_");
    }
  });

  it("tags the welcome email's pages, not its WhatsApp link, in every language", () => {
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = welcomeEmail({ firstName: "Asha", email: "asha@example.com", locale, siteUrl });
      const links = ours(email.html);
      expect(links.length).toBeGreaterThan(3);
      for (const href of links) {
        const url = new URL(href);
        expect(url.pathname.startsWith(`/${locale}/`)).toBe(true);
        expect([url.searchParams.get("utm_source"), url.searchParams.get("utm_medium"), url.searchParams.get("utm_campaign")]).toEqual(["email", "email", "welcome"]);
      }
      expect(email.text).toContain(`${siteUrl}/${locale}/account/?utm_source=email&utm_medium=email&utm_campaign=welcome`);
      expect(hrefs(email.html).find((href) => href.startsWith("https://wa.me/"))).not.toContain("utm_");
    }
  });

  it("tags nothing without a site address", () => {
    const email = bookingReceivedEmail({ booking, siteUrl: "" });
    expect(`${email.html} ${email.text}`).not.toContain("utm_");
  });
});
