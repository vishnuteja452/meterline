# Meterline — Phase 6E Task 3 Live Deployment Verification Report (`PHASE_6E_TASK_3_LIVE_DEPLOYMENT_REPORT.md`)

**Timestamp:** `2026-12-18T22:26:00+05:30`  
**GitHub Repository:** `https://github.com/vishnuteja452/meterline` (`public`, `main` branch, commit `e8a112f`, verified production deployment `dpl_7wyLkcQNQpDFFtLFRYoXmr62XyVu`)  
**Hosting Architecture:** **Vercel-Only (`https://meterline-iota.vercel.app`) + Supabase PostgreSQL (`aqjvmbhrjjvvaxlybmew`) + Resend (Blocked)** *(Render removed permanently per architecture decision).*  
**Overall Deployment Status:** **LIVE FULL-STACK APPLICATION & SUPABASE PERSISTENCE VERIFIED (`GET /health`, `POST /api/calculate`, `POST /api/intake` safe `503` fallback, `POST /api/leads` persistence, PII-stripped `GET /api/reports/:shareId`, `GET /api/reports/:shareId/og.png`, `/r/:shareId` browser & crawlers, `400`/`404`, and `410` expiry/revocation PASS); RESEND EMAIL REMAINS `BLOCKED` PENDING AUTHENTICATION & SENDER DOMAIN DNS.**

---

## 1. Deployed URLs & Service Provisioning Status

| Service | Provisioned? | Live URL / Resource ID | Exact Verified Status (`2026-12-18`) |
| :--- | :---: | :--- | :--- |
| **Vercel Frontend & Serverless API** | **Yes** | **`https://meterline-iota.vercel.app/`** (`prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`, `dpl_7wyLkcQNQpDFFtLFRYoXmr62XyVu`) | **`READY` / Live.** Builds `@meterline/shared` → `@meterline/api` → `@meterline/web` + `8` Node.js 26 Fluid Compute ESM Vercel Functions (`api/package.json` `"type": "module"`, `api/tsconfig.json`). Client bundle `dist/assets/index-DmmuuU2J.js` uses same-origin `/api/*` with zero `localhost:4000` references. `filter_project_envs` (`hiddenProductionEnvCount: 0`, `securityIssues: []`) confirms `9` configured variables including encrypted sensitive `SUPABASE_SERVICE_ROLE_KEY`. |
| **Supabase PostgreSQL** | **Yes** | **`https://aqjvmbhrjjvvaxlybmew.supabase.co`** (`aqjvmbhrjjvvaxlybmew`, `us-west-2`, `$0` Free tier) | **`ACTIVE_HEALTHY`** (Postgres `17.12`). Migrations `001_init_meterline` and `002_revoke_rpc_anon_authenticated` applied & verified (`rowsecurity=true`, `EXECUTE` restricted to `postgres` & `service_role`, `0` security advisor warnings). Connected live to Vercel; verified real lead/report insertion, PII neutralization, expiry, and revocation (`public_reports = 0`, `leads = 0` after QA cleanup). |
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
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel Sensitive Server Env **only** | **SET (`type: "sensitive"`, `visibility: "secret"`, `target: ["production", "preview"]`) `[REDACTED]`** |
| `LLM_PROVIDER` / `LLM_DAILY_SPEND_CAP_USD` / `REPORT_DEFAULT_TTL_DAYS` | Vercel Production & Preview | **SET:** `openai` / `5` / `90` |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | Vercel Sensitive Server Env **only** | **UNSET `[OPTIONAL]`** |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Vercel Sensitive Server Env **only** | **UNSET `[BLOCKED]`** |

---

## 3. Live Verification & Smoke-Test Results (`2026-12-18`)

