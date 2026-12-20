# Meterline — Automated Test Inventory (`TESTS.md`)

All automated tests run via Vitest across the npm workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`).

## How to Build, Typecheck & Run Tests

```bash
# Clean install and full workspace verification
npm run build
npm run typecheck
npm run test

# Or run tests per workspace
npm run test --workspace=@meterline/shared
npm run test --workspace=@meterline/api
npm run test --workspace=@meterline/web

# Explicit TypeScript check for Vercel root crawler proxy (also chained into root typecheck)
npm run typecheck:crawler
```
*(On Windows PowerShell where `npm.ps1` execution is restricted, use `npm.cmd`.)*

---

## Verified Automated Test Summary (`90` Tests Across `16` Files)

Observed on `2026-12-20` (`npm.cmd run build`, `npm.cmd run typecheck`, `npm.cmd test` all exited `0`):

- **Total test files:** `16` (`4` in `@meterline/shared`, `7` in `@meterline/api`, `5` in `@meterline/web`)
- **Total automated tests:** `90` passed, `0` failed, `0` skipped

| Workspace | File | Tests | Focus |
| :--- | :--- | :---: | :--- |
| `@meterline/shared` | `packages/shared/src/__tests__/smoke.test.ts` | 2 | Workspace schema & provider export smoke checks |
| `@meterline/shared` | `packages/shared/src/__tests__/pricing.test.ts` | 4 | 6 providers, 23 verified models (`>= 18` baseline), flagship/mid/economy coverage, source URLs & verification dates |
| `@meterline/shared` | `packages/shared/src/__tests__/calculator.test.ts` | 22 | Deterministic base costs, caching vs. write surcharges, batch pricing, routing quality tiers (`good_enough` excludes `economy`), assumed 20% committed discount, 5-step non-double-counting waterfall reconciliation, `>100K`/`>272K` context thresholds, `pricingAsOf` promotional switching (`gemini-3.8-flash`), `assumeUniformRequestLengths` & `aboveThresholdRequestShare` accuracy flags, and calendar-date rejection (`2027-99-99`) |
| `@meterline/shared` | `packages/shared/src/__tests__/report.test.ts` | 4 | Email normalization, `ShareIdSchema` checks, `CreateLeadRequestSchema` & `RetryLeadEmailRequestSchema` validation, `'in_progress'` status, and strict rejection of injected PII or non-neutralized workload names/IDs |
| `@meterline/api` | `apps/api/src/__tests__/health.test.ts` | 1 | `GET /health` schema & supported providers |
| `@meterline/api` | `apps/api/src/__tests__/cors.test.ts` | 5 | Trailing-slash & case normalization, comma-separated multi-origin trimming/deduplication, rejection of wildcards (`*`)/non-HTTP(S)/paths/empty `CORS_ORIGIN`, and Express HTTP `Access-Control-Allow-Origin` enforcement |
| `@meterline/api` | `apps/api/src/__tests__/calculate.test.ts` | 5 | `POST /api/calculate` single/multi workloads without LLM key, `pricingAsOf`, validation/model mismatches, malformed JSON safety |
| `@meterline/api` | `apps/api/src/__tests__/intake.test.ts` | 12 | LLM output Zod validation, unknown/conflicting `modelId` clearing & uncertainty `readyForCalculation` blocking, missing/oversized descriptions, timeouts/failures, daily admission guard concurrency & overrun spend retention, and OpenAI/Anthropic/Gemini HTTP adapter parsing |
| `@meterline/api` | `apps/api/src/__tests__/leadsAndReports.test.ts` | 7 | Sensitive workload-name/ID/PII stripping across JSON/HTML/PNG, concurrent identical submissions (`201`/`200` + `'in_progress'`), email failure + `POST /api/leads/retry-email` + mismatch rejection + concurrent retry locking + zero PII logs, `410` revocation/expiry + `400`/`404` + `no-store` cache headers across all 3 public surfaces, `503`/`429`, and mocked Supabase RPC + allowlisted select checks |
| `@meterline/api` | `apps/api/src/__tests__/deploymentRouting.test.ts` | 4 | CI & Vercel-only monorepo build-order, `typecheck:crawler`/`tsconfig.crawler.json` & `/health` checks; browser vs. social crawler `User-Agent` routing rules in `vercel.json` (including `MicrosoftPreview`, `SkypeUriPreview`, `Bluesky Cardyb`, `Cardyb`, and desktop `Teams`/browser isolation); and `api/crawler-report.ts` same-process Supabase resolution + external fallback (`200`, `410`, `400` malformed `%` & invalid chars, `503`, `502` loop protection) |
| `@meterline/api` | `apps/api/src/__tests__/serverless.test.ts` | 6 | Native ESM compilation of all `8` Vercel serverless `api/*.ts` modules (`ERR_REQUIRE_ESM` prevention), `/health`, `POST /api/calculate`, safe `POST /api/intake` fallback, `POST /api/leads` + sanitized `/api/reports/:shareId` + OG PNG + revocation + rate limiting via `handleVercelRequest()` |
| `@meterline/web` | `apps/web/src/__tests__/apiClient.test.ts` | 3 | `resolveApiBaseUrl()` tests ensuring production Vite builds default to `''` (same-origin `/api/*`), strip trailing slashes when `VITE_API_BASE_URL` is explicit, and keep `http://localhost:4000` strictly to local dev mode |
| `@meterline/web` | `apps/web/src/__tests__/App.test.tsx` | 1 | Smoke render of application heading & supported provider scope |
| `@meterline/web` | `apps/web/src/__tests__/storage.test.ts` | 4 | `localStorage` valid save/restore, empty `modelId: ''` restoration for unknown or provider-mismatched models (zero silent substitution), and corrupt-JSON/schema recovery |
| `@meterline/web` | `apps/web/src/__tests__/MeterlineApp.test.tsx` | 8 | Landing CTA, Zod validation, add/edit/remove workloads, persistence across remount, stale-model calculation guard, intake extraction + uncertain model guard + fallback alert, calculation 400/500 recovery & duplicate-submit guard, results dashboard + lazy charts + per-workload Top-3 alternatives + empty alternatives state, and `>$1,000/mo` & `<$50/mo` messaging |
| `@meterline/web` | `apps/web/src/__tests__/Phase5LeadAndPublicReport.test.tsx` | 2 | Frontend lead validation, `POST /api/leads` save, email failure alert + `"Retry Email Delivery"` (`POST /api/leads/retry-email`), clipboard copy-link flow, neutral `"Workload 1"` rendering, and `/r/:shareId` expired (`410`) / missing (`404`) views |

---

## Automated vs. Manual vs. Live Cloud Verification Boundaries

| Verification Layer | Status | Scope & Honest Limitations |
| :--- | :--- | :--- |
| **Automated Vitest + `tsc` + `vite build`** | **Passed (`90/90` across `16` files)** | Real deterministic engine math, Zod validation, HTTP/serverless route behavior, React interactions, and crawler logic using mocked Supabase, Resend, LLM provider, and `fetch` adapters (`0` external network calls). |
| **Local Browser & `vite preview` Checks** | **Passed** | Verified desktop & mobile React/Vite + API flows and local `vite preview` mobile Lighthouse (**Performance 89 / Accessibility 100 / Best Practices 100 / SEO 100**). |
| **Live Cloud Integration (`https://meterline-iota.vercel.app/`)** | **Passed (Core, DB, Privacy, Lighthouse); Resend & Live LLM Key `BLOCKED`/Unset** | Verified live Vercel + Supabase end-to-end: `GET /health` (`200`), `POST /api/calculate` (`200`), `POST /api/intake` (`503 LLM_NOT_CONFIGURED` while `OPENAI_API_KEY` unset), `POST /api/leads` (`201`) + DB persistence, `GET /api/reports/:shareId` (`200` PII-free), `/og.png` (`200` PNG), `/r/:shareId` crawlers & interactive browser, `400`/`404`, expiry & revocation (`410`), and live mobile Lighthouse (**Performance >= 85, Accessibility 100, Best Practices 100, SEO 100**). Resend remains `BLOCKED` pending login & DNS verification. |
