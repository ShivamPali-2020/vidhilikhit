/**
 * Words of the booking emails, per language. Placeholders: `{name}` (the
 * client's first name), `{service}`, `{date}` (the session), `{deadline}`,
 * `{amount}`, `{percent}`, `{note}`. Keep the three languages in step; the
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
    confirmBy: string;
  };
  received: { subject: string; preview: string; badge: string; title: string; intro: string; held: string; ifNot: string; button: string };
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
    button: string;
  };
  cancelled: { subject: string; preview: string; badge: string; title: string; intro: string; release: string; refund: string; button: string };
  owner: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    button: string;
    /** Link to the account page in the cancellation notice. */
    open: string;
    cancelledSubject: string;
    cancelledTitle: string;
    cancelledIntro: string;
    cancelledRefund: string;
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
      confirmBy: "Confirm by",
    },
    received: {
      subject: "Booking received: {service}",
      preview: "Your time is held. Siddhesh will confirm it soon.",
      badge: "Waiting for Siddhesh",
      title: "Your booking is in",
      intro: "Thank you, {name}. Your time is held, and Siddhesh will confirm it soon.",
      held: "Your payment of {amount} is held, not charged. You're charged only when Siddhesh confirms, by {deadline}.",
      ifNot: "If he can't take this time, the hold is released by itself and the money goes back to you.",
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
      button: "Book another time",
    },
    owner: {
      subject: "New booking: {service}, {date}",
      preview: "Confirm by {deadline}.",
      badge: "To confirm",
      title: "New booking to confirm",
      intro:
        "{name} booked {service}. Please confirm or decline by {deadline}; after that it's declined by itself and the client's money is released.",
      button: "Confirm or decline",
      open: "Open my account",
      cancelledSubject: "Cancelled by the client: {service}, {date}",
      cancelledTitle: "A client cancelled",
      cancelledIntro: "{name} cancelled {service} on {date}.",
      cancelledRefund: "Going back to the client: {amount}.",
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
      confirmBy: "पुष्टि की समय-सीमा",
    },
    received: {
      subject: "बुकिंग मिल गई: {service}",
      preview: "आपका समय रोक लिया गया है। सिद्धेश जल्द ही पुष्टि करेंगे।",
      badge: "सिद्धेश की पुष्टि का इंतज़ार",
      title: "आपकी बुकिंग मिल गई है",
      intro: "धन्यवाद, {name}। आपका समय रोक लिया गया है, और सिद्धेश जल्द ही इसकी पुष्टि करेंगे।",
      held: "आपका {amount} का भुगतान रोका गया है, काटा नहीं गया। राशि तभी कटेगी जब सिद्धेश पुष्टि करेंगे, {deadline} तक।",
      ifNot: "अगर वे यह समय नहीं ले पाते, तो रोक अपने-आप हट जाएगी और पैसा आपको लौट जाएगा।",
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
      button: "दूसरा समय बुक करें",
    },
    owner: {
      subject: "नई बुकिंग: {service}, {date}",
      preview: "{deadline} तक पुष्टि करें।",
      badge: "पुष्टि करनी है",
      title: "पुष्टि के लिए नई बुकिंग",
      intro:
        "{name} ने {service} बुक किया है। कृपया {deadline} तक पुष्टि करें या मना करें; उसके बाद यह अपने-आप रद्द हो जाएगी और क्लाइंट का पैसा छूट जाएगा।",
      button: "पुष्टि करें या मना करें",
      open: "मेरा अकाउंट खोलें",
      cancelledSubject: "क्लाइंट ने रद्द किया: {service}, {date}",
      cancelledTitle: "एक क्लाइंट ने बुकिंग रद्द की",
      cancelledIntro: "{name} ने {date} की बुकिंग ({service}) रद्द कर दी है।",
      cancelledRefund: "क्लाइंट को वापस: {amount}।",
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
      confirmBy: "पुष्टीची अंतिम वेळ",
    },
    received: {
      subject: "बुकिंग मिळाले: {service}",
      preview: "तुमची वेळ राखून ठेवली आहे. सिद्धेश लवकरच पुष्टी करतील.",
      badge: "सिद्धेश यांच्या पुष्टीची प्रतीक्षा",
      title: "तुमचे बुकिंग मिळाले आहे",
      intro: "धन्यवाद, {name}. तुमची वेळ राखून ठेवली आहे, आणि सिद्धेश लवकरच तिची पुष्टी करतील.",
      held: "तुमचे {amount} चे पेमेंट राखून ठेवले आहे, कापलेले नाही. सिद्धेश पुष्टी करतील तेव्हाच रक्कम कापली जाईल, {deadline} पर्यंत.",
      ifNot: "त्यांना ही वेळ जमणार नसेल, तर राखीव रक्कम आपोआप मोकळी होईल आणि पैसे तुम्हाला परत मिळतील.",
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
      button: "दुसरी वेळ बुक करा",
    },
    owner: {
      subject: "नवे बुकिंग: {service}, {date}",
      preview: "{deadline} पर्यंत पुष्टी करा.",
      badge: "पुष्टी करायची आहे",
      title: "पुष्टीसाठी नवे बुकिंग",
      intro:
        "{name} यांनी {service} बुक केले आहे. कृपया {deadline} पर्यंत पुष्टी करा किंवा नकार द्या; त्यानंतर ते आपोआप रद्द होईल आणि क्लायंटचे पैसे मोकळे होतील.",
      button: "पुष्टी करा किंवा नकार द्या",
      open: "माझे अकाउंट उघडा",
      cancelledSubject: "क्लायंटने रद्द केले: {service}, {date}",
      cancelledTitle: "एका क्लायंटने बुकिंग रद्द केले",
      cancelledIntro: "{name} यांनी {date} चे बुकिंग ({service}) रद्द केले आहे.",
      cancelledRefund: "क्लायंटला परत: {amount}.",
    },
    zone: "IST",
    footer: "Vidhilikhit by Nakshatra Astrology · पुसद, महाराष्ट्र",
  },
} as const satisfies Record<"en" | "hi" | "mr", BookingEmailCopy>;
