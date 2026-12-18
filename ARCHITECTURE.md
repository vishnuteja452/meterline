# Architecture — Meterline LLM Cost Optimizer

## 1. System Architecture

```mermaid
flowchart LR
  User["Visitor Browser (React + Vite + Tailwind + Recharts)"]
  Shared["@meterline/shared (Zod Schemas, Verified Pricing Catalog, Deterministic Waterfall Engine)"]
  API["Vercel Functions (api/*.ts -> @meterline/api/serverless; Node.js 26 Fluid Compute)"]
  LLM["External LLM Provider (Plain-English Intake Extraction Only)"]
  DB["Supabase PostgreSQL (Leads & Sanitized Public Reports)"]
  Email["Resend Transactional Email (Report Links)"]

  User -- "Shared Zod Validation & Catalog UI" --> Shared
  User -- "Same-Origin /api/* Requests" --> API
  API -- "Bounded Prompt + JSON Schema" --> LLM
  API -- "POST /api/calculate & Server Recompute" --> Shared
  API -- "POST /api/leads & GET /api/reports/:shareId" --> DB
  API -- "Send Report Link (Backend-Only)" --> Email
```

---

## 2. Data Flow (Plain-English Intake to Shareable Report)

1. **Input (Manual or Plain-English Intake)**:
   - Manual workload lines are validated directly against shared Zod schemas (`CalculateApiRequestSchema` / `WorkloadLineInputSchema`).
   - Plain-English descriptions (`<= 2,000` chars) are sent to `POST /api/intake` on `apps/api`, handled by `createWorkloadIntakeService()` in `apps/api/src/services/llmIntakeService.ts` using the versioned prompt in `apps/api/src/prompts/workloadIntakePrompt.ts`.
   - This is the **only** backend path that ever calls an external LLM (`openai`, `anthropic`, or `gemini`, configurable via `LLM_PROVIDER` and `LLM_MODEL`). If the LLM API key is missing (`503 LLM_NOT_CONFIGURED`), times out (`504 LLM_TIMEOUT`), hits rate/budget caps (`429`), or returns malformed/schema-invalid JSON (`502`), the API returns a safe error so users fall back cleanly to manual input.
   - `validateAndNormalizeIntakeOutput()` parses JSON strictly, validates against `LlmIntakeRawResultSchema`, reconciles `modelId` against `PRICING_CATALOG.models` (clearing unverified IDs rather than guessing), and marks `missingFields`, `inferredFields`, `uncertainFields`, and `assumptions` for user editing **before** calculation.
2. **Deterministic Cost & Optimization Engine (`POST /api/calculate` -> `packages/shared`)**:
   - Validated single (`{ workload }`) or multi-line (`{ workloads }`) payloads plus `pricingAsOf` (validated against real Gregorian calendar dates via `isValidCalendarDate`) and `assumptions` are passed straight to `analyzeWorkloads()`. No arithmetic or model ranking ever runs in Express routes or via an LLM.
3. **Lead Capture, Supabase Persistence, Sanitized Public Reports & Transactional Email (Phase 5 + Security Audit)**:
   - `POST /api/leads` validates `CreateLeadRequestSchema` (`email`, optional `company`, `role`, `monthlySpendBand`, explicit `consent: true`, and `calculationRequest`), normalizes email via `normalizeEmailAddress()`, and recomputes `analyzeWorkloads()` deterministically on the server so client-tampered totals cannot be saved.
   - `reportSanitizer.ts` replaces user-entered workload IDs and names with neutral sequential identifiers (`workload-1` / `Workload 1`, `workload-2` / `Workload 2`, enforced by `SanitizedWorkloadCostBreakdownSchema` and `SanitizedPublicReportPayloadSchema.strict()`) and computes a deterministic SHA-256 `report_hash` (`computeCanonicalReportHash`). Thus, public payloads contain zero lead PII, company details, internal UUIDs, or custom workload names/descriptions.
   - **Concurrent Idempotency & Zero-Orphan Persistence**: `public.leads` enforces `UNIQUE (email_normalized, report_hash)`. `createSupabaseReportRepository()` invokes the transactional PostgreSQL RPC `public.create_or_reuse_lead_report` (using a transaction-scoped `pg_advisory_xact_lock` on `(email_normalized, report_hash)` plus row locking), ensuring concurrent identical submissions either share one newly created report + lead in a single atomic DB transaction (rolling back cleanly if either insert fails) or reuse the existing active non-expired `share_id` (`200 OK`, `duplicateReportReused: true`). Expired or revoked links atomically re-point to a fresh active report without creating duplicate `leads` rows.
   - **Atomic Email Dispatch & Safe Retries**: Before calling Resend, `POST /api/leads` and `POST /api/leads/retry-email` acquire an atomic DB lease via `public.claim_lead_email_dispatch` (`email_dispatch_status` transitioning from `'pending' | 'failed'`—or stale `'sending'` after 120s—to `'sending'`). Concurrent retries or duplicate submissions observe `'already_sent'` or `'in_progress'` instead of double-sending. Failed deliveries mark `email_sent = false` and `email_dispatch_status = 'failed'` cleanly while keeping the saved report link active, and `POST /api/leads/retry-email` requires matching `{ shareId, email }` so third parties cannot probe emails or trigger unwanted dispatches. Email logs emit only masked 8-character `shareId` prefixes.
   - `findPublicReportByShareId()` selects explicit allowlisted columns (`share_id, status, expires_at, created_at, sanitized_payload`)—never returning internal UUID `id` or joined `leads` columns—and enforces `404` (missing), `410` (`revoked`), and `410` (expired) states.
