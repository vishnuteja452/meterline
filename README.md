# Meterline — LLM Cost Optimizer

Meterline helps developers, engineering leads, and AI product teams audit their monthly LLM API spend across major providers, extract structured workloads from plain English, and model realistic, non-double-counted savings from model switching, easy-traffic routing, prompt caching, Batch APIs, and Meterline's assumed 20% committed-capacity discount.

> **Current implementation status (through Phase 6A):** The shared pricing catalog & deterministic cost engine (`packages/shared`), Express backend (`apps/api`: `GET /health`, `POST /api/calculate`, `POST /api/intake`, `POST /api/leads`, `POST /api/leads/retry-email`, `GET /api/reports/:shareId`, `GET /api/reports/:shareId/og.png`, `GET /r/:shareId`), PostgreSQL SQL schema + RPCs (`supabase/migrations/001_init_meterline.sql`), Resend delivery + retry, responsive React + Recharts frontend (`apps/web`), GitHub Actions CI (`.github/workflows/ci.yml`), Vercel SPA/crawler routing (`vercel.json` + `api/crawler-report.ts`), and Render blueprint (`render.yaml`) are implemented and verified locally. Live Supabase/Resend/Vercel/Render deployment awaits environment credentials (see [DEPLOYMENT.md](DEPLOYMENT.md)).

---

## Implemented Architecture & API Endpoints

