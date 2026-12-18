# Meterline — Operator Production Deployment Checklist (`DEPLOYMENT_CHECKLIST.md`)

> **Preflight Notice:** Meterline is **not deployed yet** as of `2026-12-17`. Follow Steps `1–10` in exact order (`DEPLOYMENT.md`) and fill in only real dashboard-assigned URLs and credentials. Never commit `.env` files or secrets.

---

## 1. Environment Variable Checklist (Exact Service Placement)

| Variable | Supply In | Required? | Dashboard Source / Format |
| :--- | :--- | :---: | :--- |
| `NODE_ENV` | Render | Yes | Literal `production` |
| `NODE_VERSION` | Render | Yes | Literal `20.18.0` |
| `PORT` | Render | Auto | Provided by Render automatically |
| `SUPABASE_URL` | Render **only** | Yes | `<FROM SUPABASE SETTINGS -> API -> Project URL>` |
| `SUPABASE_SERVICE_ROLE_KEY` | Render **only** | Yes | `<FROM SUPABASE SETTINGS -> API -> service_role secret>` |
| `RESEND_API_KEY` | Render **only** | Yes | `<FROM RESEND DASHBOARD -> API Keys>` |
| `RESEND_FROM_EMAIL` | Render **only** | Yes | `<Verified sender, e.g. Meterline Reports <reports@yourdomain.com>>` |
| `PUBLIC_API_URL` | Render **&** Vercel | Yes | `<FROM RENDER DASHBOARD -> https://...onrender.com>` |
| `VITE_API_BASE_URL` | Vercel **only** | **Yes** | `<FROM RENDER DASHBOARD -> https://...onrender.com>` *(must exist before Vite build)* |
| `CORS_ORIGIN` | Render **only** | Yes | `<FROM VERCEL DASHBOARD -> https://...vercel.app>` *(comma-separate multiple; trailing `/` auto-stripped; `*` rejected)* |
| `PUBLIC_APP_URL` | Render **only** | Yes | `<FROM VERCEL DASHBOARD -> https://...vercel.app>` |
| `LLM_PROVIDER` | Render **only** | Optional | `openai`, `anthropic`, or `gemini` (default `openai`) |
| `LLM_MODEL` | Render **only** | Optional | Blank for provider default (`gpt-4o-mini`, `claude-haiku-4-5`, `gemini-2.5-flash`) |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | Render **only** | Optional | `<FROM LLM PROVIDER CONSOLE>` *(required only for `/api/intake`; `/api/calculate` works without LLM keys)* |
| `LLM_DAILY_SPEND_CAP_USD` | Render **only** | Optional | Default `5` (`<= 5` USD; process-local admission guard) |
| `REPORT_DEFAULT_TTL_DAYS` | Render **only** | Optional | Default `90` (`0` = non-expiring) |

