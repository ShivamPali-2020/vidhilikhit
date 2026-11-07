/**
 * Words of the booking emails, per language. Placeholders: `{name}` (the
 * client's first name), `{service}`, `{date}` (the session), `{deadline}`,
 * `{amount}`, `{percent}`, `{note}`, `{previous}` (a session's earlier time).
 * Keep the three languages in step; the
 * policy lines match `src/content/<lang>/refund.json`.
 */
export type BookingEmailCopy = {
  facts: {
    service: string;
    when: string;
    reference: string;
    amount: string;
    client: string;
    phone: string;
    email: string;
    birth: string;
    partner: string;
    property: string;
    question: string;
    /** A combo booking: the label, and "{count} consultations in one sitting". */
    combo: string;
    comboCount: string;
    confirmBy: string;
    /** The amount line of a free session. */
    free: string;
    /** What an offer took off ("Diwali offer · DIWALI (−₹500)"). */
    offer: string;
    /** An offer at the payment gateway that didn't give its name. */
    gatewayOffer: string;
  };
  received: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    /** Held until Siddhesh confirms (Razorpay). */
    held: string;
    ifNot: string;
    /** Charged when paid (Cashfree): all of it comes back if he can't take it. */
    charged: string;
    ifNotCharged: string;
    /** An offer made it free: nothing to pay. */
    free: string;
    ifNotFree: string;
    button: string;
  };
  confirmed: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    meet: string;
    noMeet: string;
    prepare: string;
    button: string;
    status: string;
    /** Confirmed at another time than the client asked for. */
    moved: string;
  };
  /** Siddhesh booked the session in the dashboard; the client pays to confirm it ("{payBy}": the deadline). */
  payLink: { subject: string; preview: string; badge: string; title: string; intro: string; deadline: string; after: string; button: string };
  /** The meeting link, added after confirming (the calendar wasn't connected then). */
  meetLink: { subject: string; preview: string; badge: string; title: string; intro: string; prepare: string; button: string; status: string };
  /** Siddhesh refunded some or all of a payment (the booking itself stays as it is). */
  refunded: { subject: string; preview: string; badge: string; title: string; intro: string; note: string; timing: string; button: string };
  /** Siddhesh shared notes (and maybe files) from the session. */
  notes: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    /** "{names}": the attached files' names. */
    files: string;
    button: string;
  };
  /** The day before a confirmed session. */
  reminder: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    ready: string;
    meet: string;
    noMeet: string;
    change: string;
    button: string;
    status: string;
    whatsapp: string;
    /** The WhatsApp message it starts; "{reference}". */
    whatsappText: string;
  };
  /** A few hours after a completed session: would they share a few words? */
  review: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    ask: string;
    private: string;
    button: string;
  };
  /** A confirmed session moved to another time. */
  moved: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    previous: string;
    meet: string;
    noMeet: string;
    button: string;
    status: string;
  };
  declined: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    late: string;
    note: string;
    release: string;
    refund: string;
    /** Siddhesh cancelled and refunds part of the payment. */
    partRefund: string;
    /** Siddhesh cancelled without a refund. */
    noRefund: string;
    /** Cancelled by Siddhesh after the client paid him directly. */
    outside: string;
    button: string;
  };
  cancelled: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    release: string;
    refund: string;
    /** Cancelled too late for a refund. */
    none: string;
    button: string;
  };
  owner: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    /** What happens when it isn't confirmed in time: the hold released, a refund in full, or nothing (free). */
    lapseHeld: string;
    lapseCharged: string;
    lapseFree: string;
    button: string;
    /** Link to the dashboard in the cancellation notice. */
    open: string;
    /** The asked time is already confirmed for another session. */
    taken: string;
    cancelledSubject: string;
    cancelledTitle: string;
    cancelledIntro: string;
    cancelledRefund: string;
    /** Cancelled too late for a refund. */
    cancelledNone: string;
    /** The client changed what they shared (or their WhatsApp number) before the session. */
    changedSubject: string;
    changedTitle: string;
    changedIntro: string;
    changedButton: string;
    /** The client paid a payment link: the session confirmed itself. */
    paidSubject: string;
    paidTitle: string;
    paidIntro: string;
  };
  /** After the time, so readers abroad know the zone. */
  zone: string;
  footer: string;
};

