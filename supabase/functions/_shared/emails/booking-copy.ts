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
    /** Confirmed at another time than the client asked for. */
    moved: string;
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
      preview: "Your request is in. Siddhesh will confirm your time soon.",
      badge: "Waiting for Siddhesh",
      title: "Your booking is in",
      intro: "Thank you, {name}. Your request is in, and Siddhesh will confirm your time soon.",
      held: "Your payment of {amount} is held, not charged. You're charged only when Siddhesh confirms, by {deadline}.",
      ifNot: "If this time doesn't suit him, he'll get in touch to agree another. Or, if he can't take it, the hold is released by itself and the money goes back to you.",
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
      intro:
        "{name} asked for {service} at the time below. Please confirm it, at this time or another you agree with them, or decline by {deadline}. After that it's declined by itself and the client's money is released.",
      button: "Open the request",
      open: "Open the dashboard",
      taken: "This time is already confirmed for another session. Call the client to agree another time and confirm it at that time, or decline.",
      cancelledSubject: "Cancelled by the client: {service}, {date}",
      cancelledTitle: "A client cancelled",
      cancelledIntro: "{name} cancelled {service} on {date}.",
      cancelledRefund: "Going back to the client: {amount}.",
      cancelledNone: "It was less than 24 hours before, so nothing goes back under the policy.",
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
      preview: "आपका अनुरोध मिल गया है। सिद्धेश जल्द ही समय की पुष्टि करेंगे।",
      badge: "सिद्धेश की पुष्टि का इंतज़ार",
      title: "आपकी बुकिंग मिल गई है",
      intro: "धन्यवाद, {name}। आपका अनुरोध मिल गया है, और सिद्धेश जल्द ही आपके समय की पुष्टि करेंगे।",
      held: "आपका {amount} का भुगतान रोका गया है, काटा नहीं गया। राशि तभी कटेगी जब सिद्धेश पुष्टि करेंगे, {deadline} तक।",
      ifNot: "अगर यह समय उनके लिए ठीक न हो, तो वे दूसरा समय तय करने के लिए आपसे संपर्क करेंगे। और अगर वे इसे नहीं ले पाते, तो रोक अपने-आप हट जाएगी और पैसा आपको लौट जाएगा।",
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
      intro:
        "{name} ने नीचे दिए समय पर {service} माँगा है। कृपया {deadline} तक पुष्टि करें, इसी समय पर या क्लाइंट के साथ तय किए दूसरे समय पर, या मना करें। उसके बाद यह अपने-आप रद्द हो जाएगा और क्लाइंट का पैसा छूट जाएगा।",
      button: "अनुरोध खोलें",
      open: "डैशबोर्ड खोलें",
      taken: "यह समय पहले से किसी दूसरे सत्र के लिए पक्का है। क्लाइंट को फ़ोन करके दूसरा समय तय करें और उसी समय पर पुष्टि करें, या मना करें।",
      cancelledSubject: "क्लाइंट ने रद्द किया: {service}, {date}",
      cancelledTitle: "एक क्लाइंट ने बुकिंग रद्द की",
      cancelledIntro: "{name} ने {date} की बुकिंग ({service}) रद्द कर दी है।",
      cancelledRefund: "क्लाइंट को वापस: {amount}।",
      cancelledNone: "यह 24 घंटे से कम पहले रद्द हुआ, इसलिए नीति के अनुसार कुछ भी वापस नहीं होगा।",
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
      preview: "तुमची विनंती मिळाली आहे. सिद्धेश लवकरच वेळेची पुष्टी करतील.",
      badge: "सिद्धेश यांच्या पुष्टीची प्रतीक्षा",
      title: "तुमचे बुकिंग मिळाले आहे",
      intro: "धन्यवाद, {name}. तुमची विनंती मिळाली आहे, आणि सिद्धेश लवकरच तुमच्या वेळेची पुष्टी करतील.",
      held: "तुमचे {amount} चे पेमेंट राखून ठेवले आहे, कापलेले नाही. सिद्धेश पुष्टी करतील तेव्हाच रक्कम कापली जाईल, {deadline} पर्यंत.",
      ifNot: "ही वेळ त्यांना सोयीची नसेल, तर दुसरी वेळ ठरवण्यासाठी ते तुमच्याशी संपर्क साधतील. आणि त्यांना ती जमणार नसेल, तर राखीव रक्कम आपोआप मोकळी होईल आणि पैसे तुम्हाला परत मिळतील.",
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
      intro:
        "{name} यांनी खाली दिलेल्या वेळी {service} मागितला आहे. कृपया {deadline} पर्यंत पुष्टी करा, याच वेळी किंवा क्लायंटशी ठरवलेल्या दुसऱ्या वेळी, किंवा नकार द्या. त्यानंतर ते आपोआप रद्द होईल आणि क्लायंटचे पैसे मोकळे होतील.",
      button: "विनंती उघडा",
      open: "डॅशबोर्ड उघडा",
      taken: "ही वेळ आधीच दुसऱ्या सत्रासाठी पक्की आहे. क्लायंटला फोन करून दुसरी वेळ ठरवा आणि त्या वेळी पुष्टी करा, किंवा नकार द्या.",
      cancelledSubject: "क्लायंटने रद्द केले: {service}, {date}",
      cancelledTitle: "एका क्लायंटने बुकिंग रद्द केले",
      cancelledIntro: "{name} यांनी {date} चे बुकिंग ({service}) रद्द केले आहे.",
      cancelledRefund: "क्लायंटला परत: {amount}.",
      cancelledNone: "हे 24 तासांपेक्षा कमी आधी रद्द झाले, त्यामुळे धोरणानुसार काहीही परत जात नाही.",
    },
    zone: "IST",
    footer: "Vidhilikhit by Nakshatra Astrology · पुसद, महाराष्ट्र",
  },
} as const satisfies Record<"en" | "hi" | "mr", BookingEmailCopy>;
