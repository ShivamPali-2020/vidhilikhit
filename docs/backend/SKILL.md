---
name: vidhilikhit-backend
description: The Vidhilikhit backend — one portable Hono app running as the Supabase Edge Function `api`, its portability rules, how to add a route, test it in Node, deploy it, and how to migrate it to Node.js or Next.js later.
---

# Backend

One Hono app, deployed as the Supabase Edge Function **`api`**.
Live: `https://jvafbdaadvygldiergic.supabase.co/functions/v1/api` (try `/health`).

## Files

```
supabase/functions/
  api/index.ts      Deno entry — the ONLY Deno-specific file: Deno.serve(app.fetch)
  api/deno.json     import map: bare specifiers → npm: packages (hono, hono/cors, …)
  _shared/app.ts    createApp(env, fetch?): the Hono app, all routes under /api
  _shared/account.ts  routes for signed-in visitors (POST /api/account/welcome)
  _shared/emails/   emails as code: brand.ts (theme colours, escaping), welcome-copy.ts (en/hi/mr), welcome-email.ts
  _shared/env.ts    readEnv(source, runtime): typed settings from raw env vars
  _shared/*.test.ts Vitest tests — run the app in Node
supabase/config.toml  [functions.api] verify_jwt = false (routes check auth themselves)
```

Shared types come straight from `src/types/` (e.g. `../../../src/types/api.ts`); the Supabase bundler includes them. Those type files must stay self-contained (no `@/` imports).

## Portability rules (so it can move to Node.js / Next.js)

1. Only web-standard APIs in `_shared/`: `fetch`, `Request`/`Response`, `URL`, `crypto.subtle`, `TextEncoder`. No `Deno.*`, no `node:*`.
2. npm packages only, mapped in `api/deno.json` and installed in `package.json` (same version).
3. Relative imports with the `.ts` extension (Deno needs it; tsconfig allows it).
4. Settings arrive through `readEnv()`; never read the environment directly.
5. Every route has a Vitest test in Node. If `npm test` passes, the backend runs in Node.

## Add a route

1. Add the handler in `_shared/app.ts` (or a module mounted there): validate input with zod, check auth, return `c.json(body)`.
2. Put request/response types in `src/types/api.ts` (shared with the website's client `src/lib/api/client.ts`).
3. Errors use `ApiErrorBody` (`{ ok: false, error: { code, message } }`); unknown routes and thrown errors are handled centrally.
4. Add a test using `app.request("/api/…")`.
5. If a new npm package is needed: `npm i <pkg>` **and** add it to `api/deno.json`.

## Run and deploy

| Task | Command |
|---|---|
| Tests (Node) | `npm test` |
| Run locally (Deno, needs Docker) | `npm run functions:serve` |
| Deploy | `npm run functions:deploy` (bundled server-side, no Docker) |
| Set a secret | `npx supabase secrets set NAME=value --project-ref jvafbdaadvygldiergic` |

Secrets in use:
- `ALLOWED_ORIGINS`: comma-separated browser origins allowed by CORS (the website and local dev).
- `RESEND_API_KEY`: Resend key with sending access (emails are off without it; the route answers 503).
- `SITE_URL`: the website, for links and images in emails.
- `EMAIL_FROM` (optional): the sender; defaults to Resend's test sender until the domain is verified.
- Provided by Supabase itself: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS` (JSON; `default` is used).

Never commit secrets; never put them in `NEXT_PUBLIC_*`.

## Routes

| Route | Who | What |
|---|---|---|
| `GET /api/health` | anyone | Is the backend up |
| `POST /api/account/welcome` | signed-in visitor (`Authorization: Bearer <access token>`) | Sends the welcome email once per account (`docs/supabase/SKILL.md` → Welcome email). Acts with the visitor's own session; tests stand in for Supabase and Resend through the `fetch` passed to `createApp` |

Emails are built in code (tables and inline styles, `color-scheme: light`), take colours from `src/config/theme.config.ts`, and are sent through Resend's HTTP API with an idempotency key (Edge Functions can't use SMTP ports). Preview one by rendering it to a file and opening it in a browser.

## Migrating later

| To | Do |
|---|---|
| Next.js | `src/app/api/[[...route]]/route.ts` mounting `createApp(readEnv(process.env, "next"))` with Hono's Next.js adapter (requires dropping `output: "export"`) |
| Node.js | `serve({ fetch: createApp(readEnv(process.env, "node")).fetch })` with `@hono/node-server` |
| Both | Update `NEXT_PUBLIC_API_URL`, the Razorpay webhook URL, the Google OAuth redirect and `pg_cron` targets; copy secrets |
