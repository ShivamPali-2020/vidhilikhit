import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { CreateOrderResponse } from "../../../../src/types/api.ts";
import { createApp } from "../app.ts";
import { hmacHex } from "../crypto.ts";
import { readEnv } from "../env.ts";
import { createWorld, SUPABASE } from "../test-fakes.ts";
import { encryptForBrowser, fromBase64Url, toBase64Url, vapidAuthorization } from "./webpush.ts";

const text = new TextEncoder();

const buffer = (data: Uint8Array) => {
  const copy = new Uint8Array(new ArrayBuffer(data.length));
  copy.set(data);
  return copy;
};

const hkdf = async (salt: Uint8Array, secret: Uint8Array, info: Uint8Array, length: number) => {
  const key = await crypto.subtle.importKey("raw", buffer(secret), "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: buffer(salt), info: buffer(info) }, key, length * 8));
};

const join = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

/** A browser: its key pair and auth secret, and what `PushSubscription.toJSON()` would give. */
const makeBrowser = async (endpoint = "https://push.example/device-1") => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { pair, publicKey, auth, subscription: { endpoint, keys: { p256dh: toBase64Url(publicKey), auth: toBase64Url(auth) } } };
};

/** What the browser does with a push: decrypt the one aes128gcm record (RFC 8291). */
const decrypt = async (body: Uint8Array, browser: Awaited<ReturnType<typeof makeBrowser>>) => {
  const salt = body.slice(0, 16);
  const idLength = body[20] ?? 0;
  const serverPublic = body.slice(21, 21 + idLength);
  const sealed = body.slice(21 + idLength);
  const serverKey = await crypto.subtle.importKey("raw", buffer(serverPublic), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: serverKey }, browser.pair.privateKey, 256));
  const ikm = await hkdf(browser.auth, shared, join(text.encode("WebPush: info\0"), browser.publicKey, serverPublic), 32);
  const contentKey = await hkdf(salt, ikm, text.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, text.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", buffer(contentKey), "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: buffer(nonce) }, key, buffer(sealed)));
  expect(plain.at(-1)).toBe(2);
  return JSON.parse(new TextDecoder().decode(plain.slice(0, -1))) as Record<string, string>;
};

let vapid: { publicKey: string; privateKey: string; verifyKey: CryptoKey };

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  vapid = { publicKey: toBase64Url(raw), privateKey: jwk.d ?? "", verifyKey: pair.publicKey };
});

describe("web push encryption", () => {
  it("encrypts a message only the subscribed browser can read", async () => {
    const browser = await makeBrowser();
    const body = await encryptForBrowser(text.encode(JSON.stringify({ title: "नमस्ते" })), browser.publicKey, browser.auth);
    expect(new DataView(body.buffer).getUint32(16)).toBe(4096);
    expect(await decrypt(body, browser)).toEqual({ title: "नमस्ते" });
  });

  it("signs a VAPID token for the push service's origin", async () => {
    const header = await vapidAuthorization("https://push.example/device-1", vapid, "https://vidhilikhit.example", Date.parse("2026-11-02T00:00:00Z"));
    const [, token = "", key] = /^vapid t=([^,]+), k=(.+)$/.exec(header) ?? [];
    expect(key).toBe(vapid.publicKey);
    const [head = "", claims = "", signature = ""] = token.split(".");
    expect(JSON.parse(new TextDecoder().decode(fromBase64Url(claims)))).toEqual({
      aud: "https://push.example",
      exp: Date.parse("2026-11-02T12:00:00Z") / 1000,
      sub: "https://vidhilikhit.example",
    });
    const valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, vapid.verifyKey, fromBase64Url(signature), text.encode(`${head}.${claims}`));
    expect(valid).toBe(true);
  });
});

