# Meterline — Production Deployment Guide (`DEPLOYMENT.md`)

> **Deployment Status Distinction (Honest Record)**
> - **Configuration implemented:** Yes — GitHub Actions CI (`.github/workflows/ci.yml`), Vercel SPA + crawler routing (`vercel.json` + `api/crawler-report.ts`), Render Blueprint (`render.yaml`), and Supabase PostgreSQL migration (`supabase/migrations/001_init_meterline.sql`) are implemented and present in the working tree.
> - **Configuration tested locally:** Yes — TypeScript build order, CI commands (`build`, `typecheck`, `test`), local production API `/health` probe, `vercel.json` browser vs. crawler routing rules, `api/crawler-report.ts` proxy loop/status/malformed-encoding handling, and mocked persistence/email/frontend integration all run locally via Vitest.
> - **Git commit status:** Phases 1–5 are committed on `main` (through `f6befd6`); Phase 6A CI and deployment configuration changes are currently uncommitted in the working tree pending review.
> - **Configuration deployed:** **No** — Not yet deployed to live Vercel or Render services (no production URLs are fabricated or claimed here).
> - **Configuration verified against live services:** **No** — Live Supabase PostgreSQL queries, live Resend email delivery, and live Vercel/Render edge routing require deploying with authorized project credentials and completing the verification steps below.

---

## 1. Deployment Architecture Overview

- **Frontend (Vercel):** Serves the static Vite/React SPA (`apps/web/dist`) plus a lightweight Vercel Serverless Function (`api/crawler-report.ts`) that proxies social crawler requests on `/r/:shareId` to the backend Open Graph metadata handler.
- **Backend (Render):** Runs the Node 20 Express API (`apps/api/dist/index.js`) exposing `/health`, `/api/calculate`, `/api/intake`, `/api/leads`, `/api/leads/retry-email`, `/api/reports/:shareId`, `/api/reports/:shareId/og.png`, and `/r/:shareId`.
- **Database (Supabase PostgreSQL):** Hosts `public.public_reports` and `public.leads` with Row Level Security enabled and transactional RPCs (`create_or_reuse_lead_report`, `claim_lead_email_dispatch`), accessed solely by the Render backend via `SUPABASE_SERVICE_ROLE_KEY`.
- **Transactional Email (Resend):** Dispatched exclusively from the Render backend via `RESEND_API_KEY` and a verified sender domain (`RESEND_FROM_EMAIL`).

Because `@meterline/shared` exports compiled artifacts (`packages/shared/dist/index.js`) that are gitignored, **both Vercel and Render MUST install and build from the repository root (`.`)** so `@meterline/shared` compiles before `@meterline/web` and `@meterline/api`.

---

## 2. Continuous Integration (`.github/workflows/ci.yml`)

GitHub Actions automatically runs on every push to `main` and every pull request targeting `main` using Node.js `20` on `ubuntu-latest`:

1. `npm ci` (clean install from `package-lock.json`)
2. `npm run build` (`@meterline/shared` -> `@meterline/api` -> `@meterline/web`)
3. `npm run typecheck` (`tsc --noEmit` / `tsc -b --noEmit`)
4. `npm test` (`NODE_ENV=test`, Vitest suites across all 3 workspaces using mocked adapters — zero secrets required)

---

## 3. Supabase PostgreSQL Setup

### Schema Migration
Apply `supabase/migrations/001_init_meterline.sql` against your Supabase project before testing lead capture or shareable reports:
1. Open your Supabase Project → **SQL Editor**.
2. Paste and execute the full contents of `supabase/migrations/001_init_meterline.sql` (or apply via Supabase CLI: `supabase db push` once linked).
3. Confirm in **Table Editor / Database → Functions** that:
   - Tables `public.public_reports` and `public.leads` exist with **RLS enabled**.
   - Unique constraint `uq_leads_email_report_hash` exists on `public.leads`.
   - RPC functions `public.create_or_reuse_lead_report` and `public.claim_lead_email_dispatch` exist and are granted only to `service_role`.

### Required Backend Credentials
Set these **exclusively in Render** (never in Vercel / frontend variables):
- `SUPABASE_URL`: Project URL from Supabase Settings → API (e.g., `https://<project-ref>.supabase.co`)
- `SUPABASE_SERVICE_ROLE_KEY`: Service-role secret key from Supabase Settings → API

