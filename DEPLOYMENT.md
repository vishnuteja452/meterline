# Meterline — Production Deployment Guide & Operator Runbook (`DEPLOYMENT.md`)

> **Deployment Status Distinction (Honest Record)**
> - **Configuration implemented:** Yes — GitHub Actions CI (`.github/workflows/ci.yml`), Vercel SPA + Teams/Bluesky/social crawler routing (`vercel.json` + `api/crawler-report.ts` + `tsconfig.crawler.json`), Render Blueprint (`render.yaml`), and Supabase PostgreSQL migration (`supabase/migrations/001_init_meterline.sql`) are implemented on disk.
> - **Configuration tested locally:** Yes — Build order, `typecheck` (all 3 workspaces + `typecheck:crawler`), normalized `CORS_ORIGIN` enforcement (`cors.test.ts`), `vercel.json` browser vs. crawler routing, `api/crawler-report.ts` proxy error/loop checks, and mocked persistence/email/frontend suites pass locally via Vitest (`80/80` tests across `14` files).
> - **Git commit status:** Phases 1–6A are committed on `main` (`0273c1a`); Phase 6B documentation and Phase 6C/6D deployment-readiness updates (`CORS_ORIGIN` normalization, `tsconfig.crawler.json`, `vercel.json` Teams/Bluesky crawler coverage, reports, and runbooks) remain uncommitted in the working tree.
> - **Configuration deployed:** **No** — No live Vercel, Render, Supabase, or Resend cloud resources exist yet.
> - **Configuration verified against live services:** **No** — All cloud steps below await authorized credentials and live post-deploy execution.

---

## 1. Deployment Architecture Overview

- **Frontend (Vercel):** Serves the static Vite/React SPA (`apps/web/dist`) plus Vercel Serverless Function `api/crawler-report.ts`, routing browser traffic on `/r/:shareId` to `/index.html` and known social crawlers (including Microsoft Teams `MicrosoftPreview`/`SkypeUriPreview`, Bluesky `Cardyb`, Slack, X, LinkedIn, Discord, WhatsApp, Telegram, Applebot, Facebook/Meta) to the Render Open Graph endpoint (`GET /r/:shareId`).
- **Backend (Render — Single Instance Required Initially):** Runs Node 20 Express (`apps/api/dist/index.js`) exposing `/health`, `/api/calculate`, `/api/intake`, `/api/leads`, `/api/leads/retry-email`, `/api/reports/:shareId`, `/api/reports/:shareId/og.png`, and `/r/:shareId`. Single-instance scaling is required until rate limits (`MemoryStore`), `DailySpendTracker` (`<= $5/day`), and `OgImageCache` are backed by shared Redis.
- **Database (Supabase PostgreSQL):** Hosts `public.public_reports` and `public.leads` with `Row Level Security` (`ENABLE ROW LEVEL SECURITY` with zero public/anon policies) and `SECURITY DEFINER` RPCs (`create_or_reuse_lead_report`, `claim_lead_email_dispatch`) granted strictly to `service_role`.
- **Transactional Email (Resend):** Dispatched exclusively from Render using `RESEND_API_KEY` and a DNS-verified domain (`RESEND_FROM_EMAIL`).

Because `@meterline/shared` exports compiled files (`packages/shared/dist/index.js`) that are gitignored, **both Vercel and Render MUST install and build from the repository root (`.`)** so `@meterline/shared` compiles before `@meterline/web` and `@meterline/api`.

---

## 2. Verified Configuration Parameters

### Render (`render.yaml` & `apps/api/src/config/env.ts`)
- **Root Directory:** `.` (repository root) · **Runtime:** Node `20.18.0` (`engines.node >= 20.0.0`)
- **Build Command:** `npm ci && npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/api`
- **Start Command:** `npm run start --workspace=@meterline/api` (`node dist/index.js`, binds `env.PORT`)
- **Health Check Path:** `/health` (returns HTTP `200` JSON without requiring DB/LLM keys)
- **Production Controls:** Setting `NODE_ENV=production` enables `app.set('trust proxy', 1)` for Render proxy IPs and emits a warning if `localhost` remains in URL vars; `CORS_ORIGIN` normalizes trailing slashes, enforces `http:`/`https:`, and rejects wildcards (`*`), paths, or empty values.
- **Free-Plan Cold-Start Note:** `render.yaml` uses `plan: free` (`30–50+` second idle wakeup vs. `8,000 ms` `api/crawler-report.ts` upstream timeout). Increasing application timeouts alone does not resolve Render free-tier spin-down; use an always-on backend for reliable first-hit social previews, or accept that the first crawler preview after idle may return `502`.

### Vercel (`vercel.json` & `api/crawler-report.ts`)
- **Root Directory:** `.` (repository root) · **Install:** `npm ci` · **Output:** `apps/web/dist`
- **Build Command:** `npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/web`
- **Critical Timing Rule:** `VITE_API_BASE_URL` is read at **Vite build time** by `apps/web/src/services/apiClient.ts` (falling back to `http://localhost:4000` if unset). Therefore, `VITE_API_BASE_URL` must be configured in Vercel **before** Vercel runs its build. `PUBLIC_API_URL` is read at **runtime** by `api/crawler-report.ts`.