4. **Social Preview PNG & Crawler-Readable Open Graph Metadata Strategy**:
   - Because `apps/web` is a client-rendered Vite SPA, social link crawlers (`Slack`, `LinkedIn`, `X`, `Discord`, `WhatsApp`, `Telegram`, `Meta`, Microsoft Teams `MicrosoftPreview`/`SkypeUriPreview`, Bluesky `Cardyb`) do not execute client React hydration when unfurling `/r/:shareId`.
   - `vercel.json` pairs with `api/crawler-report.ts`: standard browser `User-Agent` requests on `/r/:shareId` fall through to the SPA catch-all (`/index.html`), while social crawler `User-Agent` requests rewrite to `/api/crawler-report?shareId=:shareId`, which resolves the public report directly via `@meterline/api/serverless` against Supabase with zero cross-service HTTP hop (falling back to external `PUBLIC_API_URL` proxying only when Supabase is unconfigured).
   - `api/report-og.ts` serves `GET /api/reports/:shareId/og.png` (pure-TypeScript `node:zlib` `1200x630` PNG generator using only aggregate counts, savings/spend totals, and `pricingAsOf`, backed by per-instance `OgImageCache` with explicit `invalidateByShareId()`) and `api/crawler-report.ts` renders dynamic `og:title`, `og:description`, `og:image`, and `twitter:card` metadata without PII, custom workload names, or internal DB IDs.
   - All three public surfaces (`GET /api/reports/:shareId`, `GET /api/reports/:shareId/og.png`, and crawler `GET /r/:shareId`) always check Supabase active/revoked/expired status first and send `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` plus `Pragma: no-cache` so browsers, proxies, and CDNs cannot serve stale cached payloads or PNGs after a report expires or is revoked.

---

## 3. Frontend & Serverless Architecture, State & Stack Justification
- **React + TypeScript + Vite + Tailwind CSS + Recharts (`apps/web`)**:
  - `src/hooks/useMeterlineApp.ts`: Central React hook managing workload lines, calculation assumptions, view switching (`builder` <-> `results`) without losing form state, in-flight submission guards (`useRef` mutexes prevent duplicate `POST /api/calculate` or `POST /api/intake` submissions), and API error recovery.
  - `src/lib/storage.ts`: Versioned `localStorage` persistence (`meterline.workloads.v1`) validated with Zod on save and restore; corrupt or outdated stored payloads are discarded safely with a user recovery banner. Only workload inputs and calculation assumptions are persisted (never API keys, secrets, or lead PII).
  - `src/lib/validation.ts`: Reuses `WorkloadLineInputSchema`, `OptimizationAssumptionsSchema`, `PricingAsOfDateSchema`, and `PRICING_CATALOG` (`getModelsByProvider`, `getModelById`) from `@meterline/shared` for immediate field-level validation without silently substituting invalid entries.
  - `src/services/apiClient.ts`: Centralized HTTP client using same-origin `/api/*` relative paths in production builds (`import.meta.env.DEV ? 'http://localhost:4000' : ''` unless `VITE_API_BASE_URL` is explicitly overridden), eliminating any `localhost:4000` fallback from deployed bundles while validating outgoing payloads and incoming API responses with Zod.
  - `src/features/`: Modular `landing/`, `intake/`, `workloads/`, `results/`, and `reports/` components including 3 Recharts visualizations (`ResultsCharts.tsx`), per-workload Top-3 alternatives (`WorkloadResultCard.tsx`), savings-threshold banners (`>$1,000/mo` vs `<$50/mo` with a `"Tell me when prices drop for my stack"` placeholder CTA), lead capture (`LeadCaptureCard.tsx`), and sanitized public report view (`PublicReportPage.tsx`).
  - **Why calculation logic stays on the backend**: Keeping `analyzeWorkloads()` strictly behind `POST /api/calculate` (while sharing only read-only catalog rates and Zod schemas in the browser) guarantees single-source arithmetic, consistent pricing-date audits, zero LLM math, and identical API behavior across web UI and automated tests.
