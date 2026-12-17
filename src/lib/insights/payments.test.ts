import { describe, expect, it } from "vitest";
import type { PaymentProblemRow, PaymentsInsights } from "@/types";
import { chartTheme } from "./chart-theme";
import { comebackOrigin, failureRate, gatewayRows, methodRows, pagesUntil, paidForIn, paymentsTakeaway, problemId, problemsOption } from "./payments";

const names = { gateway: (key: string) => key.toUpperCase(), category: (key: string) => `“${key}”` };

const insights = (over: Partial<PaymentsInsights> = {}): PaymentsInsights => ({
  now: { errors: 0, dropped: 0, notOpened: 0, paid: 0 },
  before: { errors: 0, dropped: 0, notOpened: 0, paid: 0 },
  series: [],
  seriesBefore: [],
  categories: [],
  gateways: [],
  methods: [],
  outcomes: { recovered: 0, other: 0, open: 0, lost: 0 },
  cameBack: { recovered: 0, other: 0, open: 0, lost: 0 },
  tries: { one: 0, two: 0, more: 0 },
  older: 0,
  ...over,
});

describe("failure rates", () => {
  it("is failed tries out of every try that ended, with one decimal", () => {
    expect(failureRate(1, 23)).toBe(4.2);
    expect(failureRate(3, 0)).toBe(100);
    expect(failureRate(0, 10)).toBe(0);
    expect(failureRate(0, 0)).toBeNull();
  });

  it("gives each gateway and method its own rate", () => {
    expect(gatewayRows([{ key: "phonepe", errors: 2, dropped: 1, notOpened: 0, paid: 8 }])).toEqual([{ key: "phonepe", failed: 2, paid: 8, rate: 20, dropped: 1, notOpened: 0 }]);
    expect(methodRows([{ key: "card", count: 0, paid: 3 }])).toEqual([{ key: "card", failed: 0, paid: 3, rate: 0, dropped: 0, notOpened: 0 }]);
  });
});

describe("the takeaway", () => {
  it("names a gateway that fails twice as often as all of them, and 10 points more", () => {
    const data = insights({
      now: { errors: 6, dropped: 0, notOpened: 0, paid: 54 },
      gateways: [
        { key: "phonepe", errors: 5, dropped: 0, notOpened: 0, paid: 10 },
        { key: "cashfree", errors: 1, dropped: 0, notOpened: 0, paid: 44 },
      ],
    });
    expect(paymentsTakeaway(data, names)).toEqual({ key: "worst", values: { name: "PHONEPE", rate: 33.3, overall: 10 } });
  });

  it("leaves out a gateway with too few tries, then names a reason that's half of all problems", () => {
    const data = insights({
      now: { errors: 3, dropped: 2, notOpened: 0, paid: 30 },
      gateways: [{ key: "phonepe", errors: 3, dropped: 0, notOpened: 0, paid: 1 }],
      categories: [
        { key: "balance", count: 3 },
        { key: "closed", count: 2 },
      ],
    });
    expect(paymentsTakeaway(data, names)).toEqual({ key: "reason", values: { reason: "“balance”", count: 3, total: 5 } });
  });

  it("falls back to how many paid in the end, and says nothing with too little", () => {
    const spread = insights({
      categories: [
        { key: "balance", count: 2 },
        { key: "closed", count: 2 },
        { key: "declined", count: 1 },
      ],
      outcomes: { recovered: 2, other: 1, open: 0, lost: 2 },
    });
    expect(paymentsTakeaway(spread, names)).toEqual({ key: "recovered", values: { count: 2, total: 5 } });
    expect(paymentsTakeaway(insights({ outcomes: { recovered: 1, other: 0, open: 0, lost: 1 } }), names)).toBeNull();
  });
});

describe("problems over time", () => {
  it("stacks the kinds in their fixed colours and adds the ghost of the period before", () => {
    const theme = chartTheme("light");
    const option = problemsOption(theme, ["1 Dec", "2 Dec"], [{ errors: 1, dropped: 0, notOpened: 2 }, { errors: 0, dropped: 1, notOpened: 0 }], [2, null], {
      errors: "Failed",
      dropped: "Closed",
      notOpened: "Didn't open",
      before: "Before",
      format: String,
    });
    const series = option.series as { name: string; stack?: string; data: (number | null)[]; type: string }[];
    expect(series.map((item) => item.name)).toEqual(["Failed", "Closed", "Didn't open", "Before"]);
    expect(series.slice(0, 3).every((item) => item.stack === "problems")).toBe(true);
    expect(series[0]!.data).toEqual([1, 0]);
    expect(series[3]!.type).toBe("line");
    expect(series[3]!.data).toEqual([2, null]);
  });
});