### Resend (`apps/api/src/services/emailService.ts` & `routes/leads.ts`)
- **Sender Format:** Verified domain address such as `Meterline Reports <reports@yourdomain.com>` (`RESEND_FROM_EMAIL`). Sandbox addresses restrict delivery strictly to your own Resend account email.
- **Lease & Failure Handling:** `claim_lead_email_dispatch` enforces at-most-one active dispatch (`'sending'` 120s lease). On Resend failure, the report still saves (`emailSent: false`, `emailStatus: 'failed'`) so `shareUrl` works immediately and `POST /api/leads/retry-email` retries cleanly without duplicating leads/reports.

---

## 3. Exact 10-Step Operator Production Runbook

> Every `<SUPPLIED FROM ...>` token below must be copied from the corresponding live cloud dashboard. Never commit real secrets.

1. **Step 1 — Supabase Project & Migration:**
   - Create Supabase project → open **SQL Editor** → run [supabase/migrations/001_init_meterline.sql](supabase/migrations/001_init_meterline.sql) followed by [supabase/migrations/002_revoke_rpc_anon_authenticated.sql](supabase/migrations/002_revoke_rpc_anon_authenticated.sql).
   - Confirm `public.public_reports` & `public.leads` have **RLS enabled**, `uq_leads_email_report_hash` exists, and `create_or_reuse_lead_report` / `claim_lead_email_dispatch` grant `EXECUTE` only to `service_role` (revoked from `PUBLIC`, `anon`, and `authenticated`).
   - Record `<SUPABASE_URL>` and `<SUPABASE_SERVICE_ROLE_KEY>` from **Settings → API**.
2. **Step 2 — Resend Domain & Sender Verification:**
   - Add your domain in **Resend → Domains**, publish `SPF`/`DKIM` DNS records, confirm status = **Verified**, and create `<RESEND_API_KEY>` (`re_...`) + `<RESEND_FROM_EMAIL>` (`Meterline Reports <reports@yourdomain.com>`).
3. **Step 3 — Render Service Creation & Initial Env Vars:**
   - Push reviewed code to GitHub `main` (verify CI `.github/workflows/ci.yml` passes).
   - In Render (**New → Blueprint** using `render.yaml` or **Web Service** at Root `.`):
     - Set `NODE_ENV=production`, `NODE_VERSION=20.18.0`, `LLM_PROVIDER=openai`, `LLM_DAILY_SPEND_CAP_USD=5`, `REPORT_DEFAULT_TTL_DAYS=90`.
     - Set secrets `<SUPABASE_URL>`, `<SUPABASE_SERVICE_ROLE_KEY>`, `<RESEND_API_KEY>`, `<RESEND_FROM_EMAIL>`, plus optional `<OPENAI_API_KEY>`/`<ANTHROPIC_API_KEY>`/`<GEMINI_API_KEY>` (leave blank to launch without `/api/intake`).
     - Temporarily set `CORS_ORIGIN=http://localhost:5173`, `PUBLIC_APP_URL=http://localhost:5173`, and `PUBLIC_API_URL=http://localhost:4000` for initial boot.
4. **Step 4 — First Render Deployment & Health Check:**
   - Deploy Render → wait for build/start → record assigned URL `<RENDER_HTTPS_URL>` (`https://<service>.onrender.com`).
   - Update `PUBLIC_API_URL=<RENDER_HTTPS_URL>` in Render Env and verify `curl -i <RENDER_HTTPS_URL>/health` returns HTTP `200`.
5. **Step 5 — Vercel Project Creation & Env Vars (Before Build):**
   - Import GitHub repository in Vercel with **Root Directory: `.`** (`vercel.json` controls install/build/output).
   - Add Vercel Production env vars **before** deploying: `VITE_API_BASE_URL=<RENDER_HTTPS_URL>` and `PUBLIC_API_URL=<RENDER_HTTPS_URL>`. *(Never add `SUPABASE_*`, `RESEND_*`, or LLM keys to Vercel.)*
6. **Step 6 — Vercel Deployment & Initial Frontend Check:**
   - Trigger Vercel deploy → record assigned origin `<VERCEL_HTTPS_URL>` (`https://<app>.vercel.app`).
   - Load `<VERCEL_HTTPS_URL>` in a browser and confirm SPA renders cleanly (CORS calls to Render remain blocked until Step 7–8).
7. **Step 7 — Sync Render CORS & Public URLs With Vercel Domain:**
   - Update Render Environment:
     - `CORS_ORIGIN=<VERCEL_HTTPS_URL>` *(exact `https://` origin; comma-separate if multiple custom domains exist)*
     - `PUBLIC_APP_URL=<VERCEL_HTTPS_URL>`
     - `PUBLIC_API_URL=<RENDER_HTTPS_URL>`
8. **Step 8 — Final Render Redeployment:**
   - Trigger manual deploy/restart on Render so updated `CORS_ORIGIN`, `PUBLIC_APP_URL`, and `PUBLIC_API_URL` take effect without localhost warnings.
9. **Step 9 — Live Smoke Verification Suite:**
   - Execute every check in [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md) Section 3: `/health`, UI `POST /api/calculate` (and `/api/intake` if LLM key set), `POST /api/leads` DB write + email delivery, `/r/:shareId` direct refresh, `curl -A "Slackbot-LinkExpanding 1.0"` OG HTML + `og.png` check, and optional test-row revocation (`410`).
10. **Step 10 — Rollback Readiness:**
    - Vercel: promote prior healthy deployment in **Deployments** (fix env var first if `VITE_API_BASE_URL` changed). Render: rollback to prior deploy in **Events/Deploys**. Supabase: keep data intact; revoke affected `public_reports` rows (`status = 'revoked', revoked_at = now()`) rather than running destructive `DROP` statements.