### Post-Deploy Verification Procedure
1. Submit a test calculation + lead capture from the deployed UI (or `POST /api/leads`).
2. Confirm a `201` response returns `shareId` and `shareUrl`.
3. Inspect `public.public_reports` in Supabase to verify `sanitized_payload` contains neutral `Workload 1` labels and zero `email`, `company`, or client workload names.
4. Load `GET <PUBLIC_APP_URL>/r/<shareId>` in a browser and confirm the sanitized report renders.

---

## 4. Resend Transactional Email Setup

### Required Backend Credentials
Set these **exclusively in Render**:
- `RESEND_API_KEY`: API key from your Resend dashboard (`re_...`).
- `RESEND_FROM_EMAIL`: Verified domain sender address (e.g., `Meterline Reports <reports@yourdomain.com>`). Resend sandbox senders restrict delivery to your own account email until a custom domain is DNS-verified.

### Verification & Retry Procedure
1. Verify your sender domain DNS records (`SPF` / `DKIM`) in Resend before expecting delivery to external user addresses.
2. Submit `POST /api/leads` with your email and confirm `emailSent: true` (`emailStatus: 'sent'`) arrives in your inbox with the `<PUBLIC_APP_URL>/r/<shareId>` link.
3. To test failure/retry resilience safely, temporarily revoke/pause sending or trigger a test failure: confirm `POST /api/leads` still returns the working `shareUrl` with `emailSent: false` (`emailStatus: 'failed'`), and clicking **Retry Email Delivery** (`POST /api/leads/retry-email`) sends cleanly once restored without creating duplicate rows in `public.leads` or `public.public_reports`.

---

## 5. Backend Deployment on Render (`render.yaml`)

`render.yaml` defines the `meterline-api` Node.js web service at the monorepo root.

| Setting | Exact Value |
| :--- | :--- |
| **Root Directory** | `.` (Repository root — blank in Render Dashboard) |
| **Runtime** | `Node` (Node `20.18.0` via `NODE_VERSION` and `engines.node >= 20.0.0`) |
| **Build Command** | `npm ci && npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/api` |
| **Start Command** | `npm run start --workspace=@meterline/api` (`node dist/index.js`) |
| **Health Check Path** | `/health` |

### Required Render Environment Variables

| Variable | Required | Value / Notes |
| :--- | :--- | :--- |
| `NODE_ENV` | Yes | `production` (enables `app.set('trust proxy', 1)` for Render reverse proxy rate limits) |
| `NODE_VERSION` | Recommended | `20.18.0` |
| `CORS_ORIGIN` | Yes | Exact Vercel origin(s), e.g., `https://<your-vercel-app>` (no trailing slash; comma-separated if multiple) |
| `PUBLIC_APP_URL` | Yes | Exact Vercel frontend origin (used in share links, email links, and `og:url`) |
| `PUBLIC_API_URL` | Yes | Exact Render backend origin (used in `og:image` URLs returned to crawlers) |
| `SUPABASE_URL` | Yes (Phase 5+) | Supabase project HTTPS URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (Phase 5+) | Backend-only Supabase service-role secret |
| `RESEND_API_KEY` | Yes (for email) | Backend-only Resend secret |
| `RESEND_FROM_EMAIL` | Yes (for email) | Verified sender address |
| `LLM_PROVIDER` | Optional | `openai`, `anthropic`, or `gemini` (default `openai`) |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | For `/api/intake` | Set the key matching `LLM_PROVIDER` (API starts cleanly without LLM keys; `/api/calculate` still works) |
| `LLM_DAILY_SPEND_CAP_USD` | Optional | Max `5` (default `5`; process-local estimated admission guard) |
| `REPORT_DEFAULT_TTL_DAYS` | Optional | Default `90` (`0` = non-expiring) |

### Render Deployment Steps
1. Push `main` to GitHub (or connect repository in Render via **New → Blueprint** selecting `render.yaml`, or **New → Web Service** with the table settings above).
2. Populate all `sync: false` secrets and exact origin URLs (`CORS_ORIGIN`, `PUBLIC_APP_URL`, `PUBLIC_API_URL`) in Render → **Environment**. (You will update `CORS_ORIGIN` and `PUBLIC_APP_URL` with your exact Vercel URL right after Vercel creates its domain.)
3. Trigger deploy and wait for Render health checks on `GET /health` to return HTTP `200`.

