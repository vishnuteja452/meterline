# Meterline — Phase 6E Task 3 Live Deployment Verification Report (`PHASE_6E_TASK_3_LIVE_DEPLOYMENT_REPORT.md`)

**Timestamp:** `2026-12-18T22:14:00+05:30`  
**GitHub Repository:** `https://github.com/vishnuteja452/meterline` (`public`, `main` branch, commit `a12c351`, active deployment `dpl_8kFRq1DUBWhfbJ7Te3V3xnoEwFBZ`)  
**Hosting Architecture:** **Vercel-Only (`https://meterline-iota.vercel.app`) + Supabase PostgreSQL (`aqjvmbhrjjvvaxlybmew`) + Resend (Blocked)** *(Render removed permanently per architecture decision).*  
**Overall Deployment Status:** **LIVE FULL-STACK CORE (`GET /health`, `POST /api/calculate`, SPA & zero-`localhost` client verified live); `SUPABASE_SERVICE_ROLE_KEY` STILL ABSENT FROM VERCEL (`prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`), SO LIVE PERSISTENCE, REPORT GENERATION, REVOCATION, OG PNG, AND EMAIL REMAIN `BLOCKED`.**

---

## 1. Deployed URLs & Service Provisioning Status

| Service | Provisioned? | Live URL / Resource ID | Exact Verified Status (`2026-12-18`) |
| :--- | :---: | :--- | :--- |
| **Vercel Frontend & Serverless API** | **Yes** | **`https://meterline-iota.vercel.app/`** (`prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`, `dpl_8kFRq1DUBWhfbJ7Te3V3xnoEwFBZ`) | **`READY` / Live.** Builds `@meterline/shared` → `@meterline/api` → `@meterline/web` + `8` Node.js 26 Fluid Compute ESM Vercel Functions (`api/package.json` `"type": "module"`, `api/tsconfig.json`). Client bundle `dist/assets/index-DmmuuU2J.js` uses same-origin `/api/*` with zero `localhost:4000` references. `filter_project_envs` (`hiddenProductionEnvCount: 0`) confirms only `8` non-secret variables are saved (`SUPABASE_SERVICE_ROLE_KEY` absent). |
| **Supabase PostgreSQL** | **Yes** | **`https://aqjvmbhrjjvvaxlybmew.supabase.co`** (`aqjvmbhrjjvvaxlybmew`, `us-west-2`, `$0` Free tier) | **`ACTIVE_HEALTHY`** (Postgres `17.12`). Migrations `001_init_meterline` and `002_revoke_rpc_anon_authenticated` applied & verified (`rowsecurity=true`, `EXECUTE` restricted to `postgres` & `service_role`, `0` security advisor warnings). `SUPABASE_URL` is configured on Vercel; **`SUPABASE_SERVICE_ROLE_KEY`** awaits manual copy from Supabase Settings → API into Vercel Sensitive Env. |
| **Resend Email** | **No** | Not provisioned | **BLOCKED:** `https://resend.com/domains` requires login; `RESEND_API_KEY` and DNS-verified `RESEND_FROM_EMAIL` unavailable. |
| **LLM API Key (`/api/intake`)** | **No** | Optional | Unset on Vercel (`OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` absent; `/api/intake` degrades cleanly with `503 LLM_NOT_CONFIGURED`). |

### Database Migration Status
- **`supabase/migrations/001_init_meterline.sql`:** **APPLIED & VERIFIED (`20261218154030`)** — `public.public_reports` and `public.leads`, RLS enabled on both, `uq_leads_email_report`, `uq_leads_email_report_hash`, `create_or_reuse_lead_report`, `claim_lead_email_dispatch`.
- **`supabase/migrations/002_revoke_rpc_anon_authenticated.sql`:** **APPLIED & VERIFIED (`20261218154243`)** — Revoked default `anon`/`authenticated` `EXECUTE` grants on both `SECURITY DEFINER` RPCs (`0` warnings/errors in `get_advisors`).

---

## 2. Redacted Vercel Environment-Variable Checklist (`prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`)

