# Meterline — LLM Cost Optimizer

Meterline helps developers, engineering leads, and AI product teams audit their monthly LLM API spend across major providers, extract structured workloads from plain English, and model realistic, non-double-counted savings from model switching, easy-traffic routing, prompt caching, Batch APIs, and Meterline's assumed 20% committed-capacity discount.

> **Current Implementation & Release Status (2026-12-18):**  
> - **Local Engineering & CI Verified:** The shared 23-model verified pricing catalog & deterministic 5-step waterfall engine (`packages/shared`), Express backend (`apps/api`: `GET /health`, `POST /api/calculate`, `POST /api/intake`, `POST /api/leads`, `POST /api/leads/retry-email`, `GET /api/reports/:shareId`, `GET /api/reports/:shareId/og.png`, `GET /r/:shareId`), CORS normalization, Supabase SQL migration + RPCs (`supabase/migrations/001_init_meterline.sql`), Resend delivery + retry, responsive React + Recharts frontend (`apps/web`), GitHub Actions CI (`.github/workflows/ci.yml`), Vercel SPA + Teams/Bluesky/social crawler proxy (`vercel.json` + `api/crawler-report.ts` + `tsconfig.crawler.json`), and Render blueprint (`render.yaml`) are committed on public GitHub (`https://github.com/vishnuteja452/meterline`) with green CI (`Meterline CI` run `50324698085`) and `80/80` local Vitest tests passing across `14` files.  
> - **Partial Live Deployment:** The **Vercel frontend is live** at `https://meterline-iota.vercel.app/` (`HTTP 200` verified; edge crawler routing active). **Backend, Database & Email remain blocked pending Render/Supabase/Resend dashboard authentication**, so live API calculations, persistence, email, and upstream OG previews are not yet connected.
> - **Assignment Deliverables Outstanding:** Live Render + Supabase + Resend provisioning & Vercel env sync (`VITE_API_BASE_URL` / `PUBLIC_API_URL`), >= 3 live screenshots, demo video, 3 genuine customer interviews (`0/3`), mobile Lighthouse verification, and remaining multi-day commit/build-log cadence (`3/6` dates logged).

---

## Live Deployment, Screenshots & Demo Video

- **Live Frontend URL (Vercel):** https://meterline-iota.vercel.app/ *(Verified `HTTP 200` on `2026-12-18`; renders SPA cleanly, `api/crawler-report.ts` returns controlled `HTTP 503`/`400` pending backend `PUBLIC_API_URL`, client API calls await Render `VITE_API_BASE_URL`)*
- **Live Backend API URL (Render):** `[PENDING DEPLOYMENT — Blocked awaiting Render, Supabase, and Resend dashboard sign-in]`
- **Demo Video:** `[PENDING RECORDING — Placeholder for demo video link once end-to-end backend + frontend deployment is complete]`
- **Screenshots (minimum 3 from live full-stack deployed URL required before submission):**
  1. `[PENDING LIVE DEPLOYMENT — Screenshot 1: Hero Landing, Plain-English Intake Drawer & Multi-Workload Builder]`
  2. `[PENDING LIVE DEPLOYMENT — Screenshot 2: Results Dashboard, Headline KPIs, Recharts Waterfall & Top-3 Alternatives]`
  3. `[PENDING LIVE DEPLOYMENT — Screenshot 3: Sanitized Public Report (/r/:shareId) & Responsive Mobile Viewport]`

*(Local development UI flows were inspected on local dev servers during Phase 4, but localhost captures do not substitute for live deployment screenshots.)*

---

## Implemented Architecture, User Workflow & Tech Stack

