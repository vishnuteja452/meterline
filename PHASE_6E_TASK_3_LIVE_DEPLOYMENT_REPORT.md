# Meterline — Phase 6E Task 3 Live Deployment Verification Report (`PHASE_6E_TASK_3_LIVE_DEPLOYMENT_REPORT.md`)

**Timestamp:** `2026-12-18T21:15:00+05:30`  
**GitHub Repository:** `https://github.com/vishnuteja452/meterline` (`public`, `main` branch, CI `Meterline CI` run `50324698085` `success`)  
**Overall Deployment Status:** **PARTIAL / FRONTEND & DATABASE LIVE — RENDER API & RESEND EMAIL BLOCKED BY MISSING CLOUD AUTHENTICATION.**

---

## 1. Deployed URLs & Service Provisioning Status

| Service | Provisioned? | Live URL / Resource ID | Exact Status (`2026-12-18`) |
| :--- | :---: | :--- | :--- |
| **Vercel Frontend** | **Yes** | **`https://meterline-iota.vercel.app/`** (`prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`, `dpl_2CW28P2MiyC7fu1rb1cjS1tXcxwW`) | **`READY` / Live `HTTP 200`**. Linked to `vishnuteja452/meterline` (`main`). `0` env vars set (`VITE_API_BASE_URL` & `PUBLIC_API_URL` unset -> client falls back to `http://localhost:4000`, crawler proxy returns `503`). |
| **Supabase PostgreSQL** | **Yes** | **`https://aqjvmbhrjjvvaxlybmew.supabase.co`** (`aqjvmbhrjjvvaxlybmew`, `us-west-2`, `$0` Free tier) | **`ACTIVE_HEALTHY`** (Postgres `17.12`). Migrations `001_init_meterline` and `002_revoke_rpc_anon_authenticated` applied & verified (`rowsecurity=true` on `public_reports` & `leads`, `EXECUTE` restricted to `postgres` & `service_role`, `0` security advisor warnings). **`SUPABASE_SERVICE_ROLE_KEY`** is not exposed via MCP and must be copied from Supabase Project Settings → API into Render. |
| **Resend Email** | **No** | Not provisioned | **BLOCKED:** `https://resend.com/domains` redirected to `login`; `RESEND_API_KEY` and verified `RESEND_FROM_EMAIL` unavailable. |
| **Render Backend API** | **No** | Not provisioned | **BLOCKED:** `https://dashboard.render.com` redirected to `login-next`; `render` CLI not installed; `meterline-api` not deployed. |
| **LLM API Key (`/api/intake`)** | **No** | Optional | Unset (`OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` absent). |

### Database Migration Status
- **`supabase/migrations/001_init_meterline.sql`:** **APPLIED & VERIFIED (`20261218154030`)** — Created `public.public_reports` (`13` columns, RLS enabled) and `public.leads` (`18` columns, RLS enabled), indexes, unique constraints (`uq_leads_email_report`, `uq_leads_email_report_hash`), `create_or_reuse_lead_report`, and `claim_lead_email_dispatch`.
- **`supabase/migrations/002_revoke_rpc_anon_authenticated.sql`:** **APPLIED & VERIFIED (`20261218154243`)** — Remediated Supabase Security Advisor `WARN` lints (`0028` / `0029`) by revoking Supabase default-privilege `EXECUTE` grants from `anon` and `authenticated` on both `SECURITY DEFINER` RPCs. Verified via `information_schema.routine_privileges` (`postgres` & `service_role` only) and `get_advisors` (`0` warnings/errors; only expected `INFO` `rls_enabled_no_policy` for backend-only tables).

---

## 2. Redacted Environment-Variable Checklist (Current Cloud State)

| Variable | Target Service | Current Value / Status |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Vercel (`prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`) | **UNSET** (`filter_project_envs` = `0` vars; requires Render HTTPS URL + Vercel redeploy) |
| `PUBLIC_API_URL` | Vercel **&** Render | **UNSET** (requires Render HTTPS URL) |
| `NODE_ENV` | Render | Pending (`production` in `render.yaml`) |
| `NODE_VERSION` | Render | Pending (`20.18.0` in `render.yaml`) |
| `CORS_ORIGIN` | Render | Pending — must be set to **`https://meterline-iota.vercel.app`** |
| `PUBLIC_APP_URL` | Render | Pending — must be set to **`https://meterline-iota.vercel.app`** |
| `SUPABASE_URL` | Render **only** | **READY** (`https://aqjvmbhrjjvvaxlybmew.supabase.co`) — configure in Render when provisioning |
| `SUPABASE_SERVICE_ROLE_KEY` | Render **only** | `[COPY FROM SUPABASE DASHBOARD / REDACTED]` (`https://supabase.com/dashboard/project/aqjvmbhrjjvvaxlybmew/settings/api`) — never configure in Vercel |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Render **only** | `[UNSET / REDACTED]` — never configure in Vercel |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | Render **only** | `[UNSET / OPTIONAL]` — never configure in Vercel |

---

## 3. Live Verification & Smoke-Test Results

