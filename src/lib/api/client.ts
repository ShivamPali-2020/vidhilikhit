import { getPublicEnv } from "@/config/env";
import type {
  AddClientRequest,
  AddClientResponse,
  ApiErrorBody,
  AssignSubscriptionRequest,
  AssignSubscriptionResponse,
  AvailabilityResponse,
  BookingCheckoutResponse,
  BookingResponse,
  CalendarEventRequest,
  CalendarEventResponse,
  CalendarFlagAction,
  CalendarFlagResponse,
  CalendarGoogleResponse,
  CalendarSettingsRequest,
  CalendarSettingsResponse,
  CampaignActionResponse,
  CancelBookingResponse,
  ChangeMeetRequest,
  ChoosePaymentGatewayRequest,
  CreateOrderRequest,
  CreateOrderResponse,
  CreateOwnerBookingRequest,
  CreateOwnerBookingResponse,
  CreditAvailabilityResponse,
  CreditBookingRequest,
  CreditLinkCheckoutResponse,
  CreditLinkResponse,
  DirectPaymentRequest,
  EmailDeliveryResponse,
  FreeRequestResponse,
  GiveCreditsRequest,
  GiveCreditsResponse,
  GoogleConnectResponse,
  GoogleStatusResponse,
  HealthResponse,
  LiveOffersResponse,
  NotOwedRequest,
  OwnerActionResponse,
  OwnerTimesResponse,
  PaymentCheckResponse,
  PaymentGatewaysResponse,
  PaymentProviderId,
  PaymentReminderRequest,
  PaymentReminderResponse,
  WeeklyTestResponse,
  PaymentsHealthResponse,
  PlanOrderRequest,
  PlanOrderResponse,
  PlanOrderStatusResponse,
  PlanVerifyRequest,
  PublicPlansResponse,
  PublishResponse,
  PublishStatusResponse,
  PushSubscribeRequest,
  PushUnsubscribeRequest,
  QuoteRequest,
  QuoteResponse,
  RefundByHandEdit,
  RefundByHandRequest,
  RefundRequest,
  SendCampaignRequest,
  ShareNotesResponse,
  SubscriptionRequest,
  SubscriptionResponse,
  TeamDetailsRequest,
  TestCampaignResponse,
  UpdateBookingDetailsRequest,
  UpdateClientRequest,
  UpdateClientResponse,
  VerifyPaymentRequest,
  WelcomeResponse,
} from "@/types";

/** Error thrown when the backend answers with a non-2xx status. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Calls the backend. The base URL is the single `NEXT_PUBLIC_API_URL` setting,
 * so moving the backend (e.g. to Node.js or Next.js) only changes that value.
 */
const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`${getPublicEnv().apiUrl}${path}`, {
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (body as ApiErrorBody | null)?.error;
    throw new ApiError(response.status, error?.code ?? "unknown", error?.message ?? response.statusText);
  }
  return body as T;
};

/** Headers for a signed-in call (the visitor's access token). */
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** A JSON POST, optionally signed in. */
const post = <T>(path: string, body: unknown, token?: string) =>
  request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? auth(token) : {}) },
    body: JSON.stringify(body),
  });

