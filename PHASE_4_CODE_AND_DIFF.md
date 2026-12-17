# Meterline — Phase 4 Source Code & Git Diff Bundle

Companion code bundle to `PHASE_4_REVIEW.md`, containing the full `git diff` (excluding `package-lock.json`) plus verbatim contents of all Phase 4 frontend source, test, and updated documentation files after the Phase 4 audit corrections.

## Table of Contents
1. Git Diff (`git diff -- . ":(exclude)package-lock.json"`)
2. `apps/web/package.json`
3. `apps/web/src/test/setup.ts`
4. `apps/web/src/types/workload.ts`
5. `apps/web/src/lib/formatters.ts`
6. `apps/web/src/lib/validation.ts`
7. `apps/web/src/lib/storage.ts`
8. `apps/web/src/services/apiClient.ts`
9. `apps/web/src/hooks/useMeterlineApp.ts`
10. `apps/web/src/components/Header.tsx`
11. `apps/web/src/features/landing/HeroSection.tsx`
12. `apps/web/src/features/intake/IntakePanel.tsx`
13. `apps/web/src/features/workloads/WorkloadCard.tsx`
14. `apps/web/src/features/workloads/WorkloadBuilder.tsx`
15. `apps/web/src/features/results/ResultsCharts.tsx`
16. `apps/web/src/features/results/WorkloadResultCard.tsx`
17. `apps/web/src/features/results/ResultsDashboard.tsx`
18. `apps/web/src/App.tsx`
19. `apps/web/src/__tests__/App.test.tsx`
20. `apps/web/src/__tests__/storage.test.ts`
21. `apps/web/src/__tests__/MeterlineApp.test.tsx`
22. `TESTS.md`
23. `README.md`
24. `ARCHITECTURE.md`
25. `BUILD_LOG.md`

## 1. Git Diff (`git diff -- . ":(exclude)package-lock.json"`)

```diff
diff --git a/ARCHITECTURE.md b/ARCHITECTURE.md
index 745c3f3..a7c0eb8 100644
--- a/ARCHITECTURE.md
+++ b/ARCHITECTURE.md
@@ -8,15 +8,15 @@ flowchart LR
   Shared["@meterline/shared (Zod Schemas, Verified Pricing Catalog, Deterministic Waterfall Engine)"]
   API["@meterline/api (Express + Helmet + Rate Limit + Zod Validation)"]
   LLM["External LLM Provider (Plain-English Intake Extraction Only)"]
-  DB["Supabase PostgreSQL (Leads & Sanitized Public Report Snapshots)"]
-  Email["Resend Transactional Email"]
+  DB["Supabase PostgreSQL (Upcoming Phase 5)"]
+  Email["Resend Transactional Email (Upcoming Phase 5)"]
 
-  User -- "Manual/Reviewed Workloads" --> Shared
+  User -- "Shared Zod Validation & Catalog UI" --> Shared
   User -- "POST /api/intake (plain English)" --> API
   API -- "Bounded Prompt + JSON Schema (apps/api)" --> LLM
   API -- "POST /api/calculate" --> Shared
-  API -. "Upcoming Phases: Leads & Public Reports" .-> DB
-  API -. "Upcoming Phases: Transactional Email" .-> Email
+  API -. "Phase 5: Leads & Public Reports" .-> DB
+  API -. "Phase 5: Transactional Email" .-> Email
 ```
 
 ---
@@ -35,12 +35,16 @@ flowchart LR
 
 ---
 
-## 3. Stack Justification
-
-- **React + Vite + TypeScript + Tailwind CSS (`apps/web`)**: Fast client interactivity, static deployment on Vercel, zero SSR complexity for an interactive calculator, and full strict TypeScript sharing with `packages/shared`.
+## 3. Frontend Architecture, State & Stack Justification
+- **React + TypeScript + Vite + Tailwind CSS + Recharts (`apps/web`)**:
+  - `src/hooks/useMeterlineApp.ts`: Central React hook managing workload lines, calculation assumptions, view switching (`builder` <-> `results`) without losing form state, in-flight submission guards (`useRef` mutexes prevent duplicate `POST /api/calculate` or `POST /api/intake` submissions), and API error recovery.
+  - `src/lib/storage.ts`: Versioned `localStorage` persistence (`meterline.workloads.v1`) validated with Zod on save and restore; corrupt or outdated stored payloads are discarded safely with a user recovery banner. Only workload inputs and calculation assumptions are persisted (never API keys, secrets, or lead PII).
+  - `src/lib/validation.ts`: Reuses `WorkloadLineInputSchema`, `OptimizationAssumptionsSchema`, `PricingAsOfDateSchema`, and `PRICING_CATALOG` (`getModelsByProvider`, `getModelById`) from `@meterline/shared` for immediate field-level validation without silently substituting invalid entries.
+  - `src/services/apiClient.ts`: Centralized HTTP client reading `VITE_API_BASE_URL` (default `http://localhost:4000`), validating outgoing payloads (`CalculateApiRequestSchema`, `IntakeRequestSchema`) and incoming API responses (`CostCalculationResultSchema`, `IntakeResponseSchema`).
+  - `src/features/`: Modular `landing/`, `intake/`, `workloads/`, and `results/` components including 3 Recharts visualizations (`ResultsCharts.tsx`), per-workload Top-3 alternatives (`WorkloadResultCard.tsx`), and savings-threshold banners (`>$1,000/mo` vs `<$50/mo` presentation placeholders for Phase 5).
+  - **Why calculation logic stays on the backend**: Keeping `analyzeWorkloads()` strictly behind `POST /api/calculate` (while sharing only read-only catalog rates and Zod schemas in the browser) guarantees single-source arithmetic, consistent pricing-date audits, zero LLM math, and identical API behavior across web UI and automated tests.
 - **npm Workspaces Monorepo (`packages/shared`, `apps/api`, `apps/web`)**: Guarantees identical Zod validation schemas, pricing rates, and deterministic math on both client and server without duplicating business logic.
-- **Node.js + Express + TypeScript (`apps/api`)**: Straightforward hosting on Render with explicit middleware control (`helmet`, `cors`, payload size caps, per-IP rate limiting, and daily LLM spend caps).
-- **PostgreSQL via Supabase + Resend**: Managed relational storage for leads and immutable public report snapshots, paired with reliable transactional email delivery.
+- **Node.js + Express + TypeScript (`apps/api`)**: Straightforward hosting with explicit middleware control (`helmet`, `cors`, payload size caps, per-IP rate limiting, and estimated daily LLM admission guards).
 
 ---
 
diff --git a/BUILD_LOG.md b/BUILD_LOG.md
index cce10b4..8d8f0fd 100644
--- a/BUILD_LOG.md
+++ b/BUILD_LOG.md
@@ -6,11 +6,23 @@
 - Phase 1: Initialized npm workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`), Git repository on `main`, strict TypeScript base config, Tailwind CSS v3 PostCSS pipeline, and Vitest smoke suites (`d86d12d`).
 - Phase 2: Inspected the 8-page Credex assignment PDF and researched official pricing pages across 6 providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`). Implemented 23 verified model entries in `packages/shared/src/pricing/catalog.ts`, shared Zod schemas in `packages/shared/src/schemas/`, the deterministic cost & 5-step non-double-counting optimization waterfall engine in `packages/shared/src/engine/calculator.ts`, and Vitest suites (`pricing.test.ts` + `calculator.test.ts`). Authored `PRICING_SOURCES.md`, `MODEL_TIERS.md`, and `ARCHITECTURE.md` at the repo root.
 - Phase 2 Audit Corrections: Fixed routing quality-tier constraint in `findBestRoutingTarget()` (`good_enough` restricted to `strong`/`frontier`); updated `Qwen/Qwen4-Max` pricing (`$1.50/$4.50`, cache read `$0.075`); implemented context-threshold pricing (`gpt-6.3-astra` >272K, `claude-haiku-5-5` >100K including cache reads/writes, and `needs_review_unverified_long_context` withholding for unverified >272K tiers); implemented injectable `pricingAsOf` date-aware switching for `gemini-3.8-flash` (promotional `$0.75/$3.75/$0.075/$0.375/$1.875` through `2026-12-31`, standard `$1.50/$7.50/$0.15/$0.75/$3.75` from `2027-01-01`); made uniform-length context-threshold uncertainty explicit (`pricingAccuracy`, `savingsVerified`, `assumeUniformRequestLengths` enforcement for `true`/`false`, optional `aboveThresholdRequestShare` flagged as `estimate_explicit_threshold_split` with `savingsVerified: false`, and explicit warnings even below thresholds); updated `deepseek-flash` (`DeepSeek-V4.1-Flash-1214`) & Chinese public holiday peak-hour notes; separated verified benchmark evidence (`41` on DeepSeek V4.1 Flash 1214, `59` on Gemini 3.8 Flash) from conservative suitability heuristics in `MODEL_TIERS.md`. Committed as `f130290`.
-- Phase 3: Hardened calendar-date validation (`isValidCalendarDate` + `PricingAsOfDateSchema` rejecting dates such as `2027-99-99` and `2026-02-29`) and added shared intake/calculation Zod schemas in `packages/shared`. Built Express routes `POST /api/calculate` and `POST /api/intake`, configurable backend-only LLM extraction service (`openai`, `anthropic`, `gemini`) with `AbortSignal.timeout`, Zod output validation, catalog-ID and uncertainty reconciliation (`uncertainFields` on `modelId` blocks `readyForCalculation`), process-local atomic reservation-based estimated daily LLM budget/admission guard (`DailySpendTracker`, retaining uncapped actual spend when usage exceeds reservation and retaining reserved estimates on incomplete usage or failed calls), stricter `/api/intake` rate limiting, `helmet`, `cors`, `64kb` body cap, and safe centralized error handling. Added concurrency, budget-overrun, uncertainty readiness, provider adapter (`OpenAI`/`Anthropic`/`Gemini`), Supertest HTTP, and LLM validation tests (47 tests passing across 7 suites), and created `README.md` + `PROMPTS.md`.
+- Phase 3: Hardened calendar-date validation (`isValidCalendarDate` + `PricingAsOfDateSchema` rejecting dates such as `2027-99-99` and `2026-02-29`) and added shared intake/calculation Zod schemas in `packages/shared`. Built Express routes `POST /api/calculate` and `POST /api/intake`, configurable backend-only LLM extraction service (`openai`, `anthropic`, `gemini`) with `AbortSignal.timeout`, Zod output validation, catalog-ID and uncertainty reconciliation (`uncertainFields` on `modelId` blocks `readyForCalculation`), process-local atomic reservation-based estimated daily LLM budget/admission guard (`DailySpendTracker`, retaining uncapped actual spend when usage exceeds reservation and retaining reserved estimates on incomplete usage or failed calls), stricter `/api/intake` rate limiting, `helmet`, `cors`, `64kb` body cap, and safe centralized error handling. Added concurrency, budget-overrun, uncertainty readiness, provider adapter (`OpenAI`/`Anthropic`/`Gemini`), Supertest HTTP, and LLM validation tests, and created `README.md` + `PROMPTS.md`. Committed as `6294251`.
+- Phase 4: Installed Recharts (`recharts@^3.11.3`) and built the responsive React + Tailwind + Recharts frontend in `apps/web` connected to `POST /api/intake` and `POST /api/calculate` without duplicating calculation logic or exposing backend secrets. Implemented Hero landing CTA, plain-English intake drawer with human review of missing/inferred/uncertain fields and `modelId` confirmation guard, multi-workload builder with catalog-filtered models and field-level Zod validation, `localStorage` persistence (`meterline.workloads.v1`) with corrupt-data recovery and reset controls, Results Dashboard with 3 Recharts charts (spend comparison, lever breakdown, sequential waterfall), per-workload top-3 model alternatives, verification/assumed-discount disclosures, and `>$1,000/mo` vs `<$50/mo` presentation CTAs. Verified live desktop (`1280x800`) and mobile (`390x844`) UI flows against local API + Vite dev servers via browser inspection, authored `TESTS.md`, and updated `README.md` and `ARCHITECTURE.md`.
 **Learned:**
 - Windows Application Control blocks native `.node` Rollup addons (`ERR_DLOPEN_FAILED`), which is cleanly resolved via `@rollup/wasm-node` and pure-JS Tailwind CSS v3 without altering system policies.
 - Official pricing nuances matter: DeepSeek uses 2x Peak/Off-Peak UTC pricing with two active first-party models (`deepseek-v4-pro`, `deepseek-flash`) and no Batch API; Together AI's 50% batch discount only covers designated audio models, not serverless chat LLMs; Anthropic's `claude-haiku-5-5` jumps 5x above 100K input tokens.
 **Stuck on:**
 - Briefly hit missing transitive dependencies during reinstall until nested workspace `node_modules` directories were cleaned alongside root `node_modules`.
 **Tomorrow:**
-- Implement Phase 3 (Express API routes, Zod environment validation, security middleware, and integration tests) once Phase 2 is reviewed and approved.
+- **Phase 5:** Implement Supabase PostgreSQL persistence for leads and sanitized public reports (`/r/:shareId`), Resend transactional emails, Open Graph social preview generation, entrepreneurial deliverables, CI workflow, and live deployment once Phase 4 is reviewed and approved.
+
+## Day 2 — 2026-12-17
+**Hours worked:** 1.0
+**Shipped today:**
+- Phase 4 Audit Corrections: Updated `sanitizeRestoredRow()` in `apps/web/src/lib/storage.ts` so unknown or provider-mismatched saved model IDs restore with empty `modelId: ''` rather than silently substituting another model, and added explicit `"Select a verified catalog model"` option in `WorkloadCard.tsx` (`WorkloadResultCard.tsx` also gained distinct `aria-label` attributes on alternatives vs. waterfall tables). Expanded `storage.test.ts` (4 tests) and `MeterlineApp.test.tsx` (8 tests) to cover stale/mismatched restoration, blocked calculation until selected, separated per-workload alternative/waterfall table assertions, and empty alternatives state. Re-ran live desktop (`1280x800`) and mobile (`390x844`) browser verification selecting Anthropic catalog model `claude-sonnet-5-5` across add, reload persistence, and calculation, and updated `PHASE_4_REVIEW.md`, `TESTS.md`, and `PHASE_4_CODE_AND_DIFF.md`.
+**Learned:**
+- Separating `aria-label` names for adjacent per-workload tables avoids accidentally asserting combined row counts across alternatives and waterfall steps.
+**Stuck on:**
+- `ministral-3-3b` is cheaper than `Meta-Llama-3.1-8B-Instruct-Turbo` for `classification_extraction`, so the empty-alternatives low-savings test needed `ministral-3-3b` directly rather than assuming Llama 8B had zero alternatives.
+**Tomorrow:**
+- Commit Phase 4 after review and proceed to Phase 5 (Supabase, lead capture, Resend emails, public `/r/:shareId` reports, and deployment).
diff --git a/README.md b/README.md
index 72e6447..c2d2d8a 100644
--- a/README.md
+++ b/README.md
@@ -2,7 +2,7 @@
 
 Meterline helps developers, engineering leads, and AI product teams audit their monthly LLM API spend across major providers, extract structured workloads from plain English, and model realistic, non-double-counted savings from model switching, easy-traffic routing, prompt caching, Batch APIs, and Meterline's assumed 20% committed-capacity discount.
 
-> **Current implementation status (through Phase 3):** The shared pricing catalog, deterministic cost & waterfall optimization engine (`packages/shared`), and Express API backend (`apps/api`: `GET /health`, `POST /api/calculate`, `POST /api/intake`) are implemented and tested locally. The full frontend interactive UI, Supabase lead persistence, Resend emails, public shareable reports, and live deployment URL will be added in Phases 4–5.
+> **Current implementation status (through Phase 4):** The shared pricing catalog & deterministic cost engine (`packages/shared`), Express backend (`apps/api`: `GET /health`, `POST /api/calculate`, `POST /api/intake`), and responsive React + Recharts frontend (`apps/web`) are implemented and verified locally. Phase 5 features (Supabase lead capture, Resend email delivery, public shareable report URLs `/r/:shareId`, Open Graph images, and live cloud deployment) are upcoming and not yet implemented.
 
 ---
 
@@ -13,7 +13,11 @@ Meterline helps developers, engineering leads, and AI product teams audit their
   - `GET /health` — Health check and supported providers from `@meterline/shared`.
   - `POST /api/calculate` — Validates single (`{ workload }`) or multi-line (`{ workloads }`) requests plus `pricingAsOf` and `assumptions`, runs `analyzeWorkloads()`, and returns monthly/annual baseline costs, optimized costs, savings breakdowns, 5-step waterfall attribution, top-3 model alternatives, and pricing warnings. Works **without** any LLM API key configured.
   - `POST /api/intake` — Accepts a bounded plain-English `description` (`<= 2,000` chars), sends it to a backend-configured LLM (`openai`, `anthropic`, or `gemini`), parses and validates JSON with Zod, reconciles model IDs against the verified catalog, explicitly flags `missingFields`, `inferredFields`, `uncertainFields`, and `assumptions`, and uses per-IP rate limiting, timeouts, and a process-local **estimated daily LLM budget/admission guard** (`<= $5/day` configurable cap; actual provider billing can exceed pre-call estimates for admitted requests, particularly on models outside `PRICING_CATALOG` — see [ARCHITECTURE.md](ARCHITECTURE.md)).
-- **`@meterline/web` (`apps/web`)**: React + TypeScript + Vite + Tailwind CSS workspace (full interactive calculator and report UI planned in Phase 4).
+- **`@meterline/web` (`apps/web`)**: React 19 + TypeScript + Vite + Tailwind CSS + Recharts frontend application featuring:
+  - **Landing & Problem Overview**: Explains Meterline, supported provider scopes, and includes the `"Analyze my LLM costs"` CTA.
+  - **Plain-English AI Intake (`POST /api/intake`)**: Lets users describe stacks in ordinary English, reviews editable extracted drafts with explicit `missingFields`, `inferredFields`, `uncertainFields`, and `assumptions`, requires manual confirmation for uncertain models, and falls back cleanly to manual entry when the backend LLM key is absent or unavailable.
+  - **Multi-Workload Builder & Persistence**: Supports adding, editing, and removing workload lines (`provider` + catalog-filtered `modelId`, request/token counts, task type, quality tier, prefix/batch shares, optional context-threshold split) plus calculation assumptions, persisted safely across browser reloads in `localStorage` (`meterline.workloads.v1`, no secrets or lead data stored).
+  - **Results Dashboard (`POST /api/calculate`)**: Displays headline KPIs, Recharts charts (current vs. optimized spend, lever attribution, sequential 5-step waterfall), per-workload top-3 cheaper alternatives, pricing verification badges/warnings, explicit disclosure of Meterline's assumed 20% committed-capacity discount, and savings-threshold messaging (`>$1,000/mo` vs `<$50/mo` presentation CTAs). All cost arithmetic runs exclusively on the backend.
 
 ---
 
@@ -58,17 +62,21 @@ npm run typecheck
 npm run test
 ```
 
-### 4. Start Local API Server
+### 4. Start Local Backend & Frontend Dev Servers
+Run both workspaces in separate terminals (or build shared + API first):
 ```bash
 npm run dev:api
