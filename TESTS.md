# Meterline — Automated Test Inventory (`TESTS.md`)

All automated tests run via Vitest across the npm workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`).

## How to Run Tests

```bash
# Run full workspace build, typecheck, and all tests
npm run build
npm run typecheck
npm run test

# Or run tests per workspace
npm run test --workspace=@meterline/shared
npm run test --workspace=@meterline/api
npm run test --workspace=@meterline/web
```
*(On Windows PowerShell where `npm.ps1` execution is restricted, use `npm.cmd`.)*

---

## Test Summary (Observed in Phase 6A Verification)

- **Total test files:** 13 (`4` in `@meterline/shared`, `5` in `@meterline/api`, `4` in `@meterline/web`)
- **Total automated tests:** 75 passing, 0 failed, 0 skipped

| Workspace | File | Tests | Focus |
| :--- | :--- | :---: | :--- |
| `@meterline/shared` | `packages/shared/src/__tests__/smoke.test.ts` | 2 | Workspace schema & provider export smoke checks |
| `@meterline/shared` | `packages/shared/src/__tests__/pricing.test.ts` | 4 | 6 providers, >=18 models, tier coverage, source URLs & verification dates |
| `@meterline/shared` | `packages/shared/src/__tests__/calculator.test.ts` | 22 | Deterministic base costs, caching, batch, routing quality tiers, 20% committed discount, non-double-counting waterfall, context thresholds, `pricingAsOf` switching, uniform-length flags, and calendar-date rejection (`2027-99-99`) |
| `@meterline/shared` | `packages/shared/src/__tests__/report.test.ts` | 4 | Email normalization, `ShareIdSchema` checks, `CreateLeadRequestSchema` & `RetryLeadEmailRequestSchema` validation, `'in_progress'` status, and strict rejection of PII or non-neutralized workload names/IDs |
| `@meterline/api` | `apps/api/src/__tests__/health.test.ts` | 1 | `GET /health` schema & supported providers |
| `@meterline/api` | `apps/api/src/__tests__/calculate.test.ts` | 5 | `POST /api/calculate` single/multi workloads without LLM key, `pricingAsOf`, validation/model mismatches, malformed JSON safety |
| `@meterline/api` | `apps/api/src/__tests__/intake.test.ts` | 12 | LLM output Zod validation, unknown/conflicting model clearing, missing/oversized descriptions, timeouts/failures, daily admission guard concurrency & overrun retention, OpenAI/Anthropic/Gemini adapter parsing |
| `@meterline/api` | `apps/api/src/__tests__/leadsAndReports.test.ts` | 7 | Sensitive workload-name/ID/PII stripping across JSON/HTML/PNG, concurrent identical submissions (`201`/`200` + `'in_progress'`), failure + `POST /api/leads/retry-email` + mismatch rejection + concurrent retry lock + zero PII logs, `410` revocation/expiry + `400`/`404` + `no-store` cache headers across all 3 public surfaces, `503`/`429`, and mocked Supabase RPC + allowlisted select checks |
| `@meterline/api` | `apps/api/src/__tests__/deploymentRouting.test.ts` | 3 | CI/Vercel/Render build-order & health-check validation, browser vs. social crawler `User-Agent` routing rules in `vercel.json`, and `api/crawler-report.ts` metadata proxy, `410`/`404` forwarding, `400`/`503` handling, and loop prevention |
| `@meterline/web` | `apps/web/src/__tests__/App.test.tsx` | 1 | Smoke render of application heading & supported provider scope |
| `@meterline/web` | `apps/web/src/__tests__/storage.test.ts` | 4 | `localStorage` valid save/restore, empty restoration for unknown or provider-mismatched models (zero silent substitution), corrupt-JSON/schema recovery |
| `@meterline/web` | `apps/web/src/__tests__/MeterlineApp.test.tsx` | 8 | Landing CTA, Zod validation, add/edit/remove workloads, persistence across remount, stale-model calculation guard, intake extraction + uncertain model guard + fallback alert, calculation 400/500 recovery & duplicate-submit guard, results dashboard + charts + per-workload top-3 alternatives + empty alternatives state, `>$1,000/mo` & `<$50/mo` messaging |
| `@meterline/web` | `apps/web/src/__tests__/Phase5LeadAndPublicReport.test.tsx` | 2 | Frontend lead validation, `POST /api/leads` save, email failure alert + `"Retry Email Delivery"` (`POST /api/leads/retry-email`), clipboard copy-link flow, neutral `"Workload 1"` rendering, and `/r/:shareId` expired (`410`) / missing (`404`) views |

---

## Detailed Frontend Coverage (`apps/web/src/__tests__/`)

1. **`storage.test.ts` (4 tests)**
   - Verifies valid saved model and workload fields restore unchanged; unknown saved model IDs restore with `modelId: ''` (never silently substituted) and fail validation until selected; provider-mismatched saved model IDs restore with `modelId: ''` without silent substitution; and malformed JSON or outdated schema envelopes recover safely.
2. **`App.test.tsx` (1 test)**
   - Verifies initial render of `Meterline — LLM Cost Optimizer` heading and all 6 catalog providers.
3. **`MeterlineApp.test.tsx` (8 tests, mocked HTTP responses via `fetch` spy + real `@meterline/shared` response shapes)**
   - **Landing & Form Validation**: Checks `"Analyze my LLM costs"` CTA, default row rendering, and inline rejection of blank workload names, negative requests, >100% prefix percentages, and invalid calendar dates (`2027-99-99`) without issuing API requests.
   - **Multi-Workload Editing, Persistence & Corrupt Storage Recovery**: Tests adding a second workload, switching provider (`deepseek`) and checking dynamic catalog options, unmounting/remounting `<App />` to confirm `localStorage` restoration, removing workloads down to the empty state, and recovering cleanly from invalid stored JSON.
   - **Natural-Language Intake Success & Uncertain Model Review Guard**: Mocks `POST /api/intake`, verifies extracted draft display with `uncertainFields` on `modelId`, verifies `"Add to Workload Builder"` blocks until confirmed, confirms checkbox + adds draft while preserving existing manual lines.
   - **Natural-Language Intake Fallback**: Mocks `503 LLM_NOT_CONFIGURED`, confirms clear fallback alert while manual builder remains intact.
   - **Calculation Validation & Server Failures**: Mocks `400 VALIDATION_ERROR` and `500 INTERNAL_ERROR` on `POST /api/calculate`, confirms meaningful error display, no fabricated results, and preservation of user-edited workload names/inputs.
   - **Duplicate Submit Prevention, Multi-Workload Results, Charts & Top-3 Alternatives (`>$1,000/mo`)**: Verifies rapid double-click triggers only 1 `fetch`, renders Results Dashboard headline KPIs, Recharts figure sections, per-workload Top-3 alternatives tables (`aria-label` scoped separately from the 5-step sequential waterfall tables) matching each workload's exact `recommendedModels`, `2026-12-16` snapshot, assumed 20% committed disclosure, `>$1,000/mo` Meterline CTA + non-guarantee disclaimer, and `"Edit Workloads"` round-trip.
   - **Low-Savings / Already-Efficient Messaging & Empty Alternatives (`<$50/mo`)**: Uses `ministral-3-3b` (`recommendedModels: []`), verifies honest limited-savings copy, the `"No cheaper eligible catalog models..."` empty state, and `"Tell me when prices drop for my stack"` placeholder CTA.
   - **Restored Stale / Mismatched Model Calculation Block**: Verifies restoring a workload with a mismatched saved model preserves all other fields, sets `Current Model` to the `""` placeholder (`"Select a verified catalog model"`), blocks `POST /api/calculate` with `"Select a verified catalog model."`, and proceeds once a valid model is chosen.
4. **`Phase5LeadAndPublicReport.test.tsx` (2 tests, mocked `fetch` + `navigator.clipboard` + real `analyzeWorkloads()` payloads)**
   - **Lead Capture Validation, Shareable URL & Email Retry Flow**: Confirms client validation blocks blank email/unchecked consent, submits valid `POST /api/leads` payload, displays returned `shareUrl`, shows honest partial-failure alert + `"Retry Email Delivery"` button when `emailSent: false` (`emailStatus: 'failed'`), retries cleanly via `POST /api/leads/retry-email`, and verifies clipboard copy-link button behavior.
   - **Public `/r/:shareId` Route, Privacy Neutralization & Expired/Missing States**: Navigates to `/r/:shareId`, verifies neutral `"Workload 1"` rendering (private workload name stripped), `410` expired state (`Shared Report Expired`), and `404` missing state (`Shared Report Not Found`).

## Phase 5 Backend & Schema Coverage (`report.test.ts` & `leadsAndReports.test.ts`)

1. **`packages/shared/src/__tests__/report.test.ts` (4 tests)**: Email normalization, `ShareIdSchema` checks, `CreateLeadRequestSchema` & `RetryLeadEmailRequestSchema` validation, `'in_progress'` status acceptance, and strict Zod rejection of both injected PII keys (`id`/`email`/`company`) and non-neutralized custom workload names/IDs.
2. **`apps/api/src/__tests__/leadsAndReports.test.ts` (7 tests)**: Full audit suite covering sensitive workload-name/ID/PII stripping across JSON, HTML, and OG PNG; concurrent identical submissions sharing one DB record and sending one email (`'in_progress'` returned to overlapping caller); initial email failure + safe `POST /api/leads/retry-email` (rejecting mismatched emails, avoiding duplicate leads/reports, non-duplicating after `'sent'`, zero PII/secrets in logs); concurrent retry dispatch locking; `Cache-Control: no-store` + no `ETag` + `OgImageCache` eviction causing `410` across JSON/HTML/`og.png` when revoked or expired (plus `400`/`404`); `503`/`429`; and mocked Supabase client RPC calls (`create_or_reuse_lead_report`, `claim_lead_email_dispatch`) + allowlisted reads.
3. **`apps/api/src/__tests__/deploymentRouting.test.ts` (3 tests)**: Verifies monorepo build order (`@meterline/shared` before `@meterline/web` and `@meterline/api`) across `.github/workflows/ci.yml`, `vercel.json`, and `render.yaml`, validates `vercel.json` browser vs. social crawler `User-Agent` routing rules, and exercises `api/crawler-report.ts` (`handleCrawlerReportRequest`) across `200`, `410`, `400`, `503`, and recursive proxy/redirect loop protection (`502`).