- **npm Workspaces Monorepo (`packages/shared`, `apps/api`, `apps/web`) + Root Vercel Functions (`api/*.ts`)**: Guarantees identical Zod validation schemas, pricing rates, and deterministic math across shared calculation helpers, local Express dev (`apps/api/src/app.ts`), and production Node.js 26 Vercel Functions (`api/*.ts` -> `apps/api/src/serverless.ts`) without duplicating business logic.
- **Vercel Serverless Compatibility, Limits & Cold-Start Considerations**:
  - **Runtime:** Node.js 26.x on Fluid Compute (`api/*.ts` handlers use Node `IncomingMessage`/`ServerResponse` directly rather than Edge Runtime).
  - **Body & Execution Caps:** Vercel caps HTTP bodies at `4.5 MB` globally; Meterline enforces a strict `64 KB` JSON limit (`413 PAYLOAD_TOO_LARGE`) handling both pre-parsed `VercelRequest.body` getters and raw streams. Function `maxDuration` is configured to `30s` (`vercel.json`) inside Hobby's `300s` limit and safely above `LLM_TIMEOUT_MS` (`15s`).
  - **Database Connections:** `@supabase/supabase-js` runs statelessly over HTTPS/PostgREST (`persistSession: false`, `autoRefreshToken: false`), avoiding persistent Postgres TCP socket exhaustion across serverless invocations.
  - **Process-Local State Across Cold Starts:** `InMemoryFixedWindowLimiter`, `DailySpendTracker`, and `OgImageCache` persist only across warm invocations on the same Fluid Compute instance; across cold starts or distinct instances, burst limits and daily LLM admission budgets reset cleanly (external shared store such as Redis is required for strict global enforcement at scale).

---

## 4. Deterministic Cost Formulas & Non-Double-Counting Waterfall

### Base Cost Formulas
For each workload line on model $M$:

$$\text{monthlyInputCost} = \frac{\text{monthlyRequests} \times \text{averageInputTokens} \times \text{inputPricePer1M}}{1{,}000{,}000}$$

$$\text{monthlyOutputCost} = \frac{\text{monthlyRequests} \times \text{averageOutputTokens} \times \text{outputPricePer1M}}{1{,}000{,}000}$$

$$\text{monthlyBaseCost} = \text{monthlyInputCost} + \text{monthlyOutputCost}, \quad \text{annualBaseCost} = \text{monthlyBaseCost} \times 12$$

### Why Levers Are Ordered in a Sequential Waterfall
Simply adding standalone percentage discounts across model switching, routing, caching, batching, and committed capacity double-counts savings (and can even produce >100% savings or negative costs). Meterline enforces **mutually exclusive traffic cohorts** and evaluates each lever strictly on the remaining spend from the prior step:

1. **Step 1 — Model Downgrade (`model_downgrade`)**:
   - Replaces the current model with the cheapest eligible model meeting `qualityRequirement` (`must_stay_frontier`, `good_enough`, `cheapest_that_works`) and `contextWindow`, excluding `unsuitable` models for `taskType`.
   - All subsequent levers (caching, batching) run on the **replacement model's actual prices**, never the retired model's prices.
2. **Step 2 — Easy-Traffic Model Routing (`model_routing`)**:
   - Disabled if `qualityRequirement === 'must_stay_frontier'`.
   - Otherwise, splits requests into two mutually exclusive cohorts: `routingEasyShare` (default `40%`, configurable) routed to the cheapest suitable small model (only if cheaper than the post-downgrade model), and `1 - routingEasyShare` (`60%`) kept on the post-downgrade model.
   - Default `40%` rationale: enterprise chat, support, and RAG traffic typically contains ~35–45% routine intents (greetings, FAQ lookups, simple formatting) that do not need mid-tier reasoning.
