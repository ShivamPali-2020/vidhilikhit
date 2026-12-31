"use client";

import { Check, CircleAlert, Clock, Crown, Loader2, Lock, MessageCircle, RotateCw, Send, ShieldCheck, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from "react";
import { BirthFields, completeBirth, emptyBirth, type BirthDraft } from "@/components/common/astro/BirthFields";
import { loadDrafts } from "@/components/common/astro/saved-birth";
import { SAVED_KEYS, SELF } from "@/components/common/astro/use-saved-drafts";
import { Button } from "@/components/common/Button";
import { answersFrom, ComboFields, type ComboDraft } from "@/components/common/combo/ComboFields";
import { PhoneField } from "@/components/common/form/PhoneField";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { GatewayMark } from "@/components/common/payments/GatewayMark";
import { useSession } from "@/hooks/use-session";
import { loadProfile } from "@/lib/account/account-data";
import { meSnapshot, parseMe } from "@/lib/account/me";
import { ApiError, api } from "@/lib/api/client";
import { answerRows, checkAnswers } from "@/lib/combos/combo";
import { fillTemplate, formatFullDateTime, formatLongDate, formatPaise } from "@/lib/format";
import { localizedHref } from "@/lib/i18n/paths";
import { savedCode, saveCode } from "@/lib/offers/link-code";
import { normalizeCode } from "@/lib/offers/pricing";
import { BOOKING_CHAT } from "@/lib/insights/journey";
import { journeyFields, track } from "@/lib/insights/tracker";
import { openCheckout } from "@/lib/payments/checkout";
import { gatewayName, PUBLISHED_GATEWAY, trustGateway } from "@/lib/payments/names";
import { completePhone, emptyPhone, phoneDraft } from "@/lib/phone/phone";
import { siteConfig } from "@/config/site.config";
import { cn } from "@/lib/utils/cn";
import type { AvailabilityDay, BookingDetailsInput, ComboFormItem, CreateOrderResponse, Locale, OfferLabels, PhoneDraft, QuoteResponse, Service, UiDictionary } from "@/types";
import type { BookingContent } from "./booking.schema";
import { BookingSummary } from "./BookingSummary";
import { PaymentCheck } from "./PaymentCheck";
import { PayOffer } from "./PayOffer";
import { TimePicker } from "./TimePicker";

type BookingFlowProps = {
  service: Pick<Service, "slug" | "name" | "durationMinutes" | "priceInr" | "asks" | "combo" | "questions">;
  content: BookingContent;
  formLabels: UiDictionary["tools"]["form"];
  phoneLabels: UiDictionary["phone"];
  /** "25 min" in the page language. */
  durationLabel: string;
  /** WhatsApp chat with Siddhesh, message pre-filled, for when no time suits. */
  helpHref: string;
  /** Words around offers ("until 9 November"). */
  offerLabels: OfferLabels;
  locale: Locale;
};

type Openings = { status: "loading" } | { status: "error" } | { status: "off" } | { status: "ready"; days: AvailabilityDay[] };

type Payment =
  | { status: "idle" }
  | { status: "preparing" }
  | { status: "paying"; order: CreateOrderResponse }
  | { status: "held"; order: CreateOrderResponse; message?: string }
  | { status: "verifying"; order: CreateOrderResponse }
  /** Razorpay's window closed after paying or a failed attempt: asking how it ended (up to 3 minutes). */
  | { status: "checking"; order: CreateOrderResponse }
  /** An offer made it free: the request went to Siddhesh without paying; the status page opens. */
  | { status: "sent" }
  | { status: "error"; message: string };

const IST = "Asia/Kolkata";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** A guest's contact details, kept on their device for their next booking. */
const CONTACT_KEY = "vl-booking-contact";
const errorClass = "mt-1.5 text-xs text-red-700 dark:text-red-300";
const textareaClass = cn(fieldClass, "min-h-28 resize-y leading-relaxed");

const readSavedContact = (): { name: string; email: string; phone: string } | null => {
  try {
    const value = JSON.parse(window.localStorage.getItem(CONTACT_KEY) ?? "null") as unknown;
    if (value && typeof value === "object") {
      const { name, email, phone } = value as Record<string, unknown>;
      if (typeof name === "string" && typeof email === "string" && typeof phone === "string") return { name, email, phone };
    }
  } catch {
    // Storage blocked: start empty.
  }
  return null;
};

const saveContact = (contact: { name: string; email: string; phone: string }) => {
  try {
    window.localStorage.setItem(CONTACT_KEY, JSON.stringify(contact));
  } catch {
    // Storage blocked: nothing to remember.
  }
};

const birthJson = (draft: BirthDraft, fallbackName: string) => {
  const birth = completeBirth(draft);
  return birth ? { ...birth, name: birth.name.trim() || fallbackName } : undefined;
};

/** Seconds from now until an instant. */
const secondsUntil = (iso: string) => (Date.parse(iso) - Date.now()) / 1000;

/** "08:42" left on the hold. */
const clock = (milliseconds: number) => {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * Booking in four steps - time, details, contact, pay - one open at a time,
 * finished steps folded into a line with "Change". Saved birth details,
 * the account's profile (or a guest's last contact details) fill the form.
 * Paying holds the time for 10 minutes and opens Razorpay; the money is only
 * held until Siddhesh confirms. When the window closes, "Checking your
 * payment" says how it ended (paid, failed with Razorpay's reason, or not
 * heard back yet); once paid, the status page takes over.
 */