---

## 6. Frontend Deployment on Vercel (`vercel.json` + `api/crawler-report.ts`)

`vercel.json` configures Vercel from the monorepo root so `@meterline/shared` compiles before `@meterline/web`.

| Setting | Exact Value |
| :--- | :--- |
| **Root Directory** | `.` (Repository root — leave empty/default in Vercel Project Settings) |
| **Install Command** | `npm ci` |
| **Build Command** | `npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/web` |
| **Output Directory** | `apps/web/dist` |

### Required Vercel Environment Variables

| Variable | Required | Value / Notes |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | **Yes** | Exact Render backend HTTPS URL (no trailing slash). Read at build time by Vite (`apps/web/src/services/apiClient.ts`). |
| `PUBLIC_API_URL` | Recommended | Same Render backend HTTPS URL. Read at runtime by `api/crawler-report.ts` (falls back to `VITE_API_BASE_URL` if unset). |

> **Security Rule:** Never add `SUPABASE_*`, `RESEND_*`, `OPENAI_*`, `ANTHROPIC_*`, or `GEMINI_*` variables to Vercel.

### Vercel Deployment Steps
1. In Vercel, import the GitHub repository with **Root Directory** set to repository root (`.`), Framework Preset **Other** (or let `vercel.json` supply `installCommand`, `buildCommand`, and `outputDirectory`).
2. Add `VITE_API_BASE_URL` and `PUBLIC_API_URL` set to your deployed Render service HTTPS origin, then deploy.
3. Once Vercel assigns your production URL, update Render's `CORS_ORIGIN` and `PUBLIC_APP_URL` to match that exact Vercel `https://` origin and redeploy/restart Render so CORS and email/report URLs match.
4. Confirm direct browser refresh on `<vercel-url>/r/<shareId>` loads the React page cleanly and API requests succeed without CORS errors.

---

## 7. Social Crawler vs. Browser Routing on `/r/:shareId`

Because the frontend is a client-rendered Vite SPA, crawlers (Slack, X/Twitter, LinkedIn, Discord, WhatsApp, Telegram, Facebook/Meta, Applebot) do not run client React code. At the same time, human browsers visiting `/r/:shareId` must receive the React SPA (`index.html`).

How `vercel.json` and `api/crawler-report.ts` solve this cleanly **without hardcoded production URLs or redirect loops**:

1. **Browser requests to `GET <PUBLIC_APP_URL>/r/:shareId`:**
   - Standard browser `User-Agent` headers do **not** match the crawler rule in `vercel.json`.
   - Rule 2 (`/((?!api/|assets/|.*\\..*).* -> /index.html)`) serves `apps/web/dist/index.html`, loading React `PublicReportPage` and calling `GET ${VITE_API_BASE_URL}/api/reports/:shareId`.
2. **Social crawler requests to `GET <PUBLIC_APP_URL>/r/:shareId`:**
   - Rule 1 in `vercel.json` matches known social crawler `User-Agent` headers and internally rewrites `/r/:shareId` to `/api/crawler-report?shareId=:shareId`.
   - `api/crawler-report.ts` validates `shareId`, ensures `PUBLIC_API_URL` does not point back to the frontend host (preventing loops), passes `x-meterline-crawler-proxy: 1` with `redirect: 'manual'`, and fetches `GET ${PUBLIC_API_URL}/r/${shareId}` from Render.
   - Render checks existence/revocation/expiry and returns Open Graph HTML (`og:title`, `og:description`, `og:image`, `twitter:card`) with `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` (or `404`/`410` if missing/revoked/expired).
   - Crawlers then fetch `og:image` directly from `${PUBLIC_API_URL}/api/reports/:shareId/og.png` (`Cross-Origin-Resource-Policy: cross-origin`, `Cache-Control: no-store`).

**Configuration prerequisite:** `PUBLIC_API_URL` (on Vercel & Render) must be the **Render backend** origin, and `PUBLIC_APP_URL` (on Render) must be the **Vercel frontend** origin. If both point to the frontend host, `api/crawler-report.ts` safely aborts with `502` rather than looping.

*(Note: Live social unfurl tests on Slack/X/LinkedIn cannot be executed locally without deployed public HTTPS URLs and must be verified once Vercel + Render are live.)*