| # | Smoke Check | Result | Observed Evidence & Details (`dpl_7wyLkcQNQpDFFtLFRYoXmr62XyVu` & `dpl_8kFRq1DUBWhfbJ7Te3V3xnoEwFBZ`) |
| :---: | :--- | :---: | :--- |
| **1** | **Frontend bundle & zero `localhost:4000`** | **PASS** | Inspected built `apps/web/dist/assets/index-DmmuuU2J.js` (`localhost:4000` & secret keys absent) and verified live Chromium sessions on `https://meterline-iota.vercel.app/` and `/r/:shareId` with **0 console errors and 0 requests to `localhost:4000`**. |
| **2** | **Backend `GET /health`** | **PASS** | `curl.exe -i https://meterline-iota.vercel.app/health` on `dpl_7wyLkcQNQpDFFtLFRYoXmr62XyVu` → **`HTTP/1.1 200 OK`** (`{"status":"ok","service":"@meterline/api","providers":["openai","anthropic","google","mistral","deepseek","together"]}`, `X-Vercel-Id: bom1::iad1::r9s42-1797612615951-4a9beae6f482`). |
| **3** | **Production CORS & `POST /api/calculate`** | **PASS** | `curl.exe` & live browser `POST /api/calculate` (`Origin: https://meterline-iota.vercel.app`) → **`HTTP/1.1 200 OK`**, `Access-Control-Allow-Origin: https://meterline-iota.vercel.app`, `Ratelimit: limit=120, remaining=117`, deterministic calculation (`$2,560.00/mo` → `$56.47/mo`), 5-step waterfall, and Top-3 alternatives rendered cleanly. |
| **4** | **`POST /api/intake` (no LLM key)** | **PASS (Safe Degradation)** | `curl.exe` & live browser returned **`HTTP/1.1 503`** (`{"error":{"code":"LLM_NOT_CONFIGURED",...}}`) and rendered the manual fallback banner ([final_step_43.png](file:///C:/Users/admin/.gemini/antigravity/brain/37478b75-d0f7-4255-b6ee-02961c8df832/browser_evidence/351f0985-5364-418b-abe9-412f76eb1887/final_step_43.png)). |
| **5** | **`SUPABASE_SERVICE_ROLE_KEY` & `POST /api/leads` Persistence** | **PASS** | `filter_project_envs` confirmed `SUPABASE_SERVICE_ROLE_KEY` (`type: "sensitive"`). Live `POST /api/leads` with synthetic sensitive fields returned **`HTTP/1.1 201 Created`** (`Access-Control-Allow-Origin: https://meterline-iota.vercel.app`, `Ratelimit: limit=15, remaining=14`, `shareId: "YOWipAEwri_HQwSDRnPoTf8j7M7-GcrA"`, `emailStatus: "not_configured"`). Supabase `execute_sql` verified persisted rows in `public.public_reports` and `public.leads` (`status = 'active'`, `email_dispatch_status = 'pending'`). QA test rows were deleted after testing (`leads_count = 0`, `reports_count = 0`). |
| **6** | **Invalid IDs (`400`), Missing (`404`), Expiry (`410`), Revocation (`410`)** | **PASS** | `GET /api/reports/bad` → **`HTTP/1.1 400 Bad Request`** (`VALIDATION_ERROR`); `GET /api/reports/MissingReport0123456789ABCD` → **`HTTP/1.1 404 Not Found`** (`REPORT_NOT_FOUND`). Setting QA row `expires_at = '2026-01-01T00:00:00Z'` returned **`HTTP/1.1 410 Gone`** (`REPORT_EXPIRED`) across JSON, `/og.png`, and `Slackbot` `/r/:shareId`. Restoring `expires_at` and setting `status = 'revoked'` returned **`HTTP/1.1 410 Gone`** (`REPORT_REVOKED`) across all three public surfaces (`Cache-Control: no-store, no-cache, must-revalidate, max-age=0`). |
| **7** | **Public Report Privacy, Interactive Browser View & OG PNG** | **PASS** | `GET /api/reports/YOWipAEwri_HQwSDRnPoTf8j7M7-GcrA` returned **`HTTP/1.1 200 OK`** (`Cache-Control: no-store`) with neutralized `workloadId: "workload-1"`, `workloadName: "Workload 1"`, and deterministic savings (`$4,200.00/mo` → `$86.46/mo`, `97.9%`). Automated PII scan (`0` matches in JSON, HTML, DOM `innerText`, and PNG bytes) confirmed zero exposure of email, company, role, private workload name/ID, or internal UUIDs. `GET /api/reports/.../og.png` returned **`HTTP/1.1 200 OK`** (`Content-Type: image/png`, `Cross-Origin-Resource-Policy: cross-origin`, `Cache-Control: no-store`, `17,564` bytes, PNG header `89-50-4E-47-0D-0A-1A-0A`). Live Chromium tab verified interactive `/r/:shareId` rendering (`3` charts, 5-step waterfall, Top-3 alternatives, `0` errors). |
| **8** | **Social Crawler Routing (`/r/:shareId` — Slackbot, Teams, Bluesky)** | **PASS** | `Slackbot-LinkExpanding 1.0`, `MicrosoftPreview/2.0`, and `Bluesky Cardyb/1.1` on active `/r/:shareId` returned **`HTTP/1.1 200 OK`** (`Cache-Control: no-store`) with OG metadata pointing `og:image` to `https://meterline-iota.vercel.app/api/reports/<shareId>/og.png` and zero PII; `/r/bad` returned **`400 Invalid Report Link`**; expired/revoked `/r/:shareId` returned **`410 Gone`**. |
| **9** | **Resend Email Delivery & Retry** | **BLOCKED** | Blocked pending authenticated Resend setup and verified sender DNS (`RESEND_API_KEY` / `RESEND_FROM_EMAIL`). |

---

## 4. Remaining Operator Actions & Security Hygiene

1. **Rotate Supabase Secret Key After Assignment Review:** Because `SUPABASE_SERVICE_ROLE_KEY` was pasted into chat during troubleshooting, regenerate/rotate the secret key in `https://supabase.com/dashboard/project/aqjvmbhrjjvvaxlybmew/settings/api` and update the Vercel Sensitive env var before sharing external production traffic.
2. **Resend Setup (Currently Blocked):** Sign in to Resend (`https://resend.com/login`), verify sending domain `SPF`/`DKIM`, and add `RESEND_API_KEY` + `RESEND_FROM_EMAIL` as Sensitive Vercel env vars if live transactional email is required.
3. **Optional Natural-Language Intake Key:** Add `OPENAI_API_KEY` (matching `LLM_PROVIDER=openai`) as a Sensitive Vercel env var if live `/api/intake` extraction is needed in production.