- **Stack:** TypeScript npm workspaces monorepo — React 19 + Vite + Tailwind CSS + Recharts (`@meterline/web`), Node.js 20 + Express (`@meterline/api`), Zod validation + deterministic engine (`@meterline/shared`), PostgreSQL via Supabase, transactional email via Resend, and Vitest for automated testing.
- **`@meterline/shared` (`packages/shared`)**: Single source of truth for Zod schemas (`WorkloadLineInputSchema`, `CalculateApiRequestSchema`, `IntakeRequestSchema`, `IntakeResponseSchema`, `LlmIntakeRawResultSchema`, `PricingAsOfDateSchema`), `23` verified model price entries across `6` providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together` — note DeepSeek publishes `2` active models `deepseek-v4-pro` and `deepseek-flash`), task-suitability tiers (`MODEL_TIERS.md`), and the deterministic 5-step optimization waterfall engine.
- **`@meterline/api` (`apps/api`)**:
  - `GET /health` — Health check and supported providers from `@meterline/shared`.
  - `POST /api/calculate` — Validates single or multi-line workloads, `pricingAsOf`, and assumptions, runs `analyzeWorkloads()`, and returns current/optimized monthly & annual costs, 5-step waterfall attribution, per-workload top-3 model alternatives, and pricing verification warnings. Works **without** any LLM API key configured.
  - `POST /api/intake` — Accepts a bounded plain-English `description` (`<= 2,000` chars), calls a backend-configured LLM (`openai`, `anthropic`, or `gemini`), validates strict JSON with Zod, reconciles model IDs against the verified catalog, explicitly surfaces `missingFields`, `inferredFields`, `uncertainFields`, and `assumptions`, enforces per-IP rate limits + timeouts, and applies a process-local **estimated daily LLM budget/admission guard** (`<= $5/day` configurable cap; actual provider billing can exceed pre-call estimates for admitted requests, particularly on models outside `PRICING_CATALOG` — see [ARCHITECTURE.md](ARCHITECTURE.md)).
  - `POST /api/leads` — Validates lead fields (`email` required; optional `company`, `role`, `monthlySpendBand`; `consent: true`) + `calculationRequest`, recomputes totals server-side, neutralizes private workload names/IDs (`Workload 1`, `Workload 2`), atomically creates or reuses `(email_normalized, report_hash)` via `create_or_reuse_lead_report`, claims an atomic dispatch lease (`claim_lead_email_dispatch`), and sends the sanitized report link via Resend (`emailSent` reports actual delivery status honestly).
  - `POST /api/leads/retry-email` — Verifies matching `{ shareId, email }` against active non-expired/non-revoked reports under rate limiting and safely retries failed email delivery without creating duplicate leads or reports.
  - `GET /api/reports/:shareId`, `GET /api/reports/:shareId/og.png`, & `GET /r/:shareId` — Serves PII-stripped sanitized public JSON, pure-TS `node:zlib` `1200x630` Open Graph PNGs, and crawler-readable Open Graph HTML metadata with `Cache-Control: no-store` (`app.disable('etag')`), enforcing `404` (missing) and `410` (revoked/expired) across all three public surfaces.
- **`@meterline/web` (`apps/web`)**:
  - **No-Login Workflow:** Landing CTA (`"Analyze my LLM costs"`) → optional plain-English AI intake (with human confirmation required for missing/uncertain fields and automatic manual fallback) → multi-workload builder (`localStorage` `meterline.workloads.v1` persistence without silent substitution on stale models) → Results Dashboard (KPI cards, 3 Recharts figures, per-workload Top-3 alternatives, `>$1,000/mo` vs `<$50/mo` messaging, assumed 20% discount disclosure) → optional post-result **Save & Share Report** (`POST /api/leads`) and public `/r/:shareId` route.

---

## Decisions (5 Key Engineering & Product Trade-Offs)

| # | Decision Made | Alternative Considered | Why Meterline Chose This Design |
| :---: | :--- | :--- | :--- |
| **1** | **Isolate LLM usage strictly to `POST /api/intake` JSON extraction while computing all prices, tiers, and savings in deterministic TypeScript (`packages/shared`).** | Using an LLM end-to-end to select cheaper models, apply caching/batch math, or format cost tables. | Prevents LLM arithmetic hallucinations, invented model prices, and prompt-injection manipulation; guarantees repeatable penny-exact output and allows `/api/calculate` to run without any LLM credentials. |
| **2** | **Apply optimizations in a sequential non-double-counting waterfall with explicit `pricingAccuracy` flags (`verified_request_level` vs. `estimate_*` vs. `withheld_unverified_pricing`).** | Adding standalone `%` discounts together or averaging unverified long-context cliffs (`>100K` / `>272K`). | Summing independent percentages overstates savings (potentially >100%); cohort waterfall ordering ensures caching and batching only discount remaining spend, while context warnings keep unpublished long-context cliffs honest. |
| **3** | **Enforce `(email_normalized, report_hash)` deduplication and email dispatch leases inside PostgreSQL RPCs (`create_or_reuse_lead_report`, `claim_lead_email_dispatch`).** | Checking duplicates with an application-level `SELECT` followed by `INSERT` calls and cleanup deletes. | Concurrent `POST /api/leads` calls bypassed app-level checks by generating two distinct report UUIDs; transactional row/advisory locks in PostgreSQL enforce single-report and single-email invariants cleanly. |
| **4** | **Serve `/r/:shareId`, `/api/reports/:shareId`, and `og.png` with `Cache-Control: no-store`, disabled weak ETags, and neutralized `Workload 1` / `Workload 2` labels.** | Caching public reports/PNGs via CDN `max-age` headers and keeping user-entered workload names. | Revoking or expiring a shared report must take effect immediately across all surfaces without stale `304` proxy hits, and neutral labels ensure internal feature names or sensitive descriptions never leak publicly. |
| **5** | **Keep `apps/web` a static Vite React SPA and add a `User-Agent`-scoped Vercel proxy (`vercel.json` + `api/crawler-report.ts`) for `/r/:shareId` social previews.** | Migrating the entire frontend to Next.js/SSR just to render Open Graph meta tags for `/r/:shareId`. | Preserves fast static SPA delivery and clean workspace separation while serving crawlers (Slack, X, LinkedIn, Discord, Meta, WhatsApp, Telegram, Applebot, Microsoft Teams `MicrosoftPreview`/`SkypeUriPreview`, Bluesky `Cardyb`) dynamic `no-store` HTML tags. |

---

## Quick Start (Local Development)

### Prerequisites
- Node.js `>= 20.0.0`
- npm `>= 10.0.0`

### 1. Install Dependencies
```bash
npm install
```
*(On Windows PowerShell where script execution policies restrict `npm.ps1`, use `npm.cmd`.)*

### 2. Configure Environment Variables
Copy `.env.example` values into `apps/api/.env` (or root `.env`) and leave LLM/Supabase/Resend keys blank if you only need health checks and deterministic cost calculations:

| Variable | Scope | Required | Default / Example | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `PORT` | Render / API | No | `4000` (auto on Render) | API server listening port |
| `NODE_ENV` | Render / API | No | `development` | Runtime mode (`development`, `test`, `production`) |
| `CORS_ORIGIN` | Render / API | Yes (Prod) | `http://localhost:5173` | Normalized comma-separated HTTP(S) frontend origin(s); trailing `/` stripped automatically; `*` rejected |
| `RATE_LIMIT_WINDOW_MS` | Render / API | No | `900000` | General `/api` rate-limit window (ms) |
| `RATE_LIMIT_MAX_REQUESTS` | Render / API | No | `120` | Max `/api` requests per IP per window |
| `INTAKE_RATE_LIMIT_WINDOW_MS` | Render / API | No | `900000` | `/api/intake` rate-limit window (ms) |
| `INTAKE_RATE_LIMIT_MAX_REQUESTS` | Render / API | No | `20` | Max `/api/intake` requests per IP per window |
| `LEAD_RATE_LIMIT_WINDOW_MS` | Render / API | No | `900000` | `/api/leads` rate-limit window (ms) |
| `LEAD_RATE_LIMIT_MAX_REQUESTS` | Render / API | No | `15` | Max `/api/leads` requests per IP per window |
| `LLM_PROVIDER` | Render / API | No | `openai` | Intake LLM provider (`openai`, `anthropic`, `gemini`) |
| `LLM_MODEL` | Render / API | No | Provider default | Optional override (`gpt-4o-mini`, `claude-haiku-4-5`, `gemini-2.5-flash`) |
| `LLM_TIMEOUT_MS` | Render / API | No | `15000` | Upstream LLM request timeout (ms) |
| `LLM_MAX_TOKENS` | Render / API | No | `1200` | Maximum completion tokens for extraction |
| `LLM_DAILY_SPEND_CAP_USD` | Render / API | No | `5` | Estimated daily LLM budget/admission guard (`<= 5` USD max; admission control only) |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | Render / API only | Intake only | — | Backend-only secret matching `LLM_PROVIDER` |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Render / API only | Persistence | — | Production Supabase URL and backend-only `service_role` secret |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Render / API only | Email | — | Backend-only Resend secret and DNS-verified sender identity |
| `PUBLIC_APP_URL` | Render / API | Yes (Prod) | `http://localhost:5173` | Public frontend base URL used in share links, email buttons, and `og:url` |
| `PUBLIC_API_URL` | Render **&** Vercel | Yes (Prod) | `http://localhost:4000` | Public API URL used in `og:image` links and `api/crawler-report.ts` |
| `REPORT_DEFAULT_TTL_DAYS` | Render / API | No | `90` | Expiration window for shared links in days (`0` = non-expiring) |
| `VITE_API_BASE_URL` | Vercel (`apps/web`) | Yes (Prod) | `http://localhost:4000` | Backend API base URL baked into Vite bundle at build time |

