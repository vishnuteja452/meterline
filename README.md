# Meterline — LLM Cost Optimizer

Meterline helps developers, engineering leads, and AI product teams audit their monthly LLM API spend across major providers, extract structured workloads from plain English, and model realistic, non-double-counted savings from model switching, easy-traffic routing, prompt caching, Batch APIs, and Meterline's assumed 20% committed-capacity discount.

> **Current Implementation & Release Status (2026-12-20):**  
> - **Vercel-Only Full-Stack Production Live:** Meterline frontend (`apps/web/dist`), `8` Node.js 26 ESM Vercel Functions (`api/*.ts` backed by `@meterline/api/serverless`), and **Supabase PostgreSQL** (`aqjvmbhrjjvvaxlybmew`, migrations `001` & `002`) are live and verified on **`https://meterline-iota.vercel.app`** (`dpl_ABfHGH1HGExDFeCRC9Q7xYKJtQzA` `READY`, `90/90` automated tests across `16` files). Resend transactional email remains cleanly degraded (`BLOCKED`) until sender domain DNS + credentials are configured.  
> - **Verification & Audits:** See [FINAL_RELEASE_AUDIT.md](FINAL_RELEASE_AUDIT.md), [FINAL_3_HOUR_STATUS.md](FINAL_3_HOUR_STATUS.md), [ENGINEERING_FINAL_REPORT.md](ENGINEERING_FINAL_REPORT.md), and [PHASE_6E_TASK_3_LIVE_DEPLOYMENT_REPORT.md](PHASE_6E_TASK_3_LIVE_DEPLOYMENT_REPORT.md) for live `200`/`201`/`400`/`404`/`410`/`503` checks and repeat mobile Lighthouse audits (**Accessibility 100 / Best Practices 100 / SEO 100 / Performance 96–97** live on `cfb453d` (`FCP/LCP 2.2s, TBT 0ms, CLS 0`), **97** on local `vite preview`).  
> - **User-Owned Submission Items Remaining:** Rotate `SUPABASE_SERVICE_ROLE_KEY`, add optional `OPENAI_API_KEY` + Resend DNS/credentials (`BLOCKED`), upload the recorded `docs/demo/meterline-demo.webm` demo video to YouTube (`docs/DEMO_SCRIPT.md`), conduct `3` genuine customer interviews (`0/3`), and complete the `Day 6 (2026-12-21)` commit (`5/6` build log entries, `4/5` distinct Git days).

---

## Live Deployment, Screenshots & Demo Video

- **Live Full-Stack Application URL (Vercel):** https://meterline-iota.vercel.app/
- **Demo Video Script & Recording:** [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) (`00:03:27.56` production walkthrough recorded locally to `docs/demo/meterline-demo.webm`) *(`[OPERATOR ACTION — Upload docs/demo/meterline-demo.webm to YouTube (optional voiceover) and paste accessible URL here before Google Form submission]`)*
- **Genuine Live Production Screenshots (`docs/screenshots/`):**
  1. **Landing, Hero & Plain-English AI Intake (`1280x900`):**  
     ![Landing and Intake Builder](docs/screenshots/01-landing-intake-builder.png)
  2. **Results Dashboard & Recharts Optimization Visualizations (`1280x900`):**  
     ![Results Dashboard Charts](docs/screenshots/02-results-dashboard-charts.png)
  3. **Sanitized Public Report `/r/:shareId` Responsive Mobile Viewport (`390x844`):**  
     ![Public Report Mobile](docs/screenshots/03-public-report-mobile.png)

---

## Implemented Architecture, User Workflow & Tech Stack