| Variable | Target Scope | Current Value / Status |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Client Build | **UNSET (Intentional)** — frontend calls same-origin `/api/*` relative routes |
| `CORS_ORIGIN` | Vercel Production | **SET:** `https://meterline-iota.vercel.app` |
| `PUBLIC_APP_URL` | Vercel Production | **SET:** `https://meterline-iota.vercel.app` |
| `PUBLIC_API_URL` | Vercel Production | **SET:** `https://meterline-iota.vercel.app` |
| `NODE_ENV` | Vercel Production | **SET:** `production` (protected by `npm ci --include=dev` in `vercel.json`) |
| `SUPABASE_URL` | Vercel Production & Preview | **SET:** `https://aqjvmbhrjjvvaxlybmew.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel Sensitive Server Env **only** | **UNSET `[REDACTED]`** — must be copied from `https://supabase.com/dashboard/project/aqjvmbhrjjvvaxlybmew/settings/api` |
| `LLM_PROVIDER` / `LLM_DAILY_SPEND_CAP_USD` / `REPORT_DEFAULT_TTL_DAYS` | Vercel Production & Preview | **SET:** `openai` / `5` / `90` |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | Vercel Sensitive Server Env **only** | **UNSET `[OPTIONAL]`** |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Vercel Sensitive Server Env **only** | **UNSET `[BLOCKED]`** |

---

## 3. Live Verification & Smoke-Test Results (`2026-12-18`)