### 3. Build, Typecheck, and Run Tests
```bash
npm run build
npm run typecheck
npm run test
```
`npm run typecheck` checks `@meterline/shared`, `@meterline/api`, `@meterline/web`, and Vercel's root `api/crawler-report.ts` (`typecheck:crawler` via `tsconfig.crawler.json`).

### 4. Start Local Servers
```bash
npm run dev:api
npm run dev:web
```
Open `http://localhost:5173` (sends requests to `VITE_API_BASE_URL`, default `http://localhost:4000`). Manual workload calculation works without any LLM, Supabase, or Resend credentials.

---

## Deployment Instructions & Operational Notes

- Follow the full deployment runbook in [DEPLOYMENT.md](DEPLOYMENT.md) and operator step-by-step verification in [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md):
  1. Run [supabase/migrations/001_init_meterline.sql](supabase/migrations/001_init_meterline.sql) in Supabase and configure Resend sender DNS (`SPF`/`DKIM`).
  2. Deploy `@meterline/api` on Render from repository root (`.`) using `render.yaml` (`npm ci && npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/api`).
  3. Deploy `@meterline/web` + `api/crawler-report.ts` on Vercel from repository root (`.`) using `vercel.json` **with `VITE_API_BASE_URL` and `PUBLIC_API_URL` pointing to Render before build**.
  4. Update Render `CORS_ORIGIN` and `PUBLIC_APP_URL` to the exact Vercel `https://` origin and redeploy Render.