- **`@meterline/shared` (`packages/shared`)**: Single source of truth for Zod validation schemas (`WorkloadLineInputSchema`, `CalculateApiRequestSchema`, `IntakeRequestSchema`, `IntakeResponseSchema`, `LlmIntakeRawResultSchema`, `PricingAsOfDateSchema`), 23 verified model price entries across 6 providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`), quality tiers (`MODEL_TIERS.md`), and the deterministic 5-step optimization waterfall engine.
- **`@meterline/api` (`apps/api`)**:
  - `GET /health` — Health check and supported providers from `@meterline/shared`.
  - `POST /api/calculate` — Validates single (`{ workload }`) or multi-line (`{ workloads }`) requests plus `pricingAsOf` and `assumptions`, runs `analyzeWorkloads()`, and returns monthly/annual baseline costs, optimized costs, savings breakdowns, 5-step waterfall attribution, top-3 model alternatives, and pricing warnings. Works **without** any LLM API key configured.
  - `POST /api/intake` — Accepts a bounded plain-English `description` (`<= 2,000` chars), sends it to a backend-configured LLM (`openai`, `anthropic`, or `gemini`), parses and validates JSON with Zod, reconciles model IDs against the verified catalog, explicitly flags `missingFields`, `inferredFields`, `uncertainFields`, and `assumptions`, and uses per-IP rate limiting, timeouts, and a process-local **estimated daily LLM budget/admission guard** (`<= $5/day` configurable cap; actual provider billing can exceed pre-call estimates for admitted requests, particularly on models outside `PRICING_CATALOG` — see [ARCHITECTURE.md](ARCHITECTURE.md)).
  - `POST /api/leads` — Validates lead contact details (`email` required, optional `company`, `role`, `monthlySpendBand`, `consent: true`) + `calculationRequest`, recomputes costs server-side via `analyzeWorkloads()`, replaces user workload names/IDs with neutral labels (`Workload 1`, `Workload 2`), persists or reuses `(email_normalized, report_hash)` inside a single PostgreSQL transaction (`create_or_reuse_lead_report`), claims an atomic email dispatch lease (`claim_lead_email_dispatch`), and triggers Resend delivery (`emailSent` reflects actual delivery outcome honestly).
  - `POST /api/leads/retry-email` — Verifies matching `{ shareId, email }` against active non-expired/non-revoked reports under rate limiting and atomically retries failed email delivery without creating duplicate leads or reports.
  - `GET /api/reports/:shareId` — Validates URL-safe `shareId` (`16–64` chars), verifies active/non-expired/non-revoked status with non-cacheable HTTP headers (`Cache-Control: no-store`), and returns the PII-stripped sanitized report (`404` missing, `410` expired/revoked, `400` malformed, `503` unconfigured).
  - `GET /api/reports/:shareId/og.png` & `GET /r/:shareId` — Generates a `1200x630` PNG social preview image (summary figures only; zero PII or custom workload names) and serves crawler-readable Open Graph / Twitter Card HTML metadata with revocation/expiry enforcement and `no-store` HTTP headers.
- **`@meterline/web` (`apps/web`)**: React 19 + TypeScript + Vite + Tailwind CSS + Recharts frontend application featuring:
  - **Landing & Problem Overview**: Explains Meterline, supported provider scopes, and includes the `"Analyze my LLM costs"` CTA.
  - **Plain-English AI Intake (`POST /api/intake`)**: Lets users describe stacks in ordinary English, reviews editable extracted drafts with explicit `missingFields`, `inferredFields`, `uncertainFields`, and `assumptions`, requires manual confirmation for uncertain models, and falls back cleanly to manual entry when the backend LLM key is absent or unavailable.
  - **Multi-Workload Builder & Persistence**: Supports adding, editing, and removing workload lines (`provider` + catalog-filtered `modelId`, request/token counts, task type, quality tier, prefix/batch shares, optional context-threshold split) plus calculation assumptions, persisted safely across browser reloads in `localStorage` (`meterline.workloads.v1`, no secrets or lead data stored).
  - **Results Dashboard (`POST /api/calculate`)**: Displays headline KPIs, Recharts charts (current vs. optimized spend, lever attribution, sequential 5-step waterfall), per-workload top-3 cheaper alternatives, pricing verification badges/warnings, explicit disclosure of Meterline's assumed 20% committed-capacity discount, savings-threshold messaging (`>$1,000/mo` vs `<$50/mo`), and inline **Save & Share Report** lead-capture card (`POST /api/leads`) with copy-link action and honest email status feedback.
  - **Public Shareable Report Route (`/r/:shareId`)**: Displays clean read-only optimization breakdowns, charts, and Top-3 alternatives with private contact info stripped and clear error views for expired, revoked, or invalid links.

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
Copy `.env.example` values into `apps/api/.env` (or root `.env`) and leave LLM keys blank if you only need health checks and deterministic cost calculations:

| Variable | Required | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `4000` | API server listening port |
| `NODE_ENV` | No | `development` | Runtime mode (`development`, `test`, `production`) |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Allowed frontend origin(s), comma-separated |
| `RATE_LIMIT_WINDOW_MS` | No | `900000` | General `/api` rate-limit window (ms) |
| `RATE_LIMIT_MAX_REQUESTS` | No | `120` | Max `/api` requests per IP per window |
| `INTAKE_RATE_LIMIT_WINDOW_MS` | No | `900000` | `/api/intake` rate-limit window (ms) |
| `INTAKE_RATE_LIMIT_MAX_REQUESTS` | No | `20` | Max `/api/intake` requests per IP per window |
| `LEAD_RATE_LIMIT_WINDOW_MS` | No | `900000` | `/api/leads` rate-limit window (ms) |
| `LEAD_RATE_LIMIT_MAX_REQUESTS` | No | `15` | Max `/api/leads` requests per IP per window |
| `LLM_PROVIDER` | No | `openai` | Intake LLM provider (`openai`, `anthropic`, `gemini`) |
| `LLM_MODEL` | No | Provider default | Optional model override (`gpt-4o-mini`, `claude-haiku-4-5`, `gemini-2.5-flash`) |
| `LLM_TIMEOUT_MS` | No | `15000` | Upstream LLM request timeout (ms) |
| `LLM_MAX_TOKENS` | No | `1200` | Maximum completion tokens for extraction |
| `LLM_DAILY_SPEND_CAP_USD` | No | `5` | Estimated daily LLM budget/admission guard in USD (`<= 5`, max; not a provider billing guarantee) for `/api/intake` |
| `OPENAI_API_KEY` | Intake only | — | Backend secret when `LLM_PROVIDER=openai` |
| `ANTHROPIC_API_KEY` | Intake only | — | Backend secret when `LLM_PROVIDER=anthropic` |
| `GEMINI_API_KEY` | Intake only | — | Backend secret when `LLM_PROVIDER=gemini` |
| `SUPABASE_URL` | Persistence | — | Supabase project URL (`apps/api` backend-only) |
| `SUPABASE_SERVICE_ROLE_KEY` | Persistence | — | Supabase service-role secret key (`apps/api` backend-only; never expose in `apps/web`) |
| `RESEND_API_KEY` | Email | — | Resend API key (`apps/api` backend-only) |
| `RESEND_FROM_EMAIL` | Email | — | Verified Resend sender address (e.g., `Meterline Reports <reports@yourdomain.com>`) |
| `PUBLIC_APP_URL` | No | `http://localhost:5173` | Public frontend base URL used in share links and email buttons |
| `PUBLIC_API_URL` | No | `http://localhost:4000` | Public API base URL used in `og:image` URLs |
| `REPORT_DEFAULT_TTL_DAYS` | No | `90` | Expiration window for shared links in days (`0` = non-expiring) |
| `VITE_API_BASE_URL` | No | `http://localhost:4000` | API base URL used by `apps/web` |