- **Hosting & Compute:** Single-platform **Vercel** deployment (`vercel.json`) serving Vite React SPA (`apps/web/dist`) and Node.js 26 Fluid Compute **Vercel Functions** (`api/health.ts`, `api/calculate.ts`, `api/intake.ts`, `api/leads.ts`, `api/leads/retry-email.ts`, `api/report.ts`, `api/report-og.ts`, `api/crawler-report.ts`) backed by `@meterline/api/serverless` and `@meterline/shared`, with PostgreSQL on **Supabase** and optional transactional email via **Resend**. Local dev also supports standalone Express (`npm run dev:api`) sharing the exact same endpoint handlers (`apps/api/src/handlers/endpointCore.ts`).
- **`@meterline/shared` (`packages/shared`)**: Single source of truth for Zod schemas (`WorkloadLineInputSchema`, `CalculateApiRequestSchema`, `IntakeRequestSchema`, `IntakeResponseSchema`, `LlmIntakeRawResultSchema`, `PricingAsOfDateSchema`), `23` verified model price entries across `6` providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`), task-suitability tiers (`MODEL_TIERS.md`), and the deterministic 5-step optimization waterfall engine.
- **Vercel Serverless API (`api/*.ts` -> `apps/api/src/serverless.ts`)**:
  - `GET /health` (rewritten to `/api/health`) — Health check and supported providers from `@meterline/shared`.
  - `POST /api/calculate` — Validates single or multi-line workloads, `pricingAsOf`, and assumptions, runs `analyzeWorkloads()`, and returns current/optimized monthly & annual costs, 5-step waterfall attribution, per-workload top-3 model alternatives, and pricing verification warnings. Works **without** any LLM or DB key configured.
  - `POST /api/intake` — Accepts a bounded plain-English `description` (`<= 2,000` chars), calls a backend-configured LLM (`openai`, `anthropic`, or `gemini`), validates strict JSON with Zod, reconciles model IDs against the verified catalog, explicitly surfaces `missingFields`, `inferredFields`, `uncertainFields`, and `assumptions`, enforces per-IP rate limits + timeouts (`15s` inside `30s` function `maxDuration`), and applies a warm-instance **estimated daily LLM budget/admission guard** (`<= $5/day` configurable cap; admission control only). Returns `503 LLM_NOT_CONFIGURED` cleanly if no LLM key is present.
  - `POST /api/leads` — Validates lead fields + `calculationRequest`, recomputes totals server-side, neutralizes private workload names/IDs (`Workload 1`, `Workload 2`), atomically creates or reuses `(email_normalized, report_hash)` via Supabase RPC `create_or_reuse_lead_report`, coordinates `claim_lead_email_dispatch`, and sends via Resend when configured.
  - `POST /api/leads/retry-email` — Verifies matching `{ shareId, email }` against active non-expired/non-revoked reports and retries failed Resend delivery without duplicating DB rows.
  - `GET /api/reports/:shareId`, `GET /api/reports/:shareId/og.png`, & `GET /r/:shareId` (crawler UA rewrite -> `/api/crawler-report`) — Serves PII-stripped sanitized public JSON, pure-TS `node:zlib` `1200x630` Open Graph PNGs, and dynamic crawler HTML directly from Supabase with `Cache-Control: no-store` headers, enforcing `404` and `410` (revoked/expired) across all three public surfaces.
- **`@meterline/web` (`apps/web`)**:
  - Uses same-origin `/api/*` relative paths in production builds (zero `localhost:4000` fallback shipped in browser bundles).
  - No-login flow: CTA → optional plain-English AI intake → multi-workload builder (`localStorage`) → Results Dashboard (KPI cards, 3 Recharts charts, Top-3 alternatives per workload) → optional Lead Capture & Public `/r/:shareId` view.

---

## Decisions (5 Key Engineering & Product Trade-Offs)

| # | Decision Made | Alternative Considered | Why Meterline Chose This Design |
| :---: | :--- | :--- | :--- |
| **1** | **Isolate LLM usage strictly to `POST /api/intake` JSON extraction while computing all prices, tiers, and savings in deterministic TypeScript (`packages/shared`).** | Using an LLM end-to-end to select cheaper models, apply caching/batch math, or format cost tables. | Prevents LLM arithmetic hallucinations, invented model prices, and prompt-injection manipulation; guarantees repeatable penny-exact output and allows `/api/calculate` to run without any LLM credentials. |
| **2** | **Apply optimizations in a sequential non-double-counting waterfall with explicit `pricingAccuracy` flags.** | Adding standalone `%` discounts together or averaging unverified long-context cliffs (`>100K` / `>272K`). | Summing independent percentages overstates savings; cohort waterfall ordering ensures caching and batching only discount remaining spend, while context warnings keep unpublished long-context cliffs honest. |
| **3** | **Enforce `(email_normalized, report_hash)` deduplication and email dispatch leases inside PostgreSQL RPCs (`create_or_reuse_lead_report`, `claim_lead_email_dispatch`), restricted from `anon`/`authenticated`.** | Checking duplicates with an application-level `SELECT` followed by `INSERT` calls. | Concurrent `POST /api/leads` calls bypassed app-level checks; PostgreSQL advisory/row locks prevent duplicate reports/emails, and migration `002` revokes PostgREST `anon`/`authenticated` RPC `EXECUTE` access. |
| **4** | **Serve `/r/:shareId`, `/api/reports/:shareId`, and `og.png` with `Cache-Control: no-store` and neutralized `Workload 1` / `Workload 2` labels.** | Caching public reports/PNGs via CDN `max-age` headers and keeping user-entered workload names. | Revoking or expiring a shared report takes effect immediately across all surfaces without stale proxy hits, and neutral labels prevent private client/feature names from leaking. |
| **5** | **Deploy static Vite SPA (`apps/web/dist`) + Node.js Vercel Functions (`api/*.ts` -> `@meterline/api/serverless`) on one same-origin Vercel domain.** | Split Render + Vercel hosting or full Next.js migration. | Eliminates cross-origin CORS fragility, free-tier server spin-down delays (`30–50s`), `localhost:4000` bundle fallback risk, and crawler self-proxy HTTP hops while keeping React/Vite and local Express testability intact. |

---

## Quick Start (Local Development)

### Prerequisites
- Node.js `>= 20.0.0` (`26.x` on Vercel Production)
- npm `>= 10.0.0`

### 1. Install Dependencies
```bash
npm install
```
*(On Windows PowerShell where script execution policies restrict `npm.ps1`, use `npm.cmd`.)*

### 2. Configure Environment Variables
Copy `.env.example` into `.env` (for local Express dev; never commit `.env`):

| Variable | Placement | Required | Default / Example | Purpose |
| :--- | :--- | :---: | :--- | :--- |
| `NODE_ENV` | Vercel Server Env | No | `production` | Runtime mode |
| `CORS_ORIGIN` | Vercel Server Env | Prod | Auto from `VERCEL_PROJECT_PRODUCTION_URL` or explicit `https://meterline-iota.vercel.app` | Strict normalized HTTP(S) origin allowlist (`*` rejected) |
| `RATE_LIMIT_WINDOW_MS` / `MAX_REQUESTS` | Vercel Server Env | No | `900000` / `120` | General `/api` warm-instance burst window & max requests |
| `INTAKE_RATE_LIMIT_WINDOW_MS` / `MAX` | Vercel Server Env | No | `900000` / `20` | `/api/intake` burst protection |
| `LEAD_RATE_LIMIT_WINDOW_MS` / `MAX` | Vercel Server Env | No | `900000` / `15` | `/api/leads` burst protection |
| `LLM_PROVIDER` / `LLM_MODEL` | Vercel Server Env | No | `openai` / default | Intake model selector |
| `LLM_TIMEOUT_MS` / `LLM_MAX_TOKENS` | Vercel Server Env | No | `15000` / `1200` | Upstream LLM timeout and output token ceiling |
| `LLM_DAILY_SPEND_CAP_USD` | Vercel Server Env | No | `5` | Estimated daily LLM admission guard (`<= 5` USD; process-local) |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | Vercel Secret Env **only** | Intake only | — | Backend-only secret matching `LLM_PROVIDER` |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Vercel Secret Env **only** | Persistence | — | Supabase project URL and `service_role` secret (never `VITE_`) |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Vercel Secret Env **only** | Email | — | Resend key and verified sender identity |
| `PUBLIC_APP_URL` / `PUBLIC_API_URL` | Vercel Server Env | Prod | `https://meterline-iota.vercel.app` | Same-origin base URLs for share links, emails, and `og:image` |
| `REPORT_DEFAULT_TTL_DAYS` | Vercel Server Env | No | `90` | Shared report TTL in days (`0` = non-expiring) |
| `VITE_API_BASE_URL` | Client Env (Optional) | No | Empty in Prod (same-origin) | Leave unset on Vercel so client fetches relative `/api/*` paths |

### 3. Build, Typecheck, and Run Tests
```bash
npm run build
npm run typecheck
npm run test
```
`npm run typecheck` checks `@meterline/shared`, `@meterline/api`, `@meterline/web`, and all `api/**/*.ts` Vercel serverless functions (`typecheck:crawler` via `tsconfig.crawler.json`).

### 4. Local Development Servers
```bash
npm run dev:api
npm run dev:web
```
In local Vite dev (`DEV === true`), requests default to `http://localhost:4000` (`npm run dev:api`); in Vite production builds (`vite build`), `getApiBaseUrl()` uses `''` (same-origin `/api/*` on Vercel).

