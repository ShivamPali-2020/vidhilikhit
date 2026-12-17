import type { WeeklyFinding, WeeklyLocale, WeeklyMetric, WeeklyTodo } from "../../../../src/types/weekly.ts";

/**
 * The Monday Insights email's words, in each owner's chosen language
 * (Team page). `{…}` placeholders are filled by `weekly-email.ts`; names
 * (sources, offers) stay as they are. Digits stay Western, as in the
 * booking emails.
 */
export type WeeklyCopy = {
  subject: string;
  testSubject: string;
  preview: string;
  badge: string;
  title: string;
  /** "{range}, against the week before." */
  intro: string;
  metrics: Record<WeeklyMetric, string>;
  up: string;
  down: string;
  same: string;
  fresh: string;
  before: string;
  findingsHeading: string;
  findings: Record<WeeklyFinding["key"], string>;
  quiet: string;
  todosHeading: string;
  todos: Record<WeeklyTodo["key"], string>;
  allClear: string;
  open: string;
  button: string;
  footer: string;
  teamLink: string;
};

export const WEEKLY_COPY: Record<WeeklyLocale, WeeklyCopy> = {
  en: {
    subject: "Your week at Vidhilikhit: {range}",
    testSubject: "[Test] Your week at Vidhilikhit: {range}",
    preview: "{bookings} bookings, {money} in, {visitors} visitors.",
    badge: "Monday summary",
    title: "Last week at a glance",
    intro: "{range}, against the week before.",
    metrics: { bookings: "Bookings", money: "Money in", newClients: "New clients", visitors: "Visitors" },
    up: "▲ {percent}%",
    down: "▼ {percent}%",
    same: "Same as before",
    fresh: "New this week",
    before: "Before: {value}",
    findingsHeading: "What stood out",
    findings: {
      up: "{metric} rose {percent}% to {now} (from {before}).",
      down: "{metric} fell {percent}% to {now} (from {before}).",
      bestBookings: "Your best week for bookings in a year: {count}.",
      bestMoney: "Your best week for money in a year: {money}.",
      source: "{source} brought the most bookings: {count}.",
      offer: "{offer} won the most new clients: {count}.",
      failures: "Payments failed {count} times, against {usual} in a usual week. Worth a look.",
      drifting: "{more} more clients are drifting ({now} now). A message may bring them back.",
    },
    quiet: "A quiet week: no bookings, no money in and no visitors.",
    todosHeading: "To do",
    todos: {
      requests: "Requests waiting to be confirmed: {count}",
      refunds: "Refunds to send by hand: {count}",
      interested: "Interested but didn't book (7 days): {count}",
      ending: "Plans ending in the next 7 days: {count}",
      drifting: "Clients drifting: {count}",
    },
    allClear: "Nothing is waiting on you. Have a good week!",
    open: "Open",
    button: "Open Insights",
    footer: "You get this because the Monday email is on for you.",
    teamLink: "Change it on the Team page",
  },
  hi: {
    subject: "विधिलिखित में आपका सप्ताह: {range}",
    testSubject: "[टेस्ट] विधिलिखित में आपका सप्ताह: {range}",
    preview: "{bookings} बुकिंग, {money} आए, {visitors} विज़िटर।",
    badge: "सोमवार का सारांश",
    title: "पिछला सप्ताह एक नज़र में",
    intro: "{range}, उससे पहले के सप्ताह की तुलना में।",
    metrics: { bookings: "बुकिंग", money: "आई रकम", newClients: "नए क्लाइंट", visitors: "विज़िटर" },
    up: "▲ {percent}%",
    down: "▼ {percent}%",
    same: "पहले जितना ही",
    fresh: "इस सप्ताह नया",
    before: "पहले: {value}",
    findingsHeading: "खास बातें",
    findings: {
      up: "{metric} {percent}% बढ़कर {now} हुए (पहले {before})।",
      down: "{metric} {percent}% घटकर {now} हुए (पहले {before})।",
      bestBookings: "साल भर में बुकिंग का सबसे अच्छा सप्ताह: {count}।",
      bestMoney: "साल भर में आमदनी का सबसे अच्छा सप्ताह: {money}।",
      source: "सबसे ज़्यादा बुकिंग {source} से आईं: {count}।",
      offer: "{offer} से सबसे ज़्यादा नए क्लाइंट मिले: {count}।",
      failures: "पेमेंट {count} बार नाकाम हुए, आम सप्ताह में {usual}। एक बार देख लें।",
      drifting: "{more} और क्लाइंट दूर हो रहे हैं (अब {now})। एक संदेश उन्हें वापस ला सकता है।",
    },
    quiet: "शांत सप्ताह: न कोई बुकिंग, न रकम, न विज़िटर।",
    todosHeading: "करने के काम",
    todos: {
      requests: "पुष्टि के इंतज़ार में अनुरोध: {count}",
      refunds: "हाथ से भेजने वाले रिफंड: {count}",
      interested: "रुचि दिखाई पर बुक नहीं किया (7 दिन): {count}",
      ending: "अगले 7 दिनों में ख़त्म होने वाले प्लान: {count}",
      drifting: "दूर हो रहे क्लाइंट: {count}",
    },
    allClear: "आपके लिए कुछ भी इंतज़ार में नहीं है। सप्ताह शुभ हो!",
    open: "खोलें",
    button: "Insights खोलें",
    footer: "आपको यह इसलिए मिला क्योंकि आपके लिए सोमवार का ईमेल चालू है।",
    teamLink: "Team पेज पर बदलें",
  },
  mr: {
    subject: "विधिलिखितमधील तुमचा आठवडा: {range}",
    testSubject: "[चाचणी] विधिलिखितमधील तुमचा आठवडा: {range}",
    preview: "{bookings} बुकिंग, {money} आले, {visitors} भेट देणारे.",
    badge: "सोमवारचा सारांश",
    title: "मागचा आठवडा एका नजरेत",
    intro: "{range}, त्याआधीच्या आठवड्याच्या तुलनेत.",
    metrics: { bookings: "बुकिंग", money: "आलेली रक्कम", newClients: "नवीन क्लायंट", visitors: "भेट देणारे" },
    up: "▲ {percent}%",
    down: "▼ {percent}%",
    same: "आधीइतकेच",
    fresh: "या आठवड्यात नवीन",
    before: "आधी: {value}",
    findingsHeading: "ठळक गोष्टी",
    findings: {
      up: "{metric} {percent}% वाढून {now} झाले (आधी {before}).",
      down: "{metric} {percent}% कमी होऊन {now} झाले (आधी {before}).",
      bestBookings: "वर्षभरातील बुकिंगचा सर्वोत्तम आठवडा: {count}.",
      bestMoney: "वर्षभरातील उत्पन्नाचा सर्वोत्तम आठवडा: {money}.",
      source: "सर्वाधिक बुकिंग {source} कडून आल्या: {count}.",
      offer: "{offer} मुळे सर्वाधिक नवीन क्लायंट मिळाले: {count}.",
      failures: "पेमेंट {count} वेळा अयशस्वी झाले, साधारण आठवड्यात {usual}. एकदा पाहून घ्या.",
      drifting: "आणखी {more} क्लायंट दूर जात आहेत (आता {now}). एक संदेश त्यांना परत आणू शकतो.",
    },
    quiet: "शांत आठवडा: ना बुकिंग, ना रक्कम, ना भेट देणारे.",
    todosHeading: "करायची कामे",
    todos: {
      requests: "पुष्टीच्या प्रतीक्षेतील विनंत्या: {count}",
      refunds: "हाताने पाठवायचे रिफंड: {count}",
      interested: "रस दाखवला पण बुक केले नाही (7 दिवस): {count}",
      ending: "पुढच्या 7 दिवसांत संपणारे प्लॅन: {count}",
      drifting: "दूर जाणारे क्लायंट: {count}",
    },
    allClear: "तुमच्यासाठी काहीही प्रतीक्षेत नाही. आठवडा छान जावो!",
    open: "उघडा",
    button: "Insights उघडा",
    footer: "तुमच्यासाठी सोमवारचा ईमेल चालू आहे म्हणून तुम्हाला हा मिळाला.",
    teamLink: "Team पेजवर बदला",
  },
};