describe("the app's notifications", () => {
  const clock = Date.parse("2026-11-02T08:00:00+05:30");
  let world: ReturnType<typeof createWorld>;
  let app: ReturnType<typeof createApp>;

  const envWith = (keys: boolean) =>
    readEnv(
      {
        SUPABASE_URL: SUPABASE,
        SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
        SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
        RAZORPAY_KEY_ID: "rzp_test_key",
        RAZORPAY_KEY_SECRET: "razorpay-secret",
        PAYMENT_PROVIDER: "razorpay",
        RESEND_API_KEY: "re_test",
        SITE_URL: "https://vidhilikhit.example",
        ...(keys ? { VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey } : {}),
      },
      "node",
    );

  const post = (path: string, body: unknown, token?: string) =>
    app.request(`/api${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });

  /** The signed-in client books Tuesday 10:00 and pays. */
  const bookAndPay = async () => {
    const created = (await (
      await post(
        "/bookings/order",
        {
          service: "career-consultation",
          startsAt: "2026-11-03T04:30:00.000Z",
          locale: "hi",
          contact: { name: "Asha Patil", email: "asha@example.com", phone: "+919876543210" },
          details: { birth: { name: "Asha", date: "1994-08-15", time: "06:45", place: { name: "Pusad", latitude: 19.91, longitude: 77.57, timeZone: "Asia/Kolkata" } } },
        },
        "client-token",
      )
    ).json()) as CreateOrderResponse;
    const signature = await hmacHex("razorpay-secret", `${created.checkout.orderId}|pay_TESTPUSH01`);
    await post("/bookings/verify", {
      bookingId: created.bookingId,
      result: { razorpay_order_id: created.checkout.orderId, razorpay_payment_id: "pay_TESTPUSH01", razorpay_signature: signature },
    });
    return created.bookingId;
  };

  beforeEach(() => {
    world = createWorld(() => clock);
    app = createApp(envWith(true), world.fetcher, () => clock);
  });

  it("keeps a signed-in device's subscription, once, and forgets it when turned off", async () => {
    const browser = await makeBrowser();
    expect((await post("/push/subscribe", { subscription: browser.subscription, locale: "mr" })).status).toBe(401);
    expect((await post("/push/subscribe", { subscription: browser.subscription, locale: "mr" }, "client-token")).status).toBe(200);
    expect((await post("/push/subscribe", { subscription: browser.subscription, locale: "mr" }, "client-token")).status).toBe(200);
    expect(world.tables.push_subscriptions).toHaveLength(1);
    expect(world.tables.push_subscriptions![0]).toMatchObject({ user_id: "user-client", email: "asha@example.com", locale: "mr" });
    expect((await post("/push/subscribe", { subscription: { endpoint: "http://insecure", keys: browser.subscription.keys }, locale: "en" }, "client-token")).status).toBe(400);

    await post("/push/unsubscribe", { endpoint: browser.subscription.endpoint }, "client-token");
    expect(world.tables.push_subscriptions).toHaveLength(0);
  });

  it("tells the team about a new request, and the client when it's confirmed, in their language", async () => {
    const owner = await makeBrowser("https://push.example/owner-phone");
    const client = await makeBrowser("https://push.example/client-phone");
    await post("/push/subscribe", { subscription: owner.subscription, locale: "en" }, "owner-token");
    await post("/push/subscribe", { subscription: client.subscription, locale: "hi" }, "client-token");

    const id = await bookAndPay();
    const toOwner = world.pushes.find((push) => push.endpoint === owner.subscription.endpoint);
    expect(toOwner?.headers["content-encoding"]).toBe("aes128gcm");
    expect(toOwner?.headers.authorization).toMatch(/^vapid t=/);
    expect(await decrypt(toOwner!.body, owner)).toMatchObject({ title: "New request: Asha", url: `/dashboard/booking/?id=${id}` });

    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    const toClient = world.pushes.filter((push) => push.endpoint === client.subscription.endpoint).at(-1);
    expect(await decrypt(toClient!.body, client)).toMatchObject({ title: "आपका सत्र पक्का हो गया", url: `/hi/book/status/?id=${id}` });
  });

  it("forgets a device the push service says is gone", async () => {
    const owner = await makeBrowser("https://push.example/old-phone");
    await post("/push/subscribe", { subscription: owner.subscription, locale: "en" }, "owner-token");
    world.settings.pushStatus = 410;
    await bookAndPay();
    expect(world.tables.push_subscriptions).toHaveLength(0);
  });

  it("is off without VAPID keys", async () => {
    app = createApp(envWith(false), world.fetcher, () => clock);
    const browser = await makeBrowser();
    expect((await post("/push/subscribe", { subscription: browser.subscription, locale: "en" }, "owner-token")).status).toBe(503);
    await bookAndPay();
    expect(world.pushes).toHaveLength(0);
  });
});
