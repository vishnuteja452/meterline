# Meterline — Production Deployment Guide & Operator Runbook (`DEPLOYMENT.md`)

> **Deployment Architecture (Vercel-Only + Supabase — Updated `2026-12-18`)**
> - **Single Hosting Platform (LIVE & VERIFIED):** **Vercel** (`prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`, `https://meterline-iota.vercel.app`, deployment `dpl_7wyLkcQNQpDFFtLFRYoXmr62XyVu` `READY`) hosts both the static React/Vite SPA (`apps/web/dist`) and Node.js 26 Fluid Compute Serverless Functions (`api/*.ts` powered by `@meterline/api/serverless` and `@meterline/shared`). **Render is no longer used or required.**
> - **Database (LIVE & VERIFIED):** **Supabase PostgreSQL** project (`aqjvmbhrjjvvaxlybmew`, `us-west-2`, `https://aqjvmbhrjjvvaxlybmew.supabase.co`) with both [001_init_meterline.sql](supabase/migrations/001_init_meterline.sql) and [002_revoke_rpc_anon_authenticated.sql](supabase/migrations/002_revoke_rpc_anon_authenticated.sql) applied (`0` security advisor warnings) and `SUPABASE_SERVICE_ROLE_KEY` saved as a Sensitive Production & Preview server env var in Vercel.
> - **Email:** **Resend** integration remains supported cleanly in `@meterline/api` and is marked **`BLOCKED`** until a sender domain (`SPF`/`DKIM`) and `RESEND_API_KEY` are configured in Vercel.

---

## 1. Vercel-Only Architecture Overview

- **Same-Origin Static Frontend + Serverless API:**
  - Browser requests from `https://meterline-iota.vercel.app` call same-origin relative endpoints (`/api/calculate`, `/api/intake`, `/api/leads`, `/api/leads/retry-email`, `/api/reports/:shareId`, `/api/reports/:shareId/og.png`, `/health`) because `apps/web/src/services/apiClient.ts` returns `''` in production Vite builds (`import.meta.env.DEV === false`) when `VITE_API_BASE_URL` is unset.
  - No `localhost:4000` fallback is shipped in production client bundles.
- **Vercel Functions (`api/*.ts` -> `apps/api/src/serverless.ts`, Node.js 26 Fluid Compute):**
  - `api/health.ts` (rewritten from `/health`) -> `GET /health`
  - `api/calculate.ts` -> `POST /api/calculate`
  - `api/intake.ts` -> `POST /api/intake`
  - `api/leads.ts` -> `POST /api/leads`
  - `api/leads/retry-email.ts` -> `POST /api/leads/retry-email`
  - `api/report.ts` (rewritten from `/api/reports/:shareId`) -> `GET /api/reports/:shareId`
  - `api/report-og.ts` (rewritten from `/api/reports/:shareId/og.png`) -> `GET /api/reports/:shareId/og.png`
  - `api/crawler-report.ts` (rewritten from `/r/:shareId` for social/chat crawler `User-Agent` headers) -> resolves Supabase report metadata directly in-process with `no-store` headers and zero external proxy hop.
  - `vercel.json` catch-all SPA rule `/((?!api/|health$|assets/|.*\\..*).*)` -> `/index.html` guarantees API/health routes are never swallowed by the SPA fallback.