export const BOOKING_COPY = {
  en: {
    facts: {
      service: "Consultation",
      when: "When",
      reference: "Reference",
      amount: "Amount",
      client: "Client",
      phone: "Phone",
      email: "Email",
      birth: "Birth details",
      partner: "Partner's birth details",
      property: "Property address",
      question: "Question",
      combo: "Combo",
      comboCount: "{count} consultations in one sitting",
      confirmBy: "Confirm by",
      free: "Free",
      offer: "Offer",
      gatewayOffer: "Payment offer",
    },
    received: {
      subject: "Booking received: {service}",
      preview: "Your request is in. Siddhesh will confirm your time soon.",
      badge: "Waiting for Siddhesh",
      title: "Your booking is in",
      intro: "Thank you, {name}. Your request is in, and Siddhesh will confirm your time soon.",
      held: "Your payment of {amount} is held, not charged. You're charged only when Siddhesh confirms, by {deadline}.",
      ifNot: "If this time doesn't suit him, he'll get in touch to agree another. Or, if he can't take it, the hold is released by itself and the money goes back to you.",
      charged: "You've paid {amount}, and Siddhesh will confirm by {deadline}.",
      ifNotCharged: "If this time doesn't suit him, he'll get in touch to agree another. Or, if he can't take it, all your money comes back to you.",
      free: "It's free with {offer}: there's nothing to pay. Siddhesh will confirm by {deadline}.",
      ifNotFree: "If this time doesn't suit him, he'll get in touch to agree another.",
      button: "See your booking",
    },
    confirmed: {
      subject: "Confirmed: {service}, {date}",
      preview: "See you on Google Meet.",
      badge: "Confirmed",
      title: "You're booked, {name}",
      intro: "Siddhesh has confirmed your consultation.",
      meet: "Join on Google Meet at the time above. A calendar invitation with the same link is on its way too.",
      noMeet: "Siddhesh will send you the meeting link before the session.",
      prepare: "Keep your questions ready, and join from a quiet place a few minutes early.",
      button: "Join Google Meet",
      status: "See your booking",
      moved: "This is the new time agreed with Siddhesh (you first asked for {previous}).",
    },
    payLink: {
      subject: "Pay to confirm: {service}, {date}",
      preview: "Siddhesh has set a time for you. Pay to confirm it.",
      badge: "Payment needed",
      title: "Your session is set, {name}",
      intro: "Siddhesh has set a time for your consultation. Pay {amount} to confirm it.",
      deadline: "Please pay by {payBy}. If it isn't paid by then, the time is released.",
      after: "Once you pay, it's confirmed straight away and you'll get the Google Meet link.",
      button: "Pay and confirm",
    },
    meetLink: {
      subject: "Your meeting link: {service}, {date}",
      preview: "Join on Google Meet at your session time.",
      badge: "Meeting link",
      title: "Your meeting link, {name}",
      intro: "Here is the Google Meet link for your consultation with Siddhesh. Join at the time above.",
      prepare: "Keep your questions ready, and join from a quiet place a few minutes early.",
      button: "Join Google Meet",
      status: "See your booking",
    },
    refunded: {
      subject: "Refund on its way: {service}",
      preview: "{amount} is on its way back to you.",
      badge: "Refund",
      title: "Your refund is on its way",
      intro: "Namaste {name}, Siddhesh has refunded {amount} for your {service} booking.",
      note: "His note: “{note}”",
      timing: "It goes back the way you paid (UPI, card or bank). Banks usually show it within 5–7 working days.",
      button: "See your booking",
    },
    notes: {
      subject: "Notes from your session: {service}",
      preview: "Siddhesh has shared notes from your consultation.",
      badge: "From Siddhesh",
      title: "Notes from your session",
      intro: "Namaste {name}, Siddhesh has shared notes from your consultation: what to remember, with any remedies.",
      files: "Attached to this email: {names}. Save them on your phone or computer to keep them.",
      button: "Open your account",
    },
    reminder: {
      subject: "Reminder: {service}, {date}",
      preview: "Your consultation with Siddhesh is coming up.",
      badge: "Coming up",
      title: "See you soon, {name}",
      intro: "This is a reminder of your session with Siddhesh.",
      ready: "To make the most of it, keep your birth details handy (date, exact time and place of birth) and write down your questions, the most important first.",
      meet: "Join on Google Meet from a quiet place a few minutes early. It works in the browser on a computer, or in the Meet app on a phone.",
      noMeet: "Siddhesh will send you the meeting link before the session.",
      change: "Need another time? Message Siddhesh on WhatsApp as soon as you can.",
      button: "Join Google Meet",
      status: "See your booking",
      whatsapp: "Message on WhatsApp",
      whatsappText: "Namaste, about the time of my booking {reference}.",
    },
    review: {
      subject: "How was your consultation, {name}?",
      preview: "A few words from you would mean a lot.",
      badge: "Your experience",
      title: "Thank you, {name}",
      intro: "Thank you for your session with Siddhesh. We hope it brought you clarity.",
      ask: "If it helped, would you share a few words about it? It takes a minute, and it helps others find the guidance they're looking for.",
      private: "Siddhesh reads every review before it appears, and your email and phone are never shown.",
      button: "Share your experience",
    },
    moved: {
      subject: "New time: {service}, {date}",
      preview: "Your session has moved.",
      badge: "New time",
      title: "Your session has a new time",
      intro: "As agreed with Siddhesh, your consultation has moved to {date}.",
      previous: "It was {previous}.",
      meet: "Your Google Meet link stays the same, and Google is updating your calendar invitation.",
      noMeet: "Siddhesh will send you the meeting link before the session.",
      button: "Join Google Meet",
      status: "See your booking",
    },
    declined: {
      subject: "About your booking: {service}",
      preview: "Siddhesh couldn't take this time.",
      badge: "Not confirmed",
      title: "Siddhesh can't take this time",
      intro: "Sorry, {name}. Siddhesh couldn't confirm your consultation on {date}.",
      late: "It couldn't be confirmed in time.",
      note: "His note: “{note}”",
      release:
        "You haven't been charged. The {amount} held for this booking is released by itself within a day of paying; banks usually show it within 5–7 working days.",
      refund: "Your payment of {amount} is being refunded in full. Banks usually show it within 5–7 working days.",
      partRefund: "{amount} of your payment is being refunded. Banks usually show it within 5–7 working days.",
      noRefund: "This cancellation doesn't include a refund. Please message Siddhesh if you have any questions.",
      outside: "Siddhesh will settle anything you paid him directly.",
      button: "Choose another time",
    },
    cancelled: {
      subject: "Cancelled: {service}, {date}",
      preview: "Your booking is cancelled.",
      badge: "Cancelled",
      title: "Your booking is cancelled",
      intro: "As you asked, your consultation on {date} is cancelled.",
      release:
        "You haven't been charged. The {amount} held for this booking is released by itself within a day of paying; banks usually show it within 5–7 working days.",
      refund: "{amount} ({percent}% of your payment) is being refunded to the way you paid. Banks usually show it within 5–7 working days.",
      none: "It was cancelled less than 24 hours before the session, so no refund applies under our refund policy.",
      button: "Book another time",
    },
    owner: {
      subject: "New request: {service}, {date}",
      preview: "Confirm by {deadline}.",
      badge: "To confirm",
      title: "New booking request",
      intro: "{name} asked for {service} at the time below. Please confirm it, at this time or another you agree with them, or decline by {deadline}.",
      lapseHeld: "After that it's declined by itself and the client's money is released.",
      lapseCharged: "After that it's declined by itself and the client is refunded in full.",
      lapseFree: "After that it's declined by itself. It's free with {offer}, so nothing was paid.",
      button: "Open the request",
      open: "Open the dashboard",
      taken: "This time is already confirmed for another session. Call the client to agree another time and confirm it at that time, or decline.",
      cancelledSubject: "Cancelled by the client: {service}, {date}",
      cancelledTitle: "A client cancelled",
      cancelledIntro: "{name} cancelled {service} on {date}.",
      cancelledRefund: "Going back to the client: {amount}.",
      cancelledNone: "It was less than 24 hours before, so nothing goes back under the policy.",
      changedSubject: "Details changed: {service}, {date}",
      changedTitle: "A client changed their details",
      changedIntro: "{name} changed what they shared for {service} on {date}. Their details now:",
      changedButton: "Open the booking",
      paidSubject: "Paid: {name}, {date}",
      paidTitle: "Payment received",
      paidIntro: "{name} paid {amount} for the session you booked. It's confirmed, and the client has the meeting details.",
    },
    zone: "IST",
    footer: "Vidhilikhit by Nakshatra Astrology · Pusad, Maharashtra",
  },
  hi: {
    facts: {
      service: "परामर्श",
      when: "समय",
      reference: "संदर्भ",
      amount: "राशि",
      client: "क्लाइंट",
      phone: "फ़ोन",
      email: "ईमेल",
      birth: "जन्म विवरण",
      partner: "साथी का जन्म विवरण",
      property: "संपत्ति का पता",
      question: "प्रश्न",
      combo: "कॉम्बो",
      comboCount: "एक ही बैठक में {count} परामर्श",
      confirmBy: "पुष्टि की समय-सीमा",
      free: "निःशुल्क",
      offer: "ऑफ़र",
      gatewayOffer: "भुगतान ऑफ़र",
    },
    received: {
      subject: "बुकिंग मिल गई: {service}",
      preview: "आपका अनुरोध मिल गया है। सिद्धेश जल्द ही समय की पुष्टि करेंगे।",
      badge: "सिद्धेश की पुष्टि का इंतज़ार",
      title: "आपकी बुकिंग मिल गई है",
      intro: "धन्यवाद, {name}। आपका अनुरोध मिल गया है, और सिद्धेश जल्द ही आपके समय की पुष्टि करेंगे।",
      held: "आपका {amount} का भुगतान रोका गया है, काटा नहीं गया। राशि तभी कटेगी जब सिद्धेश पुष्टि करेंगे, {deadline} तक।",
      ifNot: "अगर यह समय उनके लिए ठीक न हो, तो वे दूसरा समय तय करने के लिए आपसे संपर्क करेंगे। और अगर वे इसे नहीं ले पाते, तो रोक अपने-आप हट जाएगी और पैसा आपको लौट जाएगा।",
      charged: "आपने {amount} का भुगतान कर दिया है, और सिद्धेश {deadline} तक पुष्टि करेंगे।",
      ifNotCharged: "अगर यह समय उनके लिए ठीक न हो, तो वे दूसरा समय तय करने के लिए आपसे संपर्क करेंगे। और अगर वे इसे नहीं ले पाते, तो आपका पूरा पैसा आपको लौटा दिया जाएगा।",
      free: "{offer} के साथ यह निःशुल्क है: कुछ भी भुगतान नहीं करना है। सिद्धेश {deadline} तक पुष्टि करेंगे।",
      ifNotFree: "अगर यह समय उनके लिए ठीक न हो, तो वे दूसरा समय तय करने के लिए आपसे संपर्क करेंगे।",
      button: "अपनी बुकिंग देखें",
    },
    confirmed: {
      subject: "पुष्टि हो गई: {service}, {date}",
      preview: "Google Meet पर मिलते हैं।",
      badge: "पुष्टि हो गई",
      title: "आपकी बुकिंग पक्की है, {name}",
      intro: "सिद्धेश ने आपके परामर्श की पुष्टि कर दी है।",
      meet: "ऊपर दिए समय पर Google Meet से जुड़ें। इसी लिंक के साथ कैलेंडर आमंत्रण भी आ रहा है।",
      noMeet: "सिद्धेश सत्र से पहले आपको मीटिंग लिंक भेजेंगे।",
      prepare: "अपने प्रश्न तैयार रखें, और कुछ मिनट पहले किसी शांत जगह से जुड़ें।",
      button: "Google Meet से जुड़ें",
      status: "अपनी बुकिंग देखें",
      moved: "यह सिद्धेश के साथ तय किया गया नया समय है (आपने पहले {previous} माँगा था)।",
    },
    payLink: {
      subject: "पुष्टि के लिए भुगतान करें: {service}, {date}",
      preview: "सिद्धेश ने आपके लिए समय तय किया है। पुष्टि के लिए भुगतान करें।",
      badge: "भुगतान बाकी",
      title: "आपका समय तय है, {name}",
      intro: "सिद्धेश ने आपके परामर्श का समय तय किया है। इसकी पुष्टि के लिए {amount} का भुगतान करें।",
      deadline: "कृपया {payBy} तक भुगतान करें। तब तक भुगतान न होने पर यह समय छोड़ दिया जाएगा।",
      after: "भुगतान होते ही बुकिंग की पुष्टि हो जाएगी और आपको Google Meet लिंक मिल जाएगा।",
      button: "भुगतान करें और पुष्टि करें",
    },
    meetLink: {
      subject: "आपकी मीटिंग का लिंक: {service}, {date}",
      preview: "अपने सत्र के समय Google Meet से जुड़ें।",
      badge: "मीटिंग लिंक",
      title: "आपकी मीटिंग का लिंक, {name}",
      intro: "सिद्धेश के साथ आपके परामर्श का Google Meet लिंक यह रहा। ऊपर दिए समय पर जुड़ें।",
      prepare: "अपने प्रश्न तैयार रखें, और कुछ मिनट पहले किसी शांत जगह से जुड़ें।",
      button: "Google Meet से जुड़ें",
      status: "अपनी बुकिंग देखें",
    },
    refunded: {
      subject: "रिफ़ंड भेजा गया: {service}",
      preview: "{amount} आपको वापस भेजे जा रहे हैं।",
      badge: "रिफ़ंड",
      title: "आपका रिफ़ंड भेजा जा रहा है",
      intro: "नमस्ते {name}, सिद्धेश ने आपकी {service} बुकिंग के लिए {amount} वापस किए हैं।",
      note: "उनका संदेश: “{note}”",
      timing: "राशि उसी तरीके से वापस आएगी जिससे आपने भुगतान किया था (UPI, कार्ड या बैंक)। बैंक में दिखने में आमतौर पर 5–7 कार्य-दिवस लगते हैं।",
      button: "अपनी बुकिंग देखें",
    },
    notes: {
      subject: "आपके सत्र के नोट्स: {service}",
      preview: "सिद्धेश ने आपके परामर्श के नोट्स भेजे हैं।",
      badge: "सिद्धेश से",
      title: "आपके सत्र के नोट्स",
      intro: "नमस्ते {name}, सिद्धेश ने आपके परामर्श के नोट्स भेजे हैं: याद रखने योग्य बातें और उपाय।",
      files: "इस ईमेल के साथ संलग्न: {names}। इन्हें रखने के लिए अपने फ़ोन या कंप्यूटर पर सेव कर लें।",
      button: "अपना अकाउंट खोलें",
    },
    reminder: {
      subject: "रिमाइंडर: {service}, {date}",
      preview: "सिद्धेश के साथ आपका परामर्श जल्द ही है।",
      badge: "जल्द ही",
      title: "जल्द मिलते हैं, {name}",
      intro: "सिद्धेश के साथ आपके सत्र की याद दिला रहे हैं।",
      ready: "इसका पूरा लाभ लेने के लिए अपना जन्म विवरण (जन्म की तारीख, सही समय और स्थान) पास रखें और अपने प्रश्न लिख लें, सबसे ज़रूरी पहले।",
      meet: "कुछ मिनट पहले किसी शांत जगह से Google Meet पर जुड़ें। यह कंप्यूटर पर ब्राउज़र में, या फ़ोन पर Meet ऐप में चलता है।",
      noMeet: "सिद्धेश सत्र से पहले आपको मीटिंग लिंक भेजेंगे।",
      change: "दूसरा समय चाहिए? जितनी जल्दी हो सके, सिद्धेश को WhatsApp पर संदेश भेजें।",
      button: "Google Meet से जुड़ें",
      status: "अपनी बुकिंग देखें",
      whatsapp: "WhatsApp पर संदेश भेजें",
      whatsappText: "नमस्ते, मेरी बुकिंग {reference} के समय के बारे में।",
    },
    review: {
      subject: "आपका परामर्श कैसा रहा, {name}?",
      preview: "आपके कुछ शब्द हमारे लिए बहुत मायने रखते हैं।",
      badge: "आपका अनुभव",
      title: "धन्यवाद, {name}",
      intro: "सिद्धेश के साथ सत्र के लिए धन्यवाद। आशा है कि इससे आपको स्पष्टता मिली होगी।",
      ask: "अगर इससे आपको मदद मिली हो, तो क्या आप इसके बारे में कुछ शब्द लिखेंगे? इसमें बस एक मिनट लगता है, और इससे दूसरों को सही मार्गदर्शन ढूँढने में मदद मिलती है।",
      private: "हर समीक्षा दिखने से पहले सिद्धेश उसे स्वयं पढ़ते हैं, और आपका ईमेल या फ़ोन कभी नहीं दिखाया जाता।",
      button: "अपना अनुभव साझा करें",
    },
    moved: {
      subject: "नया समय: {service}, {date}",
      preview: "आपका सत्र नए समय पर है।",
      badge: "नया समय",
      title: "आपके सत्र का समय बदल गया है",
      intro: "सिद्धेश से हुई बात के अनुसार आपका परामर्श अब {date} को है।",
      previous: "पहले यह {previous} को था।",
      meet: "आपका Google Meet लिंक वही रहेगा, और Google आपका कैलेंडर आमंत्रण अपडेट कर रहा है।",
      noMeet: "सिद्धेश सत्र से पहले आपको मीटिंग लिंक भेजेंगे।",
      button: "Google Meet से जुड़ें",
      status: "अपनी बुकिंग देखें",
    },
    declined: {
      subject: "आपकी बुकिंग के बारे में: {service}",
      preview: "सिद्धेश यह समय नहीं ले पाएँगे।",
      badge: "पुष्टि नहीं हुई",
      title: "सिद्धेश यह समय नहीं ले पाएँगे",
      intro: "क्षमा करें, {name}। सिद्धेश {date} के आपके परामर्श की पुष्टि नहीं कर पाए।",
      late: "समय रहते इसकी पुष्टि नहीं हो पाई।",
      note: "उनका संदेश: “{note}”",
      release:
        "आपसे कोई राशि नहीं काटी गई। इस बुकिंग के लिए रोके गए {amount} भुगतान के एक दिन के भीतर अपने-आप छूट जाते हैं; बैंक में दिखने में आमतौर पर 5–7 कार्य-दिवस लगते हैं।",
      refund: "आपका {amount} का भुगतान पूरा वापस किया जा रहा है। बैंक में दिखने में आमतौर पर 5–7 कार्य-दिवस लगते हैं।",
      partRefund: "आपके भुगतान में से {amount} वापस किए जा रहे हैं। बैंक में दिखने में आमतौर पर 5–7 कार्य-दिवस लगते हैं।",
      noRefund: "इस रद्दीकरण में कोई राशि वापस नहीं की जा रही है। कोई प्रश्न हो तो सिद्धेश को संदेश भेजें।",
      outside: "आपने सिद्धेश को सीधे जो भुगतान किया था, उसका हिसाब वे आपसे सीधे कर लेंगे।",
      button: "दूसरा समय चुनें",
    },
    cancelled: {
      subject: "रद्द: {service}, {date}",
      preview: "आपकी बुकिंग रद्द हो गई है।",
      badge: "रद्द",
      title: "आपकी बुकिंग रद्द हो गई है",
      intro: "आपके कहे अनुसार {date} का आपका परामर्श रद्द कर दिया गया है।",
      release:
        "आपसे कोई राशि नहीं काटी गई। इस बुकिंग के लिए रोके गए {amount} भुगतान के एक दिन के भीतर अपने-आप छूट जाते हैं; बैंक में दिखने में आमतौर पर 5–7 कार्य-दिवस लगते हैं।",
      refund:
        "{amount} (आपके भुगतान का {percent}%) उसी तरीके से वापस किया जा रहा है जिससे आपने भुगतान किया था। बैंक में दिखने में आमतौर पर 5–7 कार्य-दिवस लगते हैं।",
      none: "यह सत्र से 24 घंटे से कम पहले रद्द हुआ, इसलिए हमारी रिफ़ंड नीति के अनुसार कोई रिफ़ंड नहीं बनता।",
      button: "दूसरा समय बुक करें",
    },
    owner: {
      subject: "नया अनुरोध: {service}, {date}",
      preview: "{deadline} तक पुष्टि करें।",
      badge: "पुष्टि करनी है",
      title: "नया बुकिंग अनुरोध",
      intro: "{name} ने नीचे दिए समय पर {service} माँगा है। कृपया {deadline} तक पुष्टि करें, इसी समय पर या क्लाइंट के साथ तय किए दूसरे समय पर, या मना करें।",
      lapseHeld: "उसके बाद यह अपने-आप रद्द हो जाएगा और क्लाइंट का पैसा छूट जाएगा।",
      lapseCharged: "उसके बाद यह अपने-आप रद्द हो जाएगा और क्लाइंट को पूरा पैसा लौटा दिया जाएगा।",
      lapseFree: "उसके बाद यह अपने-आप रद्द हो जाएगा। {offer} के साथ यह निःशुल्क है, इसलिए कोई भुगतान नहीं हुआ।",
      button: "अनुरोध खोलें",
      open: "डैशबोर्ड खोलें",
      taken: "यह समय पहले से किसी दूसरे सत्र के लिए पक्का है। क्लाइंट को फ़ोन करके दूसरा समय तय करें और उसी समय पर पुष्टि करें, या मना करें।",
      cancelledSubject: "क्लाइंट ने रद्द किया: {service}, {date}",
      cancelledTitle: "एक क्लाइंट ने बुकिंग रद्द की",
      cancelledIntro: "{name} ने {date} की बुकिंग ({service}) रद्द कर दी है।",
      cancelledRefund: "क्लाइंट को वापस: {amount}।",
      cancelledNone: "यह 24 घंटे से कम पहले रद्द हुआ, इसलिए नीति के अनुसार कुछ भी वापस नहीं होगा।",
      changedSubject: "जानकारी बदली गई: {service}, {date}",
      changedTitle: "एक क्लाइंट ने अपनी जानकारी बदली",
      changedIntro: "{name} ने {date} के {service} के लिए दी गई जानकारी बदली है। अब उनकी जानकारी:",
      changedButton: "बुकिंग खोलें",
      paidSubject: "भुगतान मिला: {name}, {date}",
      paidTitle: "भुगतान मिल गया",
      paidIntro: "{name} ने आपके द्वारा बुक किए गए सत्र के लिए {amount} का भुगतान किया। इसकी पुष्टि हो गई है और क्लाइंट को मीटिंग की जानकारी मिल गई है।",
    },
    zone: "IST",
    footer: "Vidhilikhit by Nakshatra Astrology · पुसद, महाराष्ट्र",
  },
  mr: {
    facts: {
      service: "सल्ला",
      when: "वेळ",
      reference: "संदर्भ",
      amount: "रक्कम",
      client: "क्लायंट",
      phone: "फोन",
      email: "ईमेल",
      birth: "जन्म तपशील",
      partner: "जोडीदाराचा जन्म तपशील",
      property: "मालमत्तेचा पत्ता",
      question: "प्रश्न",
      combo: "कॉम्बो",
      comboCount: "एकाच बैठकीत {count} सल्ले",
      confirmBy: "पुष्टीची अंतिम वेळ",
      free: "मोफत",
      offer: "ऑफर",
      gatewayOffer: "पेमेंट ऑफर",
    },
    received: {
      subject: "बुकिंग मिळाले: {service}",
      preview: "तुमची विनंती मिळाली आहे. सिद्धेश लवकरच वेळेची पुष्टी करतील.",
      badge: "सिद्धेश यांच्या पुष्टीची प्रतीक्षा",
      title: "तुमचे बुकिंग मिळाले आहे",
      intro: "धन्यवाद, {name}. तुमची विनंती मिळाली आहे, आणि सिद्धेश लवकरच तुमच्या वेळेची पुष्टी करतील.",
      held: "तुमचे {amount} चे पेमेंट राखून ठेवले आहे, कापलेले नाही. सिद्धेश पुष्टी करतील तेव्हाच रक्कम कापली जाईल, {deadline} पर्यंत.",
      ifNot: "ही वेळ त्यांना सोयीची नसेल, तर दुसरी वेळ ठरवण्यासाठी ते तुमच्याशी संपर्क साधतील. आणि त्यांना ती जमणार नसेल, तर राखीव रक्कम आपोआप मोकळी होईल आणि पैसे तुम्हाला परत मिळतील.",
      charged: "तुम्ही {amount} भरले आहेत, आणि सिद्धेश {deadline} पर्यंत पुष्टी करतील.",
      ifNotCharged: "ही वेळ त्यांना सोयीची नसेल, तर दुसरी वेळ ठरवण्यासाठी ते तुमच्याशी संपर्क साधतील. आणि त्यांना ती जमणार नसेल, तर तुमचे सर्व पैसे तुम्हाला परत मिळतील.",
      free: "{offer} मुळे हे मोफत आहे: काहीही भरायचे नाही. सिद्धेश {deadline} पर्यंत पुष्टी करतील.",
      ifNotFree: "ही वेळ त्यांना सोयीची नसेल, तर दुसरी वेळ ठरवण्यासाठी ते तुमच्याशी संपर्क साधतील.",
      button: "तुमचे बुकिंग पाहा",
    },
    confirmed: {
      subject: "पुष्टी झाली: {service}, {date}",
      preview: "Google Meet वर भेटूया.",
      badge: "पुष्टी झाली",
      title: "तुमचे बुकिंग पक्के झाले, {name}",
      intro: "सिद्धेश यांनी तुमच्या सल्ल्याची पुष्टी केली आहे.",
      meet: "वर दिलेल्या वेळी Google Meet वर सामील व्हा. याच लिंकसह कॅलेंडर आमंत्रणही येत आहे.",
      noMeet: "सिद्धेश सत्रापूर्वी तुम्हाला मीटिंगची लिंक पाठवतील.",
      prepare: "तुमचे प्रश्न तयार ठेवा, आणि काही मिनिटे आधी शांत ठिकाणाहून सामील व्हा.",
      button: "Google Meet वर सामील व्हा",
      status: "तुमचे बुकिंग पाहा",
      moved: "ही सिद्धेश यांच्याशी ठरलेली नवी वेळ आहे (तुम्ही आधी {previous} ही वेळ मागितली होती).",
    },
    payLink: {
      subject: "पुष्टीसाठी पेमेंट करा: {service}, {date}",
      preview: "सिद्धेश यांनी तुमच्यासाठी वेळ ठरवली आहे. पुष्टीसाठी पेमेंट करा.",
      badge: "पेमेंट बाकी",
      title: "तुमची वेळ ठरली आहे, {name}",
      intro: "सिद्धेश यांनी तुमच्या सल्ल्याची वेळ ठरवली आहे. पुष्टीसाठी {amount} भरा.",
      deadline: "कृपया {payBy} पर्यंत पेमेंट करा. तोपर्यंत पेमेंट न झाल्यास ही वेळ सोडली जाईल.",
      after: "पेमेंट होताच बुकिंगची पुष्टी होईल आणि तुम्हाला Google Meet लिंक मिळेल.",
      button: "पेमेंट करा आणि पुष्टी करा",
    },
    meetLink: {
      subject: "तुमच्या मीटिंगची लिंक: {service}, {date}",
      preview: "तुमच्या सत्राच्या वेळी Google Meet वर सामील व्हा.",
      badge: "मीटिंग लिंक",
      title: "तुमच्या मीटिंगची लिंक, {name}",
      intro: "सिद्धेश यांच्यासोबतच्या तुमच्या सल्ल्याची Google Meet लिंक ही आहे. वर दिलेल्या वेळी सामील व्हा.",
      prepare: "तुमचे प्रश्न तयार ठेवा, आणि काही मिनिटे आधी शांत ठिकाणाहून सामील व्हा.",
      button: "Google Meet वर सामील व्हा",
      status: "तुमचे बुकिंग पाहा",
    },
    refunded: {
      subject: "रिफंड पाठवला: {service}",
      preview: "{amount} तुम्हाला परत पाठवले जात आहेत.",
      badge: "रिफंड",
      title: "तुमचा रिफंड पाठवला जात आहे",
      intro: "नमस्कार {name}, सिद्धेश यांनी तुमच्या {service} बुकिंगसाठी {amount} परत केले आहेत.",
      note: "त्यांचा संदेश: “{note}”",
      timing: "रक्कम तुम्ही ज्या मार्गाने पेमेंट केले त्याच मार्गाने परत येईल (UPI, कार्ड किंवा बँक). बँकेत दिसायला साधारण 5–7 कामकाजाचे दिवस लागतात.",
      button: "तुमचे बुकिंग पाहा",
    },
    notes: {
      subject: "तुमच्या सत्राच्या नोंदी: {service}",
      preview: "सिद्धेश यांनी तुमच्या सल्ल्याच्या नोंदी पाठवल्या आहेत.",
      badge: "सिद्धेश यांच्याकडून",
      title: "तुमच्या सत्राच्या नोंदी",
      intro: "नमस्कार {name}, सिद्धेश यांनी तुमच्या सल्ल्याच्या नोंदी पाठवल्या आहेत: लक्षात ठेवण्याजोग्या गोष्टी आणि उपाय.",
      files: "या ईमेलसोबत जोडलेल्या फायली: {names}. त्या जपून ठेवण्यासाठी तुमच्या फोन किंवा कॉम्प्युटरवर सेव्ह करा.",
      button: "तुमचे अकाउंट उघडा",
    },
    reminder: {
      subject: "आठवण: {service}, {date}",
      preview: "सिद्धेश यांच्यासोबतचा तुमचा सल्ला लवकरच आहे.",
      badge: "लवकरच",
      title: "लवकरच भेटूया, {name}",
      intro: "सिद्धेश यांच्यासोबतच्या तुमच्या सत्राची ही आठवण.",
      ready: "त्याचा पुरेपूर फायदा घेण्यासाठी तुमचा जन्म तपशील (जन्मतारीख, अचूक वेळ आणि ठिकाण) जवळ ठेवा आणि तुमचे प्रश्न लिहून ठेवा, सर्वात महत्त्वाचा आधी.",
      meet: "काही मिनिटे आधी शांत ठिकाणाहून Google Meet वर सामील व्हा. ते संगणकावर ब्राउझरमध्ये किंवा फोनवर Meet ॲपमध्ये चालते.",
      noMeet: "सिद्धेश सत्रापूर्वी तुम्हाला मीटिंगची लिंक पाठवतील.",
      change: "दुसरी वेळ हवी आहे? शक्य तितक्या लवकर सिद्धेश यांना WhatsApp वर संदेश पाठवा.",
      button: "Google Meet वर सामील व्हा",
      status: "तुमचे बुकिंग पाहा",
      whatsapp: "WhatsApp वर संदेश पाठवा",
      whatsappText: "नमस्कार, माझ्या बुकिंग {reference} च्या वेळेबद्दल.",
    },
    review: {
      subject: "तुमचा सल्ला कसा झाला, {name}?",
      preview: "तुमचे चार शब्द आमच्यासाठी खूप मोलाचे आहेत.",
      badge: "तुमचा अनुभव",
      title: "धन्यवाद, {name}",
      intro: "सिद्धेश यांच्यासोबतच्या सत्राबद्दल धन्यवाद. त्यातून तुम्हाला स्पष्टता मिळाली असेल अशी आशा आहे.",
      ask: "त्याचा उपयोग झाला असेल, तर त्याबद्दल चार शब्द लिहाल का? यासाठी फक्त एक मिनिट लागतो, आणि इतरांना योग्य मार्गदर्शन शोधायला मदत होते.",
      private: "प्रत्येक अभिप्राय दिसण्यापूर्वी सिद्धेश तो स्वतः वाचतात, आणि तुमचा ईमेल किंवा फोन कधीच दाखवला जात नाही.",
      button: "तुमचा अनुभव सांगा",
    },
    moved: {
      subject: "नवी वेळ: {service}, {date}",
      preview: "तुमचे सत्र नव्या वेळी आहे.",
      badge: "नवी वेळ",
      title: "तुमच्या सत्राची वेळ बदलली आहे",
      intro: "सिद्धेश यांच्याशी ठरल्याप्रमाणे तुमचा सल्ला आता {date} रोजी आहे.",
      previous: "आधी तो {previous} रोजी होता.",
      meet: "तुमची Google Meet लिंक तीच राहील, आणि Google तुमचे कॅलेंडर आमंत्रण अपडेट करत आहे.",
      noMeet: "सिद्धेश सत्रापूर्वी तुम्हाला मीटिंगची लिंक पाठवतील.",
      button: "Google Meet वर सामील व्हा",
      status: "तुमचे बुकिंग पाहा",
    },
    declined: {
      subject: "तुमच्या बुकिंगबद्दल: {service}",
      preview: "सिद्धेश यांना ही वेळ जमणार नाही.",
      badge: "पुष्टी झाली नाही",
      title: "सिद्धेश यांना ही वेळ जमणार नाही",
      intro: "क्षमस्व, {name}. सिद्धेश {date} च्या तुमच्या सल्ल्याची पुष्टी करू शकले नाहीत.",
      late: "वेळेत पुष्टी होऊ शकली नाही.",
      note: "त्यांचा संदेश: “{note}”",
      release:
        "तुमच्याकडून कोणतीही रक्कम कापलेली नाही. या बुकिंगसाठी राखून ठेवलेले {amount} पेमेंटनंतर एका दिवसात आपोआप मोकळे होतात; बँकेत दिसायला साधारण 5–7 कामकाजाचे दिवस लागतात.",
      refund: "तुमचे {amount} चे पेमेंट पूर्ण परत केले जात आहे. बँकेत दिसायला साधारण 5–7 कामकाजाचे दिवस लागतात.",
      partRefund: "तुमच्या पेमेंटपैकी {amount} परत केले जात आहेत. बँकेत दिसायला साधारण 5–7 कामकाजाचे दिवस लागतात.",
      noRefund: "या रद्द करण्यात कोणतीही रक्कम परत केली जात नाही. काही प्रश्न असल्यास सिद्धेश यांना संदेश पाठवा.",
      outside: "तुम्ही सिद्धेश यांना थेट दिलेल्या पैशांचा हिशोब ते तुमच्याशी थेट करतील.",
      button: "दुसरी वेळ निवडा",
    },
    cancelled: {
      subject: "रद्द: {service}, {date}",
      preview: "तुमचे बुकिंग रद्द झाले आहे.",
      badge: "रद्द",
      title: "तुमचे बुकिंग रद्द झाले आहे",
      intro: "तुमच्या सांगण्यानुसार {date} चा तुमचा सल्ला रद्द केला आहे.",
      release:
        "तुमच्याकडून कोणतीही रक्कम कापलेली नाही. या बुकिंगसाठी राखून ठेवलेले {amount} पेमेंटनंतर एका दिवसात आपोआप मोकळे होतात; बँकेत दिसायला साधारण 5–7 कामकाजाचे दिवस लागतात.",
      refund:
        "{amount} (तुमच्या पेमेंटच्या {percent}%) ज्या पद्धतीने पेमेंट केले त्याच पद्धतीने परत केले जात आहे. बँकेत दिसायला साधारण 5–7 कामकाजाचे दिवस लागतात.",
      none: "हे सत्राच्या 24 तासांपेक्षा कमी आधी रद्द झाले, त्यामुळे आमच्या परतावा धोरणानुसार कोणताही परतावा मिळत नाही.",
      button: "दुसरी वेळ बुक करा",
    },
    owner: {
      subject: "नवी विनंती: {service}, {date}",
      preview: "{deadline} पर्यंत पुष्टी करा.",
      badge: "पुष्टी करायची आहे",
      title: "नवी बुकिंग विनंती",
      intro: "{name} यांनी खाली दिलेल्या वेळी {service} मागितला आहे. कृपया {deadline} पर्यंत पुष्टी करा, याच वेळी किंवा क्लायंटशी ठरवलेल्या दुसऱ्या वेळी, किंवा नकार द्या.",
      lapseHeld: "त्यानंतर ते आपोआप रद्द होईल आणि क्लायंटचे पैसे मोकळे होतील.",
      lapseCharged: "त्यानंतर ते आपोआप रद्द होईल आणि क्लायंटला सर्व पैसे परत केले जातील.",
      lapseFree: "त्यानंतर ते आपोआप रद्द होईल. {offer} मुळे हे मोफत आहे, त्यामुळे काहीही भरलेले नाही.",
      button: "विनंती उघडा",
      open: "डॅशबोर्ड उघडा",
      taken: "ही वेळ आधीच दुसऱ्या सत्रासाठी पक्की आहे. क्लायंटला फोन करून दुसरी वेळ ठरवा आणि त्या वेळी पुष्टी करा, किंवा नकार द्या.",
      cancelledSubject: "क्लायंटने रद्द केले: {service}, {date}",
      cancelledTitle: "एका क्लायंटने बुकिंग रद्द केले",
      cancelledIntro: "{name} यांनी {date} चे बुकिंग ({service}) रद्द केले आहे.",
      cancelledRefund: "क्लायंटला परत: {amount}.",
      cancelledNone: "हे 24 तासांपेक्षा कमी आधी रद्द झाले, त्यामुळे धोरणानुसार काहीही परत जात नाही.",
      changedSubject: "माहिती बदलली: {service}, {date}",
      changedTitle: "एका क्लायंटने आपली माहिती बदलली",
      changedIntro: "{name} यांनी {date} च्या {service} साठी दिलेली माहिती बदलली आहे. आता त्यांची माहिती:",
      changedButton: "बुकिंग उघडा",
      paidSubject: "पेमेंट मिळाले: {name}, {date}",
      paidTitle: "पेमेंट मिळाले",
      paidIntro: "तुम्ही बुक केलेल्या सत्रासाठी {name} यांनी {amount} भरले. त्याची पुष्टी झाली असून क्लायंटला मीटिंगची माहिती मिळाली आहे.",
    },
    zone: "IST",
    footer: "Vidhilikhit by Nakshatra Astrology · पुसद, महाराष्ट्र",
  },
} as const satisfies Record<"en" | "hi" | "mr", BookingEmailCopy>;
