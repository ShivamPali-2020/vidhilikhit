import type { BookingLocale } from "../emails/booking-emails.ts";

/**
 * The words around a campaign (the campaign's own text is the owner's, in
 * one language): why the client gets it and the unsubscribe link, in the
 * client's language. `friend` fills `{name}` when a subscriber has no name.
 */
export type MarketingCopy = {
  friend: string;
  reason: string;
  /** For someone an owner chose who never said yes (a tag, chosen clients). */
  chosenReason: string;
  unsubscribe: string;
  address: string;
  /** The badge at the top, by the campaign's kind. */
  kinds: Record<CampaignKindKey, string>;
  /** Under the text when files are attached; "{names}". */
  attached: string;
};

export type CampaignKindKey = "offer" | "greeting" | "newsletter" | "blog" | "update";

export const MARKETING_COPY: Record<BookingLocale, MarketingCopy> = {
  en: {
    friend: "friend",
    reason: "You're getting this email because you said yes to news and offers from Vidhilikhit.",
    chosenReason: "Siddhesh at Vidhilikhit sent you this email himself. If you'd rather not get emails like this, unsubscribe below.",
    unsubscribe: "Unsubscribe",
    address: "Vidhilikhit by Nakshatra Astrology · Pusad, Maharashtra",
    kinds: { offer: "Special offer", greeting: "Festival greetings", newsletter: "Newsletter", blog: "From the blog", update: "News from Siddhesh" },
    attached: "Attached to this email: {names}",
  },
  hi: {
    friend: "मित्र",
    reason: "आपको यह ईमेल इसलिए मिला क्योंकि आपने Vidhilikhit से समाचार और ऑफ़र पाने के लिए हाँ कहा था।",
    chosenReason: "यह ईमेल Vidhilikhit के सिद्धेश ने स्वयं आपको भेजा है। अगर आप ऐसे ईमेल नहीं पाना चाहते, तो नीचे दिए लिंक से बंद करें।",
    unsubscribe: "ईमेल पाना बंद करें",
    address: "Vidhilikhit by Nakshatra Astrology · पुसद, महाराष्ट्र",
    kinds: { offer: "विशेष ऑफ़र", greeting: "पर्व की शुभकामनाएँ", newsletter: "न्यूज़लेटर", blog: "ब्लॉग से", update: "सिद्धेश की ओर से समाचार" },
    attached: "इस ईमेल के साथ संलग्न: {names}",
  },
  mr: {
    friend: "मित्रा",
    reason: "Vidhilikhit कडून बातम्या आणि ऑफर मिळवण्यासाठी तुम्ही होकार दिला होता, म्हणून तुम्हाला हा ईमेल आला आहे.",
    chosenReason: "हा ईमेल Vidhilikhit चे सिद्धेश यांनी स्वतः तुम्हाला पाठवला आहे. असे ईमेल नको असतील, तर खालील लिंकने बंद करा.",
    unsubscribe: "ईमेल घेणे थांबवा",
    address: "Vidhilikhit by Nakshatra Astrology · पुसद, महाराष्ट्र",
    kinds: { offer: "खास ऑफर", greeting: "सणाच्या शुभेच्छा", newsletter: "वृत्तपत्र", blog: "ब्लॉगवरून", update: "सिद्धेश यांच्याकडून बातमी" },
    attached: "या ईमेलसोबत जोडलेल्या फायली: {names}",
  },
};

/** Above a test email (the owner's own inbox, English). */
export const TEST_BANNER = "Test email: only you got this. The unsubscribe link below does nothing in a test.";