- **Vercel Runtime Limits & Serverless Considerations:**
  - **Function Count:** `8` root `/api` functions (`<= 12` Hobby deployment cap).
  - **Timeout & Payload:** `maxDuration: 30` seconds in `vercel.json` (well above `LLM_TIMEOUT_MS = 15s`, safely inside Hobby's `300s` Fluid Compute limit); request/response bodies obey Vercel's `4.5 MB` platform cap and Meterline's stricter `64 KB` JSON guard.
  - **Database Connections:** `@supabase/supabase-js` queries PostgREST/RPC over stateless HTTPS (`persistSession: false`), preventing Postgres connection pool exhaustion across serverless invocations.
  - **In-Process State:** `InMemoryFixedWindowLimiter`, `DailySpendTracker` (`<= $5/day` admission guard), and `OgImageCache` operate per warm Fluid Compute instance rather than globally across cold starts/regions.

Because `@meterline/shared` and `@meterline/api` export compiled `dist/` files that are gitignored, **Vercel builds from repository root (`.`)** in strict dependency order: `npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/api && npm run build --workspace=@meterline/web`.

---

## 2. Exact Operator Deployment & Configuration Steps

1. **Step 1 — Verify Existing Supabase Project & Migrations:**
   - Existing project: `aqjvmbhrjjvvaxlybmew` (`https://aqjvmbhrjjvvaxlybmew.supabase.co`, migrations [001_init_meterline.sql](supabase/migrations/001_init_meterline.sql) and [002_revoke_rpc_anon_authenticated.sql](supabase/migrations/002_revoke_rpc_anon_authenticated.sql) already applied).
   - If setting up a fresh project elsewhere, run both migrations in order so RLS is enabled and `create_or_reuse_lead_report` / `claim_lead_email_dispatch` revoke `PUBLIC`, `anon`, and `authenticated` and grant `EXECUTE` strictly to `service_role`.
   - Copy **`SUPABASE_SERVICE_ROLE_KEY`** from **Supabase → Project Settings → API** (never expose it in frontend `VITE_*` variables, Git, or logs).
2. **Step 2 — Configure Vercel Project Environment Variables (`prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`):**
   - Server-only Production/Preview variables (never prefixed with `VITE_`):
     - `NODE_ENV=production`
     - `CORS_ORIGIN=https://meterline-iota.vercel.app` *(plus preview origins as needed; defaults automatically from `VERCEL_PROJECT_PRODUCTION_URL`/`VERCEL_URL` if omitted)*
     - `PUBLIC_APP_URL=https://meterline-iota.vercel.app`
     - `PUBLIC_API_URL=https://meterline-iota.vercel.app`
     - `REPORT_DEFAULT_TTL_DAYS=90`
     - `LLM_PROVIDER=openai` and `LLM_DAILY_SPEND_CAP_USD=5`
     - `SUPABASE_URL=https://aqjvmbhrjjvvaxlybmew.supabase.co`
     - `SUPABASE_SERVICE_ROLE_KEY=<SENSITIVE — pasted directly in Vercel Project Settings → Environment Variables>`
     - Optional: `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` (leave unset for safe `503 LLM_NOT_CONFIGURED` fallback)
     - Blocked until domain verified: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
   - Leave `VITE_API_BASE_URL` **unset** in Vercel Production so client requests target same-origin `/api/*`.
3. **Step 3 — Deploy to Vercel & Run Live Verification:**
   - Push to `main` (or trigger production deploy on Vercel).
   - Verify live endpoints on `https://meterline-iota.vercel.app`:
     - `GET /health` -> `200 OK` JSON
     - `POST /api/calculate` -> `200 OK` deterministic calculation
     - `POST /api/intake` -> `503 LLM_NOT_CONFIGURED` (without LLM key) or `200 OK` extracted drafts (with LLM key)
     - `POST /api/leads`, `GET /api/reports/:shareId`, `GET /api/reports/:shareId/og.png`, `/r/:shareId` crawler (`Slackbot-LinkExpanding 1.0`), invalid IDs (`404`/`400`), expiry & revocation (`410`).
4. **Step 4 — Optional Resend Activation (When Ready):**
   - Verify sending domain (`SPF`/`DKIM`) in Resend, save `RESEND_API_KEY` and `RESEND_FROM_EMAIL` as sensitive env vars in Vercel, redeploy, and verify live email + `POST /api/leads/retry-email`.
5. **Step 5 — Rollback Readiness:**
   - **Vercel:** Promote prior healthy deployment in **Deployments** (and keep server env vars intact).
   - **Supabase:** Never drop production tables; revoke affected `public_reports` rows (`status = 'revoked', revoked_at = now()`).