> **Strict Security Check:** Verify `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, and `OPENAI_API_KEY`/`ANTHROPIC_API_KEY`/`GEMINI_API_KEY` are **never** entered in Vercel.

---

## 2. Step-by-Step Deployment Order Checkboxes

- [ ] **0. Pre-flight Git & CI:** Local `npm run build`, `npm run typecheck` (including `typecheck:crawler`), and `npm test` (`80/80` tests across `14` files) pass; reviewed changes committed & pushed to `main`; `.github/workflows/ci.yml` passes cleanly.
- [ ] **1. Supabase DB & Migration:** Project created; `supabase/migrations/001_init_meterline.sql` executed in SQL Editor; RLS enabled on `public_reports` & `leads`; `uq_leads_email_report_hash`, `create_or_reuse_lead_report`, and `claim_lead_email_dispatch` verified (`service_role` execute only).
- [ ] **2. Resend Sender Verification:** Custom domain added; `SPF` & `DKIM` DNS verified (`Status: Verified`); `RESEND_API_KEY` & verified `RESEND_FROM_EMAIL` ready.
- [ ] **3. Render Service Setup:** Blueprint (`render.yaml`) or Web Service configured at Root `.`, Build `npm ci && npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/api`, Start `npm run start --workspace=@meterline/api`, Health Check `/health`, single-instance mode (required for in-memory rate limit/spend/OG cache).
- [ ] **4. First Render Deploy & Health Probe:** Initial deploy completed (temporary localhost URL placeholders allowed initially), `<RENDER_HTTPS_URL>` obtained, `PUBLIC_API_URL=<RENDER_HTTPS_URL>` set, and `GET <RENDER_HTTPS_URL>/health` returns HTTP `200`.
- [ ] **5. Vercel Env & Project Setup:** Root `.` (`vercel.json`), Build `npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/web`, Output `apps/web/dist`; `VITE_API_BASE_URL=<RENDER_HTTPS_URL>` & `PUBLIC_API_URL=<RENDER_HTTPS_URL>` saved **before** build starts.
- [ ] **6. Vercel Deploy & URL Capture:** Vercel deploy succeeded and `<VERCEL_HTTPS_URL>` recorded.
- [ ] **7. Render CORS & App URL Sync:** Updated Render `CORS_ORIGIN=<VERCEL_HTTPS_URL>` and `PUBLIC_APP_URL=<VERCEL_HTTPS_URL>`.
- [ ] **8. Final Render Redeploy:** Render redeployed/restarted with `CORS_ORIGIN`, `PUBLIC_APP_URL`, and `PUBLIC_API_URL` all matching live HTTPS domains (zero `localhost` warnings in Render logs).

> **Render Free-Plan Cold-Start Limitation (`render.yaml` `plan: free`):** Idle free instances take `30–50+` seconds to wake, exceeding `api/crawler-report.ts`'s `8,000 ms` timeout and social crawler deadlines. Increasing application timeouts alone does **not** fix idle spin-down: choose either an **always-on backend** for reliable crawler previews, or stay on `plan: free` and **accept that the first social preview request after idle may fail (`502 Metadata Unavailable`)** until woken.

---

## 3. Post-Deployment Smoke-Test Checklist

- [ ] **Health & Env:** `curl -i <RENDER_HTTPS_URL>/health` returns `200 OK` JSON with all 6 supported providers.
- [ ] **Frontend Load & No CORS Errors:** Open `<VERCEL_HTTPS_URL>` on desktop & mobile; check DevTools Network tab to verify requests target `<RENDER_HTTPS_URL>` (not `localhost:4000`) cleanly.
- [ ] **Deterministic Calculation (`POST /api/calculate`):** Submit multi-workload form; verify KPI totals, 5-step waterfall, and Top-3 per-line alternatives render accurately.
- [ ] **Intake Extraction (`POST /api/intake`):** If LLM key configured, test plain-English extraction & draft confirmation; if unconfigured, verify graceful `503` manual fallback alert.
- [ ] **Lead Capture & Supabase Persistence (`POST /api/leads`):** Submit test lead; confirm `201` + `shareUrl` (`<VERCEL_HTTPS_URL>/r/<shareId>`); verify in Supabase Table Editor that `public_reports.sanitized_payload` holds neutral `Workload 1` labels without PII or custom workload names.
- [ ] **Transactional Email & Retry:** Confirm Resend delivered the report email with working `<VERCEL_HTTPS_URL>/r/<shareId>` link; confirm clicking `Retry Email Delivery` works cleanly on simulated failure without duplicating DB rows.
- [ ] **Shareable Route Refresh:** Open `<VERCEL_HTTPS_URL>/r/<shareId>` directly and hard-refresh (`Ctrl+Shift+R`) to confirm Vercel SPA fallback serves the sanitized public report cleanly.
- [ ] **Social Crawler & OG Image (`no-store`):**
  - Run `curl -i -A "Slackbot-LinkExpanding 1.0" <VERCEL_HTTPS_URL>/r/<shareId>` → Expect `200 OK`, `Cache-Control: no-store...`, `og:title`, `og:description`, and `og:image=<RENDER_HTTPS_URL>/api/reports/<shareId>/og.png` *(wake idle free Render backend first if sleeping)*.
  - Fetch `<RENDER_HTTPS_URL>/api/reports/<shareId>/og.png` → Expect `200 OK`, `image/png`, `Cache-Control: no-store`, zero PII/custom workload names.
- [ ] **Revocation Check:** Mark test report row `status = 'revoked'` in Supabase → verify `/api/reports/<shareId>`, `Slackbot` `/r/<shareId>`, and `/og.png` immediately return HTTP `410` with `no-store`.
- [ ] **Mobile Lighthouse:** Run Lighthouse mobile audit on `<VERCEL_HTTPS_URL>` verifying `Performance >= 85`, `Accessibility >= 90`, `Best Practices >= 90`.

---

## 4. Rollback Checklist

- **Vercel:** Promote last known-good deploy under **Deployments** (update `VITE_API_BASE_URL` before rebuilding if API host changed).
- **Render:** Trigger rollback/redeploy to prior healthy deploy under **Events / Deploys** and verify `CORS_ORIGIN` / `PUBLIC_*` env vars remain intact.
- **Supabase:** Never drop production tables; disable problematic share URLs via `status = 'revoked', revoked_at = now()` on `public.public_reports`, and apply schema fixes strictly via forward migrations.