describe("finding a pay alert's problem", () => {
  const row = (id: string) => ({ bookingId: id, orderId: null }) as unknown as PaymentProblemRow;
  const list = Array.from({ length: 45 }, (_, at) => row(`b${at}`));
  const loader = () => {
    const offsets: number[] = [];
    return { offsets, load: async (offset: number) => (offsets.push(offset), { total: list.length, rows: list.slice(offset, offset + 20) }) };
  };

  it("names a problem by its booking, else its plan order", () => {
    expect(problemId({ bookingId: "b", orderId: "o" })).toBe("b");
    expect(problemId({ bookingId: null, orderId: "o" })).toBe("o");
  });

  it("reads on until the problem is in the list", async () => {
    const { offsets, load } = loader();
    const page = await pagesUntil(load, "b30");
    expect(offsets).toEqual([0, 20]);
    expect(page.rows).toHaveLength(40);
    expect(page.total).toBe(45);
  });

  it("reads one page with nothing to find, and stops at the end or the limit", async () => {
    const first = loader();
    expect((await pagesUntil(first.load, null)).rows).toHaveLength(20);
    expect(first.offsets).toEqual([0]);
    const missing = loader();
    expect((await pagesUntil(missing.load, "gone")).rows).toHaveLength(45);
    expect(missing.offsets).toEqual([0, 20, 40]);
    const capped = loader();
    await pagesUntil(capped.load, "gone", 2);
    expect(capped.offsets).toEqual([0, 20]);
  });
});

describe("coming back after a failed payment", () => {
  const words = { reminder: "the reminder email", direct: "Direct", other: "Other", unknown: "Not known" };

  it("names the reminder email, a saved link, or the source; nothing when they came straight back", () => {
    expect(comebackOrigin({ source: "email", campaign: "payment-trouble", linkName: null }, words)).toBe("the reminder email");
    expect(comebackOrigin({ source: "instagram", campaign: "bio", linkName: "Instagram bio" }, words)).toBe("Instagram bio");
    expect(comebackOrigin({ source: "google", campaign: null, linkName: null }, words)).toBe("Google");
    expect(comebackOrigin({ source: "email", campaign: "session-reminder", linkName: null }, words)).toBe("Email");
    expect(comebackOrigin({ source: "direct", campaign: null, linkName: null }, words)).toBeNull();
  });
});

describe("the WhatsApp message in the client's language", () => {
  const names = { en: { "birth-chart": "Basic Birth Chart Reading" }, mr: { "birth-chart": "मूलभूत जन्मकुंडली वाचन" } };
  const fallback = { booking: "Booking", plan: "Plan", credits: "Credits" };
  const row = { what: "booking" as const, service: "birth-chart", plan: null, planWords: null };

  it("names the consultation in that language, else in English, else by its slug", () => {
    expect(paidForIn(row, "mr", names, fallback)).toBe("मूलभूत जन्मकुंडली वाचन");
    expect(paidForIn(row, "hi", names, fallback)).toBe("Basic Birth Chart Reading");
    expect(paidForIn({ ...row, service: "gone" }, "en", names, fallback)).toBe("gone");
    expect(paidForIn({ ...row, service: null }, "en", names, fallback)).toBe("Booking");
  });

  it("names a plan in that language when it has words in it, else in English", () => {
    const plan = { what: "plan" as const, service: null, plan: "Yearly guidance", planWords: { en: "Yearly guidance", hi: "वार्षिक मार्गदर्शन" } };
    expect(paidForIn(plan, "hi", names, fallback)).toBe("वार्षिक मार्गदर्शन");
    expect(paidForIn(plan, "mr", names, fallback)).toBe("Yearly guidance");
    expect(paidForIn({ ...plan, plan: null, planWords: null, what: "credits" }, "mr", names, fallback)).toBe("Credits");
  });
});