- **Cold-Start Caveat (`plan: free`):** Render's free tier spins down idle services (`30–50+` seconds cold start), which exceeds `api/crawler-report.ts`'s `8,000 ms` upstream timeout and external crawler deadlines. Use an always-on backend for reliable first-hit social previews, or accept that initial post-idle crawler requests on `plan: free` can fail (`502`).

---

## Documentation Index

- **Engineering:** [ARCHITECTURE.md](ARCHITECTURE.md) · [BUILD_LOG.md](BUILD_LOG.md) · [RETRO.md](RETRO.md) · [TESTS.md](TESTS.md) · [PRICING_SOURCES.md](PRICING_SOURCES.md) · [MODEL_TIERS.md](MODEL_TIERS.md) · [PROMPTS.md](PROMPTS.md)
- **Entrepreneurial:** [GTM.md](GTM.md) · [UNIT_ECONOMICS.md](UNIT_ECONOMICS.md) · [CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md) · [CUSTOMER_INTERVIEW_GUIDE.md](CUSTOMER_INTERVIEW_GUIDE.md) · [LANDING_COPY.md](LANDING_COPY.md) · [METRICS.md](METRICS.md)
- **Operations & Audits:** [DEPLOYMENT.md](DEPLOYMENT.md) · [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md) · [PHASE_6C_TASK_3_RELEASE_READINESS_REPORT.md](PHASE_6C_TASK_3_RELEASE_READINESS_REPORT.md)
