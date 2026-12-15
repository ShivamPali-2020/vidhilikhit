import { Hono } from "hono";
import type { SweepResponse } from "../../../src/types/api.ts";
import type { BookingService } from "./booking-service.ts";
import { safeEqual } from "./crypto.ts";
import type { BackendEnv } from "./env.ts";
import { failure } from "./http.ts";

/**
 * `POST /webhooks/<gateway>` (Razorpay: `/webhooks/razorpay`): the payment
 * gateway's own word on payments and refunds, checked by that gateway
 * (`PaymentProvider.parseWebhook`). It repeats what the website reports (a
 * client who closes the tab after paying still gets their booking), and it
 * is the only source for refunds settling and held payments being released.
 * Every event is answered 200 once verified, so the gateway doesn't retry it.
 */
export const webhookRoutes = (service: BookingService) => {
  const app = new Hono();

  app.post("/:provider", async (c) => {
    const gateway = service.gatewayById(c.req.param("provider"));
    if (!gateway) return c.json(failure("not_found", "No such payment gateway."), 404);
    if (!gateway.configured || !service.ready) return c.json(failure("not_configured", "Payments aren't set up yet."), 503);
    const events = await gateway.parseWebhook(await c.req.text(), (name) => c.req.header(name));
    if (!events) return c.json(failure("bad_signature", "Signature doesn't match."), 400);

    for (const event of events) {
      switch (event.kind) {
        case "authorized":
          if (!(await service.recordAuthorization(gateway.id, event.orderId, event.paymentId, event.method, false, event))) {
            await service.finalizePlanPayment(gateway.id, event.orderId, event.paymentId, false);
          }
          break;
        case "captured":
          if (!(await service.recordCapture(gateway.id, event.orderId, event.paymentId, event.method, event))) {
            await service.finalizePlanPayment(gateway.id, event.orderId, event.paymentId, true);
          }
          break;
        case "failed":
          await service.recordFailure(gateway.id, event.orderId, event.paymentId, event.reason, { code: event.code ?? null, source: event.source ?? null, method: event.method ?? null });
          await service.failPlanOrder(gateway.id, event.orderId, { paymentId: event.paymentId, reason: event.reason, code: event.code ?? null, source: event.source ?? null, method: event.method ?? null });
          break;
        case "refund":
          await service.settleRefund(gateway.id, event.refund);
          break;
        case "ignored":
          break;
      }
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