| # | Smoke Check | Result | Observed Evidence & Details (`dpl_8kFRq1DUBWhfbJ7Te3V3xnoEwFBZ`) |
| :---: | :--- | :---: | :--- |
| **1** | **Frontend bundle & zero `localhost:4000`** | **PASS** | Inspected built `apps/web/dist/assets/index-DmmuuU2J.js` locally (`localhost:4000` & secret keys = `False`) and ran live Chromium browser session on `https://meterline-iota.vercel.app/` with **0 console or network requests to `localhost:4000`**. |
| **2** | **Backend `GET /health`** | **PASS** | `curl.exe -i https://meterline-iota.vercel.app/health` → **`HTTP/1.1 200 OK`** (`{"status":"ok","service":"@meterline/api","providers":["openai","anthropic","google","mistral","deepseek","together"]}`) with security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Strict-Transport-Security`, `X-Vercel-Id: bom1::iad1::6kx5s-1797611693488-bb9fa24133e2`). |
| **3** | **Production CORS & `POST /api/calculate`** | **PASS** | `curl.exe` (`Origin: https://meterline-iota.vercel.app`) → **`HTTP/1.1 200 OK`**, `Access-Control-Allow-Origin: https://meterline-iota.vercel.app`, `Ratelimit: limit=120, remaining=117`, deterministic JSON (`currentMonthlyCost: 2160`, `optimizedMonthlyCostAfterCommitted: 46.87488`, `totalMonthlySavingsWithCommitted: 2113.12512`). Live browser UI `"Calculate Savings"` rendered `$2,560.00/mo` → `$56.47/mo` (`97.8%`), 5-step waterfall, and Top-3 alternatives (`DeepSeek-V4.1-Flash-1214`, `Mistral Large 4`, `Gemini 3.8 Flash`). |
| **4** | **`POST /api/intake` (no LLM key)** | **PASS (Safe Degradation)** | Both `curl.exe` and live browser (`Fill Example Prompt` → `Extract Workloads`) returned **`HTTP/1.1 503`** (`{"error":{"code":"LLM_NOT_CONFIGURED","message":"Natural-language workload intake requires a configured API key for provider \"openai\". Manual calculation via POST /api/calculate remains available."}}`) and rendered the manual fallback banner ([final_step_43.png](file:///C:/Users/admin/.gemini/antigravity/brain/37478b75-d0f7-4255-b6ee-02961c8df832/browser_evidence/351f0985-5364-418b-abe9-412f76eb1887/final_step_43.png)). |
| **5** | **Vercel `SUPABASE_SERVICE_ROLE_KEY` check & `POST /api/leads`** | **FAIL (Env Missing) / BLOCKED** | `filter_project_envs` on `prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS` shows `hiddenProductionEnvCount: 0` and only the `8` non-secret variables; `SUPABASE_SERVICE_ROLE_KEY` is absent. Both `curl.exe` and browser `POST /api/leads` returned **`HTTP/1.1 503 PERSISTENCE_NOT_CONFIGURED`** (`Ratelimit: limit=15, remaining=14`). Live DB count (`execute_sql`): `public_reports = 0`, `leads = 0`. |
| **6** | **Invalid IDs, `GET /api/reports/:shareId`, missing/expired/revoked** | **PARTIAL PASS (`400` PASS / `404` & `410` BLOCKED)** | `curl.exe /api/reports/bad` → **`HTTP/1.1 400 Bad Request`** (`VALIDATION_ERROR`, `Cache-Control: no-store`). `curl.exe /api/reports/MissingReport0123456789ABCD` → **`HTTP/1.1 503 PERSISTENCE_NOT_CONFIGURED`** (`Cache-Control: no-store`). Live missing `404`, expiry & revocation `410` remain **BLOCKED** pending `SUPABASE_SERVICE_ROLE_KEY`. |
| **7** | **Public report privacy (`POST /api/leads` → `/api/reports/:shareId`) & OG PNG** | **BLOCKED (Live) / PASS (Local Vitest)** | Live generation, PII check, and `/og.png` blocked by missing `SUPABASE_SERVICE_ROLE_KEY` in Vercel. Covered locally by `90/90` Vitest tests (`40` API tests including `serverless.test.ts` & `leadsAndReports.test.ts`). |
| **8** | **Crawler routing (`/r/:shareId` — Slackbot, Teams, Bluesky)** | **PARTIAL PASS** | Live `curl.exe /r/bad` returned **`HTTP/1.1 400 Invalid Report Link`** (`no-store`) for `Slackbot-LinkExpanding 1.0`, `MicrosoftPreview/2.0`, and `Bluesky Cardyb/1.1`. Active `/r/<shareId>` OG HTML & `og.png` remain **BLOCKED** pending `SUPABASE_SERVICE_ROLE_KEY` (`GET /r/MissingReport0123456789ABCD` currently returns `502` on same-host fallback while `SUPABASE_SERVICE_ROLE_KEY` is unset). |
| **9** | **Resend email delivery & retry** | **BLOCKED** | Blocked pending Resend authentication and verified domain DNS (`RESEND_API_KEY` / `RESEND_FROM_EMAIL`). |

### Local Test & Validation Evidence (`a12c351`)
- `npm.cmd run build`: Exit `0` (`@meterline/shared`, `@meterline/api`, `@meterline/web`).
- `npm.cmd run typecheck`: Exit `0` (`shared`, `api`, `web`, and `typecheck:crawler` via `tsconfig.crawler.json`).
- `npm.cmd test`: Exit `0` — **`90/90` tests across `16` files** (`32` shared + `40` api + `18` web, including ESM compilation check for all `8` Vercel functions and frontend `resolveApiBaseUrl()` tests).

---

## 4. Remaining Operator Actions to Unblock Persistence & Email

1. **Add `SUPABASE_SERVICE_ROLE_KEY` to Vercel (`prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`):**
   - Copy the `service_role` key from `https://supabase.com/dashboard/project/aqjvmbhrjjvvaxlybmew/settings/api` and save it as a **Sensitive** server environment variable (`SUPABASE_SERVICE_ROLE_KEY`) in Vercel Project Settings → Environment Variables (`Production` and `Preview`), then trigger one production redeploy so `/api/leads`, `/api/reports/:shareId`, `/api/reports/:shareId/og.png`, and `/api/crawler-report` connect to live Supabase.
2. **Verify Live Report Privacy & Revocation Once Key Is Added:**
   - Submit one lead via `https://meterline-iota.vercel.app/`, open the returned `/r/<shareId>`, verify zero PII / private workload names in JSON + HTML + PNG, test `404` on unknown IDs, revoke the row in Supabase (`status = 'revoked'`), and verify HTTP `410` across all three public surfaces.
3. **Resend Setup (Optional / Currently Blocked):**
   - Sign in to Resend (`https://resend.com/login`), verify sending domain `SPF`/`DKIM`, and add `RESEND_API_KEY` + `RESEND_FROM_EMAIL` to Vercel Sensitive env vars.
4. **Optional Natural-Language Intake Key:**
   - Add `OPENAI_API_KEY` (matching `LLM_PROVIDER=openai`) to Vercel Sensitive env vars if live `/api/intake` extraction is needed in production.