3. **Step 3 — Prompt Caching (`prompt_caching`)**:
   - Applied independently to each active cohort's input tokens (`repeatedPrefixShare`), using that model's verified `cachedInputCostPer1M` and `cacheWriteCostPer1M` (default `95%` cache hit rate, `5%` write/refresh). If a model does not publish a cached rate (`null`), caching savings for that cohort equal `$0`.
4. **Step 4 — Batch API Pricing (`batch_pricing`)**:
   - Applied to `batchEligibleShare` of each active cohort's **remaining post-caching** input cost and output cost—preventing batch discounts from being claimed on input dollars already saved by caching. If a model lacks Batch pricing (`null`), batch savings equal `$0`.
5. **Step 5 — Meterline Committed Capacity (`committed_capacity`)**:
   - Applies Meterline's assumed flat **20% discount** multiplicatively to the post-lever list-price spend (`costAfter = listOptimizedCost * 0.80`), rather than 20% of original unoptimized spend. Explicitly flagged `isAssumedDiscount: true`.

### Mathematical Guarantees
- Every step satisfies $C_{\text{before}} \ge C_{\text{after}} \ge 0$.
- The sum of incremental monthly savings across Steps 1–5 equals $C_0 - C_5$ exactly.
- Final optimized cost can never be negative or exceed unoptimized baseline cost.

---

## 5. Security, Abuse Protection & Bounding LLM Cost/Latency (API Layer)
- **HTTP Security & Body Caps**: `apps/api/src/app.ts` enables `helmet()` security headers, disables `x-powered-by`, enforces normalized `CORS_ORIGIN` HTTP(S) allowlisting (`parseCorsOrigins` + `isCorsOriginAllowed`, rejecting wildcards, non-HTTP(S) schemes, paths, and empty values), caps JSON payloads to `64kb`, and uses centralized error middleware (`apps/api/src/middleware/errorHandler.ts`) that converts malformed JSON, Zod errors, and `PricingValidationError`/`IntakeServiceError` exceptions into structured JSON without exposing stack traces or secret keys.
- **Bounded Plain-English Intake (`POST /api/intake`)**:
  - `IntakeRequestSchema` caps descriptions at `<= 2,000` characters and rejects empty/blank strings (`400 VALIDATION_ERROR`).
  - General `/api` traffic is bounded by `express-rate-limit` (`RATE_LIMIT_MAX_REQUESTS`, default `120` / 15 min), `/api/intake` has a stricter limiter (`INTAKE_RATE_LIMIT_MAX_REQUESTS`, default `20` / 15 min), and `/api/leads` enforces a dedicated lead-capture limiter (`LEAD_RATE_LIMIT_MAX_REQUESTS`, default `15` / 15 min).
  - External LLM calls use `AbortSignal.timeout(LLM_TIMEOUT_MS)` (default `15,000` ms), `temperature: 0`, and `max_tokens`/`maxOutputTokens` capped by `LLM_MAX_TOKENS` (default `1,200`).
  - `DailySpendTracker` acts as a **process-local estimated daily LLM budget/admission guard** backed by synchronous pre-dispatch reservations against `LLM_DAILY_SPEND_CAP_USD` (schema-capped `<= $5.00/day`), preventing concurrent requests from simultaneously reserving the same remaining budget.
  - Pre-call cost estimation (`estimateMaxCallCostUsd`) includes **both** `systemPrompt` and `userPrompt` token estimates plus `LLM_MAX_TOKENS`, priced via `resolveModelRateCeiling()`: if the configured `LLM_MODEL` is in `PRICING_CATALOG` with verified tiers, those catalog rates are used; if outside `PRICING_CATALOG` (including defaults `gpt-4o-mini`, `claude-haiku-4-5`, `gemini-2.5-flash`, or custom models) or above an unverified long-context cutoff, Meterline uses conservative fallback assumption rates (`$5.00/1M` input, `$25.00/1M` output) and surfaces a warning. These fallback rates are admission-control assumptions, **not** verified ceilings.
  - Unused reservation is released **only** when both `inputTokens` and `outputTokens` are reliably returned; if actual settled cost exceeds the reservation, the full uncapped actual cost is retained and subsequent requests are rejected once committed + reserved spend reaches or exceeds the cap. Incomplete telemetry or failed/timed-out requests commit the full reserved estimate so failures cannot silently bypass budget accounting.
  - **Budget Scope Limitations**: Because both input token pre-estimation and fallback model rates are approximations—and because reservations are in-memory per Node process—actual provider billing can exceed the configured estimate for an already-admitted request (especially on models outside `PRICING_CATALOG`), and multi-replica deployments require an external atomic store (e.g., Redis) for shared admission control.