export function BookingFlow({ service, content, formLabels, phoneLabels, durationLabel, helpHref, offerLabels, locale }: BookingFlowProps) {
  const c = content;
  const router = useRouter();
  const session = useSession();
  const ids = { address: useId(), question: useId(), name: useId(), email: useId(), phone: useId(), note: useId() };
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const moved = useRef(false);

  const [step, setStep] = useState(0);
  const [openings, setOpenings] = useState<Openings>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [visitorZone, setVisitorZone] = useState<string | null>(null);
  const [birth, setBirth] = useState<BirthDraft>(emptyBirth);
  const [partner, setPartner] = useState<BirthDraft>(emptyBirth);
  const [address, setAddress] = useState("");
  const [question, setQuestion] = useState("");
  // A combo's own form: as built, then as published now (from the open times' answer).
  const [answers, setAnswers] = useState<ComboDraft>({});
  const [liveForm, setLiveForm] = useState<ComboFormItem[] | null>(null);
  const [fromSaved, setFromSaved] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState<PhoneDraft>(emptyPhone);
  const [marketing, setMarketing] = useState(false);
  const [errorsFor, setErrorsFor] = useState<number | null>(null);
  const [payment, setPayment] = useState<Payment>({ status: "idle" });
  const [now, setNow] = useState(0);
  // The price: the backend's quote for this client (with their email, so their own offers apply) and their code.
  const [code, setCode] = useState("");
  const [codeFromLink, setCodeFromLink] = useState(false);
  const [quote, setQuote] = useState<{ key: string; data: QuoteResponse | null } | null>(null);
  const [quoteRound, setQuoteRound] = useState(0);

  const signedIn = session.status === "signed-in" ? session.session : null;

  // Open times (again after "Try again", or when a hold ran out).
  useEffect(() => {
    let active = true;
    api.availability(service.slug).then(
      ({ days, form }) => {
        if (!active) return;
        setOpenings({ status: "ready", days });
        if (form) setLiveForm(form);
        setDate((current) =>
          current && days.some((day) => day.date === current && day.slots.length > 0)
            ? current
            : (days.find((day) => day.slots.length > 0)?.date ?? null),
        );
      },
      (error: unknown) => active && setOpenings({ status: error instanceof ApiError && error.code === "not_configured" ? "off" : "error" }),
    );
    return () => {
      active = false;
    };
  }, [service.slug, attempt]);

  // Saved details from this device fill the form once it is on screen.
  const restore = useEffectEvent(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && zone !== IST && zone !== "Asia/Calcutta") setVisitorZone(zone);
    const own = loadDrafts(SAVED_KEYS.self, SELF)?.self;
    if (service.asks === "couple") {
      const milan = loadDrafts(SAVED_KEYS.milan, ["boy", "girl"] as const);
      if (milan) {
        setBirth(milan.boy);
        setPartner(milan.girl);
        setFromSaved(true);
      } else if (own) {
        if (parseMe(meSnapshot())?.gender === "female") setPartner(own);
        else setBirth(own);
        setFromSaved(true);
      }
    } else if (service.asks === "birth" && own) {
      setBirth(own);
      setFromSaved(true);
    }
    const linked = savedCode();
    if (linked) {
      setCode(linked);
      setCodeFromLink(true);
    }
    const contact = readSavedContact();
    if (contact) {
      setName(contact.name);
      setEmail(contact.email);
      setPhone(phoneDraft(contact.phone));
    }
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => restore());
    return () => cancelAnimationFrame(frame);
  }, []);

  // Signed in: the account's name, email and phone, where the form is still empty.
  const userId = signedIn?.user.id;
  const userEmail = signedIn?.user.email ?? "";
  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadProfile(userId).then(
      (profile) => {
        if (!active) return;
        setName((current) => current || profile.fullName);
        setEmail(() => userEmail || profile.email);
        if (profile.phone) setPhone((current) => (current.number ? current : phoneDraft(profile.phone)));
      },
      () => active && setEmail((current) => current || userEmail),
    );
    return () => {
      active = false;
    };
  }, [userId, userEmail]);

  // The hold's countdown while the payment window is open or was closed; when
  // it runs out (with the window closed), the time is gone: choose again.
  const holding = payment.status === "paying" || payment.status === "held" ? payment.order : null;
  const holdEnded = useEffectEvent(() => {
    if (payment.status !== "held") return;
    setPayment({ status: "error", message: c.pay.expired });
    setSlot(null);
    setStep(0);
    setAttempt((count) => count + 1);
  });
  useEffect(() => {
    if (!holding) return;
    const tick = () => {
      setNow(Date.now());
      if (secondsUntil(holding.holdExpiresAt) <= 0) holdEnded();
    };
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [holding]);
  const holdLeft = holding && now ? Date.parse(holding.holdExpiresAt) - now : null;

  // Bring the newly opened step into view (after a click, not on load).
  useEffect(() => {
    if (!moved.current) return;
    const element = stepRefs.current[step];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    element?.querySelector<HTMLElement>("[data-step-heading]")?.focus({ preventScroll: true });
  }, [step]);

  const goTo = (index: number) => {
    moved.current = true;
    setErrorsFor(null);
    setStep(index);
  };

  const comboForm = service.combo ? (liveForm ?? service.combo.form) : null;
  // A single consultation's extra questions after its own form (as published now when the backend says).
  const extraForm = service.combo ? [] : (liveForm ?? service.questions ?? []);
  const extraOk = extraForm.length === 0 || checkAnswers(extraForm, answersFrom(answers)).ok;

  // What each step needs before moving on.
  const detailsOk = (() => {
    if (comboForm) return checkAnswers(comboForm, answersFrom(answers)).ok;
    if (!extraOk) return false;
    switch (service.asks) {
      case "birth":
        return Boolean(completeBirth(birth));
      case "couple":
        return Boolean(completeBirth(birth) && completeBirth(partner));
      case "property":
        return address.trim().length > 0;
      case "question":
        return question.trim().length > 0;
    }
  })();
  const savedPhone = completePhone(phone);
  const contactOk = name.trim().length > 0 && EMAIL.test(email.trim()) && Boolean(savedPhone);
  const stepOk = [Boolean(slot), detailsOk, contactOk, true];

  // The quote, asked again when the pay step opens with a new email, code or time (or after the price changed).
  // The time is sent so a plan credit on this email is only applied when it falls inside the plan's window.
  const onPayStep = step === 3;
  const quoteEmail = contactOk ? email.trim().toLowerCase() : "";
  const quoteKey = `${quoteEmail}|${code}|${slot ?? ""}|${quoteRound}`;
  useEffect(() => {
    if (!onPayStep) return;
    let active = true;
    api.quote({ service: service.slug, ...(quoteEmail ? { email: quoteEmail } : {}), ...(code ? { code } : {}), ...(slot ? { startsAt: slot } : {}) }).then(
      (data) => {
        if (!active) return;
        setQuote({ key: quoteKey, data });
        // Insights: whether the code typed applied (and why not).
        if (data.code) track(data.code.status === "applied" ? "code_ok" : "code_bad", `${data.code.code}:${data.code.status}`);
      },
      // Not answered: the regular price shows, and the backend prices the order anyway.
      () => active && setQuote({ key: quoteKey, data: null }),
    );
    return () => {
      active = false;
    };
  }, [onPayStep, service.slug, quoteEmail, code, slot, quoteKey]);
  const quoted = quote?.data ?? null;
  // PhonePe, when the client will pay with it (the live answer, else the one this build saw): named with its mark.
  const payGateway = trustGateway(quoted?.gateway ?? PUBLISHED_GATEWAY);
  const checkingPrice = onPayStep && quote?.key !== quoteKey;
  const payPaise = quoted ? quoted.payPaise : service.priceInr * 100;
  const free = quoted?.payPaise === 0;
  // A plan credit on this email covers it: free, booked with the credit (not an offer).
  const planCredit = quoted?.credit ?? null;

  const applyCode = (typed: string) => {
    const next = normalizeCode(typed) ?? typed.toUpperCase().slice(0, 20);
    setCode(next);
    saveCode(next);
    track("code", next);
  };
  const removeCode = () => {
    setCode("");
    saveCode(null);
  };

  const next = () => {
    if (!stepOk[step]) {
      setErrorsFor(step);
      return;
    }
    // Insights: the details and contact steps done.
    if (step === 1) track("details", service.slug);
    if (step === 2) track("contact", service.slug);
    goTo(step + 1);
  };

  const details = (): BookingDetailsInput => {
    if (comboForm) return { answers: checkAnswers(comboForm, answersFrom(answers)).answers };
    const fallback = name.trim();
    const note = question.trim() || undefined;
    const extra = extraForm.length > 0 ? { answers: checkAnswers(extraForm, answersFrom(answers)).answers } : {};
    switch (service.asks) {
      case "birth":
        return { birth: birthJson(birth, fallback), question: note, ...extra };
      case "couple":
        return { birth: birthJson(birth, formLabels.boy), partner: birthJson(partner, formLabels.girl), question: note, ...extra };
      case "property":
        return { address: address.trim(), question: note, ...extra };
      case "question":
        return { question: question.trim(), ...extra };
    }
  };

  const errorMessage = (error: unknown) => {
    if (!(error instanceof ApiError)) return c.pay.errors.network;
    if (error.code === "slot_taken") return c.pay.errors.slotTaken;
    if (error.code === "not_configured") return c.pay.errors.notConfigured;
    if (error.code === "missing_details" || error.code === "bad_request") return c.pay.errors.missing;
    if (error.code === "price_changed") return c.pay.errors.priceChanged;
    if (error.code === "free_waiting") return c.pay.errors.freeWaiting;
    if (error.code === "too_many") return c.pay.errors.tooMany;
    return c.pay.errors.network;
  };

  const openWindow = async (order: CreateOrderResponse) => {
    setPayment({ status: "paying", order });
    track("pay", service.slug);
    let outcome;
    try {
      outcome = await openCheckout({
        session: order.checkout,
        amountPaise: order.amountPaise,
        name: siteConfig.name,
        description: fillTemplate(c.pay.checkoutDescription, {
          service: service.name,
          date: slot ? formatFullDateTime(slot, locale, IST) : "",
        }),
        prefill: { name: name.trim(), email: email.trim(), contact: savedPhone ?? "" },
        timeoutSeconds: secondsUntil(order.holdExpiresAt),
        report: { bookingId: order.bookingId },
      });
    } catch {
      // The window didn't load; the time stays held, so "Pay now" can try again.
      setPayment({ status: "held", order, message: c.pay.errors.checkout });
      return;
    }
    if (outcome.kind === "dismissed") {
      track("failed", outcome.failure !== null ? "error" : "closed");
      if (outcome.failure !== null) {
        setPayment({ status: "checking", order });
        return;
      }
      setPayment({ status: "held", order });
      // Closed without a failure: a UPI payment may still have gone through, so one quiet look.
      api.paymentCheck(order.bookingId).then(
        (result) => {
          if (result.state === "paid") setPayment({ status: "checking", order });
        },
        () => undefined,
      );
      return;
    }
    setPayment({ status: "verifying", order });
    // If this call fails, the check asks the gateway itself (and the webhook records it too).
    await api.verifyPayment({ bookingId: order.bookingId, result: outcome.result }).catch(() => undefined);
    setPayment({ status: "checking", order });
  };

  /**
   * The payment window again, for an order it was opened for before. A
   * PhonePe order that failed takes no more payments, so the backend says
   * what to open: the same page, or a new order's. A payment already on its
   * way (or gone through) is checked instead. The other gateways reopen
   * their order as it is.
   */
  const reopen = async (order: CreateOrderResponse) => {
    if (order.checkout.provider !== "phonepe") {
      await openWindow(order);
      return;
    }
    setPayment({ status: "paying", order });
    let fresh: CreateOrderResponse;
    try {
      const { checkout } = await api.bookingCheckout(order.bookingId, true);
      fresh = { ...order, checkout };
    } catch (error) {
      if (error instanceof ApiError && (error.code === "payment_in_progress" || error.code === "not_payable")) {
        setPayment({ status: "checking", order });
        return;
      }
      setPayment({ status: "held", order, message: errorMessage(error) });
      return;
    }
    await openWindow(fresh);
  };

  /** Paid (or sent free): a moment to see it went through, then the status page. */
  const paid = (bookingId: string) => {
    track("booked", service.slug);
    window.setTimeout(() => router.push(`${localizedHref(locale, "/book/status/")}?id=${bookingId}`), 1200);
  };

  /** Failed: the payment window again while the time is held, else choose a time again. */
  const retry = (order: CreateOrderResponse) => {
    if (secondsUntil(order.holdExpiresAt) > 5) {
      void reopen(order);
      return;
    }
    setPayment({ status: "error", message: c.pay.expired });
    setSlot(null);
    setAttempt((count) => count + 1);
    goTo(0);
  };

  const pay = async () => {
    if (!slot || !detailsOk || !contactOk || !savedPhone) {
      setPayment({ status: "error", message: c.pay.errors.missing });
      return;
    }
    if (payment.status === "held" && holdLeft !== null && holdLeft > 5000) {
      await reopen(payment.order);
      return;
    }
    setPayment({ status: "preparing" });
    try {
      const contact = { name: name.trim(), email: email.trim(), phone: savedPhone };
      const order = await api.createOrder(
        {
          service: service.slug,
          startsAt: slot,
          locale,
          contact,
          details: details(),
          ...(marketing ? { marketing: true } : {}),
          ...(code ? { code } : {}),
          // The total shown: the backend refuses if it changed meanwhile, so the client never pays a price they didn't see.
          ...(quoted ? { expectPaise: quoted.payPaise } : {}),
          // The website visit it's made in (where it came from), for Insights.
          ...journeyFields(),
        },
        signedIn?.access_token,
      );
      if (!signedIn) saveContact(contact);
      if ("free" in order) {
        saveCode(null);
        setPayment({ status: "sent" });
        paid(order.bookingId);
        return;
      }
      await openWindow(order);
    } catch (error) {
      setPayment({ status: "error", message: errorMessage(error) });
      // The price changed (an offer ended or ran out): the new quote shows before trying again.
      if (error instanceof ApiError && error.code === "price_changed") setQuoteRound((count) => count + 1);
      if (error instanceof ApiError && error.code === "slot_taken") {
        setSlot(null);
        setAttempt((count) => count + 1);
        goTo(0);
      }
    }
  };

  const hasTimes = openings.status === "ready" && openings.days.some((day) => day.slots.length > 0);
  const busy = payment.status === "preparing" || payment.status === "paying" || payment.status === "verifying" || payment.status === "sent";
  const total = free ? c.pay.lines.free : formatPaise(payPaise, locale);
  const when = slot ? formatFullDateTime(slot, locale, IST) : null;
  const titles = [c.steps.time, c.steps.details, c.steps.contact, c.steps.pay];
  const summaries = [
    when ?? "",
    comboForm
      ? answerRows(comboForm, answersFrom(answers), locale)
          .slice(0, 2)
          .map((row) => row.value)
          .join(" · ")
      : service.asks === "birth" || service.asks === "couple"
      ? [completeBirth(birth), service.asks === "couple" ? completeBirth(partner) : null]
          .filter((value) => value !== null)
          .map((value) => `${value.name || name} · ${formatLongDate(value.date, locale)}`)
          .join(" · ")
      : (service.asks === "property" ? address : question).trim(),
    [name.trim(), email.trim()].filter(Boolean).join(" · "),
    "",
  ];

  const signInHref = `${localizedHref(locale, "/account/")}?next=${encodeURIComponent(localizedHref(locale, `/book/${service.slug}/`))}`;

  const stepBody = (index: number): ReactNode => {
    if (index === 0) {
      if (openings.status === "loading") {
        return (
          <p role="status" className="flex items-center gap-2 py-8 text-sm text-muted">
            <Loader2 className="size-4 animate-spin text-accent-ink" aria-hidden />
            {c.time.loading}
          </p>
        );
      }
      if (openings.status === "error") {
        return (
          <div role="alert" className="rounded-2xl bg-subtle p-5 text-center">
            <p className="text-sm text-fg">{c.time.error}</p>
            <Button variant="secondary" onClick={() => setAttempt((count) => count + 1)} className="mt-3">
              <RotateCw className="size-4" aria-hidden />
              {c.time.retry}
            </Button>
          </div>
        );
      }
      const none = openings.status === "off" || openings.days.every((day) => day.slots.length === 0);
      if (none) {
        return (
          <div className="rounded-2xl bg-subtle p-5 text-center">
            <p className="text-sm text-fg">{openings.status === "off" ? c.pay.errors.notConfigured : c.time.noneAtAll}</p>
            <a
              href={helpHref}
              {...BOOKING_CHAT}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-brand-whatsapp px-5 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <MessageCircle className="size-4" aria-hidden />
              {c.time.whatsapp}
            </a>
          </div>
        );
      }
      return (
        <TimePicker
          days={openings.days}
          date={date}
          onDate={(value) => {
            setDate(value);
            setSlot(null);
          }}
          slot={slot}
          onSlot={(value) => {
            setSlot(value);
            if (value) track("time", service.slug);
          }}
          labels={c.time}
          locale={locale}
          visitorZone={visitorZone}
        />
      );
    }

    if (index === 1) {
      const show = errorsFor === 1;
      if (comboForm) {
        return comboForm.length > 0 ? (
          <div className="space-y-5">
            <p className={hintClass}>{c.details.comboHint}</p>
            <ComboFields
              form={comboForm}
              value={answers}
              onChange={setAnswers}
              labels={{ form: formLabels, required: c.details.required, optional: c.details.optional, filled: c.details.filled }}
              locale={locale}
              showErrors={show}
            />
          </div>
        ) : (
          <p className={hintClass}>{c.details.comboEmpty}</p>
        );
      }
      return (
        <div className="space-y-5">
          {fromSaved ? (
            <p className="flex items-center gap-2 rounded-2xl bg-accent/10 px-4 py-2.5 text-sm text-fg">
              <Sparkles className="size-4 shrink-0 text-accent-ink" aria-hidden />
              {c.details.fromSaved}
            </p>
          ) : null}
          {service.asks === "birth" ? (
            <>
              <p className={hintClass}>{c.details.birthHint}</p>
              <BirthFields value={birth} onChange={setBirth} labels={formLabels} locale={locale} showErrors={show} />
            </>
          ) : null}
          {service.asks === "couple" ? (
            <>
              <p className={hintClass}>{c.details.coupleHint}</p>
              {(
                [
                  [formLabels.boy, birth, setBirth],
                  [formLabels.girl, partner, setPartner],
                ] as const
              ).map(([label, value, setValue]) => (
                <fieldset key={label} className="min-w-0 rounded-2xl border border-border p-4">
                  <legend className="px-1 font-display font-semibold text-fg">{label}</legend>
                  <BirthFields value={value} onChange={setValue} labels={formLabels} locale={locale} showErrors={show} compact />
                </fieldset>
              ))}
            </>
          ) : null}
          {service.asks === "property" ? (
            <div>
              <label htmlFor={ids.address} className={labelClass}>
                {c.details.address}
              </label>
              <textarea
                id={ids.address}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder={c.details.addressPlaceholder}
                maxLength={500}
                rows={3}
                autoComplete="street-address"
                aria-invalid={(show && !address.trim()) || undefined}
                className={textareaClass}
              />
              <p className={show && !address.trim() ? errorClass : hintClass}>{show && !address.trim() ? c.details.required : c.details.propertyHint}</p>
            </div>
          ) : null}
          {service.asks === "question" ? (
            <div>
              <label htmlFor={ids.question} className={labelClass}>
                {c.details.question}
              </label>
              <textarea
                id={ids.question}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder={c.details.questionPlaceholder}
                maxLength={1000}
                rows={4}
                aria-invalid={(show && !question.trim()) || undefined}
                className={textareaClass}
              />
              <p className={show && !question.trim() ? errorClass : hintClass}>{show && !question.trim() ? c.details.required : c.details.questionHint}</p>
            </div>
          ) : null}
          {extraForm.length > 0 ? (
            <fieldset className="min-w-0 rounded-2xl border border-accent-ink/25 bg-accent/[0.04] p-4">
              <legend className="px-1 font-display font-semibold text-fg">{c.details.extra}</legend>
              <ComboFields
                form={extraForm}
                value={answers}
                onChange={setAnswers}
                labels={{ form: formLabels, required: c.details.required, optional: c.details.optional, filled: c.details.filled }}
                locale={locale}
                showErrors={show}
              />
            </fieldset>
          ) : null}
          {service.asks === "question" ? null : (
            <div>
              <label htmlFor={ids.note} className={labelClass}>
                {c.details.note}
              </label>
              <textarea
                id={ids.note}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder={c.details.notePlaceholder}
                maxLength={1000}
                rows={3}
                className={textareaClass}
              />
            </div>
          )}
        </div>
      );
    }

    if (index === 2) {
      const show = errorsFor === 2;
      return (
        <div className="space-y-5">
          <p className="rounded-2xl bg-subtle px-4 py-3 text-sm text-muted">
            {signedIn ? (
              fillTemplate(c.contact.signedIn, { email: userEmail })
            ) : (
              <>
                {c.contact.guest}{" "}
                <a href={signInHref} className="font-semibold text-accent-ink underline-offset-4 hover:underline">
                  {c.contact.signIn}
                </a>
              </>
            )}
          </p>
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label htmlFor={ids.name} className={labelClass}>
                {c.contact.name}
              </label>
              <input
                id={ids.name}
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                maxLength={80}
                aria-invalid={(show && !name.trim()) || undefined}
                className={fieldClass}
              />
              {show && !name.trim() ? <p className={errorClass}>{c.contact.nameRequired}</p> : null}
            </div>
            <div>
              <label htmlFor={ids.email} className={labelClass}>
                {c.contact.email}
              </label>
              <input
                id={ids.email}
                type="email"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                maxLength={254}
                aria-invalid={(show && !EMAIL.test(email.trim())) || undefined}
                className={cn(fieldClass, "[overflow-wrap:anywhere]")}
              />
              {show && !EMAIL.test(email.trim()) ? <p className={errorClass}>{c.contact.emailInvalid}</p> : null}
            </div>
          </div>
          <div>
            <label htmlFor={ids.phone} className={labelClass}>
              {c.contact.phone}
            </label>
            <PhoneField
              id={ids.phone}
              value={phone}
              onChange={setPhone}
              labels={phoneLabels}
              locale={locale}
              placeholder={c.contact.phonePlaceholder}
              showErrors={show}
            />
            {show && savedPhone === "" ? <p className={errorClass}>{c.contact.phoneRequired}</p> : <p className={hintClass}>{c.contact.phoneHint}</p>}
          </div>
          {/* Never ticked for them: marketing emails need a clear yes (docs/dashboard/SKILL.md → Campaigns). */}
          <label className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors", marketing ? "border-accent-ink/40 bg-accent/[0.06]" : "border-border")}>
            <input type="checkbox" checked={marketing} onChange={(event) => setMarketing(event.target.checked)} className="mt-1 size-4 shrink-0 accent-primary" />
            <span className="text-sm text-fg">{c.contact.marketing}</span>
          </label>
        </div>
      );
    }

    if (payment.status === "checking") {
      return (
        <PaymentCheck
          bookingId={payment.order.bookingId}
          labels={c.pay.check}
          onPaid={(booking) => {
            track("paid", service.slug);
            paid(booking.id);
          }}
          onRetry={() => retry(payment.order)}
          helpHref={helpHref}
          locale={locale}
        />
      );
    }

    const points = planCredit
      ? c.pay.credit.points.map((point) => fillTemplate(point, { plan: planCredit.plan }))
      : free
        ? c.pay.free.points.map((point) => fillTemplate(point, { offer: quoted?.offer?.name ?? "" }))
        : c.pay.points;
    return (
      <div>
        {planCredit ? (
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-accent-ink/30 bg-[radial-gradient(80%_120%_at_0%_0%,rgb(var(--c-accent)/0.14),transparent_60%)] p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-indigo text-brand-gold ring-1 ring-brand-gold/40">
              <Crown className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="font-display text-base font-semibold text-fg">{fillTemplate(c.pay.credit.title, { plan: planCredit.plan })}</p>
              <p className="mt-0.5 text-sm text-muted">{c.pay.credit.note}</p>
            </div>
          </div>
        ) : null}
        {/* A plan credit covers it: no price ladder or code box, just how it works. */}
        {planCredit ? null : (
          <PayOffer
            quote={quoted}
            pricePaise={service.priceInr * 100}
            code={code}
            checking={checkingPrice}
            startOpen={codeFromLink}
            onApply={applyCode}
            onRemove={removeCode}
            labels={c.pay}
            offerLabels={offerLabels}
            locale={locale}
            combo={service.combo ? { worthPaise: service.combo.worthInr ? service.combo.worthInr * 100 : null, consultations: service.combo.consultations } : null}
          />
        )}
        <ul className={planCredit ? "space-y-2.5" : "mt-5 space-y-2.5"}>
          {points.map((point) => (
            <li key={point} className="flex gap-2.5 text-sm text-fg">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
              {point}
            </li>
          ))}
        </ul>

        {payment.status === "held" && holdLeft !== null && holdLeft > 0 ? (
          <p role="status" className="mt-5 flex items-center gap-2 rounded-2xl bg-accent/10 px-4 py-3 text-sm font-medium text-fg">
            <Clock className="size-4 shrink-0 text-accent-ink" aria-hidden />
            {fillTemplate(c.pay.held, { time: clock(holdLeft) })}
          </p>
        ) : null}
        {payment.status === "error" || (payment.status === "held" && payment.message) ? (
          <p role="alert" className="mt-5 flex items-start gap-2 rounded-2xl bg-rose-600/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {payment.status === "error" || payment.status === "held" ? payment.message : null}
          </p>
        ) : null}

        <Button size="lg" onClick={pay} disabled={busy || checkingPrice} className="mt-6 w-full sm:w-auto">
          {busy || checkingPrice ? <Loader2 className="size-4 animate-spin" aria-hidden /> : free ? <Send className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
          {payment.status === "sent"
            ? c.pay.free.sent
            : payment.status === "preparing"
              ? free
                ? c.pay.free.sending
                : c.pay.preparing
              : payment.status === "verifying"
                ? c.pay.verifying
                : payment.status === "held"
                  ? `${c.pay.resume} · ${formatPaise(payment.order.amountPaise, locale)}`
                  : free
                    ? c.pay.free.button
                    : fillTemplate(c.pay.button, { amount: total })}
        </Button>
        {free ? null : (
          <p className="mt-3 flex items-start gap-2 text-xs text-muted">
            {payGateway ? <GatewayMark id={payGateway} className="-mt-0.5" /> : <ShieldCheck className="mt-px size-3.5 shrink-0 text-accent-ink" aria-hidden />}
            <span>
              {payGateway ? <span className="font-medium text-fg">{fillTemplate(c.pay.securedBy, { gateway: gatewayName(payGateway) })} </span> : null}
              {c.pay.secure}
            </span>
          </p>
        )}
        <p className="mt-2 text-xs text-muted">
          {(free ? c.pay.free.agree : c.pay.agree).split(/(\{terms\}|\{refund\})/).map((part) =>
            part === "{terms}" ? (
              <LocalizedLink key={part} href="/terms/" locale={locale} className="underline underline-offset-2 hover:text-fg">
                {c.pay.terms}
              </LocalizedLink>
            ) : part === "{refund}" ? (
              <LocalizedLink key={part} href="/refund-policy/" locale={locale} className="underline underline-offset-2 hover:text-fg">
                {c.pay.refund}
              </LocalizedLink>
            ) : (
              part
            ),
          )}
        </p>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-8">
      <ol className="min-w-0 space-y-3">
        {titles.map((title, index) => {
          const done = index < step;
          const active = index === step;
          return (
            <li
              key={title}
              ref={(element) => {
                stepRefs.current[index] = element;
              }}
              className={cn(
                "min-w-0 scroll-mt-24 rounded-[1.75rem] border transition-colors",
                active ? "border-border bg-surface p-5 shadow-[0_20px_60px_-40px_rgb(var(--c-primary)/0.6)] md:p-7" : "border-border/70 bg-surface/60 px-5 py-4",
              )}
            >
              <div className="flex items-center gap-3">
                <span
                  aria-hidden
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold",
                    done ? "bg-emerald-600 text-white" : active ? "bg-primary text-on-primary" : "bg-subtle text-muted",
                  )}
                >
                  {done ? <Check className="size-4" /> : index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <h2
                    data-step-heading
                    tabIndex={-1}
                    className={cn("font-display font-semibold focus:outline-none", active ? "text-xl text-fg" : done ? "text-fg" : "text-muted")}
                  >
                    {title}
                    {active ? (
                      <span className="sr-only"> - {fillTemplate(c.stepOf, { current: index + 1, total: titles.length })}</span>
                    ) : null}
                  </h2>
                  {done && summaries[index] ? <p className="truncate text-sm text-muted">{summaries[index]}</p> : null}
                </div>
                {done && !busy ? (
                  <button
                    type="button"
                    onClick={() => goTo(index)}
                    className="shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold text-accent-ink transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {c.change}
                  </button>
                ) : null}
              </div>

              {active ? (
                <div className="mt-5 motion-safe:animate-rise motion-safe:[animation-duration:350ms]">
                  {stepBody(index)}
                  {index === 0 && errorsFor === 0 && !slot ? <p className={errorClass}>{c.summary.pickTime}</p> : null}
                  {index < titles.length - 1 && !(index === 0 && !hasTimes) ? (
                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      <Button size="lg" onClick={next} className="w-full sm:w-auto">
                        {c.next}
                      </Button>
                      <span className="text-xs text-muted">{fillTemplate(c.stepOf, { current: index + 1, total: titles.length })}</span>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>

      <BookingSummary
        serviceName={service.name}
        when={when}
        durationLabel={durationLabel}
        price={formatPaise(service.priceInr * 100, locale)}
        offer={quoted?.offer ? { name: quoted.offer.name, amount: formatPaise(quoted.discountPaise, locale) } : null}
        total={total}
        priceLabel={c.pay.lines.price}
        refundNote={!free}
        labels={c.summary}
        className="hidden lg:block lg:sticky lg:top-28"
      />
    </div>
  );
}