### 3. Supabase & Resend Setup (Optional for Local Calculations; Required for Persistence & Email)
1. **Supabase PostgreSQL**:
   - Create a Supabase project and run [supabase/migrations/001_init_meterline.sql](supabase/migrations/001_init_meterline.sql) in the SQL Editor (or via `supabase db push`).
   - Copy Project URL -> `SUPABASE_URL` and `service_role` key -> `SUPABASE_SERVICE_ROLE_KEY` in your backend `.env`. RLS stays enabled on `public_reports` and `leads` so browser clients cannot query them directly.
2. **Resend Transactional Email**:
   - Create a Resend API key (`RESEND_API_KEY`) and configure a verified sender domain/address (`RESEND_FROM_EMAIL`).
   - If Resend credentials are omitted or fail, saved shareable links still return from `POST /api/leads` with `emailSent: false` and an honest copy-link fallback.

### 4. Build, Typecheck, and Run Tests
```bash
npm run build
npm run typecheck
npm run test
```

### 5. Start Local Backend & Frontend Dev Servers
Run both workspaces in separate terminals (or build shared + API first):
```bash
npm run dev:api
npm run dev:web
```
The frontend runs at `http://localhost:5173` and sends calculation/intake requests to `VITE_API_BASE_URL` (default `http://localhost:4000`). Manual workload entry and `POST /api/calculate` work end-to-end even with no LLM API key configured.

---

## Documentation Index

- [DEPLOYMENT.md](DEPLOYMENT.md) — Exact Vercel, Render, Supabase, Resend, and GitHub Actions CI setup, social crawler routing, and verification steps.
- [ARCHITECTURE.md](ARCHITECTURE.md) — System diagram, intake/calculation flows, frontend state/persistence, deterministic waterfall math, security bounds, and known limitations.
- [PRICING_SOURCES.md](PRICING_SOURCES.md) — Official provider pricing URLs and verification dates for all 23 catalog models.
- [MODEL_TIERS.md](MODEL_TIERS.md) — Task-type suitability tiers and benchmark/evidence notes.
- [PROMPTS.md](PROMPTS.md) — Full LLM extraction system prompt, raw/normalized Zod schemas, and validation/fallback strategy.
- [TESTS.md](TESTS.md) — Inventory of automated Vitest test suites across shared engine, Express API, and React UI.
- [BUILD_LOG.md](BUILD_LOG.md) — Dated daily engineering progress log.
