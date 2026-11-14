/**
 * Words of the welcome email, per language. `{name}` is the first name.
 * Keep the three languages in step; terms match the website (`ui.json` → nav).
 */
export type WelcomeCopy = {
  subject: string;
  subjectNoName: string;
  /** Hidden preview line most inboxes show after the subject. */
  preview: string;
  greeting: string;
  greetingNoName: string;
  tagline: string;
  ready: string;
  intro: string;
  startTitle: string;
  tools: { title: string; text: string; cta: string; path: string }[];
  keepsTitle: string;
  keeps: string[];
  tip: string;
  account: string;
  talkTitle: string;
  talkText: string;
  book: string;
  whatsapp: string;
  /** Pre-filled WhatsApp message. */
  whatsappText: string;
  signOff: string;
  signature: string;
  practice: string;
  /** `{email}` is the address the account uses. */
  why: string;
  privacy: string;
};

export const WELCOME_COPY = {
  en: {
    subject: "Welcome to Vidhilikhit, {name} ✦",
    subjectNoName: "Welcome to Vidhilikhit ✦",
    preview: "Your account is ready: free Kundli, Kundli Milan, daily Rashifal and your bookings, in one place.",
    greeting: "Namaste, {name}",
    greetingNoName: "Namaste",
    tagline: "Welcome to Vidhilikhit. Your stars now have a home.",
    ready: "Your account is ready",
    intro:
      "Thank you for joining. Vidhilikhit is Siddhesh's practice of Vedic astrology: careful calculations, explained simply, in English, हिंदी and मराठी.",
    startTitle: "Begin here",
    tools: [
      {
        title: "Your free Janam Kundli",
        text: "Birth chart, planets, dasha and a PDF to keep.",
        cta: "Make my Kundli",
        path: "/kundli/",
      },
      {
        title: "Kundli Milan",
        text: "Guna matching out of 36, with a Manglik check for both.",
        cta: "Match two kundlis",
        path: "/kundli-matching/",
      },
      {
        title: "Daily Rashifal",
        text: "A short reading for your Moon sign, every day.",
        cta: "Read today's Rashifal",
        path: "/horoscope/",
      },
    ],
    keepsTitle: "Your account keeps",
    keeps: [
      "Kundlis you save, ready to reopen any time",
      "Your birth details, filled in on every device",
      "Your bookings and Google Meet links",
    ],
    tip: "Tip: add your birth details in My details, and your rashi and today's reading will be waiting each time you sign in.",
    account: "Open my account",
    talkTitle: "Talk to Siddhesh",
    talkText: "A question about your chart, marriage, career or a muhurat? Book a one-to-one session on Google Meet.",
    book: "Book a consultation",
    whatsapp: "WhatsApp",
    whatsappText: "Namaste Siddhesh, I just joined Vidhilikhit and have a question.",
    signOff: "With best wishes,",
    signature: "Siddhesh",
    practice: "Vidhilikhit by Nakshatra Astrology · Pusad, Maharashtra",
    why: "You're getting this one-time welcome because an account was created at Vidhilikhit with {email}. We only email you about signing in and your bookings.",
    privacy: "Privacy policy",
  },
  hi: {
    subject: "विधिलिखित में स्वागत है, {name} ✦",
    subjectNoName: "विधिलिखित में स्वागत है ✦",
    preview: "आपका खाता तैयार है: मुफ़्त कुंडली, कुंडली मिलान, दैनिक राशिफल और आपकी बुकिंग, सब एक जगह।",
    greeting: "नमस्ते, {name}",
    greetingNoName: "नमस्ते",
    tagline: "विधिलिखित में आपका स्वागत है। अब आपके सितारों का अपना घर है।",
    ready: "आपका खाता तैयार है",
    intro:
      "जुड़ने के लिए धन्यवाद। विधिलिखित सिद्धेश का वैदिक ज्योतिष अभ्यास है: सटीक गणना, सरल भाषा में - English, हिंदी और मराठी में।",
    startTitle: "यहाँ से शुरू करें",
    tools: [
      {
        title: "आपकी मुफ़्त जन्म कुंडली",
        text: "जन्म चार्ट, ग्रह, दशा और साथ रखने के लिए PDF।",
        cta: "मेरी कुंडली बनाएँ",
        path: "/kundli/",
      },
      {
        title: "कुंडली मिलान",
        text: "36 में से गुण मिलान, दोनों की मांगलिक जाँच के साथ।",
        cta: "दो कुंडलियाँ मिलाएँ",
        path: "/kundli-matching/",
      },
      {
        title: "दैनिक राशिफल",
        text: "आपकी चंद्र राशि के लिए हर दिन एक छोटा राशिफल।",
        cta: "आज का राशिफल पढ़ें",
        path: "/horoscope/",
      },
    ],
    keepsTitle: "आपका खाता सँभालकर रखता है",
    keeps: [
      "सहेजी गई कुंडलियाँ, कभी भी दोबारा खोलें",
      "आपका जन्म विवरण, हर डिवाइस पर अपने-आप भरा हुआ",
      "आपकी बुकिंग और Google Meet लिंक",
    ],
    tip: "सुझाव: \"मेरा विवरण\" में अपना जन्म विवरण जोड़ें, फिर हर बार साइन इन करने पर आपकी राशि और आज का राशिफल तैयार मिलेगा।",
    account: "मेरा खाता खोलें",
    talkTitle: "सिद्धेश से बात करें",
    talkText: "कुंडली, विवाह, करियर या मुहूर्त के बारे में कोई प्रश्न? Google Meet पर व्यक्तिगत परामर्श बुक करें।",
    book: "परामर्श बुक करें",
    whatsapp: "WhatsApp",
    whatsappText: "नमस्ते सिद्धेश जी, मैं अभी विधिलिखित से जुड़ा/जुड़ी हूँ और मेरा एक प्रश्न है।",
    signOff: "शुभकामनाओं सहित,",
    signature: "सिद्धेश",
    practice: "विधिलिखित - नक्षत्र एस्ट्रोलॉजी · पुसद, महाराष्ट्र",
    why: "यह एक बार का स्वागत ईमेल है, क्योंकि {email} से विधिलिखित पर खाता बनाया गया। हम आपको केवल साइन इन और आपकी बुकिंग के बारे में ईमेल करते हैं।",
    privacy: "गोपनीयता नीति",
  },
  mr: {
    subject: "विधिलिखितमध्ये स्वागत आहे, {name} ✦",
    subjectNoName: "विधिलिखितमध्ये स्वागत आहे ✦",
    preview: "तुमचे खाते तयार आहे: मोफत कुंडली, कुंडली जुळवणी, रोजचे राशीभविष्य आणि तुमच्या बुकिंग, सर्व एकाच ठिकाणी.",
    greeting: "नमस्कार, {name}",
    greetingNoName: "नमस्कार",
    tagline: "विधिलिखितमध्ये तुमचे स्वागत आहे. आता तुमच्या ताऱ्यांना स्वतःचे घर आहे.",
    ready: "तुमचे खाते तयार आहे",
    intro:
      "सामील झाल्याबद्दल धन्यवाद. विधिलिखित हा सिद्धेश यांचा वैदिक ज्योतिष अभ्यास आहे: अचूक गणना, सोप्या भाषेत - English, हिंदी आणि मराठीत.",
    startTitle: "इथून सुरुवात करा",
    tools: [
      {
        title: "तुमची मोफत जन्म कुंडली",
        text: "जन्म कुंडली, ग्रह, दशा आणि जवळ ठेवण्यासाठी PDF.",
        cta: "माझी कुंडली बनवा",
        path: "/kundli/",
      },
      {
        title: "कुंडली जुळवणी",
        text: "36 पैकी गुण मिलन, दोघांच्या मंगळ दोष तपासणीसह.",
        cta: "दोन कुंडल्या जुळवा",
        path: "/kundli-matching/",
      },
      {
        title: "रोजचे राशीभविष्य",
        text: "तुमच्या चंद्र राशीसाठी दररोज एक छोटे राशीभविष्य.",
        cta: "आजचे राशीभविष्य वाचा",
        path: "/horoscope/",
      },
    ],
    keepsTitle: "तुमचे खाते जपून ठेवते",
    keeps: [
      "जतन केलेल्या कुंडल्या, केव्हाही पुन्हा उघडा",
      "तुमचे जन्म तपशील, प्रत्येक डिव्हाइसवर आपोआप भरलेले",
      "तुमच्या बुकिंग आणि Google Meet लिंक",
    ],
    tip: "टीप: \"माझे तपशील\" मध्ये तुमचे जन्म तपशील जोडा, मग प्रत्येक वेळी साइन इन केल्यावर तुमची रास आणि आजचे राशीभविष्य तयार असेल.",
    account: "माझे खाते उघडा",
    talkTitle: "सिद्धेश यांच्याशी बोला",
    talkText: "कुंडली, विवाह, करिअर किंवा मुहूर्ताबद्दल प्रश्न आहे? Google Meet वर वैयक्तिक सल्ला बुक करा.",
    book: "सल्ला बुक करा",
    whatsapp: "WhatsApp",
    whatsappText: "नमस्कार सिद्धेश, मी नुकताच/नुकतीच विधिलिखितमध्ये सामील झालो/झाले आहे आणि माझा एक प्रश्न आहे.",
    signOff: "शुभेच्छांसह,",
    signature: "सिद्धेश",
    practice: "विधिलिखित - नक्षत्र ॲस्ट्रॉलॉजी · पुसद, महाराष्ट्र",
    why: "हा एकदाच येणारा स्वागत ईमेल आहे, कारण {email} वापरून विधिलिखितवर खाते तयार झाले. आम्ही तुम्हाला फक्त साइन इन आणि तुमच्या बुकिंगबद्दल ईमेल करतो.",
    privacy: "गोपनीयता धोरण",
  },
} satisfies Record<"en" | "hi" | "mr", WelcomeCopy>;
