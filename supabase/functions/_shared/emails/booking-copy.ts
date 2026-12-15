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
  /** A link that isn't Google Meet (Siddhesh pasted or changed it): the button ("{platform}" in `buttonOn`), and the lines said instead of Google Meet's. */
  joinOther: { button: string; buttonOn: string; line: string; intro: string; same: string };
  /** A booking paid with a plan's credit: the client's and the team's lines (`{plan}`). */
  plan: {
    fact: string;
    value: string;
    received: string;
    ifNot: string;
    owner: string;
    back: string;
    ownerBack: string;
  };
  /** A plan given to (or bought by) a client: `{plan}`, `{start}`, `{end}`, `{amount}`, `{email}`, `{count}`, `{services}`. */
  subscription: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    assigned: string;
    bought: string;
    includes: string;
    line: string;
    pool: string;
    valid: string;
    how: string;
    /** When a credit is used, and that it comes back. */
    rule: string;
    renew: string;
    note: string;
    button: string;
    factPlan: string;
    factStarts: string;
    factEnds: string;
    factConsultations: string;
    factGot: string;
    factPayment: string;
    paymentPaid: string;
    paymentGift: string;
    gotAssigned: string;
    gotBought: string;
  };
  /** A subscription's expiry emails (`{plan}`, `{date}`, `{count}`). */
  planNotice: {
    endingSubject: string;
    endingPreview: string;
    endingBadge: string;
    endingTitle: string;
    endingIntro: string;
    endingLeft: string;
    endingRenew: string;
    nudgeSubject: string;
    nudgePreview: string;
    nudgeBadge: string;
    nudgeTitle: string;
    nudgeIntro: string;
    nudgeHow: string;
    endedSubject: string;
    endedPreview: string;
    endedBadge: string;
    endedTitle: string;
    endedIntro: string;
    endedRenew: string;
    button: string;
    renewButton: string;
  };
  /** Siddhesh changed a session's meeting link. */
  meetChanged: { subject: string; preview: string; badge: string; title: string; intro: string; prepare: string; status: string };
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
  /**
   * Siddhesh added them as a client (the dashboard's Add client, when he asks
   * to email them): `{name}` first name, `{email}` the address to sign in with.
   */
  clientAdded: { subject: string; preview: string; badge: string; title: string; intro: string; account: string; how: string; button: string; factEmail: string };
  /**
   * Credits given without a plan (a credit pack): the email when they're
   * given, and its expiry emails. `{plan}` is the pack's label (or
   * `defaultName`); `{start}`, `{end}`, `{date}`, `{count}`, `{email}`, `{name}`.
   */
  credits: {
    defaultName: string;
    subject: string;
    preview: string;
    badge: string;
    title: string;
    given: string;
    how: string;
    button: string;
    /** Only when Siddhesh named the credits. */
    factName: string;
    endingSubject: string;
    endingPreview: string;
    endingTitle: string;
    endingIntro: string;
    endingMore: string;
    nudgeSubject: string;
    nudgePreview: string;
    nudgeIntro: string;
    endedSubject: string;
    endedPreview: string;
    endedBadge: string;
    endedTitle: string;
    endedIntro: string;
    endedMore: string;
    endedButton: string;
    /** A payment link for credits (`{name}`, `{amount}`, `{start}`, `{end}`, `{deadline}`, `{email}`). */
    linkSubject: string;
    linkPreview: string;
    linkBadge: string;
    linkTitle: string;
    linkIntro: string;
    linkPay: string;
    linkAfter: string;
    linkButton: string;
    factAmount: string;
    factPayBy: string;
    /** To the owners when a link is paid (`{name}`, `{plan}`, `{amount}`). */
    ownerPaidSubject: string;
    ownerPaidTitle: string;
    ownerPaidIntro: string;
    ownerPaidButton: string;
  };
  /**
   * A payment that didn't go through and wasn't paid within an hour
   * (`{name}`, `{what}`, `{when}`, `{deadline}`, `{tries}`, `{reason}`): one
   * email to the client with a way to try again, and one to the owners.
   */
  trouble: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    money: string;
    /** What's still open: a link to pay by a time, a time still free to book again (or, when it's gone, other times), or a plan still there. */
    openLink: string;
    openTime: string;
    openAnother: string;
    openPlan: string;
    help: string;
    button: string;
    whatsapp: string;
    whatsappText: string;
    /** Credits without a name. */
    credits: string;
    factFor: string;
    factWhen: string;
    factPayBy: string;
    ownerSubject: string;
    ownerTitle: string;
    ownerIntro: string;
    ownerEmailed: string;
    ownerButton: string;
    factTries: string;
    factLast: string;
    /** The kinds of problem, as the dashboard names them. */
    categories: Record<"wrong_pin" | "balance" | "declined" | "cancelled" | "timed_out" | "limit" | "gateway" | "closed" | "not_opened" | "other", string>;
  };
  /**
   * A refund Siddhesh sent by hand and recorded (`{name}`, `{amount}`,
   * `{day}`, `{service}` or `{plan}`, `{note}`): to the client, for a booking
   * or a plan. With the reference when he gave one.
   */
  refundSent: {
    subject: string;
    planSubject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    planIntro: string;
    /** The plan ended with the refund. */
    cancelled: string;
    note: string;
    timing: string;
    timingNoReference: string;
    factAmount: string;
    factDay: string;
    factHow: string;
    factReference: string;
    /** How it went back (`refunds.via`). */
    vias: Record<"gateway" | "upi" | "bank_transfer" | "cash" | "card" | "other", string>;
    button: string;
    planButton: string;
  };
  /**
   * To the owners: a gateway didn't take a refund the site owed, so it's to
   * send by hand (`{name}`, `{amount}`, `{service}`, `{gateway}`).
   */
  byHand: {
    subject: string;
    preview: string;
    badge: string;
    title: string;
    intro: string;
    how: string;
    factAmount: string;
    factWhy: string;
    factSaid: string;
    factGateway: string;
    factOrder: string;
    factPayment: string;
    /** Why the refund was owed (`refunds.reason`). */
    reasons: Record<"declined" | "client_cancelled" | "owner_cancelled" | "owner_refund" | "time_taken" | "other", string>;
    button: string;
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
    joinOther: {
      button: "Join the meeting",
      buttonOn: "Join {platform}",
      line: "Join with the link below at the time above, from a quiet place a few minutes early.",
      intro: "Here is the meeting link for your consultation with Siddhesh. Join at the time above.",
      same: "Your meeting link stays the same.",
    },
    plan: {
      fact: "Paid with",
      value: "1 credit of your {plan}",
      received: "It's covered by your {plan}: one credit is set aside for it, so there's nothing to pay. Siddhesh will confirm by {deadline}.",
      ifNot: "If this time doesn't suit him, he'll get in touch to agree another. If it can't go ahead, the credit goes back to your plan.",
      owner: "It's paid with a credit of their {plan}. If you decline it or don't confirm in time, the credit goes back to them.",
      back: "The credit is back in your {plan}, ready to use for another time.",
      ownerBack: "The credit went back to their {plan}.",
    },
    subscription: {
      subject: "Your {plan} is ready",
      preview: "Your consultations with Siddhesh, ready to book.",
      badge: "Your plan",
      title: "Welcome to your {plan}, {name}",
      assigned: "Siddhesh has set up your {plan}. Here is everything it includes.",
      bought: "Thank you for choosing the {plan}. Here is everything it includes.",
      includes: "What's included",
      line: "{count} × {services}",
      pool: "{count} of any of: {services}",
      valid: "It runs from {start} to {end}. Book your sessions for any time before it ends.",
      how: "To book, sign in on the website with this email ({email}) and open your account. Each consultation in your plan has its own Book button, with nothing to pay.",
      rule: "A credit is used only once Siddhesh confirms the time. If he can't, or the session is cancelled, it comes back to you.",
      renew: "You can renew from 30 days before it ends; a renewed plan starts the day after this one, so nothing is lost.",
      note: "His note: “{note}”",
      button: "Open my plan",
      factPlan: "Plan",
      factStarts: "Starts",
      factEnds: "Valid until",
      factConsultations: "Consultations",
      factGot: "Given",
      factPayment: "Payment",
      paymentPaid: "{amount}, paid",
      paymentGift: "A gift from Siddhesh",
      gotAssigned: "{date}, by Siddhesh",
      gotBought: "{date}, bought online",
    },
    planNotice: {
      endingSubject: "Your {plan} ends on {date}",
      endingPreview: "A little while left on your plan.",
      endingBadge: "Ending soon",
      endingTitle: "Your {plan} is ending, {name}",
      endingIntro: "Your {plan} runs until {date}. There's still time to use it.",
      endingLeft: "You have {count} session(s) left on it.",
      endingRenew: "When it ends, you can renew it and carry on. A renewed plan starts the day after this one, so nothing is lost.",
      nudgeSubject: "You still have sessions on your {plan}",
      nudgePreview: "Book them before your plan ends.",
      nudgeBadge: "A reminder",
      nudgeTitle: "Don't miss your sessions, {name}",
      nudgeIntro: "You have {count} session(s) left on your {plan}, and it runs until {date}.",
      nudgeHow: "Sign in and open your account to book them - each is already covered, with nothing to pay.",
      endedSubject: "Your {plan} has ended",
      endedPreview: "Thank you for being with Siddhesh.",
      endedBadge: "Plan ended",
      endedTitle: "Your {plan} has ended, {name}",
      endedIntro: "Your {plan} ended on {date}, so it can't be used for new bookings now.",
      endedRenew: "If it helped, you can start again: renew your plan or choose another, and carry on with Siddhesh.",
      button: "Open my plan",
      renewButton: "See plans",
    },
    meetChanged: {
      subject: "New meeting link: {service}, {date}",
      preview: "Please use this new link for your session.",
      badge: "New meeting link",
      title: "Your meeting link has changed, {name}",
      intro: "Siddhesh has changed the meeting link for your consultation. Please use this new one; the earlier link won't be used.",
      prepare: "Your time stays the same. Keep your questions ready, and join a few minutes early.",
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
    clientAdded: {
      subject: "Siddhesh has added you as a client",
      preview: "Your bookings, plans and session notes, in one place.",
      badge: "Welcome",
      title: "Namaste {name}",
      intro: "Siddhesh has added you as a client of Vidhilikhit, so your consultations with him are kept together for you.",
      account: "Sign in with this email to see your bookings, any plan he gives you and the notes he shares after a session, and to book your next consultation.",
      how: "There's no password: we email you a sign-in code, or you can continue with Google if this is your Gmail address.",
      button: "Sign in",
      factEmail: "Sign in with",
    },
    credits: {
      defaultName: "Session credits",
      subject: "Siddhesh has added sessions for you",
      preview: "Your consultations with Siddhesh, ready to book.",
      badge: "Your credits",
      title: "Sessions for you, {name}",
      given: "Siddhesh has added these sessions for you, to use from {start} to {end}.",
      how: "To book, sign in on the website with this email ({email}) and open your account. Each consultation has its own Book button, with nothing to pay.",
      button: "Open my account",
      factName: "Name",
      endingSubject: "Your sessions can be used until {date}",
      endingPreview: "A little while left to book them.",
      endingTitle: "Your sessions end soon, {name}",
      endingIntro: "Your {plan} can be used until {date}.",
      endingMore: "If you'd like more sessions after that, just message Siddhesh.",
      nudgeSubject: "You still have sessions to book",
      nudgePreview: "Book them before they end.",
      nudgeIntro: "You have {count} session(s) left in your {plan}, usable until {date}.",
      endedSubject: "Your credits have ended",
      endedPreview: "Thank you for being with Siddhesh.",
      endedBadge: "Ended",
      endedTitle: "Your credits have ended, {name}",
      endedIntro: "Your {plan} could be used until {date}, so they can't be used for new bookings now.",
      endedMore: "If you'd like more sessions, message Siddhesh or see his consultations.",
      endedButton: "See consultations",
      linkSubject: "Sessions with Siddhesh, yours once you pay",
      linkPreview: "Pay {amount} to have your sessions.",
      linkBadge: "Payment link",
      linkTitle: "Sessions for you, {name}",
      linkIntro: "Siddhesh has set aside these sessions for you. Once you pay, they're yours to use from {start} to {end}.",
      linkPay: "Pay {amount} by {deadline} with the button below. The link stops working after that.",
      linkAfter: "Once it's paid, we'll email you. Then sign in on the website with this email ({email}) and book from your account, with nothing more to pay.",
      linkButton: "Pay {amount}",
      factAmount: "To pay",
      factPayBy: "Pay by",
      ownerPaidSubject: "Paid: {name}, {plan}",
      ownerPaidTitle: "Credits paid for",
      ownerPaidIntro: "{name} paid {amount} for {plan}. The credits are theirs now, and they've been emailed.",
      ownerPaidButton: "Open the credits",
    },
    trouble: {
      subject: "Your payment didn't go through",
      preview: "{what} is still waiting for you. Try again, or message Siddhesh on WhatsApp.",
      badge: "Payment",
      title: "Having trouble paying, {name}?",
      intro: "Your payment for {what} didn't go through, so nothing has been booked yet.",
      money: "If money left your account for a try that failed, your bank sends it back by itself, usually within a few working days.",
      openLink: "It's still waiting for you: you can pay until {deadline}.",
      openTime: "The time you chose, {when}, is still free. You can book it again whenever you're ready.",
      openAnother: "The time you chose, {when}, isn't open any more, but other times are. Choose one that suits you whenever you're ready.",
      openPlan: "It's still here for you whenever you're ready.",
      help: "If it keeps failing, try another UPI app or a card, or message Siddhesh on WhatsApp and he'll help you.",
      button: "Try again",
      whatsapp: "Message on WhatsApp",
      whatsappText: "Hello, I tried to pay for {what} on the website but the payment didn't go through.",
      credits: "your session credits",
      factFor: "For",
      factWhen: "Time",
      factPayBy: "Pay by",
      ownerSubject: "{name} couldn't pay for {what}",
      ownerTitle: "A payment didn't go through",
      ownerIntro: "{name} tried to pay for {what} and hasn't paid in the hour since.",
      ownerEmailed: "We've emailed them a link to try again. You may want to message them too.",
      ownerButton: "Open Payment problems",
      factTries: "Tries",
      factLast: "Last problem",
      categories: {
        wrong_pin: "Wrong PIN or OTP",
        balance: "Not enough balance",
        declined: "Bank declined",
        cancelled: "Cancelled in the payment app",
        timed_out: "Timed out",
        limit: "Over a limit",
        gateway: "Gateway problem",
        closed: "Closed without paying",
        not_opened: "Payment window didn't open",
        other: "Other",
      },
    },
    refundSent: {
      subject: "Refund sent: {service}",
      planSubject: "Refund sent: {plan}",
      preview: "{amount} was sent back to you on {day}.",
      badge: "Refund",
      title: "Your refund has been sent",
      intro: "Namaste {name}, Siddhesh sent you a refund of {amount} on {day} for your {service} booking.",
      planIntro: "Namaste {name}, Siddhesh sent you a refund of {amount} on {day} for your {plan}.",
      cancelled: "Your {plan} has ended, so it can't be used for new bookings. Sessions already booked with it go ahead as planned.",
      note: "His note: “{note}”",
      timing: "Banks usually show it within 5–7 working days. If you don't see it by then, give your bank the reference below.",
      timingNoReference: "Banks usually show it within 5–7 working days.",
      factAmount: "Refund",
      factDay: "Sent on",
      factHow: "How",
      factReference: "Reference",
      vias: {
        gateway: "Back the way you paid",
        upi: "UPI",
        bank_transfer: "Bank transfer",
        cash: "Cash",
        card: "Card",
        other: "Other",
      },
      button: "See your booking",
      planButton: "See your plans",
    },
    byHand: {
      subject: "To refund by hand: {name}, {amount}",
      preview: "{gateway} didn't take the refund. Send it yourself, then mark it as refunded.",
      badge: "Refund by hand",
      title: "A refund to send by hand",
      intro: "{gateway} didn't take the refund of {amount} for {name}'s {service} booking, so nothing has gone back yet. The booking has gone ahead as planned, and the client has been told their refund is on its way.",
      how: "Refund it on {gateway}'s dashboard (or by UPI or bank transfer), then open the booking and press Mark as refunded, with the day and the reference. The client is emailed when you do.",
      factAmount: "To refund",
      factWhy: "Why",
      factSaid: "{gateway} said",
      factGateway: "Gateway",
      factOrder: "Order ID",
      factPayment: "Payment ID",
      reasons: {
        declined: "Request declined",
        client_cancelled: "Cancelled by the client",
        owner_cancelled: "Session cancelled",
        owner_refund: "Refund from the dashboard",
        time_taken: "Paid after the time was taken",
        other: "Refund owed",
      },
      button: "Open the booking",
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
    joinOther: {
      button: "मीटिंग से जुड़ें",
      buttonOn: "{platform} से जुड़ें",
      line: "ऊपर दिए समय पर नीचे दिए लिंक से, कुछ मिनट पहले किसी शांत जगह से जुड़ें।",
      intro: "सिद्धेश के साथ आपके परामर्श का मीटिंग लिंक यह रहा। ऊपर दिए समय पर जुड़ें।",
      same: "आपका मीटिंग लिंक वही रहेगा।",
    },
    plan: {
      fact: "भुगतान",
      value: "आपके {plan} का 1 क्रेडिट",
      received: "यह आपके {plan} में शामिल है: इसके लिए एक क्रेडिट अलग रखा गया है, इसलिए कुछ भी देना नहीं है। सिद्धेश जी {deadline} तक पुष्टि करेंगे।",
      ifNot: "अगर यह समय उनके लिए ठीक न हो, तो वे दूसरा समय तय करने के लिए संपर्क करेंगे। अगर यह नहीं हो पाया, तो क्रेडिट आपके प्लान में वापस आ जाएगा।",
      owner: "यह उनके {plan} के एक क्रेडिट से है। अगर आप इसे अस्वीकार करें या समय पर पुष्टि न करें, तो क्रेडिट उन्हें वापस मिल जाएगा।",
      back: "क्रेडिट आपके {plan} में वापस आ गया है, किसी और समय के लिए तैयार।",
      ownerBack: "क्रेडिट उनके {plan} में वापस चला गया।",
    },
    subscription: {
      subject: "आपका {plan} तैयार है",
      preview: "सिद्धेश जी के साथ आपके परामर्श, बुक करने के लिए तैयार।",
      badge: "आपका प्लान",
      title: "आपके {plan} में स्वागत है, {name}",
      assigned: "सिद्धेश जी ने आपका {plan} शुरू कर दिया है। इसमें क्या-क्या शामिल है, यह रहा।",
      bought: "{plan} चुनने के लिए धन्यवाद। इसमें क्या-क्या शामिल है, यह रहा।",
      includes: "इसमें शामिल",
      line: "{count} × {services}",
      pool: "इनमें से कोई भी {count}: {services}",
      valid: "यह {start} से {end} तक चलेगा। इसके खत्म होने से पहले किसी भी समय अपने सत्र बुक करें।",
      how: "बुक करने के लिए, वेबसाइट पर इसी ईमेल ({email}) से साइन इन करें और अपना खाता खोलें। प्लान के हर परामर्श का अपना बुक बटन है, बिना किसी भुगतान के।",
      rule: "क्रेडिट तभी लगता है जब सिद्धेश जी समय की पुष्टि करें। अगर वे न कर सकें या सत्र रद्द हो, तो यह आपको वापस मिल जाता है।",
      renew: "खत्म होने से 30 दिन पहले से आप इसे नवीनीकृत कर सकते हैं; नया प्लान इसके अगले दिन से शुरू होगा, इसलिए कुछ भी नहीं खोता।",
      note: "उनका संदेश: “{note}”",
      button: "मेरा प्लान खोलें",
      factPlan: "प्लान",
      factStarts: "शुरुआत",
      factEnds: "वैध तक",
      factConsultations: "परामर्श",
      factGot: "दिया गया",
      factPayment: "भुगतान",
      paymentPaid: "{amount}, भुगतान किया गया",
      paymentGift: "सिद्धेश जी की ओर से उपहार",
      gotAssigned: "{date}, सिद्धेश जी द्वारा",
      gotBought: "{date}, ऑनलाइन खरीदा",
    },
    planNotice: {
      endingSubject: "आपका {plan} {date} को समाप्त होगा",
      endingPreview: "आपके प्लान में थोड़ा समय बाकी है।",
      endingBadge: "जल्द समाप्त",
      endingTitle: "आपका {plan} समाप्त हो रहा है, {name}",
      endingIntro: "आपका {plan} {date} तक चलेगा। इसे इस्तेमाल करने का समय अब भी है।",
      endingLeft: "इसमें आपके {count} सत्र बाकी हैं।",
      endingRenew: "समाप्त होने पर आप इसे नवीनीकृत करके जारी रख सकते हैं। नया प्लान इसके अगले दिन से शुरू होगा, इसलिए कुछ नहीं खोता।",
      nudgeSubject: "आपके {plan} में अब भी सत्र बाकी हैं",
      nudgePreview: "प्लान समाप्त होने से पहले इन्हें बुक करें।",
      nudgeBadge: "याद दिलाना",
      nudgeTitle: "अपने सत्र न चूकें, {name}",
      nudgeIntro: "आपके {plan} में {count} सत्र बाकी हैं, और यह {date} तक चलेगा।",
      nudgeHow: "साइन इन करके अपना खाता खोलें और इन्हें बुक करें - हर एक पहले से कवर है, कुछ देना नहीं है।",
      endedSubject: "आपका {plan} समाप्त हो गया",
      endedPreview: "सिद्धेश जी के साथ रहने के लिए धन्यवाद।",
      endedBadge: "प्लान समाप्त",
      endedTitle: "आपका {plan} समाप्त हो गया, {name}",
      endedIntro: "आपका {plan} {date} को समाप्त हो गया, इसलिए अब इससे नई बुकिंग नहीं हो सकती।",
      endedRenew: "अगर यह उपयोगी रहा, तो फिर से शुरू करें: अपना प्लान नवीनीकृत करें या दूसरा चुनें, और सिद्धेश जी के साथ जारी रखें।",
      button: "मेरा प्लान खोलें",
      renewButton: "प्लान देखें",
    },
    meetChanged: {
      subject: "नया मीटिंग लिंक: {service}, {date}",
      preview: "कृपया अपने सत्र के लिए यह नया लिंक इस्तेमाल करें।",
      badge: "नया मीटिंग लिंक",
      title: "आपका मीटिंग लिंक बदल गया है, {name}",
      intro: "सिद्धेश ने आपके परामर्श का मीटिंग लिंक बदल दिया है। कृपया यह नया लिंक इस्तेमाल करें; पहले वाला लिंक काम में नहीं आएगा।",
      prepare: "आपका समय वही है। अपने प्रश्न तैयार रखें और कुछ मिनट पहले जुड़ें।",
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
    clientAdded: {
      subject: "सिद्धेश जी ने आपको क्लाइंट के रूप में जोड़ा है",
      preview: "आपकी बुकिंग, प्लान और सत्र के नोट्स, एक ही जगह।",
      badge: "स्वागत है",
      title: "नमस्ते {name}",
      intro: "सिद्धेश जी ने आपको Vidhilikhit के क्लाइंट के रूप में जोड़ा है, ताकि उनके साथ आपके परामर्श आपके लिए एक जगह रहें।",
      account: "अपनी बुकिंग, उनके द्वारा दिया गया कोई भी प्लान और सत्र के बाद साझा किए गए नोट्स देखने के लिए, और अगला परामर्श बुक करने के लिए इसी ईमेल से साइन इन करें।",
      how: "कोई पासवर्ड नहीं है: हम आपको साइन-इन कोड ईमेल करते हैं, या यह आपका Gmail पता हो तो Google से आगे बढ़ें।",
      button: "साइन इन करें",
      factEmail: "इस ईमेल से साइन इन करें",
    },
    credits: {
      defaultName: "सत्र क्रेडिट",
      subject: "सिद्धेश जी ने आपके लिए सत्र जोड़े हैं",
      preview: "सिद्धेश जी के साथ आपके परामर्श, बुक करने के लिए तैयार।",
      badge: "आपके क्रेडिट",
      title: "आपके लिए सत्र, {name}",
      given: "सिद्धेश जी ने आपके लिए ये सत्र जोड़े हैं, जिनका उपयोग आप {start} से {end} तक कर सकते हैं।",
      how: "बुक करने के लिए, वेबसाइट पर इसी ईमेल ({email}) से साइन इन करें और अपना खाता खोलें। हर परामर्श का अपना बुक बटन है, बिना किसी भुगतान के।",
      button: "मेरा खाता खोलें",
      factName: "नाम",
      endingSubject: "आपके सत्र {date} तक उपयोग किए जा सकते हैं",
      endingPreview: "इन्हें बुक करने के लिए थोड़ा समय बाकी है।",
      endingTitle: "आपके सत्र जल्द समाप्त होंगे, {name}",
      endingIntro: "आपके {plan} का उपयोग {date} तक किया जा सकता है।",
      endingMore: "उसके बाद और सत्र चाहिए हों, तो बस सिद्धेश जी को संदेश करें।",
      nudgeSubject: "आपके पास अभी भी बुक करने के लिए सत्र हैं",
      nudgePreview: "समाप्त होने से पहले इन्हें बुक करें।",
      nudgeIntro: "आपके {plan} में {count} सत्र बाकी हैं, जिनका उपयोग {date} तक हो सकता है।",
      endedSubject: "आपके क्रेडिट समाप्त हो गए हैं",
      endedPreview: "सिद्धेश जी के साथ रहने के लिए धन्यवाद।",
      endedBadge: "समाप्त",
      endedTitle: "आपके क्रेडिट समाप्त हो गए हैं, {name}",
      endedIntro: "आपके {plan} का उपयोग {date} तक हो सकता था, इसलिए अब नई बुकिंग के लिए इनका उपयोग नहीं हो सकता।",
      endedMore: "और सत्र चाहिए हों, तो सिद्धेश जी को संदेश करें या उनके परामर्श देखें।",
      endedButton: "परामर्श देखें",
      linkSubject: "सिद्धेश जी के साथ सत्र, भुगतान के बाद आपके",
      linkPreview: "अपने सत्र पाने के लिए {amount} का भुगतान करें।",
      linkBadge: "भुगतान लिंक",
      linkTitle: "आपके लिए सत्र, {name}",
      linkIntro: "सिद्धेश जी ने आपके लिए ये सत्र रखे हैं। भुगतान के बाद आप इनका उपयोग {start} से {end} तक कर सकते हैं।",
      linkPay: "नीचे दिए बटन से {deadline} तक {amount} का भुगतान करें। उसके बाद यह लिंक काम नहीं करेगा।",
      linkAfter: "भुगतान होते ही हम आपको ईमेल करेंगे। फिर वेबसाइट पर इसी ईमेल ({email}) से साइन इन करें और अपने खाते से बुक करें, बिना किसी और भुगतान के।",
      linkButton: "{amount} का भुगतान करें",
      factAmount: "भुगतान राशि",
      factPayBy: "भुगतान की समय-सीमा",
      ownerPaidSubject: "भुगतान: {name}, {plan}",
      ownerPaidTitle: "क्रेडिट का भुगतान हुआ",
      ownerPaidIntro: "{name} ने {plan} के लिए {amount} का भुगतान किया। क्रेडिट अब उनके हैं, और उन्हें ईमेल भेज दिया गया है।",
      ownerPaidButton: "क्रेडिट खोलें",
    },
    trouble: {
      subject: "आपका भुगतान पूरा नहीं हुआ",
      preview: "{what} अब भी आपका इंतज़ार कर रहा है। फिर से कोशिश करें, या सिद्धेश को WhatsApp करें।",
      badge: "भुगतान",
      title: "{name}, भुगतान में दिक़्क़त आ रही है?",
      intro: "{what} के लिए आपका भुगतान पूरा नहीं हुआ, इसलिए अभी कुछ बुक नहीं हुआ है।",
      money: "अगर किसी असफल कोशिश में आपके खाते से पैसे कटे हैं, तो आपका बैंक उन्हें अपने आप लौटा देता है, आमतौर पर कुछ कार्य-दिवसों में।",
      openLink: "यह अब भी आपके लिए है: आप {deadline} तक भुगतान कर सकते हैं।",
      openTime: "आपका चुना हुआ समय, {when}, अब भी खाली है। जब चाहें इसे फिर से बुक कर सकते हैं।",
      openAnother: "आपका चुना हुआ समय, {when}, अब उपलब्ध नहीं है, पर दूसरे समय खुले हैं। जब चाहें अपनी सुविधा का समय चुन लें।",
      openPlan: "यह अब भी आपके लिए उपलब्ध है, जब भी आप तैयार हों।",
      help: "अगर बार-बार दिक़्क़त आए, तो कोई दूसरा UPI ऐप या कार्ड आज़माएँ, या सिद्धेश को WhatsApp करें, वे आपकी मदद करेंगे।",
      button: "फिर से कोशिश करें",
      whatsapp: "WhatsApp पर संदेश भेजें",
      whatsappText: "नमस्ते, मैंने वेबसाइट पर {what} के लिए भुगतान करने की कोशिश की, लेकिन भुगतान पूरा नहीं हुआ।",
      credits: "आपके सत्र क्रेडिट",
      factFor: "किसके लिए",
      factWhen: "समय",
      factPayBy: "भुगतान की अंतिम तिथि",
      ownerSubject: "{name} {what} का भुगतान नहीं कर पाए",
      ownerTitle: "एक भुगतान पूरा नहीं हुआ",
      ownerIntro: "{name} ने {what} के लिए भुगतान करने की कोशिश की, लेकिन पिछले एक घंटे में भुगतान नहीं हुआ।",
      ownerEmailed: "हमने उन्हें फिर से कोशिश करने का लिंक ईमेल कर दिया है। आप उन्हें संदेश भी भेज सकते हैं।",
      ownerButton: "भुगतान की दिक़्क़तें खोलें",
      factTries: "कोशिशें",
      factLast: "आख़िरी दिक़्क़त",
      categories: {
        wrong_pin: "ग़लत PIN या OTP",
        balance: "पर्याप्त बैलेंस नहीं",
        declined: "बैंक ने मना किया",
        cancelled: "पेमेंट ऐप में रद्द किया",
        timed_out: "समय समाप्त",
        limit: "सीमा से अधिक",
        gateway: "गेटवे की दिक़्क़त",
        closed: "बिना भुगतान बंद किया",
        not_opened: "भुगतान विंडो नहीं खुली",
        other: "अन्य",
      },
    },
    refundSent: {
      subject: "रिफ़ंड भेज दिया गया: {service}",
      planSubject: "रिफ़ंड भेज दिया गया: {plan}",
      preview: "{day} को {amount} आपको वापस भेजे गए।",
      badge: "रिफ़ंड",
      title: "आपका रिफ़ंड भेज दिया गया है",
      intro: "नमस्ते {name}, सिद्धेश ने {day} को आपकी {service} बुकिंग के लिए {amount} का रिफ़ंड भेजा है।",
      planIntro: "नमस्ते {name}, सिद्धेश ने {day} को आपके {plan} के लिए {amount} का रिफ़ंड भेजा है।",
      cancelled: "आपका {plan} समाप्त कर दिया गया है, इसलिए इससे नई बुकिंग नहीं हो सकेगी। इससे पहले से बुक सत्र तय समय पर होंगे।",
      note: "उनका संदेश: “{note}”",
      timing: "बैंक में दिखने में आमतौर पर 5–7 कार्य-दिवस लगते हैं। तब तक न दिखे, तो नीचे दिया रेफ़रेंस अपने बैंक को बताएँ।",
      timingNoReference: "बैंक में दिखने में आमतौर पर 5–7 कार्य-दिवस लगते हैं।",
      factAmount: "रिफ़ंड",
      factDay: "भेजा गया",
      factHow: "कैसे",
      factReference: "रेफ़रेंस",
      vias: {
        gateway: "जिस तरीके से भुगतान किया था",
        upi: "UPI",
        bank_transfer: "बैंक ट्रांसफ़र",
        cash: "नकद",
        card: "कार्ड",
        other: "अन्य",
      },
      button: "अपनी बुकिंग देखें",
      planButton: "अपने प्लान देखें",
    },
    byHand: {
      subject: "हाथ से रिफ़ंड करें: {name}, {amount}",
      preview: "{gateway} ने रिफ़ंड नहीं लिया। इसे खुद भेजें, फिर रिफ़ंड हुआ मार्क करें।",
      badge: "हाथ से रिफ़ंड",
      title: "हाथ से भेजने वाला रिफ़ंड",
      intro: "{gateway} ने {name} की {service} बुकिंग के {amount} का रिफ़ंड नहीं लिया, इसलिए अभी कुछ वापस नहीं गया है। बुकिंग तय तरीके से आगे बढ़ गई है, और क्लाइंट को बताया गया है कि रिफ़ंड आ रहा है।",
      how: "इसे {gateway} के डैशबोर्ड से (या UPI या बैंक ट्रांसफ़र से) रिफ़ंड करें, फिर बुकिंग खोलकर दिन और रेफ़रेंस के साथ Mark as refunded दबाएँ। ऐसा करते ही क्लाइंट को ईमेल जाएगा।",
      factAmount: "रिफ़ंड करना है",
      factWhy: "क्यों",
      factSaid: "{gateway} का जवाब",
      factGateway: "गेटवे",
      factOrder: "ऑर्डर ID",
      factPayment: "पेमेंट ID",
      reasons: {
        declined: "अनुरोध अस्वीकार",
        client_cancelled: "क्लाइंट ने रद्द किया",
        owner_cancelled: "सत्र रद्द किया गया",
        owner_refund: "डैशबोर्ड से रिफ़ंड",
        time_taken: "समय भर जाने के बाद भुगतान",
        other: "रिफ़ंड बाकी",
      },
      button: "बुकिंग खोलें",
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
    joinOther: {
      button: "मीटिंगमध्ये सामील व्हा",
      buttonOn: "{platform} वर सामील व्हा",
      line: "वर दिलेल्या वेळी खालील लिंकने, काही मिनिटे आधी शांत ठिकाणाहून सामील व्हा.",
      intro: "सिद्धेश यांच्यासोबतच्या तुमच्या सल्ल्याची मीटिंग लिंक ही आहे. वर दिलेल्या वेळी सामील व्हा.",
      same: "तुमची मीटिंग लिंक तीच राहील.",
    },
    plan: {
      fact: "पेमेंट",
      value: "तुमच्या {plan} चे 1 क्रेडिट",
      received: "हे तुमच्या {plan} मध्ये समाविष्ट आहे: यासाठी एक क्रेडिट बाजूला ठेवले आहे, त्यामुळे काहीही भरायचे नाही. सिद्धेश {deadline} पर्यंत निश्चित करतील.",
      ifNot: "ही वेळ त्यांना जमत नसेल, तर ते दुसरी वेळ ठरवण्यासाठी संपर्क करतील. हे होऊ शकले नाही, तर क्रेडिट तुमच्या प्लानमध्ये परत येईल.",
      owner: "हे त्यांच्या {plan} च्या एका क्रेडिटने आहे. तुम्ही नाकारल्यास किंवा वेळेत निश्चित न केल्यास, क्रेडिट त्यांना परत मिळेल.",
      back: "क्रेडिट तुमच्या {plan} मध्ये परत आले आहे, दुसऱ्या वेळेसाठी तयार.",
      ownerBack: "क्रेडिट त्यांच्या {plan} मध्ये परत गेले.",
    },
    subscription: {
      subject: "तुमचा {plan} तयार आहे",
      preview: "सिद्धेश यांच्यासोबत तुमचे सल्ले, बुक करण्यासाठी तयार.",
      badge: "तुमचा प्लान",
      title: "तुमच्या {plan} मध्ये स्वागत आहे, {name}",
      assigned: "सिद्धेश यांनी तुमचा {plan} सुरू केला आहे. यात काय काय समाविष्ट आहे, ते हे.",
      bought: "{plan} निवडल्याबद्दल धन्यवाद. यात काय काय समाविष्ट आहे, ते हे.",
      includes: "यात समाविष्ट",
      line: "{count} × {services}",
      pool: "यापैकी कोणतेही {count}: {services}",
      valid: "हा {start} पासून {end} पर्यंत चालेल. तो संपण्यापूर्वी कधीही तुमची सत्रे बुक करा.",
      how: "बुक करण्यासाठी, वेबसाइटवर याच ईमेलने ({email}) साइन इन करा आणि तुमचे खाते उघडा. प्लानमधील प्रत्येक सल्ल्याला स्वतःचे बुक बटण आहे, कोणतेही पेमेंट न करता.",
      rule: "सिद्धेश वेळ निश्चित करतील तेव्हाच क्रेडिट वापरले जाते. ते करू शकले नाहीत किंवा सत्र रद्द झाल्यास ते तुम्हाला परत मिळते.",
      renew: "संपण्याच्या 30 दिवस आधीपासून तुम्ही तो नूतनीकरण करू शकता; नवा प्लान याच्या दुसऱ्या दिवसापासून सुरू होईल, त्यामुळे काहीही वाया जात नाही.",
      note: "त्यांचा संदेश: “{note}”",
      button: "माझा प्लान उघडा",
      factPlan: "प्लान",
      factStarts: "सुरुवात",
      factEnds: "वैध पर्यंत",
      factConsultations: "सल्ले",
      factGot: "दिला",
      factPayment: "पेमेंट",
      paymentPaid: "{amount}, भरले",
      paymentGift: "सिद्धेश यांच्याकडून भेट",
      gotAssigned: "{date}, सिद्धेश यांच्याकडून",
      gotBought: "{date}, ऑनलाइन खरेदी",
    },
    planNotice: {
      endingSubject: "तुमचा {plan} {date} रोजी संपेल",
      endingPreview: "तुमच्या प्लानमध्ये थोडा वेळ बाकी आहे.",
      endingBadge: "लवकरच संपेल",
      endingTitle: "तुमचा {plan} संपत आहे, {name}",
      endingIntro: "तुमचा {plan} {date} पर्यंत चालेल. तो वापरण्यास अजून वेळ आहे.",
      endingLeft: "यात तुमची {count} सत्रे बाकी आहेत.",
      endingRenew: "संपल्यावर तुम्ही तो नूतनीकरण करून सुरू ठेवू शकता. नवा प्लान याच्या दुसऱ्या दिवसापासून सुरू होईल, त्यामुळे काहीही वाया जात नाही.",
      nudgeSubject: "तुमच्या {plan} मध्ये अजून सत्रे बाकी आहेत",
      nudgePreview: "प्लान संपण्यापूर्वी ती बुक करा.",
      nudgeBadge: "आठवण",
      nudgeTitle: "तुमची सत्रे चुकवू नका, {name}",
      nudgeIntro: "तुमच्या {plan} मध्ये {count} सत्रे बाकी आहेत, आणि तो {date} पर्यंत चालेल.",
      nudgeHow: "साइन इन करून तुमचे खाते उघडा आणि ती बुक करा - प्रत्येक आधीच कव्हर आहे, काहीही भरायचे नाही.",
      endedSubject: "तुमचा {plan} संपला",
      endedPreview: "सिद्धेश यांच्यासोबत राहिल्याबद्दल धन्यवाद.",
      endedBadge: "प्लान संपला",
      endedTitle: "तुमचा {plan} संपला, {name}",
      endedIntro: "तुमचा {plan} {date} रोजी संपला, त्यामुळे आता त्याने नवीन बुकिंग होऊ शकत नाही.",
      endedRenew: "उपयुक्त ठरला असेल, तर पुन्हा सुरू करा: तुमचा प्लान नूतनीकरण करा किंवा दुसरा निवडा, आणि सिद्धेश यांच्यासोबत सुरू ठेवा.",
      button: "माझा प्लान उघडा",
      renewButton: "प्लान पाहा",
    },
    meetChanged: {
      subject: "नवी मीटिंग लिंक: {service}, {date}",
      preview: "कृपया तुमच्या सत्रासाठी ही नवी लिंक वापरा.",
      badge: "नवी मीटिंग लिंक",
      title: "तुमची मीटिंग लिंक बदलली आहे, {name}",
      intro: "सिद्धेश यांनी तुमच्या सल्ल्याची मीटिंग लिंक बदलली आहे. कृपया ही नवी लिंक वापरा; आधीची लिंक वापरली जाणार नाही.",
      prepare: "तुमची वेळ तीच आहे. तुमचे प्रश्न तयार ठेवा आणि काही मिनिटे आधी सामील व्हा.",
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
    clientAdded: {
      subject: "सिद्धेश यांनी तुम्हाला क्लायंट म्हणून जोडले आहे",
      preview: "तुमची बुकिंग, प्लान आणि सत्राच्या नोट्स, एकाच ठिकाणी.",
      badge: "स्वागत आहे",
      title: "नमस्कार {name}",
      intro: "सिद्धेश यांनी तुम्हाला Vidhilikhit चे क्लायंट म्हणून जोडले आहे, जेणेकरून त्यांच्यासोबतचे तुमचे सल्ले तुमच्यासाठी एकत्र राहतील.",
      account: "तुमची बुकिंग, त्यांनी दिलेला कोणताही प्लान आणि सत्रानंतर शेअर केलेल्या नोट्स पाहण्यासाठी, आणि पुढचा सल्ला बुक करण्यासाठी याच ईमेलने साइन इन करा.",
      how: "पासवर्ड नाही: आम्ही तुम्हाला साइन-इन कोड ईमेल करतो, किंवा हा तुमचा Gmail पत्ता असल्यास Google ने पुढे जा.",
      button: "साइन इन करा",
      factEmail: "या ईमेलने साइन इन करा",
    },
    credits: {
      defaultName: "सत्र क्रेडिट",
      subject: "सिद्धेश यांनी तुमच्यासाठी सत्रे जोडली आहेत",
      preview: "सिद्धेश यांच्यासोबत तुमचे सल्ले, बुक करण्यासाठी तयार.",
      badge: "तुमचे क्रेडिट",
      title: "तुमच्यासाठी सत्रे, {name}",
      given: "सिद्धेश यांनी तुमच्यासाठी ही सत्रे जोडली आहेत, {start} ते {end} या काळात वापरण्यासाठी.",
      how: "बुक करण्यासाठी, वेबसाइटवर याच ईमेलने ({email}) साइन इन करा आणि तुमचे खाते उघडा. प्रत्येक सल्ल्याचे स्वतःचे बुक बटण आहे, काहीही न भरता.",
      button: "माझे खाते उघडा",
      factName: "नाव",
      endingSubject: "तुमची सत्रे {date} पर्यंत वापरता येतील",
      endingPreview: "ती बुक करण्यासाठी थोडा वेळ बाकी आहे.",
      endingTitle: "तुमची सत्रे लवकरच संपतील, {name}",
      endingIntro: "तुमचे {plan} {date} पर्यंत वापरता येतील.",
      endingMore: "त्यानंतर आणखी सत्रे हवी असल्यास, फक्त सिद्धेश यांना संदेश करा.",
      nudgeSubject: "तुमच्याकडे अजून बुक करायची सत्रे आहेत",
      nudgePreview: "संपण्यापूर्वी ती बुक करा.",
      nudgeIntro: "तुमच्या {plan} मध्ये {count} सत्रे बाकी आहेत, {date} पर्यंत वापरता येतील.",
      endedSubject: "तुमचे क्रेडिट संपले आहेत",
      endedPreview: "सिद्धेश यांच्यासोबत असल्याबद्दल धन्यवाद.",
      endedBadge: "संपले",
      endedTitle: "तुमचे क्रेडिट संपले आहेत, {name}",
      endedIntro: "तुमचे {plan} {date} पर्यंत वापरता येत होते, त्यामुळे आता नव्या बुकिंगसाठी ते वापरता येणार नाहीत.",
      endedMore: "आणखी सत्रे हवी असल्यास, सिद्धेश यांना संदेश करा किंवा त्यांचे सल्ले पहा.",
      endedButton: "सल्ले पहा",
      linkSubject: "सिद्धेश यांच्यासोबत सत्रे, पेमेंट केल्यावर तुमची",
      linkPreview: "तुमची सत्रे मिळवण्यासाठी {amount} भरा.",
      linkBadge: "पेमेंट लिंक",
      linkTitle: "तुमच्यासाठी सत्रे, {name}",
      linkIntro: "सिद्धेश यांनी तुमच्यासाठी ही सत्रे राखून ठेवली आहेत. पेमेंट केल्यावर ती {start} ते {end} या काळात वापरता येतील.",
      linkPay: "खालील बटणाने {deadline} पर्यंत {amount} भरा. त्यानंतर ही लिंक चालणार नाही.",
      linkAfter: "पेमेंट होताच आम्ही तुम्हाला ईमेल करू. मग वेबसाइटवर याच ईमेलने ({email}) साइन इन करा आणि तुमच्या खात्यातून बुक करा, आणखी काहीही न भरता.",
      linkButton: "{amount} भरा",
      factAmount: "भरायची रक्कम",
      factPayBy: "पेमेंटची मुदत",
      ownerPaidSubject: "पेमेंट: {name}, {plan}",
      ownerPaidTitle: "क्रेडिटचे पेमेंट झाले",
      ownerPaidIntro: "{name} यांनी {plan} साठी {amount} भरले. क्रेडिट आता त्यांचे आहेत, आणि त्यांना ईमेल पाठवला आहे.",
      ownerPaidButton: "क्रेडिट उघडा",
    },
    trouble: {
      subject: "तुमचे पेमेंट पूर्ण झाले नाही",
      preview: "{what} अजूनही तुमची वाट पाहत आहे. पुन्हा प्रयत्न करा, किंवा सिद्धेश यांना WhatsApp करा.",
      badge: "पेमेंट",
      title: "{name}, पेमेंट करताना अडचण येत आहे का?",
      intro: "{what} साठी तुमचे पेमेंट पूर्ण झाले नाही, त्यामुळे अजून काहीही बुक झालेले नाही.",
      money: "एखाद्या अयशस्वी प्रयत्नात तुमच्या खात्यातून पैसे गेले असतील, तर तुमची बँक ते आपोआप परत करते, साधारणपणे काही कामकाजाच्या दिवसांत.",
      openLink: "हे अजूनही तुमच्यासाठी आहे: तुम्ही {deadline} पर्यंत पेमेंट करू शकता.",
      openTime: "तुम्ही निवडलेली वेळ, {when}, अजूनही उपलब्ध आहे. तुम्हाला हवे तेव्हा ती पुन्हा बुक करू शकता.",
      openAnother: "तुम्ही निवडलेली वेळ, {when}, आता उपलब्ध नाही, पण इतर वेळा खुल्या आहेत. तुम्हाला सोयीची वेळ हवी तेव्हा निवडा.",
      openPlan: "तुम्ही तयार असाल तेव्हा हे अजूनही तुमच्यासाठी उपलब्ध आहे.",
      help: "पुन्हा पुन्हा अडचण आल्यास दुसरे UPI ॲप किंवा कार्ड वापरून पाहा, किंवा सिद्धेश यांना WhatsApp करा, ते तुम्हाला मदत करतील.",
      button: "पुन्हा प्रयत्न करा",
      whatsapp: "WhatsApp वर संदेश पाठवा",
      whatsappText: "नमस्कार, मी वेबसाइटवर {what} साठी पेमेंट करण्याचा प्रयत्न केला, पण पेमेंट पूर्ण झाले नाही.",
      credits: "तुमची सत्र क्रेडिट्स",
      factFor: "कशासाठी",
      factWhen: "वेळ",
      factPayBy: "पेमेंटची अंतिम वेळ",
      ownerSubject: "{name} {what} चे पेमेंट करू शकले नाहीत",
      ownerTitle: "एक पेमेंट पूर्ण झाले नाही",
      ownerIntro: "{name} यांनी {what} साठी पेमेंट करण्याचा प्रयत्न केला, पण गेल्या एका तासात पेमेंट झाले नाही.",
      ownerEmailed: "आम्ही त्यांना पुन्हा प्रयत्न करण्याची लिंक ईमेल केली आहे. तुम्ही त्यांना संदेशही पाठवू शकता.",
      ownerButton: "पेमेंटच्या अडचणी उघडा",
      factTries: "प्रयत्न",
      factLast: "शेवटची अडचण",
      categories: {
        wrong_pin: "चुकीचा PIN किंवा OTP",
        balance: "पुरेशी शिल्लक नाही",
        declined: "बँकेने नाकारले",
        cancelled: "पेमेंट ॲपमध्ये रद्द केले",
        timed_out: "वेळ संपली",
        limit: "मर्यादेपेक्षा जास्त",
        gateway: "गेटवेची अडचण",
        closed: "पेमेंट न करता बंद केले",
        not_opened: "पेमेंट विंडो उघडली नाही",
        other: "इतर",
      },
    },
    refundSent: {
      subject: "रिफंड पाठवला: {service}",
      planSubject: "रिफंड पाठवला: {plan}",
      preview: "{day} रोजी {amount} तुम्हाला परत पाठवले.",
      badge: "रिफंड",
      title: "तुमचा रिफंड पाठवला आहे",
      intro: "नमस्कार {name}, सिद्धेश यांनी {day} रोजी तुमच्या {service} बुकिंगसाठी {amount} चा रिफंड पाठवला आहे.",
      planIntro: "नमस्कार {name}, सिद्धेश यांनी {day} रोजी तुमच्या {plan} साठी {amount} चा रिफंड पाठवला आहे.",
      cancelled: "तुमचा {plan} संपवण्यात आला आहे, त्यामुळे त्यातून नवे बुकिंग करता येणार नाही. त्यातून आधीच बुक केलेली सत्रे ठरल्याप्रमाणे होतील.",
      note: "त्यांचा संदेश: “{note}”",
      timing: "बँकेत दिसायला साधारण 5–7 कामकाजाचे दिवस लागतात. तोपर्यंत न दिसल्यास खालील रेफरन्स तुमच्या बँकेला सांगा.",
      timingNoReference: "बँकेत दिसायला साधारण 5–7 कामकाजाचे दिवस लागतात.",
      factAmount: "रिफंड",
      factDay: "पाठवला",
      factHow: "कसा",
      factReference: "रेफरन्स",
      vias: {
        gateway: "ज्या मार्गाने पेमेंट केले त्याच मार्गाने",
        upi: "UPI",
        bank_transfer: "बँक ट्रान्सफर",
        cash: "रोख",
        card: "कार्ड",
        other: "इतर",
      },
      button: "तुमचे बुकिंग पाहा",
      planButton: "तुमचे प्लान पाहा",
    },
    byHand: {
      subject: "हाताने रिफंड करा: {name}, {amount}",
      preview: "{gateway} ने रिफंड घेतला नाही. तो स्वतः पाठवा, मग रिफंड झाला असे मार्क करा.",
      badge: "हाताने रिफंड",
      title: "हाताने पाठवायचा रिफंड",
      intro: "{gateway} ने {name} यांच्या {service} बुकिंगचा {amount} चा रिफंड घेतला नाही, त्यामुळे अजून काहीही परत गेलेले नाही. बुकिंग ठरल्याप्रमाणे पुढे गेले आहे, आणि क्लायंटला रिफंड येत असल्याचे कळवले आहे.",
      how: "तो {gateway} च्या डॅशबोर्डवरून (किंवा UPI किंवा बँक ट्रान्सफरने) रिफंड करा, मग बुकिंग उघडून दिवस आणि रेफरन्ससह Mark as refunded दाबा. तसे करताच क्लायंटला ईमेल जाईल.",
      factAmount: "रिफंड करायचा",
      factWhy: "का",
      factSaid: "{gateway} चे उत्तर",
      factGateway: "गेटवे",
      factOrder: "ऑर्डर ID",
      factPayment: "पेमेंट ID",
      reasons: {
        declined: "विनंती नाकारली",
        client_cancelled: "क्लायंटने रद्द केले",
        owner_cancelled: "सत्र रद्द केले",
        owner_refund: "डॅशबोर्डवरून रिफंड",
        time_taken: "वेळ भरल्यानंतर पेमेंट",
        other: "रिफंड बाकी",
      },
      button: "बुकिंग उघडा",
    },
    zone: "IST",
    footer: "Vidhilikhit by Nakshatra Astrology · पुसद, महाराष्ट्र",
  },
} as const satisfies Record<"en" | "hi" | "mr", BookingEmailCopy>;