/** Typed backend calls used by the website. */
export const api = {
  /** Checks the backend is reachable. */
  health: () => request<HealthResponse>("/health"),
  /** Asks for the welcome email (it goes once per account); `token` is the visitor's access token. */
  welcome: (token: string) =>
    request<WelcomeResponse>("/account/welcome", { method: "POST", headers: { Authorization: `Bearer ${token}` } }),

  /** Open times for a consultation, from today to the end of the booking window. */
  availability: (service: string) => request<AvailabilityResponse>(`/bookings/availability?service=${encodeURIComponent(service)}`),
  /** Signed in: open times for booking a consultation with a plan's credit, and the plans that cover it. */
  creditAvailability: (service: string, token: string) =>
    request<CreditAvailabilityResponse>(`/subscriptions/availability?service=${encodeURIComponent(service)}`, { headers: auth(token) }),
  /** Signed in: books a session with a plan's credit (a request for Siddhesh, no payment). */
  bookWithCredit: (body: CreditBookingRequest, token: string) =>
    request<FreeRequestResponse>("/subscriptions/book", { method: "POST", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  /** Public (no sign-in): whether this email has a plan covering the consultation, and the open times. */
  creditByEmail: (service: string, email: string) =>
    request<CreditAvailabilityResponse>(`/subscriptions/covered?service=${encodeURIComponent(service)}&email=${encodeURIComponent(email)}`),
  /** Public (no sign-in): books a session with the plan on that email (a request for Siddhesh, no payment). */
  bookWithCreditByEmail: (body: CreditBookingRequest & { email: string }) =>
    post<FreeRequestResponse>("/subscriptions/book-by-email", body),
  /** The sales running now (and codes in the banner), with each consultation's price with them. */
  liveOffers: () => request<LiveOffersResponse>("/offers"),
  /** The subscription plans shown on the website (the Subscriptions band and /plans/). */
  publicPlans: () => request<PublicPlansResponse>("/plans"),
  /** Buy a plan online (guest by email): creates the gateway order for the plan's price after any sale. */
  planOrder: (body: PlanOrderRequest) => post<PlanOrderResponse>("/plans/order", body),
  /** Hands the plan payment's result to the backend, which verifies it and makes the subscription. */
  verifyPlanPayment: (body: PlanVerifyRequest) => post<PlanOrderStatusResponse>("/plans/verify", body),
  /** How a plan purchase stands (the webhook may make the subscription first). */
  planOrderStatus: (id: string) => request<PlanOrderStatusResponse>(`/plans/order/${encodeURIComponent(id)}`),
  /** A payment link for credits, for its page; `check` when back from paying (the backend asks the gateway too). */
  creditLink: (id: string, check = false) => request<CreditLinkResponse>(`/plans/link/${encodeURIComponent(id)}${check ? "?check=1" : ""}`),
  creditLinkCheckout: (id: string, again = false) => request<CreditLinkCheckoutResponse>(`/plans/link/${encodeURIComponent(id)}/checkout${again ? "?again=1" : ""}`),
  /** A consultation's price for this client: the best offer for them, and their code's status. */
  quote: (body: QuoteRequest) => post<QuoteResponse>("/bookings/quote", body),
  /**
   * Holds the chosen time and creates the gateway's order for the quoted
   * price; free (an offer), the request goes to Siddhesh without paying.
   * Signed in, the booking goes into the account.
   */
  createOrder: (body: CreateOrderRequest, token?: string) => post<CreateOrderResponse | FreeRequestResponse>("/bookings/order", body, token),
  /** Hands Checkout's result to the backend, which checks its signature. */
  verifyPayment: (body: VerifyPaymentRequest) => post<BookingResponse>("/bookings/verify", body),
  /** A booking for its status page. */
  booking: (id: string) => request<BookingResponse>(`/bookings/${encodeURIComponent(id)}`),
  /** How the booking's payment stands, asking Razorpay too (paid, failed or still pending). */
  paymentCheck: (id: string) => request<PaymentCheckResponse>(`/bookings/${encodeURIComponent(id)}/payment`),
  /** Cancels the visitor's own booking (released or refunded under the policy). */
  cancelBooking: (id: string, token: string) => post<CancelBookingResponse>(`/bookings/${encodeURIComponent(id)}/cancel`, {}, token),

  /** Owner: confirms a request (charges it, adds the Meet event), at its own time or at `startsAt` (until `endsAt`, for another length). */
  confirmBooking: (id: string, token: string, startsAt?: string, endsAt?: string) =>
    post<OwnerActionResponse>(`/admin/bookings/${encodeURIComponent(id)}/confirm`, { ...(startsAt ? { startsAt } : {}), ...(endsAt ? { endsAt } : {}) }, token),
  /** Owners and the team: correct or add what the client shared (nothing required; nobody emailed). */
  updateDetailsByTeam: (id: string, body: TeamDetailsRequest, token: string) => post<BookingResponse>(`/admin/bookings/${encodeURIComponent(id)}/details`, body, token),
  /** Owners: how a booking paid directly came (UPI, bank transfer…) and its reference, set or corrected. */
  updateDirectPayment: (id: string, body: DirectPaymentRequest, token: string) => post<BookingResponse>(`/admin/bookings/${encodeURIComponent(id)}/direct-payment`, body, token),
  /** Owner: moves a confirmed session to another time (the client is emailed), or changes its length (`endsAt`). */
  rescheduleBooking: (id: string, startsAt: string, token: string, endsAt?: string) =>
    post<OwnerActionResponse>(`/admin/bookings/${encodeURIComponent(id)}/reschedule`, endsAt ? { startsAt, endsAt } : { startsAt }, token),
  /** Client: changes what they shared, or their WhatsApp number, before the session (the team is emailed). */
  updateBookingDetails: (id: string, body: UpdateBookingDetailsRequest, token: string) => post<BookingResponse>(`/bookings/${encodeURIComponent(id)}/details`, body, token),
  /** Owner: a meeting link for a confirmed session without one (made in Google Calendar, or `url` pasted); the client is emailed it. */
  addMeet: (id: string, token: string, url?: string) => post<OwnerActionResponse>(`/admin/bookings/${encodeURIComponent(id)}/meet`, url ? { url } : {}, token),
  /** Owner: a confirmed session's meeting link changed to any https link (the calendar invitation follows), emailed to the client when `notify`. */
  changeMeet: (id: string, token: string, body: ChangeMeetRequest) =>
    request<OwnerActionResponse>(`/admin/bookings/${encodeURIComponent(id)}/meet`, { method: "PUT", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  /** Owner: gives a client a plan (theirs at once, emailed when `notify`). */
  assignSubscription: (body: AssignSubscriptionRequest, token: string) => post<AssignSubscriptionResponse>("/admin/subscriptions", body, token),
  giveCredits: (body: GiveCreditsRequest, token: string) => post<GiveCreditsResponse>("/admin/credits", body, token),
  /** Owners: take back a payment link for credits not paid yet. */
  cancelCreditLink: (id: string, token: string) => post<{ ok: true }>(`/admin/credits/links/${encodeURIComponent(id)}/cancel`, {}, token),
  /** Owner: the open times a booking can move to (no minimum notice). */
  ownerTimes: (id: string, token: string) =>
    request<OwnerTimesResponse>(`/admin/bookings/${encodeURIComponent(id)}/times`, { headers: auth(token) }),
  /** Owner: open times for booking a consultation himself (no minimum notice). */
  ownerServiceTimes: (service: string, token: string) =>
    request<OwnerTimesResponse>(`/admin/times?service=${encodeURIComponent(service)}`, { headers: auth(token) }),
  /** Owner: makes a booking for a client (paid to him, free, or a payment link). */
  createOwnerBooking: (body: CreateOwnerBookingRequest, token: string) => post<CreateOwnerBookingResponse>("/admin/bookings", body, token),
  /** What the payment window needs to pay a payment link (the status page), or to pay again on the booking page; `again` when this page opened it before. */
  bookingCheckout: (id: string, again = false) => request<BookingCheckoutResponse>(`/bookings/${encodeURIComponent(id)}/checkout${again ? "?again=1" : ""}`),
  /** Owner: declines a booking, with an optional note for the client. */
  declineBooking: (id: string, note: string, token: string) =>
    post<OwnerActionResponse>(`/admin/bookings/${encodeURIComponent(id)}/decline`, { note }, token),
  /** Owners: money back on a charged online payment, optionally cancelling the session (the client is emailed when `notify`). */
  refundBooking: (id: string, body: RefundRequest, token: string) => post<OwnerActionResponse>(`/admin/bookings/${encodeURIComponent(id)}/refund`, body, token),
  /** Owners: a refund sent by hand (on the gateway's own dashboard, or by UPI, bank or cash), recorded on a booking. */
  refundByHand: (id: string, body: RefundByHandRequest, token: string) => post<BookingResponse>(`/admin/bookings/${encodeURIComponent(id)}/refunds`, body, token),
  /** Owners: a refund of a plan or credit pack sent by hand, recorded (and the plan ended with it when `cancelPlan`). */
  refundPlanByHand: (id: string, body: RefundByHandRequest, token: string) => post<{ ok: true }>(`/admin/subscriptions/${encodeURIComponent(id)}/refunds`, body, token),
  /** Owners: a refund sent by hand, corrected. */
  editRefundByHand: (id: string, body: RefundByHandEdit, token: string) =>
    request<{ ok: true }>(`/admin/refunds/${encodeURIComponent(id)}`, { method: "PATCH", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  /** Owners: a refund sent by hand, removed (recorded by mistake). */
  removeRefundByHand: (id: string, token: string) => request<{ ok: true }>(`/admin/refunds/${encodeURIComponent(id)}`, { method: "DELETE", headers: auth(token) }),
  /** Owners: a refund still to send by hand that isn't owed after all. */
  refundNotOwed: (id: string, body: NotOwedRequest, token: string) => post<{ ok: true }>(`/admin/refunds/${encodeURIComponent(id)}/not-owed`, body, token),
  /** Owners and the team: "Having trouble paying?" emailed again (Insights → Payments); `nothing_to_pay` once paid or booked since. */
  remindPayment: (body: PaymentReminderRequest, token: string) => post<PaymentReminderResponse>("/admin/payments/remind", body, token),
  /** Owners: last week's Monday Insights email to themselves now (Team → Send me a test). */
  weeklyTest: (token: string) => post<WeeklyTestResponse>("/admin/insights/weekly-test", {}, token),
  /** Owners: a client's contact details on all their bookings (a new email moves them). */
  updateClient: (body: UpdateClientRequest, token: string) => post<UpdateClientResponse>("/admin/clients", body, token),
  addClient: (body: AddClientRequest, token: string) => post<AddClientResponse>("/admin/clients/new", body, token),
  /** Owner: emails the client their session notes with these files attached (sent as a form; the files aren't stored anywhere). */
  shareNotes: (id: string, files: File[], token: string) => {
    const form = new FormData();
    for (const file of files) form.append("files", file, file.name);
    return request<ShareNotesResponse>(`/admin/bookings/${encodeURIComponent(id)}/notes/share`, { method: "POST", headers: auth(token), body: form });
  },
  /** Owner: which Google account takes bookings. */
  googleStatus: (token: string) => request<GoogleStatusResponse>("/admin/google", { headers: auth(token) }),
  /** Owner: Google's consent page; afterwards Google returns to `returnTo` with `?google=…`. */
  googleConnect: (returnTo: string, token: string) => post<GoogleConnectResponse>("/admin/google/connect", { returnTo }, token),
  /** Owner: removes the Google Calendar connection. */
  googleDisconnect: (token: string) => post<GoogleStatusResponse>("/admin/google/disconnect", {}, token),
  /** Admins: Google's events and busy times for the Calendar page's dates (titles for owners only). */
  calendarGoogle: (from: string, to: string, token: string) =>
    request<CalendarGoogleResponse>(`/admin/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { headers: auth(token) }),
  /** Owners: "Also invite" and the other calendars read for busy times. */
  calendarSettings: (token: string) => request<CalendarSettingsResponse>("/admin/calendar/settings", { headers: auth(token) }),
  saveCalendarSettings: (body: CalendarSettingsRequest, token: string) =>
    request<CalendarSettingsResponse>("/admin/calendar/settings", { method: "PUT", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  /** Owners: a busy event written to the booking Google Calendar. */
  addBusyEvent: (body: CalendarEventRequest, token: string) => post<CalendarEventResponse>("/admin/calendar/events", body, token),
  updateBusyEvent: (id: string, body: CalendarEventRequest, token: string) =>
    request<CalendarEventResponse>(`/admin/calendar/events/${encodeURIComponent(id)}`, { method: "PATCH", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  removeBusyEvent: (id: string, token: string) => request<{ ok: true }>(`/admin/calendar/events/${encodeURIComponent(id)}`, { method: "DELETE", headers: auth(token) }),
  /** Admins: a session changed in Google Calendar: move it too, put the event back, or leave it. */
  resolveCalendarFlag: (id: string, action: CalendarFlagAction, token: string) =>
    post<CalendarFlagResponse>(`/admin/bookings/${encodeURIComponent(id)}/calendar`, { action }, token),

  /** Admins: whether publishing can rebuild the site (a deploy hook is set). */
  publishStatus: (token: string) => request<PublishStatusResponse>("/content/publish", { headers: auth(token) }),
  /** Admins: makes every saved draft live and rebuilds the site. */
  publish: (token: string) => post<PublishResponse>("/content/publish", {}, token),

  /** Signed in: this device gets the app's notifications. */
  pushSubscribe: (body: PushSubscribeRequest, token: string) => post<{ ok: true }>("/push/subscribe", body, token),
  /** Signed in: this device stops getting them. */
  pushUnsubscribe: (body: PushUnsubscribeRequest, token: string) => post<{ ok: true }>("/push/unsubscribe", body, token),

  /** The unsubscribe page: no more marketing emails for the link's email. */
  unsubscribe: (body: SubscriptionRequest) => post<SubscriptionResponse>("/marketing/unsubscribe", body),
  /** The unsubscribe page's "Subscribe again". */
  resubscribe: (body: SubscriptionRequest) => post<SubscriptionResponse>("/marketing/resubscribe", body),

  /** Owners: sends a campaign now, or schedules it (`at`). */
  sendCampaign: (id: string, body: SendCampaignRequest, token: string) => post<CampaignActionResponse>(`/admin/campaigns/${id}/send`, body, token),
  /** Owners: unschedules a campaign, or stops one going out. */
  cancelCampaign: (id: string, token: string) => post<CampaignActionResponse>(`/admin/campaigns/${id}/cancel`, {}, token),
  /** Owners: the campaign to their own inbox, as a test. */
  testCampaign: (id: string, token: string) => post<TestCampaignResponse>(`/admin/campaigns/${id}/test`, {}, token),
  /** Which payment gateway new orders use, and each gateway's state (owners). */
  paymentGateways: (token: string) => request<PaymentGatewaysResponse>("/admin/payments/gateway", { headers: auth(token) }),
  /** Owners: pings every gateway now (live) to see which are up. */
  paymentsHealth: (token: string) => request<PaymentsHealthResponse>("/admin/payments/health", { headers: auth(token) }),
  choosePaymentGateway: (provider: PaymentProviderId, token: string) =>
    post<PaymentGatewaysResponse>("/admin/payments/gateway", { provider } satisfies ChoosePaymentGatewayRequest, token),
  /** What the email service did with an email it accepted (a campaign's test). */
  emailDelivery: (messageId: string, token: string) =>
    request<EmailDeliveryResponse>(`/admin/campaigns/delivery?id=${encodeURIComponent(messageId)}`, { headers: auth(token) }),
};
