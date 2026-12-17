# Meterline — Phase 6A Review Report (`PHASE_6A_REVIEW.md`)

**Status:** Phase 6A (CI, deployment configurations, social crawler routing, production safety review, and documentation) is implemented and verified locally. Live Vercel/Render deployment, live Supabase migration execution, Resend live delivery, Git commit, and Phase 6B have **not** started.

---

## 1. Files Created and Modified

### Created Files
- `.github/workflows/ci.yml` — GitHub Actions CI pipeline for pushes/PRs to `main`.
- `vercel.json` — Monorepo Vercel build, SPA fallback routing, and `User-Agent`-scoped crawler rewrite for `/r/:shareId`.
- `api/crawler-report.ts` — Vercel Serverless Function proxying social crawler requests to `${PUBLIC_API_URL}/r/:shareId` with loop, redirect, and `no-store` protections.
- `render.yaml` — Render Blueprint configuring `@meterline/api` build order, start command, Node 20 runtime, `/health` check, and environment variable definitions.
- `DEPLOYMENT.md` — Exact production setup, environment variable reference, verification steps, and honest live-status distinction.
- `apps/api/src/__tests__/deploymentRouting.test.ts` — 3 Vitest tests covering CI/Vercel/Render build ordering, browser vs. crawler routing regexes, and `api/crawler-report.ts` proxy behavior.

### Modified Files
- `apps/api/src/index.ts` — Added non-secret startup warning if `NODE_ENV=production` still has `localhost` in `CORS_ORIGIN`, `PUBLIC_APP_URL`, or `PUBLIC_API_URL`.
- `.env.example` — Clarified `PUBLIC_API_URL` and `VITE_API_BASE_URL` usage across Render and Vercel.
- `README.md`, `ARCHITECTURE.md`, `TESTS.md`, and `BUILD_LOG.md` — Documented Phase 6A CI, Vercel/Render configs, crawler routing architecture, and test totals.

---

## 2. CI Configuration Details (`.github/workflows/ci.yml`)

- **Triggers:** `push` to `main` and `pull_request` targeting `main`.
- **Permissions:** Read-only repository contents (`permissions: contents: read`).
- **Environment:** `ubuntu-latest`, Node.js `20` (`actions/setup-node@v4` with `cache: 'npm'`).
- **Verification Steps:**
  1. `npm ci`
  2. `npm run build` (`@meterline/shared` -> `@meterline/api` -> `@meterline/web`)
  3. `npm run typecheck`
  4. `npm test` (`NODE_ENV=test`)

---

## 3. Vercel Configuration (`vercel.json` + `api/crawler-report.ts`)

- **Root Directory:** `.` (Repository root so `@meterline/shared` builds before `@meterline/web`).
- **Install Command:** `npm ci`
- **Build Command:** `npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/web`
- **Output Directory:** `apps/web/dist`
- **Required Env Vars:** `VITE_API_BASE_URL` (build-time + runtime Render API origin) and `PUBLIC_API_URL` (runtime crawler proxy target; falls back to `VITE_API_BASE_URL`). Zero backend secrets are permitted on Vercel.

---

## 4. Render Configuration (`render.yaml`)

