/**
 * Makes the app's notification keys (VAPID, docs/app/SKILL.md) and writes
 * them to a file outside the project, readable only by you, so the private
 * key is never printed, committed or pasted anywhere:
 *
 *   node scripts/vapid-keys.mjs            → ~/vidhilikhit-push.env
 *   node scripts/vapid-keys.mjs prod       → ~/vidhilikhit-push-prod.env
 *
 * Then:
 *   npx supabase secrets set --env-file ~/vidhilikhit-push.env --project-ref <ref>
 *   (and put the printed public key in NEXT_PUBLIC_VAPID_PUBLIC_KEY: .env.local
 *   and Cloudflare's build variables), redeploy the function, delete the file.
 *
 * Each environment gets its own pair. Making a new pair later means every
 * device turns notifications on again.
 */
import { existsSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const name = process.argv[2] ? `vidhilikhit-push-${process.argv[2]}.env` : "vidhilikhit-push.env";
const file = join(homedir(), name);
if (existsSync(file)) {
  console.error(`${file} already exists. Use it, or delete it first.`);
  process.exit(1);
}

const base64url = (bytes) => Buffer.from(bytes).toString("base64url");
const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const publicKey = base64url(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);

writeFileSync(file, `VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${d}\n`, { mode: 0o600 });
console.log(`Wrote ${file} (only you can read it).`);
console.log(`\nPublic key (safe to share; it goes in NEXT_PUBLIC_VAPID_PUBLIC_KEY):\n${publicKey}`);
