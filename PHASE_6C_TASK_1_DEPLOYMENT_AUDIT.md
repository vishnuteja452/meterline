# Meterline — Phase 6C Task 1 Production Deployment Audit (`PHASE_6C_TASK_1_DEPLOYMENT_AUDIT.md`)

**Branch:** `main`  
**HEAD Commit:** `0273c1a` (`chore(phase-6a): add CI and production deployment configuration`)  
**Audit Scope:** Full inspection of build/workspace scripts, Vercel + Render configurations, environment schemas, CORS/rate limiting/health routes, Supabase SQL migrations, Resend delivery, and built frontend bundles prior to live deployment. Zero application code was modified and zero cloud deployments were performed.

---

## 1. Local Validation & Secret-Exposure Results

Executed cleanly from repository root on `2026-12-17`:
- **`npm.cmd run build`:** Passed (`exit 0`) — built `@meterline/shared` -> `@meterline/api` -> `@meterline/web` (`dist/index.html` `0.46 kB`, `dist/assets/index-BP5uLtoH.css` `19.83 kB`, `dist/assets/index-CrWf8jWQ.js` `869.61 kB`).
- **`npm.cmd run typecheck`:** Passed (`exit 0`) across `@meterline/shared`, `@meterline/api`, and `@meterline/web`.
- **`npm.cmd test`:** Passed (`exit 0`) — **`75` tests passed (`0` failed, `0` skipped) across `13` files**:
  - `@meterline/shared`: `4` files, `32` tests passed
  - `@meterline/api`: `5` files, `28` tests passed (`health`, `calculate`, `intake`, `leadsAndReports`, `deploymentRouting`)
  - `@meterline/web`: `4` files, `15` tests passed (`App`, `storage`, `MeterlineApp`, `Phase5LeadAndPublicReport`)
