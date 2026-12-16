# Meterline — LLM Cost Optimizer

Meterline helps developers, engineering leads, and AI product teams audit their monthly LLM API spend across major providers, extract structured workloads from plain English, and model realistic, non-double-counted savings from model switching, easy-traffic routing, prompt caching, Batch APIs, and Meterline's assumed 20% committed-capacity discount.

> **Current implementation status (through Phase 3):** The shared pricing catalog, deterministic cost & waterfall optimization engine (`packages/shared`), and Express API backend (`apps/api`: `GET /health`, `POST /api/calculate`, `POST /api/intake`) are implemented and tested locally. The full frontend interactive UI, Supabase lead persistence, Resend emails, public shareable reports, and live deployment URL will be added in Phases 4–5.

---

## Implemented Architecture & API Endpoints

- **`@meterline/shared` (`packages/shared`)**: Single source of truth for Zod validation schemas (`WorkloadLineInputSchema`, `CalculateApiRequestSchema`, `IntakeRequestSchema`, `IntakeResponseSchema`, `LlmIntakeRawResultSchema`, `PricingAsOfDateSchema`), 23 verified model price entries across 6 providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`), quality tiers (`MODEL_TIERS.md`), and the deterministic 5-step optimization waterfall engine.
- **`@meterline/api` (`apps/api`)**:
  - `GET /health` — Health check and supported providers from `@meterline/shared`.
  - `POST /api/calculate` — Validates single (`{ workload }`) or multi-line (`{ workloads }`) requests plus `pricingAsOf` and `assumptions`, runs `analyzeWorkloads()`, and returns monthly/annual baseline costs, optimized costs, savings breakdowns, 5-step waterfall attribution, top-3 model alternatives, and pricing warnings. Works **without** any LLM API key configured.
  - `POST /api/intake` — Accepts a bounded plain-English `description` (`<= 2,000` chars), sends it to a backend-configured LLM (`openai`, `anthropic`, or `gemini`), parses and validates JSON with Zod, reconciles model IDs against the verified catalog, explicitly flags `missingFields`, `inferredFields`, `uncertainFields`, and `assumptions`, and uses per-IP rate limiting, timeouts, and a process-local **estimated daily LLM budget/admission guard** (`<= $5/day` configurable cap; actual provider billing can exceed pre-call estimates for admitted requests, particularly on models outside `PRICING_CATALOG` — see [ARCHITECTURE.md](ARCHITECTURE.md)).
- **`@meterline/web` (`apps/web`)**: React + TypeScript + Vite + Tailwind CSS workspace (full interactive calculator and report UI planned in Phase 4).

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
| `LLM_PROVIDER` | No | `openai` | Intake LLM provider (`openai`, `anthropic`, `gemini`) |
| `LLM_MODEL` | No | Provider default | Optional model override (`gpt-4o-mini`, `claude-haiku-4-5`, `gemini-2.5-flash`) |
| `LLM_TIMEOUT_MS` | No | `15000` | Upstream LLM request timeout (ms) |
| `LLM_MAX_TOKENS` | No | `1200` | Maximum completion tokens for extraction |
| `LLM_DAILY_SPEND_CAP_USD` | No | `5` | Estimated daily LLM budget/admission guard in USD (`<= 5`, max; not a provider billing guarantee) for `/api/intake` |
| `OPENAI_API_KEY` | Intake only | — | Backend secret when `LLM_PROVIDER=openai` |
| `ANTHROPIC_API_KEY` | Intake only | — | Backend secret when `LLM_PROVIDER=anthropic` |
| `GEMINI_API_KEY` | Intake only | — | Backend secret when `LLM_PROVIDER=gemini` |
| `VITE_API_BASE_URL` | No | `http://localhost:4000` | API base URL used by `apps/web` |

### 3. Build, Typecheck, and Run Tests
```bash
npm run build
npm run typecheck
npm run test
```

### 4. Start Local API Server
```bash
npm run dev:api
```

---

## Documentation Index

- [ARCHITECTURE.md](ARCHITECTURE.md) — System diagram, intake flow, deterministic waterfall math, security & cost bounds, and known limitations.
- [PRICING_SOURCES.md](PRICING_SOURCES.md) — Official provider pricing URLs and verification dates for all 23 catalog models.
- [MODEL_TIERS.md](MODEL_TIERS.md) — Task-type suitability tiers and benchmark/evidence notes.
- [PROMPTS.md](PROMPTS.md) — Full LLM extraction system prompt, raw/normalized Zod schemas, and validation/fallback strategy.
- [BUILD_LOG.md](BUILD_LOG.md) — Dated daily engineering progress log.
