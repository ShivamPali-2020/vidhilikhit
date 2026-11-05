/**
 * Web Push with Web Crypto only (no Node or Deno APIs, so it runs on
 * Supabase and in the Node tests): the message encrypted for one browser
 * (RFC 8291, `aes128gcm`) and the site's signature that push services check
 * (VAPID, RFC 8292). Keys: `scripts/vapid-keys.mjs`.
 */

const text = new TextEncoder();

/** Bytes in a fresh `ArrayBuffer`, which is what Web Crypto's types want. */
const bytes = (source: ArrayLike<number> | ArrayBuffer): Uint8Array<ArrayBuffer> => {
  const view = source instanceof ArrayBuffer ? new Uint8Array(source) : Uint8Array.from(source);
  const copy = new Uint8Array(new ArrayBuffer(view.length));
  copy.set(view);
  return copy;
};

const concat = (...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(new ArrayBuffer(parts.reduce((sum, part) => sum + part.length, 0)));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

/** URL-safe base64 without padding, as push keys are written. */
export const toBase64Url = (data: Uint8Array): string =>
  btoa(String.fromCharCode(...data))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export const fromBase64Url = (value: string): Uint8Array<ArrayBuffer> => {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  return bytes(Array.from(atob(base64 + "===".slice((base64.length + 3) % 4)), (char) => char.charCodeAt(0)));
};

const hkdf = async (salt: Uint8Array, secret: Uint8Array, info: Uint8Array, length: number) => {
  const key = await crypto.subtle.importKey("raw", bytes(secret), "HKDF", false, ["deriveBits"]);
  return bytes(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: bytes(salt), info: bytes(info) }, key, length * 8));
};

/** The derivation labels, each ending in a zero byte. */
const label = (value: string) => concat(text.encode(value), new Uint8Array([0]));

/**
 * The message encrypted for one browser subscription (its `p256dh` public key
 * and `auth` secret): a single `aes128gcm` record with a fresh key pair and
 * salt, so only that browser can read it.
 */
export const encryptForBrowser = async (message: Uint8Array, p256dh: Uint8Array, authSecret: Uint8Array): Promise<Uint8Array<ArrayBuffer>> => {
  const local = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const localPublic = bytes(await crypto.subtle.exportKey("raw", local.publicKey));
  const browserKey = await crypto.subtle.importKey("raw", bytes(p256dh), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = bytes(await crypto.subtle.deriveBits({ name: "ECDH", public: browserKey }, local.privateKey, 256));

  const ikm = await hkdf(authSecret, shared, concat(text.encode("WebPush: info"), new Uint8Array([0]), p256dh, localPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const contentKey = await hkdf(salt, ikm, label("Content-Encoding: aes128gcm"), 16);
  const nonce = await hkdf(salt, ikm, label("Content-Encoding: nonce"), 12);

  const key = await crypto.subtle.importKey("raw", contentKey, "AES-GCM", false, ["encrypt"]);
  // One record: the message, then the "last record" delimiter.
  const sealed = bytes(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(message, new Uint8Array([2]))));

  const header = new Uint8Array(new ArrayBuffer(16 + 4 + 1 + localPublic.length));
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = localPublic.length;
  header.set(localPublic, 21);
  return concat(header, sealed);
};

/** The site's VAPID key pair: the raw public key (65 bytes) and private value `d` (32 bytes), both base64url. */
export type VapidKeys = { publicKey: string; privateKey: string };

/**
 * The `Authorization` header a push service checks: a JWT for the endpoint's
 * origin, signed with the site's VAPID private key, valid for 12 hours.
 * `subject` is how the push service can reach the sender (an https or mailto URL).
 */
export const vapidAuthorization = async (endpoint: string, keys: VapidKeys, subject: string, now: number): Promise<string> => {
  const encode = (value: object) => toBase64Url(text.encode(JSON.stringify(value)));
  const unsigned = `${encode({ typ: "JWT", alg: "ES256" })}.${encode({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })}`;
  const publicKey = fromBase64Url(keys.publicKey);
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x: toBase64Url(publicKey.slice(1, 33)), y: toBase64Url(publicKey.slice(33, 65)), d: keys.privateKey, ext: true },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  // Web Crypto's ECDSA signature is already JOSE's raw r ‖ s.
  const signature = bytes(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, text.encode(unsigned)));
  return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${keys.publicKey}`;
};
