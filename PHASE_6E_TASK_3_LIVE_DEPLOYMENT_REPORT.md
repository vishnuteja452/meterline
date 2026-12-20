# Meterline — Phase 6E Task 3 Live Deployment Verification Report (`PHASE_6E_TASK_3_LIVE_DEPLOYMENT_REPORT.md`)

**Timestamp:** `2026-12-20T18:10:00+05:30`  
**GitHub Repository:** `https://github.com/vishnuteja452/meterline` (`public`, `main` branch, verified production deployment `dpl_BSmtb2cn5htynhqeCU8jpMLhn7iT` from commit `f1fcbbd`)  
**Hosting Architecture:** **Vercel-Only (`https://meterline-iota.vercel.app`) + Supabase PostgreSQL (`aqjvmbhrjjvvaxlybmew`) + Resend (Blocked)** *(Render removed permanently per architecture decision).*  
**Overall Deployment Status:** **LIVE FULL-STACK APPLICATION, SUPABASE PERSISTENCE, PRIVACY, EXPIRY/REVOCATION, CRAWLERS & SCREENSHOTS VERIFIED (`200`/`201`/`400`/`404`/`410`/`503`); RESEND EMAIL REMAINS `BLOCKED` PENDING AUTHENTICATION & SENDER DOMAIN DNS; LIVE MOBILE LIGHTHOUSE MEASURED `Accessibility 100 / Best Practices 100 / SEO 100 / Performance 84–85`.**

---

## 1. Deployed URLs & Service Provisioning Status

