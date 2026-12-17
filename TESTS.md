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

## Test Summary (Observed in Phase 4 Verification)

- **Total test files:** 9 (`3` in `@meterline/shared`, `3` in `@meterline/api`, `3` in `@meterline/web`)
- **Total automated tests:** 59 passing, 0 failed, 0 skipped

| Workspace | File | Tests | Focus |
| :--- | :--- | :---: | :--- |
| `@meterline/shared` | `packages/shared/src/__tests__/smoke.test.ts` | 2 | Workspace schema & provider export smoke checks |
| `@meterline/shared` | `packages/shared/src/__tests__/pricing.test.ts` | 4 | 6 providers, >=18 models, tier coverage, source URLs & verification dates |
| `@meterline/shared` | `packages/shared/src/__tests__/calculator.test.ts` | 22 | Deterministic base costs, caching, batch, routing quality tiers, 20% committed discount, non-double-counting waterfall, context thresholds, `pricingAsOf` switching, uniform-length flags, and calendar-date rejection (`2027-99-99`) |
| `@meterline/api` | `apps/api/src/__tests__/health.test.ts` | 1 | `GET /health` schema & supported providers |
| `@meterline/api` | `apps/api/src/__tests__/calculate.test.ts` | 5 | `POST /api/calculate` single/multi workloads without LLM key, `pricingAsOf`, validation/model mismatches, malformed JSON safety |
| `@meterline/api` | `apps/api/src/__tests__/intake.test.ts` | 12 | LLM output Zod validation, unknown/conflicting model clearing, missing/oversized descriptions, timeouts/failures, daily admission guard concurrency & overrun retention, OpenAI/Anthropic/Gemini adapter parsing |
| `@meterline/web` | `apps/web/src/__tests__/App.test.tsx` | 1 | Smoke render of application heading & supported provider scope |
| `@meterline/web` | `apps/web/src/__tests__/storage.test.ts` | 4 | `localStorage` valid save/restore, empty restoration for unknown or provider-mismatched models (zero silent substitution), corrupt-JSON/schema recovery |
| `@meterline/web` | `apps/web/src/__tests__/MeterlineApp.test.tsx` | 8 | Landing CTA, Zod validation, add/edit/remove workloads, persistence across remount, stale-model calculation guard, intake extraction + uncertain model guard + fallback alert, calculation 400/500 recovery & duplicate-submit guard, results dashboard + charts + per-workload top-3 alternatives + empty alternatives state, `>$1,000/mo` & `<$50/mo` messaging |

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
