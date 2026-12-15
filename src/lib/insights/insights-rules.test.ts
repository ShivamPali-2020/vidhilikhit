import { describe, expect, it } from "vitest";
import { paymentCategory } from "./payment-problems";
import { cleanSource, deviceOf, isBot, pageSteps, STEP, trafficSource, visitLang, visitPath } from "./visits";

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

  it("knows which pages are funnel steps", () => {
    expect(pageSteps("/en/services/")).toBe(STEP.consult);
    expect(pageSteps("/en/book/career-consultation/")).toBe(STEP.consult | STEP.form);
    expect(pageSteps("/en/book/status/")).toBe(0);
    expect(pageSteps("/hi/kundli/")).toBe(STEP.tool);
    expect(pageSteps("/en/about/")).toBe(0);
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