- **No-Key Startup & Manual Fallback**: `parseApiEnv()` leaves LLM keys optional so `GET /health` and `POST /api/calculate` operate deterministically even when no LLM key is set (`POST /api/intake` returns `503 LLM_NOT_CONFIGURED`).

---

## 6. Known Limitations & Scaling to 10,000 Reports/Day
- **Date-Aware Pricing (`pricingAsOf`)**: Time-sensitive promotional pricing (e.g., `gemini-3.8-flash` stepping from `$0.75/$3.75` to `$1.50/$7.50`, cache read `$0.075` to `$0.15`, and batch `$0.375/$1.875` to `$0.75/$3.75` on `2027-01-01`) is selected deterministically via an explicit injectable `pricingAsOf` (`YYYY-MM-DD`, defaulting to the `2026-12-16` snapshot). The calculation engine never reads `new Date()` or `Date.now()`.
- **Context-Threshold Pricing Accuracy Modes (`pricingAccuracy`)**: Meterline distinguishes four explicit pricing-accuracy outcomes (plus a strict opt-out when uniform lengths are disabled):
  - **`verified_request_level` (`savingsVerified: true`)**: Every active model in the workload (`currentModel`, selected downgrade, and routing target) uses flat token rates with no context-length threshold, so aggregate `averageInputTokens` yields exact list-price token math without per-request distribution ambiguity (`allSavingsVerifiedRequestLevel: true` only when every workload in the analysis meets this bar).
  - **`estimate_explicit_threshold_split` (`savingsVerified: false`)**: Caller supplied `aboveThresholdRequestShare` on a threshold-sensitive model with verified long-context rates (`gpt-6.3-astra` >272K or `claude-haiku-5-5` >100K). Meterline computes scenario costs and waterfall savings using those cohorts, but flags `savingsVerified: false` (and aggregate `allSavingsVerifiedRequestLevel: false`) because supplying a percentage of requests above threshold still applies the overall `averageInputTokens` to both cohorts—it does not supply cohort-specific mean token lengths or prove exact request-level billing.
  - **`estimate_uniform_assumption` (`savingsVerified: false`)**: `assumeUniformRequestLengths: true` (default) and no `aboveThresholdRequestShare` is supplied on a threshold-sensitive model (`claude-haiku-5-5`, OpenAI GPT-6 models). Even when `averageInputTokens` is below the cutoff, individual requests exceeding the threshold incur higher billing; Meterline therefore attaches explicit warnings and marks `savingsVerified: false`.
  - **`withheld_unverified_pricing` / `withheld_missing_distribution` (`savingsVerified: false`)**: Cost and savings are withheld (`needs_review_unverified_long_context` or `needs_review_missing_distribution`) when either a model exceeds a threshold whose long-context rates are not published (`threshold_unverified` on `gpt-6.2-sol`, `gpt-6.1-terra`, `gpt-6-luna`), or `assumeUniformRequestLengths` is set to `false` without supplying `aboveThresholdRequestShare` (in which case threshold-sensitive candidates are also excluded from downgrade/routing recommendations).
- **Additional Pricing Assumptions**: DeepSeek Peak vs. Off-Peak UTC windows and hidden reasoning/thinking token multipliers are documented in `PRICING_SOURCES.md` and `MODEL_TIERS.md` rather than modeled as per-request time-series logs.
- **Scaling to 10,000 Reports/Day**:
  - Keep revocation/expiry checks authoritative at origin (or invalidate CDN surrogate keys explicitly on revocation) rather than long-lived immutable public HTTP caches.
  - Cache rendered Open Graph PNG bytes in Redis / object storage keyed by `(shareId, version)` with active status verified before returning signed/origin bytes.
  - Replace in-memory rate-limit/spend counters with Redis (Upstash) across horizontal API replicas, and enqueue Resend emails via an async job queue while keeping the DB lease (`claim_lead_email_dispatch`) as the idempotency guard.