---

## Deployment Instructions & Operational Notes

- Follow [DEPLOYMENT.md](DEPLOYMENT.md) and [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md) for Vercel-only + Supabase setup:
  1. Apply [001_init_meterline.sql](supabase/migrations/001_init_meterline.sql) and [002_revoke_rpc_anon_authenticated.sql](supabase/migrations/002_revoke_rpc_anon_authenticated.sql) in Supabase.
  2. Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (encrypted/sensitive server env), `PUBLIC_APP_URL`, `PUBLIC_API_URL`, `CORS_ORIGIN`, plus optional `RESEND_*` and LLM keys in Vercel Production Env. Leave `VITE_API_BASE_URL` unset.
  3. Deploy from repository root (`.`) with `vercel.json` (`npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/api && npm run build --workspace=@meterline/web`, outputting static assets to `apps/web/dist` and Node.js 26 serverless functions from `api/*.ts`).

---

## Documentation Index

- **Engineering:** [ARCHITECTURE.md](ARCHITECTURE.md) · [BUILD_LOG.md](BUILD_LOG.md) · [RETRO.md](RETRO.md) · [TESTS.md](TESTS.md) · [PRICING_SOURCES.md](PRICING_SOURCES.md) · [MODEL_TIERS.md](MODEL_TIERS.md) · [PROMPTS.md](PROMPTS.md)
- **Entrepreneurial:** [GTM.md](GTM.md) · [UNIT_ECONOMICS.md](UNIT_ECONOMICS.md) · [CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md) · [CUSTOMER_INTERVIEW_GUIDE.md](CUSTOMER_INTERVIEW_GUIDE.md) · [docs/CUSTOMER_RESEARCH_SIMULATIONS.md](docs/CUSTOMER_RESEARCH_SIMULATIONS.md) · [docs/SECONDARY_CUSTOMER_RESEARCH.md](docs/SECONDARY_CUSTOMER_RESEARCH.md) · [LANDING_COPY.md](LANDING_COPY.md) · [METRICS.md](METRICS.md)
- **Operations & Audits:** [FINAL_RELEASE_AUDIT.md](FINAL_RELEASE_AUDIT.md) · [FINAL_3_HOUR_STATUS.md](FINAL_3_HOUR_STATUS.md) · [DEPLOYMENT.md](DEPLOYMENT.md) · [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md) · [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) · [ENGINEERING_FINAL_REPORT.md](ENGINEERING_FINAL_REPORT.md) · [FINAL_SUBMISSION_CHECKLIST.md](FINAL_SUBMISSION_CHECKLIST.md) · [PHASE_6E_TASK_3_LIVE_DEPLOYMENT_REPORT.md](PHASE_6E_TASK_3_LIVE_DEPLOYMENT_REPORT.md)