- **Blueprint Fit:** Evaluated cleanly against existing monorepo scripts with zero script conflicts (`meterline-api` Node web service at repo root `.`).
- **Build Command:** `npm ci && npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/api`
- **Start Command:** `npm run start --workspace=@meterline/api` (`node dist/index.js`)
- **Health Check Path:** `/health`
- **Required Env Vars:** `NODE_ENV=production`, `NODE_VERSION=20.18.0`, `CORS_ORIGIN`, `PUBLIC_APP_URL`, `PUBLIC_API_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `LLM_PROVIDER` + corresponding LLM secret (`OPENAI_API_KEY`/`ANTHROPIC_API_KEY`/`GEMINI_API_KEY` if `/api/intake` is enabled), `LLM_DAILY_SPEND_CAP_USD`, and `REPORT_DEFAULT_TTL_DAYS`.

---

## 5. Supabase and Resend Setup Requirements

- Run `supabase/migrations/001_init_meterline.sql` in Supabase SQL Editor (`public_reports`, `leads`, RLS enabled, `uq_leads_email_report_hash`, `create_or_reuse_lead_report`, `claim_lead_email_dispatch` restricted to `service_role`).
- Supply backend-only `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, verified sender `RESEND_FROM_EMAIL`, `PUBLIC_APP_URL`, and `PUBLIC_API_URL` on Render.
- Post-deploy manual checks are documented in [DEPLOYMENT.md](file:///c:/Users/admin/OneDrive/Desktop/meterline/DEPLOYMENT.md) — live connectivity has **not** been tested without production credentials.

---

## 6. Social Crawler Routing Implementation and Rationale

- **Problem:** A blanket SPA rewrite serves the blank React HTML shell to link crawlers; routing all `/r/*` paths to the backend prevents browser users from receiving the interactive SPA; hardcoding Render hostnames in `vercel.json` breaks deploy portability.
- **Solution:**
  1. `vercel.json` checks `has: [{ type: 'header', key: 'user-agent', value: ... }]` on `/r/:shareId` first, internally rewriting **social crawler requests only** to `/api/crawler-report?shareId=:shareId`.
  2. Human browsers miss the crawler `User-Agent` regex and fall through to `/((?!api/|assets/|.*\\..*).* -> /index.html)`, loading the React SPA cleanly even on hard refresh while preserving `/api/*` functions and static assets.
  3. `api/crawler-report.ts` fetches `${PUBLIC_API_URL}/r/${shareId}` with `redirect: 'manual'`, checks `x-meterline-crawler-proxy` and host mismatches to prevent loops, preserves Render's HTTP status (`200`, `400`, `404`, `410`, `503`) and `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` headers, and returns only backend-sanitized Open Graph metadata (with `og:image` pointing to Render's `/api/reports/:shareId/og.png`).

---

## 7. Security Review

- **Env validation:** `parseApiEnv()` validates all server env vars at startup (`apps/api/src/index.ts` warns if `NODE_ENV=production` retains `localhost` origins).
- **Rate limiting & `trust proxy`:** `app.set('trust proxy', 1)` activates under `NODE_ENV=production`; `/api` (`120/15m`), `/api/intake` (`20/15m`), and `/api/leads` + `/api/leads/retry-email` (`15/15m`) rate limiters are enabled.
- **CORS, errors, secrets, privacy & logging:** Exact origin allowlisting via `CORS_ORIGIN`; centralized `apiErrorHandler` suppresses stack traces; zero backend secrets in `apps/web` or Vercel; public JSON/HTML/PNG neutralize workload names/IDs and strip PII; email/lead logs write only 8-char `shareId` prefixes.
- **Health check:** `GET /health` returns `{ status: 'ok', service: '@meterline/api', providers: [...] }` independently of external DB/LLM availability.

---

## 8. Build, Typecheck and Test Results

*(To be updated/verified directly from final run output — observed across final check)*:
- `npm.cmd run build` — **Exit 0** (`@meterline/shared`, `@meterline/api`, `@meterline/web`).
- `npm.cmd run typecheck` — **Exit 0** across all 3 workspaces.
- `npm.cmd test` — **Exit 0** (**13 test files, 75 passing tests, 0 failed, 0 skipped**: 32 in `@meterline/shared`, 28 in `@meterline/api`, 15 in `@meterline/web`).
- Production server local smoke probe (`node apps/api/dist/index.js` -> `GET /health`) verified `200 OK` locally.

---

## 9. Remaining Manual Deployment Steps

1. Review Phase 6A changes and approve Git commit.
2. Provision Supabase project and run `supabase/migrations/001_init_meterline.sql`.
3. Provision Resend API key and verify sender domain DNS (`SPF` / `DKIM`).
4. Deploy `meterline-api` on Render from `render.yaml` and configure secrets/env vars.
5. Deploy frontend on Vercel from repo root (`.`), configure `VITE_API_BASE_URL` and `PUBLIC_API_URL`, then update Render `CORS_ORIGIN` and `PUBLIC_APP_URL` with the Vercel URL and run live health/save/email/crawler checks.

---

## 10. Unresolved Risks and Limitations

1. **Unverified live cloud integrations:** Live Vercel edge rewrites, live Render proxy behavior, live Supabase RPC execution, live Resend delivery, and real external Slack/X/LinkedIn link crawlers cannot be verified until deployed with live credentials.
2. **Process-local limits:** `express-rate-limit` counters, `DailySpendTracker`, and `OgImageCache` are per-process in-memory stores suited for single-instance deployment; multi-replica scaling requires Redis.
3. **Render free-tier cold starts:** On Render's `free` plan, idle backends sleep after inactivity, which can cause slow initial responses (~30–50s) or crawler timeouts (`8s` timeout in `api/crawler-report.ts`) until woken or upgraded to an always-on plan.