+npm run dev:web
 ```
+The frontend runs at `http://localhost:5173` and sends calculation/intake requests to `VITE_API_BASE_URL` (default `http://localhost:4000`). Manual workload entry and `POST /api/calculate` work end-to-end even with no LLM API key configured.
 
 ---
 
 ## Documentation Index
 
-- [ARCHITECTURE.md](ARCHITECTURE.md) — System diagram, intake flow, deterministic waterfall math, security & cost bounds, and known limitations.
+- [ARCHITECTURE.md](ARCHITECTURE.md) — System diagram, intake/calculation flows, frontend state/persistence, deterministic waterfall math, security bounds, and known limitations.
 - [PRICING_SOURCES.md](PRICING_SOURCES.md) — Official provider pricing URLs and verification dates for all 23 catalog models.
 - [MODEL_TIERS.md](MODEL_TIERS.md) — Task-type suitability tiers and benchmark/evidence notes.
 - [PROMPTS.md](PROMPTS.md) — Full LLM extraction system prompt, raw/normalized Zod schemas, and validation/fallback strategy.
+- [TESTS.md](TESTS.md) — Inventory of automated Vitest test suites across shared engine, Express API, and React UI.
 - [BUILD_LOG.md](BUILD_LOG.md) — Dated daily engineering progress log.
diff --git a/apps/web/package.json b/apps/web/package.json
index fb6998e..f4bb6c9 100644
--- a/apps/web/package.json
+++ b/apps/web/package.json
@@ -15,6 +15,7 @@
     "lucide-react": "^0.483.0",
     "react": "^19.0.0",
     "react-dom": "^19.0.0",
+    "recharts": "^3.11.3",
     "zod": "^3.24.2"
   },
   "devDependencies": {
diff --git a/apps/web/src/App.tsx b/apps/web/src/App.tsx
index 12e459e..d876770 100644
--- a/apps/web/src/App.tsx
+++ b/apps/web/src/App.tsx
@@ -1,41 +1,107 @@
-import { APP_NAME, SUPPORTED_PROVIDERS } from '@meterline/shared';
+import { useRef } from 'react';
+import { AlertCircle, X } from 'lucide-react';
+import { Header } from './components/Header.js';
+import { IntakePanel } from './features/intake/IntakePanel.js';
+import { HeroSection } from './features/landing/HeroSection.js';
+import { ResultsDashboard } from './features/results/ResultsDashboard.js';
+import { WorkloadBuilder } from './features/workloads/WorkloadBuilder.js';
+import { useMeterlineApp } from './hooks/useMeterlineApp.js';
 
 export function App() {
+  const app = useMeterlineApp();
+  const builderAnchorRef = useRef<HTMLDivElement | null>(null);
+
+  const handleAnalyzeClick = () => {
+    app.setActiveView('builder');
+    if (
+      builderAnchorRef.current &&
+      typeof builderAnchorRef.current.scrollIntoView === 'function'
+    ) {
+      builderAnchorRef.current.scrollIntoView({ behavior: 'smooth' });
+    }
+  };
+
   return (
-    <main className="min-h-screen bg-slate-50 text-slate-900">
-      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
-        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
-          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5">
-            <div>
-              <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
-                Phase 1 Foundation
-              </p>
-              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
-                {APP_NAME}
-              </h1>
+    <div className="min-h-screen bg-slate-50 text-slate-900">
+      <Header
+        activeView={app.activeView}
+        onSelectView={app.setActiveView}
+        hasResults={Boolean(app.calculationResult)}
+        workloadCount={app.workloads.length}
+        pricingAsOf={app.assumptions.pricingAsOf}
+        onResetSaved={app.resetSavedWorkloads}
+      />
+
+      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
+        {app.storageRecoveryNotice && (
+          <div
+            role="status"
+            className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
+          >
+            <div className="flex items-center gap-2">
+              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
+              <span>
+                Saved browser workload data was malformed or outdated and has been
+                safely reset to defaults.
+              </span>
             </div>
-            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
-              Workspace Ready
-            </span>
+            <button
+              type="button"
+              onClick={app.dismissStorageNotice}
+              aria-label="Dismiss storage recovery notice"
+              className="rounded p-1 hover:bg-amber-100"
+            >
+              <X className="h-3.5 w-3.5" aria-hidden="true" />
+            </button>
           </div>
+        )}
 
-          <p className="mt-5 text-sm leading-relaxed text-slate-600">
-            Monorepo foundation verified across shared domain schemas, Express API, and React
-            frontend. Supported provider scopes:
-          </p>
+        {app.activeView === 'builder' || !app.calculationResult ? (
+          <>
+            <HeroSection onAnalyzeClick={handleAnalyzeClick} />
 
-          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Supported LLM Providers">
-            {SUPPORTED_PROVIDERS.map((provider) => (
-              <li
-                key={provider}
-                className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 capitalize"
-              >
-                {provider}
-              </li>
-            ))}
-          </ul>
-        </div>
-      </div>
-    </main>
+            <div ref={builderAnchorRef} className="space-y-6">
+              <IntakePanel
+                description={app.intakeDescription}
+                onDescriptionChange={app.setIntakeDescription}
+                isExtracting={app.isExtracting}
+                intakeError={app.intakeError}
+                intakeReview={app.intakeReview}
+                draftErrors={app.intakeDraftErrors}
+                onSubmitIntake={app.submitIntake}
+                onUpdateDraft={app.updateIntakeDraft}
+                onAddDraft={app.addIntakeDraftToWorkloads}
+                onDiscardDraft={app.discardIntakeDraft}
+                onClearReview={app.clearIntakeReview}
+              />
+
+              <WorkloadBuilder
+                workloads={app.workloads}
+                assumptions={app.assumptions}
+                rowErrors={app.rowErrors}
+                assumptionsErrors={app.assumptionsErrors}
+                builderFormError={app.builderFormError}
+                calculationError={app.calculationError}
+                isCalculating={app.isCalculating}
+                onAddWorkload={app.addWorkload}
+                onRemoveWorkload={app.removeWorkload}
+                onUpdateWorkload={app.updateWorkload}
+                onUpdateAssumptions={app.updateAssumptions}
+                onResetSaved={app.resetSavedWorkloads}
+                onSubmitCalculation={app.submitCalculation}
+              />
+            </div>
+          </>
+        ) : (
+          <ResultsDashboard
+            result={app.calculationResult}
+            isCalculating={app.isCalculating}
+            calculationError={app.calculationError}
+            onEditWorkloads={() => app.setActiveView('builder')}
+            onRecalculate={app.submitCalculation}
+          />
+        )}
+      </main>
+    </div>
   );
 }
diff --git a/apps/web/src/test/setup.ts b/apps/web/src/test/setup.ts
index bb02c60..ebfab00 100644
--- a/apps/web/src/test/setup.ts
+++ b/apps/web/src/test/setup.ts
@@ -1 +1,17 @@
 import '@testing-library/jest-dom/vitest';
+import { cleanup } from '@testing-library/react';
+import { afterEach } from 'vitest';
+
+afterEach(() => {
+  cleanup();
+});
+
+class ResizeObserverStub implements ResizeObserver {
+  observe(): void {}
+  unobserve(): void {}
+  disconnect(): void {}
+}
+
+if (typeof globalThis.ResizeObserver === 'undefined') {
+  globalThis.ResizeObserver = ResizeObserverStub;
+}
```

## 2. `apps/web/package.json`

```json
{
  "name": "@meterline/web",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "typecheck": "tsc -b --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@meterline/shared": "*",
    "lucide-react": "^0.483.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "recharts": "^3.11.3",
    "zod": "^3.24.2"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.6.3",
    "@testing-library/react": "^16.2.0",
    "@types/react": "^19.0.10",
    "@types/react-dom": "^19.0.4",
    "@vitejs/plugin-react": "^4.3.4",
    "autoprefixer": "^10.4.21",
    "jsdom": "^26.0.0",
    "postcss": "^8.5.3",
    "tailwindcss": "^3.4.17",
    "typescript": "^5.8.2",
    "vitest": "^3.1.1"
  }
}
```

## 3. `apps/web/src/test/setup.ts`

```ts
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});

class ResizeObserverStub implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = ResizeObserverStub;
}
```

## 4. `apps/web/src/types/workload.ts`

```ts
import type {
  IntakeFieldName,
  QualityRequirement,
  SupportedProvider,
  TaskType,
  UncertainField,
} from '@meterline/shared';

export interface WorkloadFormRow {
  id: string;
  name: string;
  provider: SupportedProvider;
  modelId: string;
  monthlyRequests: string;
  averageInputTokens: string;
  averageOutputTokens: string;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  repeatedPrefixPercent: string;
  batchEligiblePercent: string;
  aboveThresholdPercent: string;
}

export interface EditableIntakeDraft {
  id: string;
  name: string;
  provider: SupportedProvider | '';
  modelId: string;
  monthlyRequests: string;
  averageInputTokens: string;
  averageOutputTokens: string;
  taskType: TaskType | '';
  qualityRequirement: QualityRequirement | '';
  repeatedPrefixPercent: string;
  batchEligiblePercent: string;
  aboveThresholdPercent: string;
  missingFields: IntakeFieldName[];
  inferredFields: IntakeFieldName[];
  uncertainFields: UncertainField[];
  assumptions: string[];
  modelConfirmed: boolean;
}

export interface OptimizationAssumptionsForm {
  pricingAsOf: string;
  routingEasyPercent: string;
  cacheHitPercent: string;
  assumeUniformRequestLengths: boolean;
}

export type WorkloadFieldKey =
  | 'name'
  | 'provider'
  | 'modelId'
  | 'monthlyRequests'
  | 'averageInputTokens'
  | 'averageOutputTokens'
  | 'taskType'
  | 'qualityRequirement'
  | 'repeatedPrefixPercent'
  | 'batchEligiblePercent'
  | 'aboveThresholdPercent';

export type WorkloadFieldErrors = Partial<Record<WorkloadFieldKey, string>>;

export type AssumptionsFieldKey =
  | 'pricingAsOf'
  | 'routingEasyPercent'
  | 'cacheHitPercent';

export type AssumptionsFieldErrors = Partial<
  Record<AssumptionsFieldKey, string>
>;
```

## 5. `apps/web/src/lib/formatters.ts`

```ts
import type {
  PricingAccuracy,
  PricingCondition,
  QualityRequirement,
  SupportedProvider,
  TaskSuitabilityTier,
  TaskType,
} from '@meterline/shared';

const USD_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const USD_COMPACT_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const NUMBER_FORMATTER = new Intl.NumberFormat('en-US');

export function formatUsd(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '$0.00';
  }
  return USD_FORMATTER.format(amount);
}

export function formatUsdCompact(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '$0';
  }
  if (Math.abs(amount) < 100 && Math.abs(amount) > 0) {
    return USD_FORMATTER.format(amount);
  }
  return USD_COMPACT_FORMATTER.format(amount);
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  return NUMBER_FORMATTER.format(value);
}

export function formatPercent(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) {
    return '0%';
  }
  return `${value.toFixed(decimals)}%`;
}

export const PROVIDER_LABELS: Record<SupportedProvider, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google Gemini',
  mistral: 'Mistral',
  deepseek: 'DeepSeek',
  together: 'Together AI',
};

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  chat: 'Chat / Assistant',
  classification_extraction: 'Classification / Extraction',
  summarisation: 'Summarisation',
  code_generation: 'Code Generation',
  rag_qa: 'RAG / Q&A',
  agentic_multi_step: 'Agentic / Multi-Step',
};

export const QUALITY_REQUIREMENT_LABELS: Record<QualityRequirement, string> = {
  must_stay_frontier: 'Must stay frontier',
  good_enough: 'Good enough is fine',
  cheapest_that_works: 'Cheapest that works',
};

export const SUITABILITY_TIER_LABELS: Record<TaskSuitabilityTier, string> = {
  frontier: 'Frontier',
  strong: 'Strong',
  economy: 'Economy',
  unsuitable: 'Unsuitable',
};

export const PRICING_ACCURACY_META: Record<
  PricingAccuracy,
  { label: string; tone: 'verified' | 'estimate' | 'withheld' }
> = {
  verified_request_level: {
    label: 'Verified Request-Level Rates',
    tone: 'verified',
  },
  estimate_explicit_threshold_split: {
    label: 'Estimated (Explicit Context Split)',
    tone: 'estimate',
  },
  estimate_uniform_assumption: {
    label: 'Estimated (Uniform Length Assumption)',
    tone: 'estimate',
  },
  withheld_unverified_pricing: {
    label: 'Withheld (Unverified Long-Context Rates)',
    tone: 'withheld',
  },
  withheld_missing_distribution: {
    label: 'Withheld (Context Split Required)',
    tone: 'withheld',
  },
};

export const PRICING_CONDITION_LABELS: Record<PricingCondition, string> = {
  verified: 'Published List Rates',
  verified_long_context_tier: 'Long-Context Tier Rates',
  needs_review_unverified_long_context: 'Needs Review (Unverified Long-Context)',
  needs_review_missing_distribution: 'Needs Review (Distribution Needed)',
};
```

## 6. `apps/web/src/lib/validation.ts`

```ts
import {
  DEFAULT_OPTIMIZATION_ASSUMPTIONS,
  DEFAULT_PRICING_AS_OF,
  OptimizationAssumptionsSchema,
  PricingAsOfDateSchema,
  WorkloadLineInputSchema,
  getModelById,
  getModelsByProvider,
  type IntakeWorkloadDraft,
  type OptimizationAssumptions,
  type WorkloadLineInput,
} from '@meterline/shared';
import type {
  AssumptionsFieldErrors,
  EditableIntakeDraft,
  OptimizationAssumptionsForm,
  WorkloadFieldErrors,
  WorkloadFieldKey,
  WorkloadFormRow,
} from '../types/workload.js';

export function createDefaultWorkloadRow(index = 1): WorkloadFormRow {
  return {
    id: `workload-${index}-${Date.now()}`,
    name: index === 1 ? 'Customer Support Chat' : `Workload ${index}`,
    provider: 'openai',
    modelId: 'gpt-6.3-astra',
    monthlyRequests: '100000',
    averageInputTokens: '1200',
    averageOutputTokens: '400',
    taskType: 'chat',
    qualityRequirement: 'good_enough',
    repeatedPrefixPercent: '40',
    batchEligiblePercent: '25',
    aboveThresholdPercent: '',
  };
}

export function createDefaultAssumptionsForm(): OptimizationAssumptionsForm {
  return {
    pricingAsOf: DEFAULT_PRICING_AS_OF,
    routingEasyPercent: String(
      Math.round(DEFAULT_OPTIMIZATION_ASSUMPTIONS.routingEasyShare * 100),
    ),
    cacheHitPercent: String(
      Math.round(DEFAULT_OPTIMIZATION_ASSUMPTIONS.cacheHitRate * 100),
    ),
    assumeUniformRequestLengths:
      DEFAULT_OPTIMIZATION_ASSUMPTIONS.assumeUniformRequestLengths,
  };
}

function parseFiniteNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function mapIssuePathToField(pathKey: string | number | undefined): WorkloadFieldKey {
  switch (pathKey) {
    case 'name':
      return 'name';
    case 'provider':
      return 'provider';
    case 'modelId':
      return 'modelId';
    case 'monthlyRequests':
      return 'monthlyRequests';
    case 'averageInputTokens':
      return 'averageInputTokens';
    case 'averageOutputTokens':
      return 'averageOutputTokens';
    case 'taskType':
      return 'taskType';
    case 'qualityRequirement':
      return 'qualityRequirement';
    case 'repeatedPrefixShare':
      return 'repeatedPrefixPercent';
    case 'batchEligibleShare':
      return 'batchEligiblePercent';
    case 'aboveThresholdRequestShare':
      return 'aboveThresholdPercent';
    default:
      return 'name';
  }
}

export function validateWorkloadRow(row: WorkloadFormRow): {
  validInput: WorkloadLineInput | null;
  errors: WorkloadFieldErrors;
} {
  const errors: WorkloadFieldErrors = {};

  const monthlyRequests = parseFiniteNumber(row.monthlyRequests);
  if (monthlyRequests === null) {
    errors.monthlyRequests = 'Enter a valid monthly request count (0 or higher).';
  }

  const averageInputTokens = parseFiniteNumber(row.averageInputTokens);
  if (averageInputTokens === null) {
    errors.averageInputTokens = 'Enter valid average input tokens (0 or higher).';
  }

  const averageOutputTokens = parseFiniteNumber(row.averageOutputTokens);
  if (averageOutputTokens === null) {
    errors.averageOutputTokens = 'Enter valid average output tokens (0 or higher).';
  }

  const repeatedPrefixPct = parseFiniteNumber(row.repeatedPrefixPercent);
  if (repeatedPrefixPct === null || repeatedPrefixPct < 0 || repeatedPrefixPct > 100) {
    errors.repeatedPrefixPercent = 'Enter a percentage between 0 and 100.';
  }

  const batchEligiblePct = parseFiniteNumber(row.batchEligiblePercent);
  if (batchEligiblePct === null || batchEligiblePct < 0 || batchEligiblePct > 100) {
    errors.batchEligiblePercent = 'Enter a percentage between 0 and 100.';
  }

  let aboveThresholdRequestShare: number | undefined;
  const trimmedAbove = row.aboveThresholdPercent.trim();
  if (trimmedAbove.length > 0) {
    const pct = parseFiniteNumber(trimmedAbove);
    if (pct === null || pct < 0 || pct > 100) {
      errors.aboveThresholdPercent = 'Enter a percentage between 0 and 100, or leave blank.';
    } else {
      aboveThresholdRequestShare = pct / 100;
    }
  }

  const catalogModel = getModelById(row.modelId);
  const providerModels = getModelsByProvider(row.provider);
  if (!row.modelId || !catalogModel) {
    errors.modelId = 'Select a verified catalog model.';
  } else if (!providerModels.some((m) => m.modelId === row.modelId)) {
    errors.modelId = 'Selected model does not belong to the chosen provider.';
  }

  const candidatePayload = {
    id: row.id.trim() || 'workload-1',
    name: row.name,
    provider: row.provider,
    modelId: row.modelId,
    monthlyRequests: monthlyRequests ?? -1,
    averageInputTokens: averageInputTokens ?? -1,
    averageOutputTokens: averageOutputTokens ?? -1,
    taskType: row.taskType,
    qualityRequirement: row.qualityRequirement,
    repeatedPrefixShare:
      repeatedPrefixPct !== null ? repeatedPrefixPct / 100 : -1,
    batchEligibleShare: batchEligiblePct !== null ? batchEligiblePct / 100 : -1,
    ...(aboveThresholdRequestShare !== undefined
      ? { aboveThresholdRequestShare }
      : {}),
  };

  const parsed = WorkloadLineInputSchema.safeParse(candidatePayload);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = mapIssuePathToField(issue.path[0]);
      if (!errors[key]) {
        errors[key] = issue.message;
      }
    }
  }

  if (Object.keys(errors).length > 0 || !parsed.success) {
    return { validInput: null, errors };
  }

  return { validInput: parsed.data, errors: {} };
}

