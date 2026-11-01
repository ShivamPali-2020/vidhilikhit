import { Hono } from "hono";
import type { SweepResponse } from "../../../src/types/api.ts";
import type { BookingService, RazorpayRefund } from "./booking-service.ts";
import { safeEqual } from "./crypto.ts";
import type { BackendEnv } from "./env.ts";
import { failure } from "./http.ts";
import { webhookSignatureOk } from "./razorpay.ts";

type PaymentEntity = { id: string; order_id: string; method?: string; error_description?: string | null };

type RazorpayEvent = {
  event: string;
  payload?: {
    payment?: { entity?: PaymentEntity };
    refund?: { entity?: RazorpayRefund };
  };
};

/**
 * `POST /webhooks/razorpay`: Razorpay's own word on payments and refunds,
 * checked by the webhook signature. It repeats what the website reports (a
 * client who closes the tab after paying still gets their booking), and it
 * is the only source for refunds settling and held payments being released.
 * Every event is answered 200 once verified, so Razorpay doesn't retry it.
 */
export const webhookRoutes = (env: BackendEnv, service: BookingService) => {
  const app = new Hono();

  app.post("/razorpay", async (c) => {
    if (!env.razorpayWebhookSecret || !service.ready) return c.json(failure("not_configured", "Payments aren't set up yet."), 503);
    const raw = await c.req.text();
    const signature = c.req.header("X-Razorpay-Signature") ?? "";
    if (!(await webhookSignatureOk(env.razorpayWebhookSecret, raw, signature))) {
      return c.json(failure("bad_signature", "Signature doesn't match."), 400);
    }
    const event = JSON.parse(raw) as RazorpayEvent;
    const payment = event.payload?.payment?.entity;
    const refund = event.payload?.refund?.entity;

    switch (event.event) {
      case "payment.authorized":
        if (payment) await service.recordAuthorization(payment.order_id, payment.id, payment.method ?? null);
        break;
      case "payment.captured":
      case "order.paid":
        if (payment) await service.recordCapture(payment.order_id, payment.id);
        break;
      case "payment.failed":
        if (payment) await service.recordFailure(payment.order_id, payment.id, payment.error_description ?? null);
        break;
      case "refund.created":
      case "refund.processed":
      case "refund.failed":
        if (refund) await service.settleRefund(refund);
        break;
      default:
        break;
    }
    return c.json({ ok: true });
  });

  return app;
};

/**
 * `POST /cron/sweep`, called every 5 minutes by `pg_cron` with the
 * `x-cron-secret` header (see the bookings migration).
 */
export const cronRoutes = (env: BackendEnv, service: BookingService) => {
  const app = new Hono();

  app.post("/sweep", async (c) => {
    if (!env.cronSecret || !service.ready) return c.json(failure("not_configured", "Scheduled jobs aren't set up yet."), 503);
    if (!safeEqual(c.req.header("x-cron-secret") ?? "", env.cronSecret)) return c.json(failure("unauthorized", "Wrong secret."), 401);
    return c.json((await service.sweep()) satisfies SweepResponse);
  });

  return app;
};