| Service | Provisioned? | Live URL / Resource ID | Exact Verified Status (`2026-12-20`) |
| :--- | :---: | :--- | :--- |
| **Vercel Frontend & Serverless API** | **Yes** | **`https://meterline-iota.vercel.app/`** (`prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`, `dpl_BSmtb2cn5htynhqeCU8jpMLhn7iT`) | **`READY` / Live.** Builds `@meterline/shared` → `@meterline/api` → `@meterline/web` + `8` Node.js 26 Fluid Compute ESM Vercel Functions (`api/package.json` `"type": "module"`, `api/tsconfig.json`). Client bundle uses same-origin `/api/*`, inlined critical CSS, lazy-loaded Results/Public Report/Charts chunks, and preserved CSS asset (`index-DmbFYGxr.css` `200 OK`). `filter_project_envs` confirms `9` env vars (`SUPABASE_SERVICE_ROLE_KEY` saved as encrypted sensitive). |
| **Supabase PostgreSQL** | **Yes** | **`https://aqjvmbhrjjvvaxlybmew.supabase.co`** (`aqjvmbhrjjvvaxlybmew`, `us-west-2`, `$0` Free tier) | **`ACTIVE_HEALTHY`** (Postgres `17.12`). Migrations `001_init_meterline` and `002_revoke_rpc_anon_authenticated` applied & verified (`rowsecurity=true`, `EXECUTE` restricted to `postgres` & `service_role`, `0` security advisor warnings). Connected live to Vercel; QA test rows deleted afterward (`leads = 0`, `public_reports = 0`). |
| **Resend Email** | **No** | Not provisioned | **BLOCKED:** Requires authenticated Resend account (`https://resend.com/login`), verified sending domain (`SPF`/`DKIM`/`DMARC`), and Vercel Sensitive env vars (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`). |
| **LLM API Key (`/api/intake`)** | **No** | Optional | Unset on Vercel (`OPENAI_API_KEY` absent for `LLM_PROVIDER=openai`; `/api/intake` degrades cleanly with `503 LLM_NOT_CONFIGURED`). |

---

## 2. Live Verification & Smoke-Test Results (`dpl_BSmtb2cn5htynhqeCU8jpMLhn7iT` — `2026-12-20`)

| # | Smoke Check | Result | Observed Evidence |
| :---: | :--- | :---: | :--- |
| **1** | **Frontend assets, CSS preload & `localhost:4000` check** | **PASS** | `/assets/index-DmbFYGxr.css` (`200 OK`, `19,303` bytes), `/robots.txt` (`200 OK`), and Chromium desktop (`1280x900`) + mobile (`390x844`) checks recorded **0 console errors**, **0 4xx/5xx network errors**, and **0 requests to `localhost:4000`**. |
| **2** | **Backend `GET /health`** | **PASS** | `HTTP/1.1 200 OK` (`{"status":"ok","service":"@meterline/api","providers":["openai","anthropic","google","mistral","deepseek","together"]}`). |
| **3** | **Production CORS & `POST /api/calculate`** | **PASS** | Curl & live Chromium click (`Origin: https://meterline-iota.vercel.app`) returned **`HTTP/1.1 200 OK`**, `Access-Control-Allow-Origin: https://meterline-iota.vercel.app`, deterministic breakdown, 5-step waterfall, and 3 Recharts SVG visualizations. |
| **4** | **`POST /api/intake` (no LLM key)** | **PASS (Safe Degradation)** | Returned **`HTTP/1.1 503`** (`LLM_NOT_CONFIGURED` citing `openai`), preserving manual form inputs cleanly. |
| **5** | **`POST /api/leads` & Supabase Persistence** | **PASS** | Live `POST /api/leads` returned **`HTTP/1.1 201 Created`** (`shareId: 5hM8jkI2a6h4QaKfdKZP6EKyga-CVhOz`, `emailStatus: "not_configured"`). Supabase `execute_sql` verified rows in `public_reports` & `leads` (`leads = 0`, `public_reports = 0` after cleanup). |
| **6** | **Invalid (`400`), Missing (`404`), Expiry (`410`), Revocation (`410`)** | **PASS** | `/api/reports/bad` → **`400 Bad Request`**; `/api/reports/MissingReport0123456789ABCD` → **`404 Not Found`**; past `expires_at` → **`410 Gone`** (`REPORT_EXPIRED`) across JSON, `/og.png`, and `Slackbot` `/r/:shareId`; `status = 'revoked'` → **`410 Gone`** (`REPORT_REVOKED`) across all 3 surfaces (`Cache-Control: no-store`). |
| **7** | **Public Report Privacy, Mobile UI (`390x844`) & OG PNG** | **PASS** | `GET /api/reports/5hM8jkI2a6h4QaKfdKZP6EKyga-CVhOz` returned **`200 OK`** (`no-store`) with neutral `Workload 1` labels and **0 PII/UUID matches** across JSON, HTML, DOM `innerText`, and PNG bytes. `/og.png` returned **`200 OK`**, `image/png`, `17,549` bytes, header `89-50-4E-47-0D-0A-1A-0A`. Mobile UI had `0` horizontal overflow elements. |
| **8** | **Social Crawlers (`/r/:shareId`)** | **PASS** | `Slackbot-LinkExpanding 1.0`, `MicrosoftPreview/2.0`, and `Bluesky Cardyb/1.1` returned **`200 OK`** (`no-store`) with sanitized OG meta tags (`og:image` pointing to `/api/reports/:shareId/og.png`). |
| **9** | **Mobile Lighthouse Audits** | **PASS (Local & Warm) / `84` Edge Variance** | Baseline: `69 Perf / 100 A11y / 96 BP / 90 SEO`. Local `vite preview`: **`89 Perf / 100 A11y / 100 BP / 100 SEO`** (`TBT 0ms, CLS 0`). Live Vercel: `lh-prod-warm` **`85 / 100 / 100 / 100`** (`FCP/LCP 3.4s, TBT 0ms`); `dpl_BSmtb2cn5htynhqeCU8jpMLhn7iT` **`84 / 100 / 100 / 100`** (`FCP/LCP 3.5s, TBT 0ms, CLS 0`). |
| **10** | **Resend Email Delivery** | **BLOCKED** | Blocked pending Resend account auth, verified sender domain DNS, and `RESEND_API_KEY` / `RESEND_FROM_EMAIL` in Vercel. |