export function validateAssumptionsForm(form: OptimizationAssumptionsForm): {
  validAssumptions: OptimizationAssumptions | null;
  errors: AssumptionsFieldErrors;
} {
  const errors: AssumptionsFieldErrors = {};

  const dateCheck = PricingAsOfDateSchema.safeParse(form.pricingAsOf.trim());
  if (!dateCheck.success) {
    errors.pricingAsOf =
      dateCheck.error.issues[0]?.message ?? 'Enter a valid YYYY-MM-DD calendar date.';
  }

  const routingPct = parseFiniteNumber(form.routingEasyPercent);
  if (routingPct === null || routingPct < 0 || routingPct > 100) {
    errors.routingEasyPercent = 'Enter a routing share between 0% and 100%.';
  }

  const cacheHitPct = parseFiniteNumber(form.cacheHitPercent);
  if (cacheHitPct === null || cacheHitPct < 0 || cacheHitPct > 100) {
    errors.cacheHitPercent = 'Enter a cache hit rate between 0% and 100%.';
  }

  if (Object.keys(errors).length > 0) {
    return { validAssumptions: null, errors };
  }

  const parsed = OptimizationAssumptionsSchema.safeParse({
    pricingAsOf: form.pricingAsOf.trim(),
    routingEasyShare: (routingPct ?? 40) / 100,
    cacheHitRate: (cacheHitPct ?? 95) / 100,
    committedCapacityDiscountRate:
      DEFAULT_OPTIMIZATION_ASSUMPTIONS.committedCapacityDiscountRate,
    assumeUniformRequestLengths: form.assumeUniformRequestLengths,
  });

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (key === 'pricingAsOf' && !errors.pricingAsOf) {
        errors.pricingAsOf = issue.message;
      } else if (key === 'routingEasyShare' && !errors.routingEasyPercent) {
        errors.routingEasyPercent = issue.message;
      } else if (key === 'cacheHitRate' && !errors.cacheHitPercent) {
        errors.cacheHitPercent = issue.message;
      }
    }
    return { validAssumptions: null, errors };
  }

  return { validAssumptions: parsed.data, errors: {} };
}

export function toEditableIntakeDraft(
  draft: IntakeWorkloadDraft,
): EditableIntakeDraft {
  const hasUncertainModel = draft.uncertainFields.some(
    (u) => u.field === 'modelId',
  );
  return {
    id: draft.id,
    name: draft.name ?? '',
    provider: draft.provider ?? '',
    modelId: draft.modelId ?? '',
    monthlyRequests:
      draft.monthlyRequests !== null ? String(draft.monthlyRequests) : '',
    averageInputTokens:
      draft.averageInputTokens !== null ? String(draft.averageInputTokens) : '',
    averageOutputTokens:
      draft.averageOutputTokens !== null ? String(draft.averageOutputTokens) : '',
    taskType: draft.taskType ?? '',
    qualityRequirement: draft.qualityRequirement ?? '',
    repeatedPrefixPercent:
      draft.repeatedPrefixShare !== null
        ? String(Number((draft.repeatedPrefixShare * 100).toFixed(2)))
        : '',
    batchEligiblePercent:
      draft.batchEligibleShare !== null
        ? String(Number((draft.batchEligibleShare * 100).toFixed(2)))
        : '',
    aboveThresholdPercent:
      draft.aboveThresholdRequestShare !== null
        ? String(Number((draft.aboveThresholdRequestShare * 100).toFixed(2)))
        : '',
    missingFields: draft.missingFields,
    inferredFields: draft.inferredFields,
    uncertainFields: draft.uncertainFields,
    assumptions: draft.assumptions,
    modelConfirmed: !hasUncertainModel && draft.modelId !== null,
  };
}

export function validateEditableIntakeDraft(draft: EditableIntakeDraft): {
  workloadRow: WorkloadFormRow | null;
  errors: WorkloadFieldErrors;
  needsModelConfirmation: boolean;
} {
  const errors: WorkloadFieldErrors = {};

  if (!draft.name.trim()) {
    errors.name = 'Provide a workload name.';
  }
  if (!draft.provider) {
    errors.provider = 'Select a provider.';
  }
  if (!draft.modelId) {
    errors.modelId = 'Select a verified catalog model.';
  }
  if (!draft.taskType) {
    errors.taskType = 'Select a task type.';
  }
  if (!draft.qualityRequirement) {
    errors.qualityRequirement = 'Select a quality requirement.';
  }

  const candidateRow: WorkloadFormRow = {
    id: `workload-intake-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: draft.name,
    provider: draft.provider || 'openai',
    modelId: draft.modelId,
    monthlyRequests: draft.monthlyRequests,
    averageInputTokens: draft.averageInputTokens,
    averageOutputTokens: draft.averageOutputTokens,
    taskType: draft.taskType || 'chat',
    qualityRequirement: draft.qualityRequirement || 'good_enough',
    repeatedPrefixPercent: draft.repeatedPrefixPercent,
    batchEligiblePercent: draft.batchEligiblePercent,
    aboveThresholdPercent: draft.aboveThresholdPercent,
  };

  const rowResult = validateWorkloadRow(candidateRow);
  const mergedErrors: WorkloadFieldErrors = {
    ...rowResult.errors,
    ...errors,
  };

  const hasUncertainModel = draft.uncertainFields.some(
    (u) => u.field === 'modelId',
  );
  const needsModelConfirmation = hasUncertainModel && !draft.modelConfirmed;

  if (needsModelConfirmation && !mergedErrors.modelId) {
    mergedErrors.modelId =
      'Confirm or replace the uncertain model selection before adding.';
  }

  if (
    Object.keys(mergedErrors).length > 0 ||
    !rowResult.validInput ||
    !draft.provider ||
    !draft.taskType ||
    !draft.qualityRequirement
  ) {
    return {
      workloadRow: null,
      errors: mergedErrors,
      needsModelConfirmation,
    };
  }

  return {
    workloadRow: candidateRow,
    errors: {},
    needsModelConfirmation: false,
  };
}
```

## 7. `apps/web/src/lib/storage.ts`

```ts
import {
  ProviderSchema,
  QualityRequirementSchema,
  TaskTypeSchema,
  getModelById,
  getModelsByProvider,
} from '@meterline/shared';
import { z } from 'zod';
import type {
  OptimizationAssumptionsForm,
  WorkloadFormRow,
} from '../types/workload.js';
import {
  createDefaultAssumptionsForm,
  createDefaultWorkloadRow,
} from './validation.js';

export const WORKLOAD_STORAGE_KEY = 'meterline.workloads.v1' as const;

const StoredWorkloadRowSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().max(120),
  provider: ProviderSchema,
  modelId: z.string().max(120),
  monthlyRequests: z.string().max(40),
  averageInputTokens: z.string().max(40),
  averageOutputTokens: z.string().max(40),
  taskType: TaskTypeSchema,
  qualityRequirement: QualityRequirementSchema,
  repeatedPrefixPercent: z.string().max(20),
  batchEligiblePercent: z.string().max(20),
  aboveThresholdPercent: z.string().max(20).optional().default(''),
});

const StoredAssumptionsSchema = z.object({
  pricingAsOf: z.string().max(20),
  routingEasyPercent: z.string().max(20),
  cacheHitPercent: z.string().max(20),
  assumeUniformRequestLengths: z.boolean(),
});

const StoredStateEnvelopeSchema = z.object({
  version: z.literal(1),
  workloads: z.array(StoredWorkloadRowSchema).max(25),
  assumptions: StoredAssumptionsSchema,
});

export interface LoadedWorkspaceState {
  workloads: WorkloadFormRow[];
  assumptions: OptimizationAssumptionsForm;
  recoveredFromCorruptStorage: boolean;
}

function sanitizeRestoredRow(row: z.infer<typeof StoredWorkloadRowSchema>): WorkloadFormRow {
  const model = getModelById(row.modelId);
  const providerModels = getModelsByProvider(row.provider);
  const isValidModelForProvider =
    Boolean(model) && providerModels.some((m) => m.modelId === model!.modelId);

  return {
    ...row,
    // Never silently substitute another model when a saved model ID is unknown or
    // mismatched with its provider; restore empty so validation prompts user choice.
    modelId: isValidModelForProvider ? row.modelId : '',
    aboveThresholdPercent: row.aboveThresholdPercent ?? '',
  };
}

export function loadWorkspaceState(
  storage: Pick<Storage, 'getItem' | 'removeItem'> | undefined = typeof window !==
  'undefined'
    ? window.localStorage
    : undefined,
): LoadedWorkspaceState {
  if (!storage) {
    return {
      workloads: [createDefaultWorkloadRow(1)],
      assumptions: createDefaultAssumptionsForm(),
      recoveredFromCorruptStorage: false,
    };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(WORKLOAD_STORAGE_KEY);
  } catch {
    return {
      workloads: [createDefaultWorkloadRow(1)],
      assumptions: createDefaultAssumptionsForm(),
      recoveredFromCorruptStorage: false,
    };
  }

  if (!raw) {
    return {
      workloads: [createDefaultWorkloadRow(1)],
      assumptions: createDefaultAssumptionsForm(),
      recoveredFromCorruptStorage: false,
    };
  }

  try {
    const parsedJson: unknown = JSON.parse(raw);
    const parsed = StoredStateEnvelopeSchema.safeParse(parsedJson);
    if (!parsed.success) {
      try {
        storage.removeItem(WORKLOAD_STORAGE_KEY);
      } catch {
        // ignore storage cleanup errors
      }
      return {
        workloads: [createDefaultWorkloadRow(1)],
        assumptions: createDefaultAssumptionsForm(),
        recoveredFromCorruptStorage: true,
      };
    }

    return {
      workloads: parsed.data.workloads.map(sanitizeRestoredRow),
      assumptions: parsed.data.assumptions,
      recoveredFromCorruptStorage: false,
    };
  } catch {
    try {
      storage.removeItem(WORKLOAD_STORAGE_KEY);
    } catch {
      // ignore storage cleanup errors
    }
    return {
      workloads: [createDefaultWorkloadRow(1)],
      assumptions: createDefaultAssumptionsForm(),
      recoveredFromCorruptStorage: true,
    };
  }
}

export function saveWorkspaceState(
  workloads: readonly WorkloadFormRow[],
  assumptions: OptimizationAssumptionsForm,
  storage: Pick<Storage, 'setItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): void {
  if (!storage) {
    return;
  }

  try {
    const payload = StoredStateEnvelopeSchema.parse({
      version: 1,
      workloads: workloads.slice(0, 25),
      assumptions,
    });
    storage.setItem(WORKLOAD_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota / private-browsing storage errors cleanly
  }
}

export function clearWorkspaceState(
  storage: Pick<Storage, 'removeItem'> | undefined = typeof window !==
  'undefined'
    ? window.localStorage
    : undefined,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(WORKLOAD_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors cleanly
  }
}
```

## 8. `apps/web/src/services/apiClient.ts`

```ts
import {
  CalculateApiRequestSchema,
  CostCalculationResultSchema,
  IntakeRequestSchema,
  IntakeResponseSchema,
  type CalculateApiRequest,
  type CostCalculationResult,
  type IntakeResponse,
} from '@meterline/shared';

export interface ApiValidationIssue {
  path: string;
  message: string;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues: ApiValidationIssue[];

  constructor(
    status: number,
    code: string,
    message: string,
    issues: ApiValidationIssue[] = [],
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  return 'http://localhost:4000';
}

interface RawApiErrorEnvelope {
  error?: {
    code?: unknown;
    message?: unknown;
    issues?: unknown;
  };
}

async function parseErrorResponse(res: Response): Promise<ApiClientError> {
  try {
    const data = (await res.json()) as RawApiErrorEnvelope;
    const code =
      typeof data.error?.code === 'string'
        ? data.error.code
        : `HTTP_${res.status}`;
    const message =
      typeof data.error?.message === 'string'
        ? data.error.message
        : `Request failed with HTTP ${res.status}.`;
    const issues = Array.isArray(data.error?.issues)
      ? data.error.issues
          .filter(
            (i): i is ApiValidationIssue =>
              typeof i === 'object' &&
              i !== null &&
              typeof (i as ApiValidationIssue).path === 'string' &&
              typeof (i as ApiValidationIssue).message === 'string',
          )
      : [];
    return new ApiClientError(res.status, code, message, issues);
  } catch {
    return new ApiClientError(
      res.status,
      `HTTP_${res.status}`,
      `Request failed with status ${res.status}. Please try again.`,
    );
  }
}

export async function calculateWorkloadCosts(
  payload: CalculateApiRequest,
  options: { baseUrl?: string; signal?: AbortSignal } = {},
): Promise<CostCalculationResult> {
  const validatedRequest = CalculateApiRequestSchema.parse(payload);
  const baseUrl = (options.baseUrl ?? getApiBaseUrl()).replace(/\/+$/, '');

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validatedRequest),
      signal: options.signal,
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the Meterline calculation API. Ensure the backend server is running and try again.',
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const json: unknown = await response.json();
  const parsed = CostCalculationResultSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiClientError(
      502,
      'INVALID_API_RESPONSE',
      'Received an unexpected calculation payload from the API.',
    );
  }

  return parsed.data;
}

export async function extractWorkloadsFromDescription(
  description: string,
  options: { baseUrl?: string; signal?: AbortSignal } = {},
): Promise<IntakeResponse> {
  const validatedRequest = IntakeRequestSchema.parse({ description });
  const baseUrl = (options.baseUrl ?? getApiBaseUrl()).replace(/\/+$/, '');

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/intake`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validatedRequest),
      signal: options.signal,
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the natural-language intake service. You can continue entering workloads manually below.',
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const json: unknown = await response.json();
  const parsed = IntakeResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiClientError(
      502,
      'INVALID_API_RESPONSE',
      'Received an unexpected intake payload from the API. Please enter workloads manually.',
    );
  }

  return parsed.data;
}
```

## 9. `apps/web/src/hooks/useMeterlineApp.ts`

```ts
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CostCalculationResult,
  IntakeResponse,
  WorkloadLineInput,
} from '@meterline/shared';
import {
  clearWorkspaceState,
  loadWorkspaceState,
  saveWorkspaceState,
} from '../lib/storage.js';
import {
  createDefaultAssumptionsForm,
  createDefaultWorkloadRow,
  toEditableIntakeDraft,
  validateAssumptionsForm,
  validateEditableIntakeDraft,
  validateWorkloadRow,
} from '../lib/validation.js';
import {
  ApiClientError,
  calculateWorkloadCosts,
  extractWorkloadsFromDescription,
} from '../services/apiClient.js';
import type {
  AssumptionsFieldErrors,
  EditableIntakeDraft,
  OptimizationAssumptionsForm,
  WorkloadFieldErrors,
  WorkloadFormRow,
} from '../types/workload.js';

export type ActiveView = 'builder' | 'results';

export interface IntakeReviewState {
  metadata: {
    provider: string;
    model: string;
    promptVersion: string;
    warnings: string[];
  };
  drafts: EditableIntakeDraft[];
}

