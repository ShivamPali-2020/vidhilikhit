import { describe, expect, it } from "vitest";
import { paymentCategory } from "./payment-problems";
import { arrival, cleanedAddress, cleanSource, cleanWord, deviceOf, isBot, trafficSource, visitLang, visitPath } from "./visits";

describe("paymentCategory", () => {
  it("names what each gateway says in plain words", () => {
    expect(paymentCategory({ kind: "error", code: "incorrect_pin", reason: "Payment failed because of incorrect PIN" })).toBe("wrong_pin");
    expect(paymentCategory({ kind: "error", code: "INSUFFICIENT_FUNDS", reason: null })).toBe("balance");
    expect(paymentCategory({ kind: "error", code: "payment_cancelled", reason: "Payment was cancelled by the user" })).toBe("cancelled");
    expect(paymentCategory({ kind: "error", code: "USER_DROPPED", reason: null })).toBe("cancelled");
    expect(paymentCategory({ kind: "error", code: "payment_timed_out", reason: null })).toBe("timed_out");
    expect(paymentCategory({ kind: "error", code: "transaction_limit_exceeded", reason: null })).toBe("limit");
    expect(paymentCategory({ kind: "error", code: "BAD_REQUEST_ERROR", reason: "Your payment was declined by the bank" })).toBe("declined");
    expect(paymentCategory({ kind: "error", code: "server_error", reason: null })).toBe("gateway");
    expect(paymentCategory({ kind: "error", code: "PAYMENT_ERROR", reason: "Something odd", source: "gateway" })).toBe("gateway");
    expect(paymentCategory({ kind: "error", code: null, reason: null })).toBe("other");
  });

  it("gives a closed window and one that never opened their own", () => {
    expect(paymentCategory({ kind: "dropped" })).toBe("closed");
    expect(paymentCategory({ kind: "not_opened", reason: "Gateway down" })).toBe("not_opened");
  });
});

describe("the visitor counter's rules", () => {
  it("counts our own pages only, without queries", () => {
    expect(visitPath("/en/services/career?x=1#y")).toBe("/en/services/career/");
    expect(visitPath("/hi/")).toBe("/hi/");
    expect(visitPath("/dashboard/")).toBeNull();
    expect(visitPath("/en/<script>/")).toBeNull();
    expect(visitPath(`/en/${"a".repeat(120)}/`)).toBeNull();
    expect(visitLang("/mr/kundli/")).toBe("mr");
  });

  it("works out where a visitor came from", () => {
    expect(trafficSource("?utm_source=Insta Story", "https://www.google.com/", "vidhilikhit.in")).toBe("insta-story");
    expect(trafficSource("", "https://www.google.co.in/", "vidhilikhit.in")).toBe("google");
    expect(trafficSource("", "https://l.instagram.com/?u=x", "vidhilikhit.in")).toBe("instagram");
    expect(trafficSource("", "https://m.facebook.com/", "vidhilikhit.in")).toBe("facebook");
    expect(trafficSource("", "https://chatgpt.com/", "vidhilikhit.in")).toBe("ai");
    expect(trafficSource("", "https://astro-blog.example.com/post", "vidhilikhit.in")).toBe("astro-blog.example");
    expect(trafficSource("", "https://vidhilikhit.in/en/", "vidhilikhit.in")).toBeNull();
    expect(trafficSource("", "", "vidhilikhit.in")).toBe("direct");
    expect(cleanSource("  !!  ")).toBeNull();
  });

  it("tells phones, tablets and computers apart, and leaves robots out", () => {
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148")).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 Safari/537.36")).toBe("tablet");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36")).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Safari/605.1.15")).toBe("desktop");
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBot("Mozilla/5.0 HeadlessChrome/120")).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe(false);
  });
});

