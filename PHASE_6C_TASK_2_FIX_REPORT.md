# Meterline — Phase 6C Task 2 Fix Report (`PHASE_6C_TASK_2_FIX_REPORT.md`)

**Branch:** `main`  
**HEAD Commit:** `0273c1a` (`chore(phase-6a): add CI and production deployment configuration`)  
**Scope:** Targeted production-reliability fixes for CORS normalization, explicit Vercel crawler function TypeScript checking, Microsoft Teams/Bluesky crawler routing compatibility, and explicit Render cold-start documentation. Zero pricing-catalog, deterministic calculation engine, product/unit-economics assumption, Phase 6B document, or credential changes were made; nothing was deployed, committed, or pushed.

---

## 1. Exact Files Changed / Added

| File | Action | Purpose |
| :--- | :--- | :--- |
| `apps/api/src/config/env.ts` | Modified | Added `normalizeCorsOrigin()`, `tryNormalizeCorsOrigin()`, strict `parseCorsOrigins()`, `isCorsOriginAllowed()`, and Zod `CORS_ORIGIN` validation/normalization |
| `apps/api/src/app.ts` | Modified | Wired `isCorsOriginAllowed()` callback into Express `cors()` middleware so incoming browser `Origin` checks compare normalized origins |
| `tsconfig.crawler.json` | Created | Dedicated strict TypeScript check targeting root `api/**/*.ts` (`noEmit: true`, `NodeNext`, `ES2022`, `["node"]`, Web Fetch globals) without conflicting with workspace configs |
| `package.json` | Modified | Added `typecheck:crawler` and appended it to root `npm run typecheck` |
| `vercel.json` | Modified | Added `[Mm]icrosoft[Pp]review`, `[Bb]luesky\s+[Cc]ardyb`, and `[Cc]ardyb` to the `/r/:shareId` crawler `User-Agent` header rule |
| `apps/api/src/__tests__/cors.test.ts` | Created | Added 5 unit + Express HTTP CORS normalization/rejection tests |
| `apps/api/src/__tests__/deploymentRouting.test.ts` | Modified | Added assertions for `typecheck:crawler`/`tsconfig.crawler.json`, Microsoft Teams/Bluesky crawler UAs, desktop Teams WebView/browser isolation, and invalid-character share IDs |
| `DEPLOYMENT_CHECKLIST.md` | Modified | Updated `CORS_ORIGIN` normalization note and documented Render free-plan cold-start trade-offs |
| `PHASE_6C_TASK_1_DEPLOYMENT_AUDIT.md` | Modified | Documented Render cold-start operational choices and marked `CORS_ORIGIN` normalization resolved in Task 2 |
| `PHASE_6C_TASK_2_FIX_REPORT.md` | Created | Complete summary of Task 2 fixes, tests, validation output, and remaining deployment risks |

---

## 2. Before / After Behavior

### A. CORS Origin Normalization & Validation (`apps/api/src/config/env.ts`, `apps/api/src/app.ts`)
- **Before:** `ApiEnvSchema` accepted `CORS_ORIGIN` as an arbitrary trimmed non-empty string without stripping trailing slashes or validating URL syntax/protocols, while `parseCorsOrigins('')` fell back to `'http://localhost:5173'`. Express `cors({ origin })` performed raw string comparisons, breaking whenever a trailing `/` was entered on Render (`https://app.vercel.app/` vs. browser `Origin: https://app.vercel.app`).
- **After:**
  - `normalizeCorsOrigin()` validates strict `http:`/`https:` URLs, strips trailing slashes and normalizes casing via `URL.origin`, preserves ports (`http://localhost:5173`), deduplicates entries, and explicitly rejects wildcards (`*`), malformed URLs, credentials, query strings, fragments, and non-root paths.
  - `parseCorsOrigins()` rejects empty or whitespace/comma-only strings instead of falling back to localhost or wildcard `*`.
  - `ApiEnvSchema` defaults omitted (`undefined`) `CORS_ORIGIN` to `'http://localhost:5173'` and validates/normalizes configured values via Zod.
  - `app.ts` uses `isCorsOriginAllowed()` inside `cors()` so incoming browser `Origin` headers are also normalized before matching against allowed origins (allowing requests with no `Origin` header, rejecting untrusted/malformed HTTP(S) `Origin` headers cleanly without emitting `*`).