| # | Smoke Check | Result | Observed Evidence & Details (`2026-12-18`) |
| :---: | :--- | :---: | :--- |
| **1** | **Frontend `/` availability** | **PASS** | `https://meterline-iota.vercel.app/` returned `HTTP 200`, title `Meterline — LLM Cost Optimizer`, `<h1>Meterline — LLM Cost Optimizer</h1>`, CTA `"Analyze my LLM costs"`, catalog badge `2026-12-16`, zero Vercel auth wall. |
| **2** | **Frontend `/r/:shareId` SPA fallback** | **PASS (SPA fallback only)** | `Chrome/131` GET `https://meterline-iota.vercel.app/r/AbCdEfGhIjKlMnOpQrStUvWx01234567` returned `HTTP 200` `/index.html` and rendered `"Shared Report Not Found — Unable to reach the report server"` after failing to reach `localhost:4000`. **Does not prove a real report exists.** |
| **3** | **Vercel Edge crawler routing (`api/crawler-report.ts`)** | **PARTIAL PASS (Edge OK / Upstream BLOCKED)** | Live `curl.exe` probes returned: `Slackbot-LinkExpanding 1.0` -> `HTTP 503` (`Metadata Unavailable`, `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`); `MicrosoftPreview/2.0` -> `HTTP 503`; `Bluesky Cardyb/1.1` -> `HTTP 503`; malformed `/r/bad` -> `HTTP 400 Invalid Report Link`. Confirms `vercel.json` matching + `api/crawler-report.ts` execution; upstream OG HTML & `og.png` remain **BLOCKED** pending Render. |
| **4** | **Backend `GET /health`** | **BLOCKED** | Render service not yet provisioned (login required on `dashboard.render.com`). |
| **5** | **Production CORS (`Origin: https://meterline-iota.vercel.app`)** | **BLOCKED** | Blocked by #4 (no Render backend URL deployed). |
| **6** | **Live `/api/calculate` via deployed UI** | **FAIL (Missing Backend Config)** | Clicking `"Analyze my LLM costs"` → `"Calculate Savings"` failed with UI alert `"Calculation request failed — Unable to reach the Meterline calculation API"`; inspected deployed bundle `assets/index-CrWf8jWQ.js` confirmed fallback URL `http://localhost:4000` (`VITE_API_BASE_URL` unset). |
| **7** | **Live `/api/intake` via deployed UI** | **FAIL (Missing Backend Config)** | Clicking `"Fill Example Prompt"` → `"Extract Workloads"` failed cleanly to manual fallback (`"Natural-language intake fallback — Unable to reach the natural-language intake service"` targeting `http://localhost:4000`). |
| **8** | **Supabase persistence & real generated share URL** | **PARTIAL (DB Ready / End-to-End BLOCKED)** | Live Supabase schema/RPCs are migrated & verified (`aqjvmbhrjjvvaxlybmew`, `001` + `002`), while live `POST /api/leads` end-to-end persistence & real `/r/<shareId>` creation remain **BLOCKED** pending Render deployment and `SUPABASE_SERVICE_ROLE_KEY`. |
| **9** | **Public report PII audit, invalid-ID 404 API, & revocation (`410`)** | **BLOCKED** | Blocked by #4 and #8; cannot probe live `GET /api/reports/<shareId>` or revoke a persisted row. |
| **10** | **Resend email delivery & retry** | **BLOCKED** | Blocked by missing Resend login/verified domain and Render provisioning. |

### Evidence References
- Vercel project & deployment: `prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`, `dpl_2CW28P2MiyC7fu1rb1cjS1tXcxwW` (`READY`).
- Supabase project & migrations: `aqjvmbhrjjvvaxlybmew` (`us-west-2`, `https://aqjvmbhrjjvvaxlybmew.supabase.co`, `ACTIVE_HEALTHY`, migrations `20261218154030` `001_init_meterline` and `20261218154243` `002_revoke_rpc_anon_authenticated`, `0` security advisor warnings).
- Browser evidence (captured against `https://meterline-iota.vercel.app/`): `browser_evidence/351f0985-5364-418b-abe9-412f76eb1887/final_step_12.png`.
- Live `curl.exe` edge probe responses verified on `2026-12-18` (`X-Vercel-Id: bom1::iad1::r6zcb-1797607829089-4fb5e651baba`).

---

## 4. Remaining Blockers & Exact Operator Actions Required

1. **Authenticate into Remaining Cloud Dashboards:**
   - Sign in to **Render** (`https://dashboard.render.com/login-next`) and **Resend** (`https://resend.com/login`) (either in Antigravity's built-in browser so I can finish Steps 2–9 autonomously, or by provisioning them directly and providing the deployed Render HTTPS URL).
   - Copy **`SUPABASE_SERVICE_ROLE_KEY`** from `https://supabase.com/dashboard/project/aqjvmbhrjjvvaxlybmew/settings/api` into Render (`supabase_mcp` intentionally does not expose service-role secret keys).
2. **Execute Remaining Runbook Steps (`DEPLOYMENT.md` Steps 2–9):**
   - Verify Resend sending domain (`SPF`/`DKIM`) and create `RESEND_API_KEY` + `RESEND_FROM_EMAIL`.
   - Deploy `meterline-api` on Render (`render.yaml`) with `SUPABASE_URL=https://aqjvmbhrjjvvaxlybmew.supabase.co`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `CORS_ORIGIN=https://meterline-iota.vercel.app`, `PUBLIC_APP_URL=https://meterline-iota.vercel.app`, and `PUBLIC_API_URL=<RENDER_HTTPS_URL>`.
   - Set `VITE_API_BASE_URL=<RENDER_HTTPS_URL>` and `PUBLIC_API_URL=<RENDER_HTTPS_URL>` on Vercel project `meterline` (`prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`) and trigger a fresh Vercel production redeploy so the Vite bundle embeds the Render API URL.
   - Re-run all 10 live smoke checks against `<RENDER_HTTPS_URL>` and `https://meterline-iota.vercel.app/`.