export function useMeterlineApp() {
  const initialStateRef = useRef<ReturnType<typeof loadWorkspaceState> | null>(null);
  if (initialStateRef.current === null) {
    initialStateRef.current = loadWorkspaceState();
  }

  const [activeView, setActiveView] = useState<ActiveView>('builder');
  const [workloads, setWorkloads] = useState<WorkloadFormRow[]>(
    () => initialStateRef.current!.workloads,
  );
  const [assumptions, setAssumptions] = useState<OptimizationAssumptionsForm>(
    () => initialStateRef.current!.assumptions,
  );
  const [storageRecoveryNotice, setStorageRecoveryNotice] = useState<boolean>(
    () => initialStateRef.current!.recoveredFromCorruptStorage,
  );

  const [rowErrors, setRowErrors] = useState<Record<string, WorkloadFieldErrors>>({});
  const [assumptionsErrors, setAssumptionsErrors] =
    useState<AssumptionsFieldErrors>({});
  const [builderFormError, setBuilderFormError] = useState<string | null>(null);

  const [isCalculating, setIsCalculating] = useState(false);
  const calculatingRef = useRef(false);
  const [calculationError, setCalculationError] = useState<string | null>(null);
  const [calculationResult, setCalculationResult] =
    useState<CostCalculationResult | null>(null);

  const [intakeDescription, setIntakeDescription] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const extractingRef = useRef(false);
  const [intakeError, setIntakeError] = useState<string | null>(null);
  const [intakeReview, setIntakeReview] = useState<IntakeReviewState | null>(null);
  const [intakeDraftErrors, setIntakeDraftErrors] = useState<
    Record<string, WorkloadFieldErrors>
  >({});

  // Persist manual workloads & calculation assumptions cleanly on every change
  useEffect(() => {
    saveWorkspaceState(workloads, assumptions);
  }, [workloads, assumptions]);

  const addWorkload = useCallback(() => {
    setBuilderFormError(null);
    setWorkloads((prev) => {
      if (prev.length >= 25) {
        return prev;
      }
      return [...prev, createDefaultWorkloadRow(prev.length + 1)];
    });
  }, []);

  const removeWorkload = useCallback((id: string) => {
    setBuilderFormError(null);
    setWorkloads((prev) => prev.filter((w) => w.id !== id));
    setRowErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const updateWorkload = useCallback(
    (id: string, patch: Partial<WorkloadFormRow>) => {
      setBuilderFormError(null);
      setCalculationError(null);
      setWorkloads((prev) =>
        prev.map((row) => (row.id === id ? { ...row, ...patch } : row)),
      );
      setRowErrors((prev) => {
        if (!prev[id]) {
          return prev;
        }
        const nextRowErrors = { ...prev[id] };
        for (const k of Object.keys(patch)) {
          delete nextRowErrors[k as keyof WorkloadFieldErrors];
        }
        return { ...prev, [id]: nextRowErrors };
      });
    },
    [],
  );

  const updateAssumptions = useCallback(
    (patch: Partial<OptimizationAssumptionsForm>) => {
      setCalculationError(null);
      setAssumptions((prev) => ({ ...prev, ...patch }));
      setAssumptionsErrors((prev) => {
        const next = { ...prev };
        for (const k of Object.keys(patch)) {
          if (k in next) {
            delete next[k as keyof AssumptionsFieldErrors];
          }
        }
        return next;
      });
    },
    [],
  );

  const resetSavedWorkloads = useCallback(() => {
    clearWorkspaceState();
    const freshRow = createDefaultWorkloadRow(1);
    const freshAssumptions = createDefaultAssumptionsForm();
    setWorkloads([freshRow]);
    setAssumptions(freshAssumptions);
    setRowErrors({});
    setAssumptionsErrors({});
    setBuilderFormError(null);
    setCalculationError(null);
    setCalculationResult(null);
    setStorageRecoveryNotice(false);
    setActiveView('builder');
  }, []);

  const dismissStorageNotice = useCallback(() => {
    setStorageRecoveryNotice(false);
  }, []);

  const submitCalculation = useCallback(async () => {
    if (calculatingRef.current) {
      return;
    }

    setBuilderFormError(null);
    setCalculationError(null);

    if (workloads.length === 0) {
      setBuilderFormError(
        'Add at least one workload line (or extract one from plain English) before calculating.',
      );
      return;
    }

    const nextRowErrors: Record<string, WorkloadFieldErrors> = {};
    const validWorkloads: WorkloadLineInput[] = [];

    for (const row of workloads) {
      const res = validateWorkloadRow(row);
      if (res.validInput) {
        validWorkloads.push(res.validInput);
      } else {
        nextRowErrors[row.id] = res.errors;
      }
    }

    const assumptionsValidation = validateAssumptionsForm(assumptions);
    setRowErrors(nextRowErrors);
    setAssumptionsErrors(assumptionsValidation.errors);

    if (
      Object.keys(nextRowErrors).length > 0 ||
      !assumptionsValidation.validAssumptions
    ) {
      setBuilderFormError(
        'Fix the highlighted validation errors before calculating your cost analysis.',
      );
      return;
    }

    calculatingRef.current = true;
    setIsCalculating(true);

    try {
      const result = await calculateWorkloadCosts({
        workloads: validWorkloads,
        assumptions: assumptionsValidation.validAssumptions,
        pricingAsOf: assumptionsValidation.validAssumptions.pricingAsOf,
      });
      setCalculationResult(result);
      setActiveView('results');
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detailText =
          err.issues.length > 0
            ? ` (${err.issues.map((i) => `${i.path}: ${i.message}`).join('; ')})`
            : '';
        setCalculationError(`${err.message}${detailText}`);
      } else {
        setCalculationError(
          'An unexpected error occurred while calculating costs. Your workload inputs have been preserved.',
        );
      }
    } finally {
      calculatingRef.current = false;
      setIsCalculating(false);
    }
  }, [assumptions, workloads]);

  const submitIntake = useCallback(
    async (rawDescription?: string) => {
      if (extractingRef.current) {
        return;
      }
      const text = (rawDescription ?? intakeDescription).trim();
      setIntakeError(null);

      if (!text) {
        setIntakeError('Describe your LLM workload before running extraction.');
        return;
      }
      if (text.length > 2000) {
        setIntakeError(
          'Description must be 2,000 characters or fewer to protect API bounds.',
        );
        return;
      }

      extractingRef.current = true;
      setIsExtracting(true);

      try {
        const response: IntakeResponse =
          await extractWorkloadsFromDescription(text);
        setIntakeReview({
          metadata: {
            provider: response.provider,
            model: response.model,
            promptVersion: response.promptVersion,
            warnings: response.warnings,
          },
          drafts: response.workloads.map(toEditableIntakeDraft),
        });
        setIntakeDraftErrors({});
      } catch (err) {
        if (err instanceof ApiClientError) {
          setIntakeError(err.message);
        } else {
          setIntakeError(
            'Unable to extract workloads right now. You can continue using the manual workload builder below.',
          );
        }
      } finally {
        extractingRef.current = false;
        setIsExtracting(false);
      }
    },
    [intakeDescription],
  );

  const updateIntakeDraft = useCallback(
    (id: string, patch: Partial<EditableIntakeDraft>) => {
      setIntakeReview((prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          drafts: prev.drafts.map((d) =>
            d.id === id ? { ...d, ...patch } : d,
          ),
        };
      });
      setIntakeDraftErrors((prev) => {
        if (!prev[id]) {
          return prev;
        }
        const nextDraftErrors = { ...prev[id] };
        for (const k of Object.keys(patch)) {
          delete nextDraftErrors[k as keyof WorkloadFieldErrors];
        }
        return { ...prev, [id]: nextDraftErrors };
      });
    },
    [],
  );

  const discardIntakeDraft = useCallback((id: string) => {
    setIntakeReview((prev) => {
      if (!prev) {
        return prev;
      }
      const remaining = prev.drafts.filter((d) => d.id !== id);
      return remaining.length > 0 ? { ...prev, drafts: remaining } : null;
    });
  }, []);

  const clearIntakeReview = useCallback(() => {
    setIntakeReview(null);
    setIntakeDraftErrors({});
  }, []);

  const addIntakeDraftToWorkloads = useCallback(
    (id: string) => {
      if (!intakeReview) {
        return;
      }
      const target = intakeReview.drafts.find((d) => d.id === id);
      if (!target) {
        return;
      }

      const validation = validateEditableIntakeDraft(target);
      if (!validation.workloadRow) {
        setIntakeDraftErrors((prev) => ({
          ...prev,
          [id]: validation.errors,
        }));
        return;
      }

      const addedRow = validation.workloadRow;
      setWorkloads((prev) => {
        if (prev.length >= 25) {
          setBuilderFormError('Maximum of 25 workload lines reached.');
          return prev;
        }
        return [...prev, addedRow];
      });
      setBuilderFormError(null);
      discardIntakeDraft(id);
    },
    [discardIntakeDraft, intakeReview],
  );

  return {
    activeView,
    setActiveView,
    workloads,
    assumptions,
    storageRecoveryNotice,
    dismissStorageNotice,
    rowErrors,
    assumptionsErrors,
    builderFormError,
    isCalculating,
    calculationError,
    calculationResult,
    addWorkload,
    removeWorkload,
    updateWorkload,
    updateAssumptions,
    resetSavedWorkloads,
    submitCalculation,
    intakeDescription,
    setIntakeDescription,
    isExtracting,
    intakeError,
    intakeReview,
    intakeDraftErrors,
    submitIntake,
    updateIntakeDraft,
    discardIntakeDraft,
    clearIntakeReview,
    addIntakeDraftToWorkloads,
  };
}
```

## 10. `apps/web/src/components/Header.tsx`

```tsx
import { BarChart3, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { ActiveView } from '../hooks/useMeterlineApp.js';

interface HeaderProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  hasResults: boolean;
  workloadCount: number;
  pricingAsOf: string;
  onResetSaved: () => void;
}

export function Header({
  activeView,
  onSelectView,
  hasResults,
  workloadCount,
  pricingAsOf,
  onResetSaved,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white"
            aria-hidden="true"
          >
            M
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-slate-900">
              Meterline
            </p>
            <p className="text-xs text-slate-500">
              Catalog snapshot: <span className="font-mono">{pricingAsOf}</span>
            </p>
          </div>
        </div>

        <nav
          aria-label="Primary application views"
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={() => onSelectView('builder')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
              activeView === 'builder'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Workloads ({workloadCount})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (hasResults) {
                onSelectView('results');
              }
            }}
            disabled={!hasResults}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
              activeView === 'results'
                ? 'bg-indigo-600 text-white'
                : hasResults
                  ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  : 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
            }`}
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            <span>Results Dashboard</span>
          </button>

          <button
            type="button"
            onClick={onResetSaved}
            title="Clear saved workloads and reset defaults"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Reset Saved Data</span>
            <span className="sm:hidden">Reset</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
```

## 11. `apps/web/src/features/landing/HeroSection.tsx`

```tsx
import { APP_NAME, SUPPORTED_PROVIDERS } from '@meterline/shared';
import { ArrowDownRight, Calculator, Layers, ShieldCheck } from 'lucide-react';

interface HeroSectionProps {
  onAnalyzeClick: () => void;
}

export function HeroSection({ onAnalyzeClick }: HeroSectionProps) {
  return (
    <section
      aria-labelledby="hero-heading"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
            Verified Pricing &amp; Sequential Savings Analytics
          </p>
          <h1
            id="hero-heading"
            className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl"
          >
            {APP_NAME}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Teams pick a flagship LLM at launch and never revisit the bill. Routing
            simple classification, summarisation, or FAQ traffic without prompt
            caching or batch pricing quietly multiplies monthly spend. Meterline
            evaluates each workload deterministically against official provider rate
            cards so you see real monthly and annual savings—never inflated or
            double-counted percentages.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onAnalyzeClick}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              <span>Analyze my LLM costs</span>
              <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="text-xs text-slate-500">
              No login required. Manual workloads persist automatically in this
              browser.
            </span>
          </div>
        </div>

        <div className="grid shrink-0 gap-3 sm:grid-cols-3 lg:w-80 lg:grid-cols-1">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Layers className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <span>Multi-Workload Audit</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Describe stacks in plain English or configure every request, token,
              and quality constraint manually.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Calculator className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Deterministic Waterfall</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Applies downgrade, routing, caching, batching, and Meterline&apos;s
              assumed 20% discount sequentially.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-slate-700" aria-hidden="true" />
              <span>Honest Verification</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Distinguishes published list rates, uniform-length estimates, and
              unverified long-context cutoffs.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 border-t border-slate-100 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">
            Verified catalog providers:
          </span>
          <ul
            className="flex flex-wrap gap-2"
            aria-label="Supported LLM Providers"
          >
            {SUPPORTED_PROVIDERS.map((provider) => (
              <li
                key={provider}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 capitalize"
              >
                {provider}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
```

## 12. `apps/web/src/features/intake/IntakePanel.tsx`