### B. Explicit Vercel Crawler Function Typechecking (`tsconfig.crawler.json`, `package.json`)
- **Before:** Root `npm run typecheck` checked only `@meterline/shared`, `@meterline/api`, and `@meterline/web`; root `api/crawler-report.ts` was not compiled by `tsc` during local checks or CI.
- **After:** Added `tsconfig.crawler.json` extending `tsconfig.base.json` (`strict: true`, `noUncheckedIndexedAccess: true`, `module: NodeNext`, `lib: ["ES2022", "DOM"]`, `types: ["node"]`, `noEmit: true`) and added `npm run typecheck:crawler` into root `npm run typecheck` (also picked up automatically by `.github/workflows/ci.yml`).
- **Vercel Type Limitations Documented:** Local checking validates against hoisted workspace `typescript` (`^5.8.2`) and `@types/node` (`^22.13.10` from `@meterline/api`), not `@vercel/node` proprietary types (`VercelRequest`/`VercelResponse`—intentionally avoided by `api/crawler-report.ts`, which uses standard `node:http` and Web Fetch APIs). Final Node 20 runtime packaging still happens on Vercel during deployment.

### C. Social Crawler Compatibility (`vercel.json`)
- **Before:** Matched Facebook/Meta, Twitter/X, LinkedIn, Slack, Discord, WhatsApp, Telegram, Applebot, Embedly, Pinterest, `SkypeUriPreview`, Iframely, `vkShare`, and `bitlybot`—missing modern Microsoft Teams (`MicrosoftPreview`) and Bluesky (`Bluesky Cardyb` / `Cardyb`).
- **After:** Added `[Mm]icrosoft[Pp]review`, `[Bb]luesky\s+[Cc]ardyb`, and `[Cc]ardyb` to `vercel.json` without matching broad browser/WebView substrings (`Teams`, `Chrome`, `Safari`, `Edg`), keeping human browser and Electron Teams tab traffic routed to `/index.html`.

### D. Render Cold-Start Operational Documentation (`DEPLOYMENT_CHECKLIST.md`, `PHASE_6C_TASK_1_DEPLOYMENT_AUDIT.md`)
- **Change:** Explicitly documented that raising application timeouts alone does not resolve Render `plan: free` spin-down delays (`30–50+` seconds vs. `8s` upstream fetch + external crawler deadlines) and framed the two operational options: run an always-on backend for reliable crawler previews, or stay on `plan: free` and accept that the first social preview request after idle may return `502 Metadata Unavailable` while the backend wakes up.

---

## 3. New & Updated Tests

1. **`apps/api/src/__tests__/cors.test.ts` (5 new tests):**
   - Trailing-slash and no-trailing-slash normalization (`normalizeCorsOrigin`, `parseCorsOrigins`).
   - Comma-separated multiple origins, whitespace trimming, and deduplication.
   - Rejection of invalid/non-HTTP(S)/credentialed/path-bearing/`*` origins without wildcard fallback.
   - Empty vs. omitted `CORS_ORIGIN` configuration handling and `isCorsOriginAllowed()` negative checks.
   - Supertest HTTP verification of normalized `Access-Control-Allow-Origin` matching (`https://meterline.vercel.app`, `https://Meterline.vercel.app/`) and omission for untrusted/malformed origins.
2. **`apps/api/src/__tests__/deploymentRouting.test.ts` (extended assertions across existing 3 test blocks):**
   - Verifies `package.json` includes `typecheck:crawler` and `tsconfig.crawler.json` targets `api/**/*.ts`.
   - Regression assertions for `MicrosoftPreview/2.0`, `SkypeUriPreview Preview/0.5`, `Bluesky Cardyb/1.1`, `Cardyb/1.0`, Edge (`Edg/131`), and interactive Electron `Teams/1.4...` WebView isolation (`/index.html`).
   - Regression check for invalid characters in share ID (`400`, no upstream fetch).

---

## 4. Validation Results

Executed from repository root after the final edit:
- **`npm.cmd run build`:** Passed (`exit 0`) — `@meterline/shared` → `@meterline/api` → `@meterline/web`.
- **`npm.cmd run typecheck`:** Passed (`exit 0`) — `@meterline/shared`, `@meterline/api`, `@meterline/web`, and `typecheck:crawler` (`tsc -p tsconfig.crawler.json --noEmit`).
- **`npm.cmd test`:** Passed (`exit 0`) — **`80` passed (`75` original + `5` new tests), `0` failed, `0` skipped across `14` Vitest files**:
  - `@meterline/shared`: `4` files, `32` tests passed
  - `@meterline/api`: `6` files, `33` tests passed
  - `@meterline/web`: `4` files, `15` tests passed

---

## 5. Remaining Deployment Risks

- **Render Free-Plan Idle Cold Starts:** First social preview or API request after idle on `plan: free` can fail (`502`) before Render finishes waking up.
- **Live Cloud Credentials & Domain Verification Pending:** Production Supabase (`001_init_meterline.sql`), DNS-verified Resend domain, live Vercel edge rewrite matching, live Render runtime, and optional LLM API key remain unverified against live cloud services until deployment.
- **Process-Local In-Memory State:** `DailySpendTracker`, `express-rate-limit` `MemoryStore`, and `OgImageCache` remain per-process for single-instance deployment.
