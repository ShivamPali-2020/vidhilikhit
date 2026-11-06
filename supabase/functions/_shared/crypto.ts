/**
 * Signatures and encryption with Web Crypto only (`crypto.subtle`), so the
 * same code runs on Supabase, in Node and in Next.js.
 */

const encoder = new TextEncoder();

const toHex = (bytes: ArrayBuffer): string =>
  Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");

const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));

const fromBase64 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/** URL-safe base64 without padding (for the Google connect `state`). */
export const base64Url = (text: string): string =>
  toBase64(encoder.encode(text)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Reverses `base64Url`. */
export const fromBase64Url = (text: string): string =>
  new TextDecoder().decode(fromBase64(text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4)));

/** HMAC-SHA256 of `message`, as lowercase hex (Razorpay's signature format). */
export const hmacHex = async (secret: string, message: string): Promise<string> => {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
};

/** HMAC-SHA256 of `message`, as base64 (Cashfree's webhook signature format). */
export const hmacBase64 = async (secret: string, message: string): Promise<string> => {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toBase64(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message))));
};

/** SHA-256 of `text`, as lowercase hex. */
export const sha256Hex = async (text: string): Promise<string> => toHex(await crypto.subtle.digest("SHA-256", encoder.encode(text)));

/** Compares two strings in time that doesn't depend on where they differ. */
export const safeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
};

const aesKey = (keyBase64: string) => {
  const raw = fromBase64(keyBase64);
  if (raw.length !== 32) throw new Error("GOOGLE_TOKEN_KEY must be 32 bytes, base64");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
};

/** Encrypts text with AES-256-GCM; returns base64 of the random 12-byte IV followed by the ciphertext. */
export const encryptText = async (keyBase64: string, text: string): Promise<string> => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(keyBase64), encoder.encode(text)));
  const out = new Uint8Array(iv.length + sealed.length);
  out.set(iv);
  out.set(sealed, iv.length);
  return toBase64(out);
};

/** Reverses `encryptText`; throws if the key is wrong or the text was changed. */
export const decryptText = async (keyBase64: string, sealedBase64: string): Promise<string> => {
  const bytes = fromBase64(sealedBase64);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await aesKey(keyBase64), bytes.slice(12));
  return new TextDecoder().decode(plain);
};
