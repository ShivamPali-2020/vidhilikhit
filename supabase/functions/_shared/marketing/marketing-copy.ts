import type { BookingLocale } from "../emails/booking-emails.ts";

/**
 * The words around a campaign (the campaign's own text is the owner's, in
 * one language): why the client gets it and the unsubscribe link, in the
 * client's language. `friend` fills `{name}` when a subscriber has no name.
 */
export type MarketingCopy = {
  friend: string;
  reason: string;
  unsubscribe: string;
  address: string;
};

export const MARKETING_COPY: Record<BookingLocale, MarketingCopy> = {
  en: {
    friend: "friend",
    reason: "You're getting this email because you said yes to news and offers from Vidhilikhit.",
    unsubscribe: "Unsubscribe",
    address: "Vidhilikhit by Nakshatra Astrology · Pusad, Maharashtra",
  },
  hi: {
    friend: "मित्र",
    reason: "आपको यह ईमेल इसलिए मिला क्योंकि आपने Vidhilikhit से समाचार और ऑफ़र पाने के लिए हाँ कहा था।",
    unsubscribe: "ईमेल पाना बंद करें",
    address: "Vidhilikhit by Nakshatra Astrology · पुसद, महाराष्ट्र",
  },
  mr: {
    friend: "मित्रा",
    reason: "Vidhilikhit कडून बातम्या आणि ऑफर मिळवण्यासाठी तुम्ही होकार दिला होता, म्हणून तुम्हाला हा ईमेल आला आहे.",
    unsubscribe: "ईमेल घेणे थांबवा",
    address: "Vidhilikhit by Nakshatra Astrology · पुसद, महाराष्ट्र",
  },
};

/** Above a test email (the owner's own inbox, English). */
export const TEST_BANNER = "Test email: only you got this. The unsubscribe link below does nothing in a test.";