describe("where a visit came from: the link's tags", () => {
  const HOST = "vidhilikhit.in";

  it("reads the source, medium, campaign, content and saved link, cleaned; utm_term is skipped", () => {
    expect(arrival("?utm_source=Insta&utm_medium=Social&utm_campaign=Diwali 2026&utm_content=Bio&utm_id=K7M2QD&utm_term=astrologer", "", HOST)).toEqual({
      source: "instagram",
      medium: "social",
      campaign: "diwali-2026",
      content: "bio",
      link: "k7m2qd",
      tagged: true,
    });
    expect(cleanWord(`${"a".repeat(70)}`)).toHaveLength(60);
    expect(cleanWord("x".repeat(50), 40)).toHaveLength(40);
    expect(cleanWord("  --  ")).toBeNull();
  });

  it("merges common short names, only when they're the whole word", () => {
    expect(["ig", "insta", "IG", "fb", "yt", "wa", "gmb", "gbp", "mail", "newsletter"].map(cleanSource)).toEqual([
      "instagram",
      "instagram",
      "instagram",
      "facebook",
      "youtube",
      "whatsapp",
      "google-business",
      "google-business",
      "email",
      "email",
    ]);
    expect(cleanSource("insta-story")).toBe("insta-story");
    expect(cleanSource("igloo")).toBe("igloo");
    expect(cleanSource("constructor")).toBe("constructor");
  });

  it("works out the medium when the link doesn't say", () => {
    const medium = (search: string, referrer = "") => arrival(search, referrer, HOST)?.medium;
    expect(medium("?utm_source=instagram")).toBe("social");
    expect(medium("?utm_source=gmb")).toBe("listing");
    expect(medium("?utm_source=qr")).toBe("print");
    expect(medium("?utm_source=newsletter")).toBe("email");
    expect(medium("?utm_source=poster-at-temple")).toBeNull();
    expect(medium("", "https://www.google.co.in/")).toBe("search");
    expect(medium("", "https://www.bing.com/")).toBe("search");
    expect(medium("", "https://chatgpt.com/")).toBe("ai");
    expect(medium("", "https://astro-blog.example.com/post")).toBe("referral");
    expect(medium("")).toBeNull();
  });

  it("uses ad click IDs: Google's are a paid click, Meta's a social one", () => {
    expect(arrival("?gclid=abc", "", HOST)).toMatchObject({ source: "google", medium: "paid", tagged: true });
    expect(arrival("?wbraid=abc", "", HOST)).toMatchObject({ source: "google", medium: "paid" });
    expect(arrival("?fbclid=abc", "", HOST)).toMatchObject({ source: "meta", medium: "social" });
    // The site that sent them names the source; Google's click ID still says it was paid.
    expect(arrival("?gclid=abc", "https://www.google.com/", HOST)).toMatchObject({ source: "google", medium: "paid" });
    expect(arrival("?gclid=abc", "https://www.youtube.com/", HOST)).toMatchObject({ source: "youtube", medium: "paid" });
    expect(arrival("?fbclid=abc", "https://l.instagram.com/", HOST)).toMatchObject({ source: "instagram", medium: "social" });
    // Tags beat both.
    expect(arrival("?utm_source=whatsapp&utm_medium=status&fbclid=abc", "https://l.facebook.com/", HOST)).toMatchObject({ source: "whatsapp", medium: "status" });
  });

  it("is no new arrival when our own site sent them with nothing in the link", () => {
    expect(arrival("", "https://vidhilikhit.in/en/", HOST)).toBeNull();
    expect(arrival("?code=DIWALI", "https://vidhilikhit.in/en/", HOST)).toBeNull();
    expect(arrival("", "http://localhost:3000/en/", "localhost:3000")).toBeNull();
    expect(arrival("?utm_source=qr", "https://vidhilikhit.in/", HOST)).toMatchObject({ source: "qr", tagged: true });
    expect(arrival("", "https://www.google.com/", HOST)).toMatchObject({ source: "google", tagged: false });
    expect(arrival("", "not a url", HOST)).toMatchObject({ source: "direct", medium: null, tagged: false });
  });

  it("takes the tags and click IDs out of the address, keeping an offer code and the hash", () => {
    expect(cleanedAddress("/en/", "?utm_source=ig&utm_medium=social&code=DIWALI&fbclid=x", "#journey")).toBe("/en/?code=DIWALI#journey");
    expect(cleanedAddress("/en/services/", "?gclid=1&utm_id=k7m2qd", "")).toBe("/en/services/");
    expect(cleanedAddress("/en/", "?code=DIWALI", "")).toBeNull();
    expect(cleanedAddress("/en/", "", "")).toBeNull();
  });
});