```tsx
import {
  INTAKE_DESCRIPTION_MAX_CHARS,
  QUALITY_REQUIREMENTS,
  SUPPORTED_PROVIDERS,
  TASK_TYPES,
  getModelsByProvider,
  type QualityRequirement,
  type SupportedProvider,
  type TaskType,
} from '@meterline/shared';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { IntakeReviewState } from '../../hooks/useMeterlineApp.js';
import {
  PROVIDER_LABELS,
  QUALITY_REQUIREMENT_LABELS,
  TASK_TYPE_LABELS,
} from '../../lib/formatters.js';
import type {
  EditableIntakeDraft,
  WorkloadFieldErrors,
} from '../../types/workload.js';

interface IntakePanelProps {
  description: string;
  onDescriptionChange: (value: string) => void;
  isExtracting: boolean;
  intakeError: string | null;
  intakeReview: IntakeReviewState | null;
  draftErrors: Record<string, WorkloadFieldErrors>;
  onSubmitIntake: (overrideText?: string) => void;
  onUpdateDraft: (id: string, patch: Partial<EditableIntakeDraft>) => void;
  onAddDraft: (id: string) => void;
  onDiscardDraft: (id: string) => void;
  onClearReview: () => void;
}

const EXAMPLE_DESCRIPTION =
  'I operate a customer support chatbot using GPT-6.3 Astra. We process 200,000 requests per month, averaging 1,500 input tokens and 300 output tokens per request. Around 40% of prompts are repeated. Quality should be good enough, and 50% of requests are eligible for batch processing.';

export function IntakePanel({
  description,
  onDescriptionChange,
  isExtracting,
  intakeError,
  intakeReview,
  draftErrors,
  onSubmitIntake,
  onUpdateDraft,
  onAddDraft,
  onDiscardDraft,
  onClearReview,
}: IntakePanelProps) {
  const charCount = description.length;

  return (
    <section
      aria-labelledby="intake-heading"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-indigo-600 uppercase">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Plain-English AI Intake</span>
          </div>
          <h2
            id="intake-heading"
            className="mt-1 text-lg font-semibold text-slate-900"
          >
            Describe Your Workloads in Ordinary Language
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            The backend LLM only extracts structured fields—it never invents
            omitted numbers or computes prices. You review and confirm every
            field before adding it to your workload list.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onDescriptionChange(EXAMPLE_DESCRIPTION)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          Fill Example Prompt
        </button>
      </div>

      <form
        className="mt-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmitIntake();
        }}
      >
        <div>
          <label
            htmlFor="intake-description"
            className="block text-xs font-medium text-slate-700"
          >
            Workload description
          </label>
          <textarea
            id="intake-description"
            rows={3}
            maxLength={INTAKE_DESCRIPTION_MAX_CHARS}
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="Example: We run a support bot on GPT-6.3 Astra, about 40k chats a month with 1,200 input tokens, 350 output tokens, and a 50% shared system prompt..."
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Leave LLM intake blank if you prefer entering lines manually below.
            </span>
            <span className="font-mono tabular-nums">
              {charCount} / {INTAKE_DESCRIPTION_MAX_CHARS}
            </span>
          </div>
        </div>

        {intakeError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-medium">Natural-language intake fallback</p>
              <p className="mt-0.5 text-xs text-rose-700">{intakeError}</p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={isExtracting}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            {isExtracting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Extracting Workloads...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Extract Workloads</span>
              </>
            )}
          </button>
        </div>
      </form>

      {intakeReview && (
        <div className="mt-6 space-y-4 border-t border-slate-200 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-indigo-950">
                Review Extracted Drafts Before Calculation
              </p>
              <p className="text-xs text-indigo-800">
                Extracted via <span className="font-mono">{intakeReview.metadata.provider}</span> /{' '}
                <span className="font-mono">{intakeReview.metadata.model}</span> (
                {intakeReview.metadata.promptVersion}). Missing or uncertain fields
                require manual confirmation.
              </p>
            </div>
            <button
              type="button"
              onClick={onClearReview}
              className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-800 hover:bg-indigo-100"
            >
              Dismiss Drafts
            </button>
          </div>

          {intakeReview.metadata.warnings.length > 0 && (
            <div
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
            >
              <p className="font-semibold">Intake Notices &amp; Admission Guards</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {intakeReview.metadata.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {intakeReview.drafts.map((draft, idx) => {
            const errors = draftErrors[draft.id] ?? {};
            const hasUncertainModel = draft.uncertainFields.some(
              (u) => u.field === 'modelId',
            );
            const providerModels = draft.provider
              ? getModelsByProvider(draft.provider)
              : [];

            return (
              <article
                key={draft.id}
                aria-label={`Extracted draft ${idx + 1}`}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Extracted Draft #{idx + 1}
                    </h3>
                    {draft.missingFields.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                        {draft.missingFields.length} missing field(s)
                      </span>
                    )}
                    {draft.uncertainFields.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                        <HelpCircle className="h-3 w-3" aria-hidden="true" />
                        {draft.uncertainFields.length} uncertain field(s)
                      </span>
                    )}
                    {draft.inferredFields.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                        {draft.inferredFields.length} inferred field(s)
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onDiscardDraft(draft.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Discard
                  </button>
                </div>

                {(draft.missingFields.length > 0 ||
                  draft.uncertainFields.length > 0 ||
                  draft.inferredFields.length > 0 ||
                  draft.assumptions.length > 0) && (
                  <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                    {draft.missingFields.length > 0 && (
                      <div className="rounded-lg border border-rose-200 bg-white p-2.5 text-rose-800">
                        <span className="font-semibold">Missing (must fill): </span>
                        {draft.missingFields.join(', ')}
                      </div>
                    )}
                    {draft.inferredFields.length > 0 && (
                      <div className="rounded-lg border border-indigo-200 bg-white p-2.5 text-indigo-800">
                        <span className="font-semibold">Inferred from text: </span>
                        {draft.inferredFields.join(', ')}
                      </div>
                    )}
                    {draft.uncertainFields.length > 0 && (
                      <div className="rounded-lg border border-amber-200 bg-white p-2.5 text-amber-900 sm:col-span-2">
                        <p className="font-semibold">
                          Uncertain values requiring confirmation:
                        </p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {draft.uncertainFields.map((u) => (
                            <li key={`${u.field}-${u.reason}`}>
                              <span className="font-mono font-medium">
                                {u.field}
                              </span>
                              : {u.reason}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {draft.assumptions.length > 0 && (
                      <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-slate-700 sm:col-span-2">
                        <p className="font-semibold">Extraction assumptions:</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {draft.assumptions.map((a) => (
                            <li key={a}>{a}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label
                      htmlFor={`draft-name-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Workload name
                    </label>
                    <input
                      id={`draft-name-${draft.id}`}
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, { name: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {errors.name && (
                      <p className="mt-1 text-xs text-rose-700">{errors.name}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-provider-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Provider
                    </label>
                    <select
                      id={`draft-provider-${draft.id}`}
                      value={draft.provider}
                      onChange={(e) => {
                        const nextProvider = e.target.value as
                          | SupportedProvider
                          | '';
                        const firstModel = nextProvider
                          ? (getModelsByProvider(nextProvider)[0]?.modelId ?? '')
                          : '';
                        onUpdateDraft(draft.id, {
                          provider: nextProvider,
                          modelId: firstModel,
                          modelConfirmed: Boolean(firstModel),
                        });
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="">Select provider...</option>
                      {SUPPORTED_PROVIDERS.map((p) => (
                        <option key={p} value={p}>
                          {PROVIDER_LABELS[p]}
                        </option>
                      ))}
                    </select>
                    {errors.provider && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.provider}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-model-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Model
                    </label>
                    <select
                      id={`draft-model-${draft.id}`}
                      value={draft.modelId}
                      disabled={!draft.provider}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          modelId: e.target.value,
                          modelConfirmed: Boolean(e.target.value),
                        })
                      }
                      className={`mt-1 w-full rounded-lg border bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${
                        hasUncertainModel && !draft.modelConfirmed
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-slate-300'
                      }`}
                    >
                      <option value="">Select catalog model...</option>
                      {providerModels.map((m) => (
                        <option key={m.modelId} value={m.modelId}>
                          {m.displayName} (${m.inputCostPer1M}/${m.outputCostPer1M})
                        </option>
                      ))}
                    </select>
                    {errors.modelId && (
                      <p className="mt-1 text-xs text-rose-700">{errors.modelId}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-requests-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Monthly requests
                    </label>
                    <input
                      id={`draft-requests-${draft.id}`}
                      type="number"
                      min={0}
                      value={draft.monthlyRequests}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          monthlyRequests: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {errors.monthlyRequests && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.monthlyRequests}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-in-tokens-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Avg input tokens
                    </label>
                    <input
                      id={`draft-in-tokens-${draft.id}`}
                      type="number"
                      min={0}
                      value={draft.averageInputTokens}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          averageInputTokens: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {errors.averageInputTokens && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.averageInputTokens}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-out-tokens-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Avg output tokens
                    </label>
                    <input
                      id={`draft-out-tokens-${draft.id}`}
                      type="number"
                      min={0}
                      value={draft.averageOutputTokens}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          averageOutputTokens: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {errors.averageOutputTokens && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.averageOutputTokens}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-task-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Task type
                    </label>
                    <select
                      id={`draft-task-${draft.id}`}
                      value={draft.taskType}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          taskType: e.target.value as TaskType | '',
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="">Select task type...</option>
                      {TASK_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {TASK_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                    {errors.taskType && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.taskType}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-quality-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Quality requirement
                    </label>
                    <select
                      id={`draft-quality-${draft.id}`}
                      value={draft.qualityRequirement}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          qualityRequirement: e.target.value as
                            | QualityRequirement
                            | '',
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="">Select quality tier...</option>
                      {QUALITY_REQUIREMENTS.map((q) => (
                        <option key={q} value={q}>
                          {QUALITY_REQUIREMENT_LABELS[q]}
                        </option>
                      ))}
                    </select>
                    {errors.qualityRequirement && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.qualityRequirement}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-prefix-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Repeated prompt prefix (%)
                    </label>
                    <input
                      id={`draft-prefix-${draft.id}`}
                      type="number"
                      min={0}
                      max={100}
                      value={draft.repeatedPrefixPercent}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          repeatedPrefixPercent: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {errors.repeatedPrefixPercent && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.repeatedPrefixPercent}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-batch-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Batch eligible traffic (%)
                    </label>
                    <input
                      id={`draft-batch-${draft.id}`}
                      type="number"
                      min={0}
                      max={100}
                      value={draft.batchEligiblePercent}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          batchEligiblePercent: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {errors.batchEligiblePercent && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.batchEligiblePercent}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
                  {hasUncertainModel ? (
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-amber-900">
                      <input
                        type="checkbox"
                        checked={draft.modelConfirmed}
                        onChange={(e) =>
                          onUpdateDraft(draft.id, {
                            modelConfirmed: e.target.checked,
                          })
                        }
                        className="h-4 w-4 rounded border-amber-400 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>
                        Confirm selected catalog model matches this workload
                      </span>
                    </label>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Model selection reviewed</span>
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onAddDraft(draft.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add to Workload Builder</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
```

## 13. `apps/web/src/features/workloads/WorkloadCard.tsx`

```tsx
import {
  QUALITY_REQUIREMENTS,
  SUPPORTED_PROVIDERS,
  TASK_TYPES,
  getModelById,
  getModelsByProvider,
  type QualityRequirement,
  type SupportedProvider,
  type TaskType,
} from '@meterline/shared';
import { Info, Trash2 } from 'lucide-react';
import {
  PROVIDER_LABELS,
  QUALITY_REQUIREMENT_LABELS,
  TASK_TYPE_LABELS,
} from '../../lib/formatters.js';
import type {
  WorkloadFieldErrors,
  WorkloadFormRow,
} from '../../types/workload.js';

interface WorkloadCardProps {
  row: WorkloadFormRow;
  index: number;
  errors: WorkloadFieldErrors;
  onUpdate: (id: string, patch: Partial<WorkloadFormRow>) => void;
  onRemove: (id: string) => void;
}

export function WorkloadCard({
  row,
  index,
  errors,
  onUpdate,
  onRemove,
}: WorkloadCardProps) {
  const providerModels = getModelsByProvider(row.provider);
  const selectedModel = getModelById(row.modelId);

  return (
    <article
      aria-label={`Workload line ${index + 1}: ${row.name || 'Untitled'}`}
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
            {index + 1}
          </span>
          <h3 className="text-sm font-semibold text-slate-900">
            {row.name.trim() || `Workload #${index + 1}`}
          </h3>
        </div>

        <button
          type="button"
          onClick={() => onRemove(row.id)}
          aria-label={`Remove workload ${index + 1}`}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Remove</span>
        </button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label
            htmlFor={`workload-name-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Workload Name
          </label>
          <input
            id={`workload-name-${row.id}`}
            type="text"
            value={row.name}
            onChange={(e) => onUpdate(row.id, { name: e.target.value })}
            aria-invalid={Boolean(errors.name)}
            placeholder="e.g., Support Chatbot"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {errors.name && (
            <p className="mt-1 text-xs text-rose-700">{errors.name}</p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-provider-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Provider
          </label>
          <select
            id={`workload-provider-${row.id}`}
            value={row.provider}
            onChange={(e) => {
              const nextProvider = e.target.value as SupportedProvider;
              const nextModels = getModelsByProvider(nextProvider);
              onUpdate(row.id, {
                provider: nextProvider,
                modelId: nextModels[0]?.modelId ?? '',
                aboveThresholdPercent: '',
              });
            }}
            aria-invalid={Boolean(errors.provider)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {SUPPORTED_PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {PROVIDER_LABELS[p]}
              </option>
            ))}
          </select>
          {errors.provider && (
            <p className="mt-1 text-xs text-rose-700">{errors.provider}</p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-model-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Current Model
          </label>
          <select
            id={`workload-model-${row.id}`}
            value={row.modelId}
            onChange={(e) =>
              onUpdate(row.id, {
                modelId: e.target.value,
                aboveThresholdPercent: '',
              })
            }
            aria-invalid={Boolean(errors.modelId)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">Select a verified catalog model</option>
            {providerModels.map((m) => (
              <option key={m.modelId} value={m.modelId}>
                {m.displayName} (${m.inputCostPer1M} in / ${m.outputCostPer1M} out)
              </option>
            ))}
          </select>
          {errors.modelId && (
            <p className="mt-1 text-xs text-rose-700">{errors.modelId}</p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-requests-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Monthly Requests
          </label>
          <input
            id={`workload-requests-${row.id}`}
            type="number"
            min={0}
            value={row.monthlyRequests}
            onChange={(e) =>
              onUpdate(row.id, { monthlyRequests: e.target.value })
            }
            aria-invalid={Boolean(errors.monthlyRequests)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {errors.monthlyRequests && (
            <p className="mt-1 text-xs text-rose-700">
              {errors.monthlyRequests}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-input-tokens-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Avg Input Tokens / Request
          </label>
          <input
            id={`workload-input-tokens-${row.id}`}
            type="number"
            min={0}
            value={row.averageInputTokens}
            onChange={(e) =>
              onUpdate(row.id, { averageInputTokens: e.target.value })
            }
            aria-invalid={Boolean(errors.averageInputTokens)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {errors.averageInputTokens && (
            <p className="mt-1 text-xs text-rose-700">
              {errors.averageInputTokens}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-output-tokens-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Avg Output Tokens / Request
          </label>
          <input
            id={`workload-output-tokens-${row.id}`}
            type="number"
            min={0}
            value={row.averageOutputTokens}
            onChange={(e) =>
              onUpdate(row.id, { averageOutputTokens: e.target.value })
            }
            aria-invalid={Boolean(errors.averageOutputTokens)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {errors.averageOutputTokens && (
            <p className="mt-1 text-xs text-rose-700">
              {errors.averageOutputTokens}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-task-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Task Type
          </label>
          <select
            id={`workload-task-${row.id}`}
            value={row.taskType}
            onChange={(e) =>
              onUpdate(row.id, { taskType: e.target.value as TaskType })
            }
            aria-invalid={Boolean(errors.taskType)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {TASK_TYPES.map((t) => (
              <option key={t} value={t}>
                {TASK_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          {errors.taskType && (
            <p className="mt-1 text-xs text-rose-700">{errors.taskType}</p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-quality-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Quality Requirement
          </label>
          <select
            id={`workload-quality-${row.id}`}
            value={row.qualityRequirement}
            onChange={(e) =>
              onUpdate(row.id, {
                qualityRequirement: e.target.value as QualityRequirement,
              })
            }
            aria-invalid={Boolean(errors.qualityRequirement)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {QUALITY_REQUIREMENTS.map((q) => (
              <option key={q} value={q}>
                {QUALITY_REQUIREMENT_LABELS[q]}
              </option>
            ))}
          </select>
          {errors.qualityRequirement && (
            <p className="mt-1 text-xs text-rose-700">
              {errors.qualityRequirement}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-prefix-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Repeated Prompt Prefix (%)
          </label>
          <input
            id={`workload-prefix-${row.id}`}
            type="number"
            min={0}
            max={100}
            value={row.repeatedPrefixPercent}
            onChange={(e) =>
              onUpdate(row.id, { repeatedPrefixPercent: e.target.value })
            }
            aria-invalid={Boolean(errors.repeatedPrefixPercent)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {errors.repeatedPrefixPercent && (
            <p className="mt-1 text-xs text-rose-700">
              {errors.repeatedPrefixPercent}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-batch-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Batch-Eligible Traffic (%)
          </label>
          <input
            id={`workload-batch-${row.id}`}
            type="number"
            min={0}
            max={100}
            value={row.batchEligiblePercent}
            onChange={(e) =>
              onUpdate(row.id, { batchEligiblePercent: e.target.value })
            }
            aria-invalid={Boolean(errors.batchEligiblePercent)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {errors.batchEligiblePercent && (
            <p className="mt-1 text-xs text-rose-700">
              {errors.batchEligiblePercent}
            </p>
          )}
        </div>

        {selectedModel?.longContextPolicy && (
          <div className="sm:col-span-2">
            <label
              htmlFor={`workload-above-threshold-${row.id}`}
              className="block text-xs font-medium text-slate-700"
            >
              Requests Exceeding{' '}
              {selectedModel.longContextPolicy.thresholdInputTokens.toLocaleString(
                'en-US',
              )}{' '}
              Input Tokens (%, optional)
            </label>
            <input
              id={`workload-above-threshold-${row.id}`}
              type="number"
              min={0}
              max={100}
              placeholder="Leave blank to use uniform-length estimate"
              value={row.aboveThresholdPercent}
              onChange={(e) =>
                onUpdate(row.id, { aboveThresholdPercent: e.target.value })
              }
              aria-invalid={Boolean(errors.aboveThresholdPercent)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {errors.aboveThresholdPercent && (
              <p className="mt-1 text-xs text-rose-700">
                {errors.aboveThresholdPercent}
              </p>
            )}
          </div>
        )}
      </div>

      {selectedModel && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
            <Info className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            Catalog Snapshot:
          </span>
          <span>
            Context {selectedModel.contextWindow.toLocaleString('en-US')} tokens
          </span>
          <span>
            Cache read:{' '}
            {selectedModel.cachedInputCostPer1M !== null
              ? `$${selectedModel.cachedInputCostPer1M}/1M`
              : 'Unavailable'}
          </span>
          <span>
            Batch:{' '}
            {selectedModel.batchInputCostPer1M !== null &&
            selectedModel.batchOutputCostPer1M !== null
              ? `$${selectedModel.batchInputCostPer1M}/$${selectedModel.batchOutputCostPer1M} per 1M`
              : 'Unavailable'}
          </span>
          <span>Verified {selectedModel.verifiedAt}</span>
        </div>
      )}
    </article>
  );
}
```

## 14. `apps/web/src/features/workloads/WorkloadBuilder.tsx`

```tsx
import {
  AlertTriangle,
  Calculator,
  Loader2,
  Plus,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import type {
  AssumptionsFieldErrors,
  OptimizationAssumptionsForm,
  WorkloadFieldErrors,
  WorkloadFormRow,
} from '../../types/workload.js';
import { WorkloadCard } from './WorkloadCard.js';

interface WorkloadBuilderProps {
  workloads: WorkloadFormRow[];
  assumptions: OptimizationAssumptionsForm;
  rowErrors: Record<string, WorkloadFieldErrors>;
  assumptionsErrors: AssumptionsFieldErrors;
  builderFormError: string | null;
  calculationError: string | null;
  isCalculating: boolean;
  onAddWorkload: () => void;
  onRemoveWorkload: (id: string) => void;
  onUpdateWorkload: (id: string, patch: Partial<WorkloadFormRow>) => void;
  onUpdateAssumptions: (patch: Partial<OptimizationAssumptionsForm>) => void;
  onResetSaved: () => void;
  onSubmitCalculation: () => void;
}

export function WorkloadBuilder({
  workloads,
  assumptions,
  rowErrors,
  assumptionsErrors,
  builderFormError,
  calculationError,
  isCalculating,
  onAddWorkload,
  onRemoveWorkload,
  onUpdateWorkload,
  onUpdateAssumptions,
  onResetSaved,
  onSubmitCalculation,
}: WorkloadBuilderProps) {
  return (
    <section
      aria-labelledby="builder-heading"
      className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="builder-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Workload Lines &amp; Optimization Assumptions
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Configure one or more LLM workloads. Changes save automatically to your
            browser storage across reloads.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddWorkload}
          disabled={workloads.length >= 25}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Workload</span>
        </button>
      </div>

      {workloads.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-800">
            No workloads configured yet
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Add a manual workload line or extract one from plain English above.
          </p>
          <button
            type="button"
            onClick={onAddWorkload}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add First Workload</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {workloads.map((row, index) => (
            <WorkloadCard
              key={row.id}
              row={row}
              index={index}
              errors={rowErrors[row.id] ?? {}}
              onUpdate={onUpdateWorkload}
              onRemove={onRemoveWorkload}
            />
          ))}
        </div>
      )}

      {/* Optimization Assumptions Card */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Sliders className="h-4 w-4 text-slate-600" aria-hidden="true" />
          <span>Calculation &amp; Scenario Assumptions</span>
        </div>

        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="assumption-pricing-date"
              className="block text-xs font-medium text-slate-700"
            >
              Pricing Snapshot Date (YYYY-MM-DD)
            </label>
            <input
              id="assumption-pricing-date"
              type="text"
              value={assumptions.pricingAsOf}
              onChange={(e) =>
                onUpdateAssumptions({ pricingAsOf: e.target.value })
              }
              aria-invalid={Boolean(assumptionsErrors.pricingAsOf)}
              placeholder="2026-12-16"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {assumptionsErrors.pricingAsOf && (
              <p className="mt-1 text-xs text-rose-700">
                {assumptionsErrors.pricingAsOf}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="assumption-routing-share"
              className="block text-xs font-medium text-slate-700"
            >
              Easy-Traffic Routing Share (%)
            </label>
            <input
              id="assumption-routing-share"
              type="number"
              min={0}
              max={100}
              value={assumptions.routingEasyPercent}
              onChange={(e) =>
                onUpdateAssumptions({ routingEasyPercent: e.target.value })
              }
              aria-invalid={Boolean(assumptionsErrors.routingEasyPercent)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {assumptionsErrors.routingEasyPercent && (
              <p className="mt-1 text-xs text-rose-700">
                {assumptionsErrors.routingEasyPercent}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="assumption-cache-hit"
              className="block text-xs font-medium text-slate-700"
            >
              Cache Hit Rate (%)
            </label>
            <input
              id="assumption-cache-hit"
              type="number"
              min={0}
              max={100}
              value={assumptions.cacheHitPercent}
              onChange={(e) =>
                onUpdateAssumptions({ cacheHitPercent: e.target.value })
              }
              aria-invalid={Boolean(assumptionsErrors.cacheHitPercent)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {assumptionsErrors.cacheHitPercent && (
              <p className="mt-1 text-xs text-rose-700">
                {assumptionsErrors.cacheHitPercent}
              </p>
            )}
          </div>

          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
            <span className="text-xs font-medium text-slate-700">
              Meterline Committed Scenario
            </span>
            <p className="mt-0.5 text-sm font-semibold text-indigo-700">
              20% Assumed Discount
            </p>
            <span className="text-[11px] text-slate-500">
              Assumed scenario, not a verified provider rate
            </span>
          </div>
        </div>

        <label className="mt-3 flex items-start gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={assumptions.assumeUniformRequestLengths}
            onChange={(e) =>
              onUpdateAssumptions({
                assumeUniformRequestLengths: e.target.checked,
              })
            }
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>
            Assume uniform request lengths when no context-threshold percentage
            split is entered (if unchecked on a threshold-sensitive model without a
            split, pricing is withheld for manual review).
          </span>
        </label>
      </div>

      {builderFormError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{builderFormError}</span>
        </div>
      )}

      {calculationError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Calculation request failed</p>
            <p className="mt-0.5 text-xs text-rose-700">{calculationError}</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <button
          type="button"
          onClick={onResetSaved}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Reset Saved Data</span>
        </button>

        <button
          type="button"
          disabled={isCalculating}
          onClick={onSubmitCalculation}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          {isCalculating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Calculating Costs...</span>
            </>
          ) : (
            <>
              <Calculator className="h-4 w-4" aria-hidden="true" />
              <span>Calculate Savings</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
```

## 15. `apps/web/src/features/results/ResultsCharts.tsx`

```tsx
import { useState } from 'react';
import type { CostCalculationResult } from '@meterline/shared';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatUsd } from '../../lib/formatters.js';

interface ResultsChartsProps {
  result: CostCalculationResult;
}

export function ResultsCharts({ result }: ResultsChartsProps) {
  const [selectedWaterfallIdx, setSelectedWaterfallIdx] = useState(0);
  const safeIdx =
    selectedWaterfallIdx < result.workloads.length ? selectedWaterfallIdx : 0;
  const activeWorkload = result.workloads[safeIdx];

  // 1. Current vs Optimized Monthly Spend (directly from API summary)
  const spendComparisonData = [
    {
      name: 'Current Spend',
      amount: Number(result.summary.currentMonthlyCost.toFixed(2)),
      fill: '#64748b',
    },
    {
      name: 'Optimized (List)',
      amount: Number(
        result.summary.optimizedMonthlyCostBeforeCommitted.toFixed(2),
      ),
      fill: '#059669',
    },
    {
      name: 'With Assumed 20%',
      amount: Number(
        result.summary.optimizedMonthlyCostAfterCommitted.toFixed(2),
      ),
      fill: '#4f46e5',
    },
  ];

  // 2. Savings Breakdown by Optimization Lever (directly from API summary.leverTotals)
  const leverTotalsData = [
    {
      name: 'Downgrade',
      savings: Number(result.summary.leverTotals.modelDowngrade.toFixed(2)),
    },
    {
      name: 'Routing',
      savings: Number(result.summary.leverTotals.modelRouting.toFixed(2)),
    },
    {
      name: 'Caching',
      savings: Number(result.summary.leverTotals.promptCaching.toFixed(2)),
    },
    {
      name: 'Batch API',
      savings: Number(result.summary.leverTotals.batchPricing.toFixed(2)),
    },
    {
      name: 'Committed (20% Assumed)',
      savings: Number(
        result.summary.leverTotals.committedCapacity.toFixed(2),
      ),
    },
  ];

  // 3. Sequential Optimization Waterfall (directly from selected workload's backend waterfall array)
  const waterfallChartData = (activeWorkload?.waterfall ?? []).map((step) => ({
    stepLabel: `${step.order}. ${step.label.replace('Meterline Committed Capacity (Assumed 20%)', 'Committed (Assumed)')}`,
    costAfter: Number(step.costAfter.toFixed(2)),
    incrementalSavings: Number(step.incrementalMonthlySavings.toFixed(2)),
    costBefore: Number(step.costBefore.toFixed(2)),
    isAssumed: step.isAssumedDiscount,
  }));

  return (
    <section
      aria-labelledby="charts-heading"
      className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div>
        <h2
          id="charts-heading"
          className="text-lg font-semibold text-slate-900"
        >
          Spend &amp; Optimization Visualizations
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          All chart figures come directly from the deterministic backend
          calculation response. Sequential steps prevent double-counting.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Chart 1: Current vs Optimized */}
        <figure className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
          <figcaption className="text-sm font-semibold text-slate-900">
            Current vs. Optimized Monthly Spend
          </figcaption>
          <p className="mt-0.5 text-xs text-slate-500">
            Compares list-rate optimization against Meterline&apos;s assumed 20%
            committed-capacity scenario.
          </p>
          <div
            className="mt-4 h-64 w-full min-w-0"
            role="img"
            aria-label="Bar chart comparing current monthly cost against optimized list spend and spend with assumed 20% committed capacity discount"
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 520, height: 256 }}
            >
              <BarChart
                data={spendComparisonData}
                margin={{ top: 10, right: 12, left: 4, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: '#475569' }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  formatter={(value) => [formatUsd(Number(value ?? 0)), 'Monthly Cost']}
                />
                <Bar dataKey="amount" name="Monthly Spend" radius={[6, 6, 0, 0]}>
                  {spendComparisonData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>

        {/* Chart 2: Savings Breakdown by Lever */}
        <figure className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
          <figcaption className="text-sm font-semibold text-slate-900">
            Monthly Savings by Optimization Lever
          </figcaption>
          <p className="mt-0.5 text-xs text-slate-500">
            Incremental monthly dollars saved per lever across all configured
            workloads (non-double-counted).
          </p>
          <div
            className="mt-4 h-64 w-full min-w-0"
            role="img"
            aria-label="Bar chart showing monthly savings contributed by each optimization lever"
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 520, height: 256 }}
            >
              <BarChart
                data={leverTotalsData}
                margin={{ top: 10, right: 12, left: 4, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  formatter={(value) => [
                    formatUsd(Number(value ?? 0)),
                    'Incremental Monthly Savings',
                  ]}
                />
                <Bar
                  dataKey="savings"
                  name="Monthly Savings"
                  fill="#059669"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </div>

      {/* Chart 3: Sequential Savings Waterfall */}
      {activeWorkload && (
        <figure className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <figcaption className="text-sm font-semibold text-slate-900">
                Sequential Optimization Waterfall — {activeWorkload.workloadName}
              </figcaption>
              <p className="mt-0.5 text-xs text-slate-500">
                Exact backend order: 1. Model Downgrade → 2. Routing → 3.
                Caching → 4. Batch Pricing → 5. Assumed 20% Committed Capacity.
              </p>
            </div>

            {result.workloads.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {result.workloads.map((w, idx) => (
                  <button
                    key={w.workloadId}
                    type="button"
                    onClick={() => setSelectedWaterfallIdx(idx)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      idx === safeIdx
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {w.workloadName}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            className="mt-4 h-72 w-full min-w-0"
            role="img"
            aria-label={`Sequential waterfall chart for ${activeWorkload.workloadName} showing remaining monthly cost and incremental savings across steps 1 to 5`}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 560, height: 288 }}
            >
              <BarChart
                data={waterfallChartData}
                margin={{ top: 10, right: 16, left: 4, bottom: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="stepLabel"
                  tick={{ fontSize: 11, fill: '#475569' }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatUsd(Number(value ?? 0)),
                    String(name),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="costAfter"
                  stackId="wf"
                  name="Cost After Step"
                  fill="#4f46e5"
                />
                <Bar
                  dataKey="incrementalSavings"
                  stackId="wf"
                  name="Incremental Step Savings"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      )}
    </section>
  );
}
```

## 16. `apps/web/src/features/results/WorkloadResultCard.tsx`

```tsx
import type { WorkloadCostBreakdown } from '@meterline/shared';
import { AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';
import {
  PRICING_ACCURACY_META,
  PRICING_CONDITION_LABELS,
  PROVIDER_LABELS,
  QUALITY_REQUIREMENT_LABELS,
  SUITABILITY_TIER_LABELS,
  TASK_TYPE_LABELS,
  formatNumber,
  formatPercent,
  formatUsd,
} from '../../lib/formatters.js';

interface WorkloadResultCardProps {
  workload: WorkloadCostBreakdown;
  index: number;
}

export function WorkloadResultCard({
  workload,
  index,
}: WorkloadResultCardProps) {
  const accuracyMeta = PRICING_ACCURACY_META[workload.pricingAccuracy];
  const accuracyBadgeClass =
    accuracyMeta.tone === 'verified'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : accuracyMeta.tone === 'estimate'
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : 'border-rose-200 bg-rose-50 text-rose-800';

  const downgradeStep = workload.waterfall.find(
    (s) => s.lever === 'model_downgrade',
  );
  const recommendedHeadline =
    downgradeStep && downgradeStep.applied && workload.recommendedModels[0]
      ? `Switch to ${workload.recommendedModels[0].displayName}`
      : workload.listPriceMonthlySavings > 0
        ? `Keep ${workload.displayName} + optimize usage levers`
        : workload.pricingAccuracy.startsWith('withheld')
          ? 'Pricing withheld pending review'
          : `Keep ${workload.displayName} (already optimal)`;

  return (
    <article
      aria-label={`Result breakdown for ${workload.workloadName}`}
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
              Line {index + 1}
            </span>
            <h3 className="text-base font-semibold text-slate-900">
              {workload.workloadName}
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${accuracyBadgeClass}`}
            >
              {accuracyMeta.tone === 'verified' ? (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{accuracyMeta.label}</span>
            </span>
          </div>

          <p className="mt-1.5 text-xs text-slate-600">
            Current:{' '}
            <span className="font-medium text-slate-800">
              {PROVIDER_LABELS[workload.provider]} — {workload.displayName}
            </span>{' '}
            · Task: {TASK_TYPE_LABELS[workload.taskType]} · Quality:{' '}
            {QUALITY_REQUIREMENT_LABELS[workload.qualityRequirement]} · Volume:{' '}
            {formatNumber(workload.monthlyInputTokens)} in /{' '}
            {formatNumber(workload.monthlyOutputTokens)} out tokens/mo · Rate
            mode: {PRICING_CONDITION_LABELS[workload.pricingCondition]}
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-xs font-medium text-slate-500">
            Recommendation
          </p>
          <p className="text-sm font-semibold text-indigo-700">
            {recommendedHeadline}
          </p>
        </div>
      </div>

      {/* Key numbers row */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="text-xs text-slate-500">Current Monthly Spend</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
            {formatUsd(workload.monthlyBaseCost)}
          </p>
          <p className="text-[11px] tabular-nums text-slate-500">
            {formatUsd(workload.annualBaseCost)} / yr
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="text-xs text-slate-500">Optimized (List Rates)</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-700">
            {formatUsd(workload.optimizedMonthlyCostBeforeCommitted)}
          </p>
          <p className="text-[11px] tabular-nums text-slate-600">
            Saves {formatUsd(workload.listPriceMonthlySavings)}/mo
          </p>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
          <p className="text-xs text-indigo-800">
            With Assumed 20% Committed
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-indigo-900">
            {formatUsd(workload.optimizedMonthlyCostAfterCommitted)}
          </p>
          <p className="text-[11px] tabular-nums text-indigo-700">
            +{formatUsd(workload.committedIncrementalMonthlySavings)}/mo assumed
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
          <p className="text-xs text-emerald-800">Total Potential Savings</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-900">
            {formatUsd(workload.totalMonthlySavingsWithCommitted)}/mo
          </p>
          <p className="text-[11px] tabular-nums text-emerald-700">
            {formatUsd(workload.totalAnnualSavingsWithCommitted)} / yr
          </p>
        </div>
      </div>

      {/* One-sentence explanation */}
      <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
        {workload.summaryReason}
      </p>

      {/* Per-workload warnings */}
      {workload.pricingWarnings.length > 0 && (
        <div
          role="status"
          className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Pricing Verification Notes</span>
          </div>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {workload.pricingWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Top 3 Model Alternatives for THIS workload line */}
      <div className="mt-5">
        <h4 className="text-sm font-semibold text-slate-900">
          Top Model Alternatives for {workload.workloadName}
        </h4>

        {workload.recommendedModels.length === 0 ? (
          <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            No cheaper eligible catalog models met your quality requirement,
            context window, or verified pricing criteria for this workload line.
          </p>
        ) : (
          <div className="mt-2.5 overflow-x-auto rounded-xl border border-slate-200">
            <table
              aria-label={`Top model alternatives for ${workload.workloadName}`}
              className="min-w-full divide-y divide-slate-200 text-left text-xs"
            >
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">
                    Model &amp; Provider
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">
                    Quality Tier
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">
                    Est. Monthly Cost
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">
                    Monthly Savings
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">
                    Reason &amp; Trade-off
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {workload.recommendedModels.map((opt) => (
                  <tr key={opt.modelId}>
                    <td className="px-3.5 py-3 align-top">
                      <p className="font-semibold text-slate-900">
                        {opt.displayName}
                      </p>
                      <p className="text-slate-500">
                        {PROVIDER_LABELS[opt.provider]}
                      </p>
                    </td>
                    <td className="px-3.5 py-3 align-top">
                      <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                        {SUITABILITY_TIER_LABELS[opt.qualityTier]}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 align-top font-semibold tabular-nums text-slate-900">
                      {formatUsd(opt.estimatedMonthlyCost)}
                    </td>
                    <td className="px-3.5 py-3 align-top tabular-nums text-emerald-700">
                      <span className="font-semibold">
                        {formatUsd(opt.monthlySavings)}
                      </span>{' '}
                      <span className="text-slate-500">
                        ({formatPercent(opt.savingsPercent)})
                      </span>
                    </td>
                    <td className="px-3.5 py-3 align-top text-slate-600">
                      <p className="text-slate-800">{opt.reason}</p>
                      <p className="mt-1 text-slate-500">
                        Trade-off: {opt.tradeoff}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Sequential 5-Step Waterfall Breakdown Table */}
      <div className="mt-5">
        <h4 className="text-sm font-semibold text-slate-900">
          Sequential Waterfall Steps
        </h4>
        <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
          <table
            aria-label={`Sequential waterfall steps for ${workload.workloadName}`}
            className="min-w-full divide-y divide-slate-200 text-left text-xs"
          >
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Step
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Active Model(s)
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Before
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Savings
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  After
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Notes
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {workload.waterfall.map((step) => (
                <tr key={`${workload.workloadId}-${step.order}`}>
                  <td className="px-3 py-2.5 font-medium text-slate-900">
                    {step.order}. {step.label}
                    {step.isAssumedDiscount && (
                      <span className="ml-1.5 inline-flex rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                        Assumed Scenario
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                    {step.activeModelId}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-slate-700">
                    {formatUsd(step.costBefore)}
                  </td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums text-emerald-700">
                    -{formatUsd(step.incrementalMonthlySavings)}
                  </td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums text-slate-900">
                    {formatUsd(step.costAfter)}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">{step.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </article>
  );
}
```

## 17. `apps/web/src/features/results/ResultsDashboard.tsx`

```tsx
import type { CostCalculationResult } from '@meterline/shared';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  Loader2,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { formatPercent, formatUsd } from '../../lib/formatters.js';
import { ResultsCharts } from './ResultsCharts.js';
import { WorkloadResultCard } from './WorkloadResultCard.js';

interface ResultsDashboardProps {
  result: CostCalculationResult;
  isCalculating: boolean;
  calculationError: string | null;
  onEditWorkloads: () => void;
  onRecalculate: () => void;
}

export function ResultsDashboard({
  result,
  isCalculating,
  calculationError,
  onEditWorkloads,
  onRecalculate,
}: ResultsDashboardProps) {
  const { summary, assumptions } = result;
  const totalSavingsMonthly = summary.totalMonthlySavingsWithCommitted;
  const isHighSavings = totalSavingsMonthly > 1_000;
  const isLowSavings = totalSavingsMonthly < 50;

  return (
    <div className="space-y-6">
      {/* Action Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onEditWorkloads}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Edit Workloads</span>
          </button>

          <button
            type="button"
            disabled={isCalculating}
            onClick={onRecalculate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            {isCalculating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Recalculate</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-medium text-slate-700">
            <Calendar className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>
              Pricing snapshot:{' '}
              <strong className="font-mono">{summary.pricingAsOf}</strong>
            </span>
          </span>

          {summary.hasUnverifiedPricingConditions ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 font-medium text-rose-800">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Withheld / Needs Review</span>
            </span>
          ) : summary.allSavingsVerifiedRequestLevel ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-medium text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Verified Request-Level Pricing</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-medium text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Estimated Pricing (See Notes)</span>
            </span>
          )}
        </div>
      </div>

      {calculationError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {calculationError}
        </div>
      )}

      {/* Headline Metrics */}
      <section aria-labelledby="headline-metrics-heading">
        <h2 id="headline-metrics-heading" className="sr-only">
          Summary Cost and Savings Metrics
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium text-slate-500">
              Current Monthly Cost
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
              {formatUsd(summary.currentMonthlyCost)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              {formatUsd(summary.currentAnnualCost)} / year
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium text-slate-500">
              Optimized Monthly Cost
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
              {formatUsd(summary.optimizedMonthlyCostAfterCommitted)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              List rates:{' '}
              {formatUsd(summary.optimizedMonthlyCostBeforeCommitted)}/mo
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-sm">
            <p className="text-xs font-medium text-emerald-800">
              Estimated Monthly Savings
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-900">
              {formatUsd(summary.totalMonthlySavingsWithCommitted)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-emerald-700">
              List-price only: {formatUsd(summary.listPriceMonthlySavings)}/mo
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-sm">
            <p className="text-xs font-medium text-emerald-800">
              Estimated Annual Savings
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-900">
              {formatUsd(summary.totalAnnualSavingsWithCommitted)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-emerald-700">
              Includes{' '}
              {formatUsd(summary.committedIncrementalAnnualSavings)}/yr assumed
              committed discount
            </p>
          </div>

          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm">
            <p className="text-xs font-medium text-indigo-800">
              Savings Percentage
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-indigo-900">
              {formatPercent(summary.savingsPercentWithCommitted)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-indigo-700">
              Before assumed 20%:{' '}
              {formatPercent(summary.savingsPercentBeforeCommitted)}
            </p>
          </div>
        </div>
      </section>

      {/* Savings-Based Product Messaging */}
      {isHighSavings ? (
        <section
          aria-label="Meterline high-savings recommendation"
          className="rounded-2xl border border-indigo-200 bg-indigo-50 p-6 shadow-sm"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-indigo-700 uppercase">
                High Optimization Potential (&gt; $1,000/month)
              </p>
              <h3 className="mt-1 text-lg font-semibold text-indigo-950">
                Capture more of your {formatUsd(totalSavingsMonthly)}/mo
                opportunity with Meterline
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-indigo-900">
                Meterline&apos;s routing gateway and committed-use capacity are
                built for stacks at this scale. Please note that this calculation
                identifies an optimization opportunity based on published pricing
                and modeled assumptions—it is not a guaranteed billing outcome.
              </p>
            </div>
            <div className="shrink-0">
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                <span>Talk to Meterline (Save Report in Phase 5)</span>
              </button>
            </div>
          </div>
        </section>
      ) : isLowSavings ? (
        <section
          aria-label="Already-efficient setup notice"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Already Efficient or Limited Modeled Savings (&lt; $50/month)
              </p>
              <h3 className="mt-1 text-lg font-semibold text-slate-900">
                Your current setup has limited savings available today
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Honestly: under your quality constraints and volumes, there are
                minimal further savings right now (or pricing/context review is
                needed before savings can be verified). Rather than inventing
                savings, you can track future price drops when provider rate
                cards change.
              </p>
            </div>
            <div className="shrink-0">
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span>Tell me when prices drop for my stack (Phase 5)</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section
          aria-label="Optimization summary"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <p className="text-sm text-slate-700">
            Your workloads show{' '}
            <strong className="font-semibold text-slate-900">
              {formatUsd(summary.listPriceMonthlySavings)}/mo
            </strong>{' '}
            in list-price optimization opportunities (and{' '}
            <strong className="font-semibold text-slate-900">
              {formatUsd(totalSavingsMonthly)}/mo
            </strong>{' '}
            with Meterline&apos;s assumed 20% committed-capacity discount).
            Review the per-line model options and waterfall steps below before
            changing production traffic.
          </p>
        </section>
      )}

      {/* Assumptions, Committed Capacity Disclosure & Pricing Warnings */}
      <section
        aria-labelledby="transparency-heading"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2
          id="transparency-heading"
          className="text-base font-semibold text-slate-900"
        >
          Verification Status, Assumptions &amp; Pricing Warnings
        </h2>

        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="font-semibold text-slate-700">
              Assumed Committed Discount
            </span>
            <p className="mt-1 text-slate-600">
              {(assumptions.committedCapacityDiscountRate * 100).toFixed(0)}% off
              remaining list spend. Explicitly <strong>Meterline&apos;s assumed scenario</strong>,
              not a guaranteed public provider discount.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="font-semibold text-slate-700">
              Routing Assumption
            </span>
            <p className="mt-1 text-slate-600">
              {(assumptions.routingEasyShare * 100).toFixed(0)}% of easy requests
              routed to the cheapest model matching your quality tier.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="font-semibold text-slate-700">
              Cache Hit Assumption
            </span>
            <p className="mt-1 text-slate-600">
              {(assumptions.cacheHitRate * 100).toFixed(0)}% cache read hit rate
              on repeated prompt prefixes (remainder billed at write rates).
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="font-semibold text-slate-700">
              Request Length Mode
            </span>
            <p className="mt-1 text-slate-600">
              {assumptions.assumeUniformRequestLengths
                ? 'Uniform-length assumption enabled when context split omitted.'
                : 'Strict distribution required on threshold models without split.'}
            </p>
          </div>
        </div>

        {summary.pricingWarnings.length > 0 && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <p className="font-semibold">
              Active Pricing Warnings ({summary.pricingWarnings.length})
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              {summary.pricingWarnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Recharts Visualizations */}
      <ResultsCharts result={result} />

      {/* Per-Workload Breakdowns & Top-3 Alternatives per Workload */}
      <section aria-labelledby="per-workload-heading" className="space-y-4">
        <div>
          <h2
            id="per-workload-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Per-Workload Breakdown &amp; Top 3 Alternatives Each
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Every workload line displays its own optimization breakdown,
            quality-filtered top 3 alternatives, and sequential waterfall.
          </p>
        </div>

        {result.workloads.map((workload, idx) => (
          <WorkloadResultCard
            key={workload.workloadId}
            workload={workload}
            index={idx}
          />
        ))}
      </section>
    </div>
  );
}
```

## 18. `apps/web/src/App.tsx`

```tsx
import { useRef } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { Header } from './components/Header.js';
import { IntakePanel } from './features/intake/IntakePanel.js';
import { HeroSection } from './features/landing/HeroSection.js';
import { ResultsDashboard } from './features/results/ResultsDashboard.js';
import { WorkloadBuilder } from './features/workloads/WorkloadBuilder.js';
import { useMeterlineApp } from './hooks/useMeterlineApp.js';

export function App() {
  const app = useMeterlineApp();
  const builderAnchorRef = useRef<HTMLDivElement | null>(null);

  const handleAnalyzeClick = () => {
    app.setActiveView('builder');
    if (
      builderAnchorRef.current &&
      typeof builderAnchorRef.current.scrollIntoView === 'function'
    ) {
      builderAnchorRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        activeView={app.activeView}
        onSelectView={app.setActiveView}
        hasResults={Boolean(app.calculationResult)}
        workloadCount={app.workloads.length}
        pricingAsOf={app.assumptions.pricingAsOf}
        onResetSaved={app.resetSavedWorkloads}
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {app.storageRecoveryNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Saved browser workload data was malformed or outdated and has been
                safely reset to defaults.
              </span>
            </div>
            <button
              type="button"
              onClick={app.dismissStorageNotice}
              aria-label="Dismiss storage recovery notice"
              className="rounded p-1 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {app.activeView === 'builder' || !app.calculationResult ? (
          <>
            <HeroSection onAnalyzeClick={handleAnalyzeClick} />

            <div ref={builderAnchorRef} className="space-y-6">
              <IntakePanel
                description={app.intakeDescription}
                onDescriptionChange={app.setIntakeDescription}
                isExtracting={app.isExtracting}
                intakeError={app.intakeError}
                intakeReview={app.intakeReview}
                draftErrors={app.intakeDraftErrors}
                onSubmitIntake={app.submitIntake}
                onUpdateDraft={app.updateIntakeDraft}
                onAddDraft={app.addIntakeDraftToWorkloads}
                onDiscardDraft={app.discardIntakeDraft}
                onClearReview={app.clearIntakeReview}
              />

              <WorkloadBuilder
                workloads={app.workloads}
                assumptions={app.assumptions}
                rowErrors={app.rowErrors}
                assumptionsErrors={app.assumptionsErrors}
                builderFormError={app.builderFormError}
                calculationError={app.calculationError}
                isCalculating={app.isCalculating}
                onAddWorkload={app.addWorkload}
                onRemoveWorkload={app.removeWorkload}
                onUpdateWorkload={app.updateWorkload}
                onUpdateAssumptions={app.updateAssumptions}
                onResetSaved={app.resetSavedWorkloads}
                onSubmitCalculation={app.submitCalculation}
              />
            </div>
          </>
        ) : (
          <ResultsDashboard
            result={app.calculationResult}
            isCalculating={app.isCalculating}
            calculationError={app.calculationError}
            onEditWorkloads={() => app.setActiveView('builder')}
            onRecalculate={app.submitCalculation}
          />
        )}
      </main>
    </div>
  );
}
```

## 19. `apps/web/src/__tests__/App.test.tsx`

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../App.js';

describe('App smoke test', () => {
  it('renders the application heading and supported providers', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { name: /Meterline — LLM Cost Optimizer/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('openai')).toBeInTheDocument();
    expect(screen.getByText('anthropic')).toBeInTheDocument();
    expect(screen.getByText('google')).toBeInTheDocument();
    expect(screen.getByText('mistral')).toBeInTheDocument();
    expect(screen.getByText('deepseek')).toBeInTheDocument();
    expect(screen.getByText('together')).toBeInTheDocument();
  });
});
```

## 20. `apps/web/src/__tests__/storage.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import {
  WORKLOAD_STORAGE_KEY,
  clearWorkspaceState,
  loadWorkspaceState,
  saveWorkspaceState,
} from '../lib/storage.js';
import {
  createDefaultAssumptionsForm,
  createDefaultWorkloadRow,
  validateWorkloadRow,
} from '../lib/validation.js';

describe('Workspace localStorage persistence', () => {
  it('1. restores a valid saved model and remaining workload fields unchanged', () => {
    window.localStorage.clear();

    const row = {
      ...createDefaultWorkloadRow(1),
      name: 'Saved Support Workload',
      provider: 'anthropic' as const,
      modelId: 'claude-sonnet-5-5',
      monthlyRequests: '85000',
      averageInputTokens: '1500',
      averageOutputTokens: '450',
    };
    const assumptions = {
      ...createDefaultAssumptionsForm(),
      pricingAsOf: '2027-01-01',
    };

    saveWorkspaceState([row], assumptions);
    const restored = loadWorkspaceState();
    expect(restored.recoveredFromCorruptStorage).toBe(false);
    expect(restored.workloads).toHaveLength(1);
    expect(restored.workloads[0]!.name).toBe('Saved Support Workload');
    expect(restored.workloads[0]!.provider).toBe('anthropic');
    expect(restored.workloads[0]!.modelId).toBe('claude-sonnet-5-5');
    expect(restored.workloads[0]!.monthlyRequests).toBe('85000');
    expect(restored.assumptions.pricingAsOf).toBe('2027-01-01');

    clearWorkspaceState();
    expect(window.localStorage.getItem(WORKLOAD_STORAGE_KEY)).toBeNull();
  });

  it('2. restores unknown saved model IDs as empty without silently substituting another model', () => {
    window.localStorage.clear();

    const unknownRow = {
      ...createDefaultWorkloadRow(1),
      name: 'Legacy Unknown Model',
      provider: 'openai' as const,
      modelId: 'retired-unknown-model',
      monthlyRequests: '50000',
    };

    saveWorkspaceState([unknownRow], createDefaultAssumptionsForm());
    const restored = loadWorkspaceState();

    expect(restored.recoveredFromCorruptStorage).toBe(false);
    expect(restored.workloads[0]!.name).toBe('Legacy Unknown Model');
    expect(restored.workloads[0]!.provider).toBe('openai');
    expect(restored.workloads[0]!.monthlyRequests).toBe('50000');
    expect(restored.workloads[0]!.modelId).toBe('');

    // Must fail validation until the user picks a verified catalog model
    const validation = validateWorkloadRow(restored.workloads[0]!);
    expect(validation.validInput).toBeNull();
    expect(validation.errors.modelId).toBe('Select a verified catalog model.');
  });

  it('3. restores provider-mismatched saved model IDs as empty without silent substitution', () => {
    window.localStorage.clear();

    const mismatchedRow = {
      ...createDefaultWorkloadRow(1),
      name: 'Mismatched Provider Row',
      provider: 'openai' as const,
      modelId: 'claude-sonnet-5-5',
      monthlyRequests: '75000',
    };

    saveWorkspaceState([mismatchedRow], createDefaultAssumptionsForm());
    const restored = loadWorkspaceState();

    expect(restored.recoveredFromCorruptStorage).toBe(false);
    expect(restored.workloads[0]!.name).toBe('Mismatched Provider Row');
    expect(restored.workloads[0]!.provider).toBe('openai');
    expect(restored.workloads[0]!.monthlyRequests).toBe('75000');
    expect(restored.workloads[0]!.modelId).toBe('');

    const validation = validateWorkloadRow(restored.workloads[0]!);
    expect(validation.validInput).toBeNull();
    expect(validation.errors.modelId).toBe('Select a verified catalog model.');
  });

  it('4. recovers safely from malformed JSON and outdated schema envelopes', () => {
    window.localStorage.setItem(WORKLOAD_STORAGE_KEY, '{corrupt json!!!');
    const recovered = loadWorkspaceState();
    expect(recovered.recoveredFromCorruptStorage).toBe(true);
    expect(recovered.workloads).toHaveLength(1);
    expect(window.localStorage.getItem(WORKLOAD_STORAGE_KEY)).toBeNull();

    window.localStorage.setItem(
      WORKLOAD_STORAGE_KEY,
      JSON.stringify({ version: 99, bad: true }),
    );
    const recoveredSchema = loadWorkspaceState();
    expect(recoveredSchema.recoveredFromCorruptStorage).toBe(true);
  });
});
```

## 21. `apps/web/src/__tests__/MeterlineApp.test.tsx`

```tsx
import { analyzeWorkloads, type IntakeResponse } from '@meterline/shared';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.js';
import { WORKLOAD_STORAGE_KEY } from '../lib/storage.js';

function createHighSavingsResult() {
  return analyzeWorkloads(
    [
      {
        id: 'w-1',
        name: 'Customer Support Chat',
        provider: 'openai',
        modelId: 'gpt-6.3-astra',
        monthlyRequests: 150_000,
        averageInputTokens: 1_500,
        averageOutputTokens: 400,
        taskType: 'chat',
        qualityRequirement: 'good_enough',
        repeatedPrefixShare: 0.5,
        batchEligibleShare: 0.4,
      },
      {
        id: 'w-2',
        name: 'Nightly Ticket Tagger',
        provider: 'anthropic',
        modelId: 'claude-opus-5-5',
        monthlyRequests: 80_000,
        averageInputTokens: 1_000,
        averageOutputTokens: 200,
        taskType: 'classification_extraction',
        qualityRequirement: 'cheapest_that_works',
        repeatedPrefixShare: 0.6,
        batchEligibleShare: 0.9,
      },
    ],
    { pricingAsOf: '2026-12-16' },
  );
}

function createLowSavingsResult() {
  return analyzeWorkloads(
    [
      {
        id: 'w-low',
        name: 'Tiny Already Optimal Classifier',
        provider: 'mistral',
        modelId: 'ministral-3-3b',
        monthlyRequests: 5_000,
        averageInputTokens: 400,
        averageOutputTokens: 100,
        taskType: 'classification_extraction',
        qualityRequirement: 'cheapest_that_works',
        repeatedPrefixShare: 0,
        batchEligibleShare: 0,
      },
    ],
    { pricingAsOf: '2026-12-16' },
  );
}

describe('Meterline Web Application (Phase 4)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders landing copy, CTA, workload builder, and validates required & numeric fields', () => {
    render(<App />);

    expect(
      screen.getByRole('button', { name: /Analyze my LLM costs/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Customer Support Chat',
    );

    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // Enter invalid values: blank name, negative requests, >100% prefix, invalid calendar date
    fireEvent.change(screen.getByLabelText('Workload Name'), {
      target: { value: '   ' },
    });
    fireEvent.change(screen.getByLabelText('Monthly Requests'), {
      target: { value: '-25' },
    });
    fireEvent.change(screen.getByLabelText('Repeated Prompt Prefix (%)'), {
      target: { value: '150' },
    });
    fireEvent.change(
      screen.getByLabelText('Pricing Snapshot Date (YYYY-MM-DD)'),
      {
        target: { value: '2027-99-99' },
      },
    );

    fireEvent.click(screen.getByRole('button', { name: /Calculate Savings/i }));

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Fix the highlighted validation errors/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Enter a percentage between 0 and 100/i)).toBeInTheDocument();
    expect(screen.getByText(/Invalid calendar date/i)).toBeInTheDocument();
  });

  it('adds, edits, removes workloads, persists across remount, and recovers from malformed storage', () => {
    const firstRender = render(<App />);

    // Add second workload
    fireEvent.click(screen.getByRole('button', { name: /Add Workload/i }));
    const nameInputs = screen.getAllByLabelText('Workload Name');
    expect(nameInputs).toHaveLength(2);

    // Edit second workload provider & name -> model dropdown updates for provider
    fireEvent.change(nameInputs[1]!, { target: { value: 'Code Review Helper' } });
    const providerSelects = screen.getAllByLabelText('Provider');
    fireEvent.change(providerSelects[1]!, { target: { value: 'deepseek' } });
    const modelSelects = screen.getAllByLabelText('Current Model');
    expect((modelSelects[1] as HTMLSelectElement).value).toMatch(/^deepseek/);

    // Persist edits across component remount (simulates browser reload)
    firstRender.unmount();
    const secondRender = render(<App />);

    const restoredNames = screen.getAllByLabelText('Workload Name');
    expect(restoredNames).toHaveLength(2);
    expect(restoredNames[1]).toHaveValue('Code Review Helper');
    const restoredProviders = screen.getAllByLabelText('Provider');
    expect(restoredProviders[1]).toHaveValue('deepseek');

    // Remove first workload
    fireEvent.click(screen.getByRole('button', { name: 'Remove workload 1' }));
    expect(screen.getAllByLabelText('Workload Name')).toHaveLength(1);
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Code Review Helper',
    );

    // Remove remaining workload -> empty state
    fireEvent.click(screen.getByRole('button', { name: 'Remove workload 1' }));
    expect(
      screen.getByText(/No workloads configured yet/i),
    ).toBeInTheDocument();

    // Malformed localStorage recovery on fresh mount
    secondRender.unmount();
    window.localStorage.setItem(WORKLOAD_STORAGE_KEY, 'not-valid-json');
    render(<App />);
    expect(
      screen.getByText(/Saved browser workload data was malformed/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Customer Support Chat',
    );
  });

  it('handles natural-language intake success, uncertain model review guard, and manual preservation', async () => {
    const intakePayload: IntakeResponse = {
      provider: 'openai',
      model: 'gpt-4o-mini',
      promptVersion: 'v1.0.0',
      workloads: [
        {
          id: 'intake-1',
          name: 'Extracted Doc Summariser',
          provider: 'openai',
          modelId: 'gpt-6.3-astra',
          monthlyRequests: 50_000,
          averageInputTokens: 2_000,
          averageOutputTokens: 400,
          taskType: 'summarisation',
          qualityRequirement: 'good_enough',
          repeatedPrefixShare: 0.3,
          batchEligibleShare: 0.8,
          aboveThresholdRequestShare: null,
          missingFields: [],
          inferredFields: ['taskType'],
          uncertainFields: [
            {
              field: 'modelId',
              reason: 'Description said "GPT-6 Astra"; confirm exact catalog version.',
            },
          ],
          assumptions: ['Mapped doc summary pipeline to summarisation.'],
          readyForCalculation: false,
        },
      ],
      warnings: [],
      readyForCalculation: false,
      reviewRequired: true,
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(intakePayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText('Workload description'), {
      target: {
        value:
          'We summarise 50k documents a month on GPT-6 Astra with 2000 input tokens.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Extract Workloads/i }));

    expect(
      await screen.findByText(/Review Extracted Drafts Before Calculation/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Uncertain modelId must block adding until confirmed/edited
    fireEvent.click(
      screen.getByRole('button', { name: /Add to Workload Builder/i }),
    );
    expect(
      screen.getByText(
        /Confirm or replace the uncertain model selection before adding/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByLabelText('Workload Name')).toHaveLength(1);

    // Confirm uncertain model and add draft while preserving existing manual line
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Confirm selected catalog model matches this workload/i,
      }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Add to Workload Builder/i }),
    );

    await waitFor(() => {
      expect(screen.getAllByLabelText('Workload Name')).toHaveLength(2);
    });
    const names = screen.getAllByLabelText('Workload Name');
    expect(names[0]).toHaveValue('Customer Support Chat');
    expect(names[1]).toHaveValue('Extracted Doc Summariser');
  });

  it('shows clear fallback alert on natural-language intake failure without losing manual form', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'LLM_NOT_CONFIGURED',
            message:
              'Natural-language workload intake requires a configured API key on the server.',
          },
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText('Workload description'), {
      target: { value: 'Run 20k support queries on GPT-6.3 Astra.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Extract Workloads/i }));

    expect(
      await screen.findByText(/Natural-language intake fallback/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/requires a configured API key/i),
    ).toBeInTheDocument();
    // Manual builder stays usable
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Customer Support Chat',
    );
  });

  it('handles calculation validation and server errors cleanly while preserving workload inputs', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Request validation failed.',
              issues: [{ path: 'workloads.0.modelId', message: 'Invalid model' }],
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'INTERNAL_ERROR',
              message: 'An unexpected internal error occurred.',
            },
          }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    render(<App />);
    fireEvent.change(screen.getByLabelText('Workload Name'), {
      target: { value: 'Preserved Enterprise Bot' },
    });

    // 400 API validation error
    fireEvent.click(screen.getByRole('button', { name: /Calculate Savings/i }));
    expect(
      await screen.findByText(/Calculation request failed/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Invalid model/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Preserved Enterprise Bot',
    );

    // 500 server error
    fireEvent.click(screen.getByRole('button', { name: /Calculate Savings/i }));
    expect(
      await screen.findByText(/An unexpected internal error occurred/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Preserved Enterprise Bot',
    );
    expect(
      screen.queryByRole('heading', {
        name: /Per-Workload Breakdown/i,
      }),
    ).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('prevents duplicate calculation submits, renders multi-workload results, per-line top-3 alternatives, and high-savings messaging', async () => {
    const highResult = createHighSavingsResult();
    expect(highResult.summary.totalMonthlySavingsWithCommitted).toBeGreaterThan(
      1_000,
    );

    let resolveApi!: (value: Response) => void;
    const pendingPromise = new Promise<Response>((resolve) => {
      resolveApi = resolve;
    });

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockReturnValueOnce(pendingPromise);

    render(<App />);

    const calcBtn = screen.getByRole('button', { name: /Calculate Savings/i });
    fireEvent.click(calcBtn);
    fireEvent.click(calcBtn); // duplicate click while in-flight
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveApi(
      new Response(JSON.stringify(highResult), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(
      await screen.findByText(/Per-Workload Breakdown & Top 3 Alternatives Each/i),
    ).toBeInTheDocument();

    // High-savings > $1,000/month messaging + opportunity disclaimer
    expect(
      screen.getByText(/High Optimization Potential \(> \$1,000\/month\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/not a guaranteed billing outcome/i),
    ).toBeInTheDocument();

    // Per-workload breakdown cards each show their own top-3 alternatives separately from waterfall steps
    const line1Card = screen.getByRole('article', {
      name: /Result breakdown for Customer Support Chat/i,
    });
    const line2Card = screen.getByRole('article', {
      name: /Result breakdown for Nightly Ticket Tagger/i,
    });

    const expectedLine1Models = highResult.workloads[0]!.recommendedModels;
    const expectedLine2Models = highResult.workloads[1]!.recommendedModels;
    expect(expectedLine1Models.length).toBeGreaterThan(0);
    expect(expectedLine1Models.length).toBeLessThanOrEqual(3);
    expect(expectedLine2Models.length).toBeGreaterThan(0);
    expect(expectedLine2Models.length).toBeLessThanOrEqual(3);

    const altTable1 = within(line1Card).getByRole('table', {
      name: /Top model alternatives for Customer Support Chat/i,
    });
    const altRows1 = within(altTable1).getAllByRole('row');
    expect(altRows1).toHaveLength(1 + expectedLine1Models.length);
    for (const opt of expectedLine1Models) {
      expect(within(altTable1).getByText(opt.displayName)).toBeInTheDocument();
    }

    const altTable2 = within(line2Card).getByRole('table', {
      name: /Top model alternatives for Nightly Ticket Tagger/i,
    });
    const altRows2 = within(altTable2).getAllByRole('row');
    expect(altRows2).toHaveLength(1 + expectedLine2Models.length);
    for (const opt of expectedLine2Models) {
      expect(within(altTable2).getByText(opt.displayName)).toBeInTheDocument();
    }

    // Sequential waterfall tables are verified independently (header + 5 sequential steps)
    const wfTable1 = within(line1Card).getByRole('table', {
      name: /Sequential waterfall steps for Customer Support Chat/i,
    });
    expect(within(wfTable1).getAllByRole('row')).toHaveLength(6);

    const wfTable2 = within(line2Card).getByRole('table', {
      name: /Sequential waterfall steps for Nightly Ticket Tagger/i,
    });
    expect(within(wfTable2).getAllByRole('row')).toHaveLength(6);

    // Assumed 20% committed disclosure, charts, waterfall steps, & pricing snapshot date visible
    expect(screen.getAllByText('2026-12-16').length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText(/Current vs\. Optimized Monthly Spend/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Monthly Savings by Optimization Lever/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Sequential Optimization Waterfall/i),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Meterline's assumed/i).length,
    ).toBeGreaterThan(0);

    // Return to editing without losing workload input
    fireEvent.click(screen.getByRole('button', { name: /Edit Workloads/i }));
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Customer Support Chat',
    );
  });

  it('displays honest low-savings messaging and empty alternatives state when no cheaper eligible models exist', async () => {
    const lowResult = createLowSavingsResult();
    expect(lowResult.summary.totalMonthlySavingsWithCommitted).toBeLessThan(50);
    expect(lowResult.workloads[0]!.recommendedModels).toEqual([]);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(lowResult), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Calculate Savings/i }));

    expect(
      await screen.findByText(
        /Your current setup has limited savings available today/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /No cheaper eligible catalog models met your quality requirement/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /Tell me when prices drop for my stack/i,
      }),
    ).toBeInTheDocument();
  });

  it('blocks calculation when restored localStorage contains an unknown or mismatched model until a verified model is selected', async () => {
    window.localStorage.setItem(
      WORKLOAD_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        workloads: [
          {
            id: 'stale-row-1',
            name: 'Restored Stale Workload',
            provider: 'openai',
            modelId: 'claude-sonnet-5-5',
            monthlyRequests: '50000',
            averageInputTokens: '1000',
            averageOutputTokens: '250',
            taskType: 'chat',
            qualityRequirement: 'good_enough',
            repeatedPrefixPercent: '30',
            batchEligiblePercent: '20',
            aboveThresholdPercent: '',
          },
        ],
        assumptions: {
          pricingAsOf: '2026-12-16',
          routingEasyPercent: '40',
          cacheHitPercent: '95',
          assumeUniformRequestLengths: true,
        },
      }),
    );

    const fetchMock = vi.spyOn(globalThis, 'fetch');
    render(<App />);

    // Preserved remaining fields while resetting invalid model selection to empty placeholder
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Restored Stale Workload',
    );
    expect(screen.getByLabelText('Provider')).toHaveValue('openai');
    expect(screen.getByLabelText('Monthly Requests')).toHaveValue(50_000);
    expect(screen.getByLabelText('Current Model')).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: /Calculate Savings/i }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Select a verified catalog model\./i),
    ).toBeInTheDocument();

    // Selecting a verified OpenAI catalog model allows calculation to proceed
    const validResult = createLowSavingsResult();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(validResult), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    fireEvent.change(screen.getByLabelText('Current Model'), {
      target: { value: 'gpt-6.3-astra' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Calculate Savings/i }));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText(/Per-Workload Breakdown & Top 3 Alternatives Each/i),
    ).toBeInTheDocument();
  });
});
```

## 22. `TESTS.md`

````markdown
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
````

## 23. `README.md`

````markdown
# Meterline — LLM Cost Optimizer

Meterline helps developers, engineering leads, and AI product teams audit their monthly LLM API spend across major providers, extract structured workloads from plain English, and model realistic, non-double-counted savings from model switching, easy-traffic routing, prompt caching, Batch APIs, and Meterline's assumed 20% committed-capacity discount.

> **Current implementation status (through Phase 4):** The shared pricing catalog & deterministic cost engine (`packages/shared`), Express backend (`apps/api`: `GET /health`, `POST /api/calculate`, `POST /api/intake`), and responsive React + Recharts frontend (`apps/web`) are implemented and verified locally. Phase 5 features (Supabase lead capture, Resend email delivery, public shareable report URLs `/r/:shareId`, Open Graph images, and live cloud deployment) are upcoming and not yet implemented.

---

## Implemented Architecture & API Endpoints

- **`@meterline/shared` (`packages/shared`)**: Single source of truth for Zod validation schemas (`WorkloadLineInputSchema`, `CalculateApiRequestSchema`, `IntakeRequestSchema`, `IntakeResponseSchema`, `LlmIntakeRawResultSchema`, `PricingAsOfDateSchema`), 23 verified model price entries across 6 providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`), quality tiers (`MODEL_TIERS.md`), and the deterministic 5-step optimization waterfall engine.
- **`@meterline/api` (`apps/api`)**:
  - `GET /health` — Health check and supported providers from `@meterline/shared`.
  - `POST /api/calculate` — Validates single (`{ workload }`) or multi-line (`{ workloads }`) requests plus `pricingAsOf` and `assumptions`, runs `analyzeWorkloads()`, and returns monthly/annual baseline costs, optimized costs, savings breakdowns, 5-step waterfall attribution, top-3 model alternatives, and pricing warnings. Works **without** any LLM API key configured.
  - `POST /api/intake` — Accepts a bounded plain-English `description` (`<= 2,000` chars), sends it to a backend-configured LLM (`openai`, `anthropic`, or `gemini`), parses and validates JSON with Zod, reconciles model IDs against the verified catalog, explicitly flags `missingFields`, `inferredFields`, `uncertainFields`, and `assumptions`, and uses per-IP rate limiting, timeouts, and a process-local **estimated daily LLM budget/admission guard** (`<= $5/day` configurable cap; actual provider billing can exceed pre-call estimates for admitted requests, particularly on models outside `PRICING_CATALOG` — see [ARCHITECTURE.md](ARCHITECTURE.md)).
- **`@meterline/web` (`apps/web`)**: React 19 + TypeScript + Vite + Tailwind CSS + Recharts frontend application featuring:
  - **Landing & Problem Overview**: Explains Meterline, supported provider scopes, and includes the `"Analyze my LLM costs"` CTA.
  - **Plain-English AI Intake (`POST /api/intake`)**: Lets users describe stacks in ordinary English, reviews editable extracted drafts with explicit `missingFields`, `inferredFields`, `uncertainFields`, and `assumptions`, requires manual confirmation for uncertain models, and falls back cleanly to manual entry when the backend LLM key is absent or unavailable.
  - **Multi-Workload Builder & Persistence**: Supports adding, editing, and removing workload lines (`provider` + catalog-filtered `modelId`, request/token counts, task type, quality tier, prefix/batch shares, optional context-threshold split) plus calculation assumptions, persisted safely across browser reloads in `localStorage` (`meterline.workloads.v1`, no secrets or lead data stored).
  - **Results Dashboard (`POST /api/calculate`)**: Displays headline KPIs, Recharts charts (current vs. optimized spend, lever attribution, sequential 5-step waterfall), per-workload top-3 cheaper alternatives, pricing verification badges/warnings, explicit disclosure of Meterline's assumed 20% committed-capacity discount, and savings-threshold messaging (`>$1,000/mo` vs `<$50/mo` presentation CTAs). All cost arithmetic runs exclusively on the backend.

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

### 4. Start Local Backend & Frontend Dev Servers
Run both workspaces in separate terminals (or build shared + API first):
```bash
npm run dev:api
npm run dev:web
```
The frontend runs at `http://localhost:5173` and sends calculation/intake requests to `VITE_API_BASE_URL` (default `http://localhost:4000`). Manual workload entry and `POST /api/calculate` work end-to-end even with no LLM API key configured.

---

## Documentation Index

- [ARCHITECTURE.md](ARCHITECTURE.md) — System diagram, intake/calculation flows, frontend state/persistence, deterministic waterfall math, security bounds, and known limitations.
- [PRICING_SOURCES.md](PRICING_SOURCES.md) — Official provider pricing URLs and verification dates for all 23 catalog models.
- [MODEL_TIERS.md](MODEL_TIERS.md) — Task-type suitability tiers and benchmark/evidence notes.
- [PROMPTS.md](PROMPTS.md) — Full LLM extraction system prompt, raw/normalized Zod schemas, and validation/fallback strategy.
- [TESTS.md](TESTS.md) — Inventory of automated Vitest test suites across shared engine, Express API, and React UI.
- [BUILD_LOG.md](BUILD_LOG.md) — Dated daily engineering progress log.
````

## 24. `ARCHITECTURE.md`

````markdown
# Architecture — Meterline LLM Cost Optimizer

## 1. System Architecture

```mermaid
flowchart LR
  User["Visitor Browser (React + Vite + Tailwind + Recharts)"]
  Shared["@meterline/shared (Zod Schemas, Verified Pricing Catalog, Deterministic Waterfall Engine)"]
  API["@meterline/api (Express + Helmet + Rate Limit + Zod Validation)"]
  LLM["External LLM Provider (Plain-English Intake Extraction Only)"]
  DB["Supabase PostgreSQL (Upcoming Phase 5)"]
  Email["Resend Transactional Email (Upcoming Phase 5)"]

  User -- "Shared Zod Validation & Catalog UI" --> Shared
  User -- "POST /api/intake (plain English)" --> API
  API -- "Bounded Prompt + JSON Schema (apps/api)" --> LLM
  API -- "POST /api/calculate" --> Shared
  API -. "Phase 5: Leads & Public Reports" .-> DB
  API -. "Phase 5: Transactional Email" .-> Email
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
3. **Results, Lead Capture & Sanitized Public Reports (Phases 4–5 Upcoming)**:
   - Frontend dashboard rendering, optional post-result email capture (`leads`), Resend delivery, and stripped public report URLs (`/r/:shareId`) will consume these same `@meterline/shared` and `@meterline/api` contracts in subsequent phases.

---

## 3. Frontend Architecture, State & Stack Justification
- **React + TypeScript + Vite + Tailwind CSS + Recharts (`apps/web`)**:
  - `src/hooks/useMeterlineApp.ts`: Central React hook managing workload lines, calculation assumptions, view switching (`builder` <-> `results`) without losing form state, in-flight submission guards (`useRef` mutexes prevent duplicate `POST /api/calculate` or `POST /api/intake` submissions), and API error recovery.
  - `src/lib/storage.ts`: Versioned `localStorage` persistence (`meterline.workloads.v1`) validated with Zod on save and restore; corrupt or outdated stored payloads are discarded safely with a user recovery banner. Only workload inputs and calculation assumptions are persisted (never API keys, secrets, or lead PII).
  - `src/lib/validation.ts`: Reuses `WorkloadLineInputSchema`, `OptimizationAssumptionsSchema`, `PricingAsOfDateSchema`, and `PRICING_CATALOG` (`getModelsByProvider`, `getModelById`) from `@meterline/shared` for immediate field-level validation without silently substituting invalid entries.
  - `src/services/apiClient.ts`: Centralized HTTP client reading `VITE_API_BASE_URL` (default `http://localhost:4000`), validating outgoing payloads (`CalculateApiRequestSchema`, `IntakeRequestSchema`) and incoming API responses (`CostCalculationResultSchema`, `IntakeResponseSchema`).
  - `src/features/`: Modular `landing/`, `intake/`, `workloads/`, and `results/` components including 3 Recharts visualizations (`ResultsCharts.tsx`), per-workload Top-3 alternatives (`WorkloadResultCard.tsx`), and savings-threshold banners (`>$1,000/mo` vs `<$50/mo` presentation placeholders for Phase 5).
  - **Why calculation logic stays on the backend**: Keeping `analyzeWorkloads()` strictly behind `POST /api/calculate` (while sharing only read-only catalog rates and Zod schemas in the browser) guarantees single-source arithmetic, consistent pricing-date audits, zero LLM math, and identical API behavior across web UI and automated tests.
- **npm Workspaces Monorepo (`packages/shared`, `apps/api`, `apps/web`)**: Guarantees identical Zod validation schemas, pricing rates, and deterministic math on both client and server without duplicating business logic.
- **Node.js + Express + TypeScript (`apps/api`)**: Straightforward hosting with explicit middleware control (`helmet`, `cors`, payload size caps, per-IP rate limiting, and estimated daily LLM admission guards).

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
- **HTTP Security & Body Caps**: `apps/api/src/app.ts` enables `helmet()` security headers, disables `x-powered-by`, enforces configurable `cors` origin allowlisting (`CORS_ORIGIN`), caps JSON payloads to `64kb`, and uses centralized error middleware (`apps/api/src/middleware/errorHandler.ts`) that converts malformed JSON, Zod errors, and `PricingValidationError`/`IntakeServiceError` exceptions into structured JSON without exposing stack traces or secret keys.
- **Bounded Plain-English Intake (`POST /api/intake`)**:
  - `IntakeRequestSchema` caps descriptions at `<= 2,000` characters and rejects empty/blank strings (`400 VALIDATION_ERROR`).
  - General `/api` traffic is bounded by `express-rate-limit` (`RATE_LIMIT_MAX_REQUESTS`, default `120` / 15 min) and `/api/intake` has a stricter dedicated limiter (`INTAKE_RATE_LIMIT_MAX_REQUESTS`, default `20` / 15 min).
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
  - Move `public_reports` reads behind a CDN/edge cache with immutable `Cache-Control` headers by `shareId`.
  - Pre-render or cache Open Graph PNGs in object storage (Supabase Storage / S3) instead of generating images per crawler hit.
  - Replace in-memory rate-limit/spend counters with Redis (Upstash) across horizontal API replicas, and enqueue Resend emails via an async job queue.
````

## 25. `BUILD_LOG.md`

````markdown
# Meterline — Build Log

## Day 1 — 2026-12-16
**Hours worked:** 3.5
**Shipped today:**
- Phase 1: Initialized npm workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`), Git repository on `main`, strict TypeScript base config, Tailwind CSS v3 PostCSS pipeline, and Vitest smoke suites (`d86d12d`).
- Phase 2: Inspected the 8-page Credex assignment PDF and researched official pricing pages across 6 providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`). Implemented 23 verified model entries in `packages/shared/src/pricing/catalog.ts`, shared Zod schemas in `packages/shared/src/schemas/`, the deterministic cost & 5-step non-double-counting optimization waterfall engine in `packages/shared/src/engine/calculator.ts`, and Vitest suites (`pricing.test.ts` + `calculator.test.ts`). Authored `PRICING_SOURCES.md`, `MODEL_TIERS.md`, and `ARCHITECTURE.md` at the repo root.
- Phase 2 Audit Corrections: Fixed routing quality-tier constraint in `findBestRoutingTarget()` (`good_enough` restricted to `strong`/`frontier`); updated `Qwen/Qwen4-Max` pricing (`$1.50/$4.50`, cache read `$0.075`); implemented context-threshold pricing (`gpt-6.3-astra` >272K, `claude-haiku-5-5` >100K including cache reads/writes, and `needs_review_unverified_long_context` withholding for unverified >272K tiers); implemented injectable `pricingAsOf` date-aware switching for `gemini-3.8-flash` (promotional `$0.75/$3.75/$0.075/$0.375/$1.875` through `2026-12-31`, standard `$1.50/$7.50/$0.15/$0.75/$3.75` from `2027-01-01`); made uniform-length context-threshold uncertainty explicit (`pricingAccuracy`, `savingsVerified`, `assumeUniformRequestLengths` enforcement for `true`/`false`, optional `aboveThresholdRequestShare` flagged as `estimate_explicit_threshold_split` with `savingsVerified: false`, and explicit warnings even below thresholds); updated `deepseek-flash` (`DeepSeek-V4.1-Flash-1214`) & Chinese public holiday peak-hour notes; separated verified benchmark evidence (`41` on DeepSeek V4.1 Flash 1214, `59` on Gemini 3.8 Flash) from conservative suitability heuristics in `MODEL_TIERS.md`. Committed as `f130290`.
- Phase 3: Hardened calendar-date validation (`isValidCalendarDate` + `PricingAsOfDateSchema` rejecting dates such as `2027-99-99` and `2026-02-29`) and added shared intake/calculation Zod schemas in `packages/shared`. Built Express routes `POST /api/calculate` and `POST /api/intake`, configurable backend-only LLM extraction service (`openai`, `anthropic`, `gemini`) with `AbortSignal.timeout`, Zod output validation, catalog-ID and uncertainty reconciliation (`uncertainFields` on `modelId` blocks `readyForCalculation`), process-local atomic reservation-based estimated daily LLM budget/admission guard (`DailySpendTracker`, retaining uncapped actual spend when usage exceeds reservation and retaining reserved estimates on incomplete usage or failed calls), stricter `/api/intake` rate limiting, `helmet`, `cors`, `64kb` body cap, and safe centralized error handling. Added concurrency, budget-overrun, uncertainty readiness, provider adapter (`OpenAI`/`Anthropic`/`Gemini`), Supertest HTTP, and LLM validation tests, and created `README.md` + `PROMPTS.md`. Committed as `6294251`.
- Phase 4: Installed Recharts (`recharts@^3.11.3`) and built the responsive React + Tailwind + Recharts frontend in `apps/web` connected to `POST /api/intake` and `POST /api/calculate` without duplicating calculation logic or exposing backend secrets. Implemented Hero landing CTA, plain-English intake drawer with human review of missing/inferred/uncertain fields and `modelId` confirmation guard, multi-workload builder with catalog-filtered models and field-level Zod validation, `localStorage` persistence (`meterline.workloads.v1`) with corrupt-data recovery and reset controls, Results Dashboard with 3 Recharts charts (spend comparison, lever breakdown, sequential waterfall), per-workload top-3 model alternatives, verification/assumed-discount disclosures, and `>$1,000/mo` vs `<$50/mo` presentation CTAs. Verified live desktop (`1280x800`) and mobile (`390x844`) UI flows against local API + Vite dev servers via browser inspection, authored `TESTS.md`, and updated `README.md` and `ARCHITECTURE.md`.
**Learned:**
- Windows Application Control blocks native `.node` Rollup addons (`ERR_DLOPEN_FAILED`), which is cleanly resolved via `@rollup/wasm-node` and pure-JS Tailwind CSS v3 without altering system policies.
- Official pricing nuances matter: DeepSeek uses 2x Peak/Off-Peak UTC pricing with two active first-party models (`deepseek-v4-pro`, `deepseek-flash`) and no Batch API; Together AI's 50% batch discount only covers designated audio models, not serverless chat LLMs; Anthropic's `claude-haiku-5-5` jumps 5x above 100K input tokens.
**Stuck on:**
- Briefly hit missing transitive dependencies during reinstall until nested workspace `node_modules` directories were cleaned alongside root `node_modules`.
**Tomorrow:**
- **Phase 5:** Implement Supabase PostgreSQL persistence for leads and sanitized public reports (`/r/:shareId`), Resend transactional emails, Open Graph social preview generation, entrepreneurial deliverables, CI workflow, and live deployment once Phase 4 is reviewed and approved.

## Day 2 — 2026-12-17
**Hours worked:** 1.0
**Shipped today:**
- Phase 4 Audit Corrections: Updated `sanitizeRestoredRow()` in `apps/web/src/lib/storage.ts` so unknown or provider-mismatched saved model IDs restore with empty `modelId: ''` rather than silently substituting another model, and added explicit `"Select a verified catalog model"` option in `WorkloadCard.tsx` (`WorkloadResultCard.tsx` also gained distinct `aria-label` attributes on alternatives vs. waterfall tables). Expanded `storage.test.ts` (4 tests) and `MeterlineApp.test.tsx` (8 tests) to cover stale/mismatched restoration, blocked calculation until selected, separated per-workload alternative/waterfall table assertions, and empty alternatives state. Re-ran live desktop (`1280x800`) and mobile (`390x844`) browser verification selecting Anthropic catalog model `claude-sonnet-5-5` across add, reload persistence, and calculation, and updated `PHASE_4_REVIEW.md`, `TESTS.md`, and `PHASE_4_CODE_AND_DIFF.md`.
**Learned:**
- Separating `aria-label` names for adjacent per-workload tables avoids accidentally asserting combined row counts across alternatives and waterfall steps.
**Stuck on:**
- `ministral-3-3b` is cheaper than `Meta-Llama-3.1-8B-Instruct-Turbo` for `classification_extraction`, so the empty-alternatives low-savings test needed `ministral-3-3b` directly rather than assuming Llama 8B had zero alternatives.
**Tomorrow:**
- Commit Phase 4 after review and proceed to Phase 5 (Supabase, lead capture, Resend emails, public `/r/:shareId` reports, and deployment).
````