- **Secret & Bundle Exposure Scan:**
  - `.env.example` is the only env file on disk and in `git ls-files`; `.gitignore` excludes `.env`, `.env.local`, `.env.*.local`, `node_modules/`, and `dist/`.
  - `apps/web/src` and built `apps/web/dist/assets/index-CrWf8jWQ.js` contain **zero** references to `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, or `process.env`. Only `import.meta.env.VITE_API_BASE_URL` (with its fallback default `'http://localhost:4000'`) is present in client code.

---

## 2. Verified Working Configuration

- **Workspace Build Order:** `package.json`, `vercel.json`, `render.yaml`, and `.github/workflows/ci.yml` all build `@meterline/shared` before `@meterline/api` and `@meterline/web`, avoiding broken `@meterline/shared/dist` resolution during clean `npm ci` builds.
- **SPA Refresh Routing & Static Exclusions:** `vercel.json` rule `"/((?!api/|assets/|.*\\..*).*)" -> "/index.html"` supports React history routes (`/r/:shareId`) on direct refresh without intercepting `/api/*`, `/assets/*`, or static files.
- **Browser vs. Social Crawler Routing & Security:** `vercel.json` (`has: user-agent`) sends social crawlers on `/r/:shareId` to `/api/crawler-report?shareId=:shareId`. `api/crawler-report.ts` checks `x-meterline-crawler-proxy`, safely catches malformed `%`-encoding (`400`), validates `SHARE_ID_REGEX`, prevents same-host recursion, disables redirects (`redirect: 'manual'`), applies `Cache-Control: no-store`, and renders `503`/`502`/`404`/`410` safe HTML envelopes.
- **Backend Production Controls:** `apps/api/src/index.ts` binds `env.PORT`, logs a startup warning if `NODE_ENV=production` leaves `localhost` in `CORS_ORIGIN`/`PUBLIC_APP_URL`/`PUBLIC_API_URL`; `app.ts` enables `trust proxy = 1` in production, disables weak Express ETags (`app.disable('etag')`), applies `helmet()`, `express.json({ limit: '64kb' })`, multi-tier rate limiters, and exposes `GET /health`.
- **Database Privacy & Concurrency:** `supabase/migrations/001_init_meterline.sql` enables RLS, enforces `UNIQUE (email_normalized, report_hash)`, provides `create_or_reuse_lead_report` (`pg_advisory_xact_lock`, `FOR UPDATE`) and `claim_lead_email_dispatch`, and restricts RPC `EXECUTE` grants to `service_role`.
- **Public Payload Sanitization & Cache Revocation:** `reportSanitizer.ts`, `reports.ts`, `ogImageService.ts`, and `PublicReportPage.tsx` strip email/company/private workload names (`Workload 1`), enforce `no-store` headers across JSON/HTML/PNG, and return `410` on expired/revoked reports.

---

## 3. Configuration Gaps & Non-Blocking Findings

No hard code defect prevents initial deployment if the sequence below is followed, but the audit identified **six concrete configuration gaps and operational constraints**:

1. **Cold-Start Latency on Free Hosting (`render.yaml` `plan: free` vs. Crawler Previews):**
   - `render.yaml` sets `plan: free`, where Render spins down idle services and cold starts typically take `30–50+` seconds, while `api/crawler-report.ts` enforces `UPSTREAM_TIMEOUT_MS = 8_000` and external social crawlers also impose short deadlines. **Increasing an application timeout alone does not solve Render free-plan cold starts.** Operational choices:
     - Use an always-on backend instance for reliable, immediate social crawler previews.
     - Or stay on `plan: free` and accept that the first social preview request after idle may fail (`502 Metadata Unavailable`) until the instance wakes up.
2. **`CORS_ORIGIN` Normalization *(Resolved in Phase 6C Task 2)*:**
   - Prior to Task 2, `CORS_ORIGIN` lacked trailing-slash normalization. Task 2 updated `apps/api/src/config/env.ts` and `apps/api/src/app.ts` to normalize trailing slashes, reject invalid/non-HTTP(S)/wildcard origins, and compare normalized browser `Origin` headers.
3. **Vite Build-Time URL Baking (`VITE_API_BASE_URL`) & Two-Step Provisioning:**
   - Because `apiClient.ts` reads `import.meta.env.VITE_API_BASE_URL` at build time (defaulting to `'http://localhost:4000'` in `apps/web/dist/assets/index-CrWf8jWQ.js` if unset), deploying Vercel before configuring `VITE_API_BASE_URL` ships a broken client pointing at localhost.
4. **`api/crawler-report.ts` Excluded from Root `npm run typecheck`:**
   - Root `typecheck` checks `packages/shared`, `apps/api`, and `apps/web` only. `api/crawler-report.ts` runs through Vitest's SSR loader in `deploymentRouting.test.ts` rather than standalone `tsc --noEmit`, and depends on hoisted `@types/node` during Vercel's serverless TypeScript compilation.
5. **Crawler `User-Agent` Allowlist Coverage (`vercel.json`):**
   - Covers major social/chat bots (`Facebook`, `Twitterbot`, `LinkedInBot`, `Slackbot`, `Discordbot`, `WhatsApp`, `TelegramBot`, `Applebot`, etc.), but omits newer/secondary preview agents (e.g., `Microsoft Teams` / `Teams`, `Bluesky` / `Cardyb`) which fall through to SPA `index.html`.
6. **Frontend Production Bundle Size Warning:**
   - `apps/web/dist/assets/index-CrWf8jWQ.js` builds to `869.61 kB` (`242.39 kB` gzipped), emitting Vite's `>500 kB` chunk warning due to Recharts bundling (non-blocking; static asset still builds and loads cleanly).

---

## 4. Security Risks & Architectural Constraints

- **Process-Local In-Memory State (Single-Replica Constraint):** `express-rate-limit` uses default `MemoryStore`, `DailySpendTracker` tracks estimated `/api/intake` spend in memory, and `OgImageCache` caches PNG buffers in an in-memory `Map`. Multi-replica horizontal scaling on Render would split rate limits, spend guards, and OG image caches per instance unless backed by Redis.
- **Estimated Intake Spend Guard (`<= $5/day`):** As documented in `apps/api`, `DailySpendTracker` is an admission-control guard using heuristic pre-call estimates, not a provider billing hard cap.
- **Resend Sandbox Domain Limit:** Leaving `RESEND_FROM_EMAIL` on a Resend sandbox address prevents emailing external real-world users; a DNS-verified domain (`SPF`/`DKIM`) is mandatory for general lead emails.
- **CORS Multi-Origin Format:** `parseCorsOrigins()` splits strictly on commas; wildcard `*` is avoided, keeping browser access scoped to exact configured origins.

---

## 5. Missing Production Prerequisites

Before running a live deployment, the operator still needs to supply/complete:
1. Live Supabase project + executed `supabase/migrations/001_init_meterline.sql` (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).
2. Live Resend account + DNS-verified sender domain (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`).
3. Live Render Web Service created and assigned its HTTPS origin (`PUBLIC_API_URL`).
4. Live Vercel project created with `VITE_API_BASE_URL` & `PUBLIC_API_URL` and assigned its HTTPS origin (`CORS_ORIGIN`, `PUBLIC_APP_URL`).
5. Optional LLM provider API key (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `GEMINI_API_KEY`) if `/api/intake` natural-language extraction should run live (not required for `/api/calculate`).
6. Git commit and push of the latest documentation/working tree changes if deploying from remote `main`.

---

## 6. Exact Deployment Sequence

1. **Supabase:** Provision DB → run `supabase/migrations/001_init_meterline.sql` → verify RLS + RPCs → save `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
2. **Resend:** Verify custom sender domain DNS (`SPF`/`DKIM`) → create `RESEND_API_KEY` and `RESEND_FROM_EMAIL`.
3. **GitHub / CI:** Commit/push target branch → verify `.github/workflows/ci.yml` passes `build`, `typecheck`, and `test`.
4. **Render (First):** Create `meterline-api` using `render.yaml` settings, set Supabase/Resend/LLM secrets and `NODE_ENV=production`, deploy, get `https://<render-service>.onrender.com`, set `PUBLIC_API_URL`, and verify `GET /health` = `200`.
5. **Vercel (Second):** Import monorepo root (`.`) with `vercel.json`, set `VITE_API_BASE_URL` and `PUBLIC_API_URL` to Render's HTTPS origin, deploy, and record `https://<vercel-app>.vercel.app`.
6. **Render Final Env Sync (Third):** Set `CORS_ORIGIN` and `PUBLIC_APP_URL` on Render to the exact Vercel `https://` origin (**no trailing slash**) and redeploy/restart Render.
7. **Post-Deploy Verification:** Execute the smoke checks in `DEPLOYMENT_CHECKLIST.md` Section 7.

---

## 7. Assumptions Requiring Live Verification

- Vercel's edge proxy matching `vercel.json` `has: user-agent` on `/r/:shareId` and Vercel serverless compilation of root `api/crawler-report.ts` under production Node 20 runtime.
- Live Render cold-start latency vs. `api/crawler-report.ts`'s `8,000 ms` fetch timeout on `plan: free`.
- Live Supabase PostgreSQL `create_or_reuse_lead_report` and `claim_lead_email_dispatch` RPC execution under real concurrent HTTP traffic.
- Live Resend external inbox delivery, spam/SPF/DKIM reputation, and real social unfurl rendering in Slack/LinkedIn/X.
