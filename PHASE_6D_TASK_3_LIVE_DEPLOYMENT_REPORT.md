# Meterline — Phase 6D Task 3 Live Deployment Verification Report (`PHASE_6D_TASK_3_LIVE_DEPLOYMENT_REPORT.md`)

**Verification Timestamp:** `2026-12-17T18:47:20+05:30`  
**Branch:** `main`  
**Committed HEAD:** `0273c1a` (`chore(phase-6a): add CI and production deployment configuration`)  
**Overall Live Verification Status:** **BLOCKED / NOT RUN — Zero Live Production Services Deployed or Accessible.** *(Local mocked tests were NOT substituted for live cloud verification.)*

---

## 1. Inspected Deployment State & URLs

All repository files, local tool state, and environment variables were checked directly on `2026-12-17`:

- **Actual Frontend URL (Vercel):** **None found / Not provisioned**
  - Evidence checked: No `.vercel/` link directory exists in workspace; `README.md`, `DEPLOYMENT.md`, and `DEPLOYMENT_CHECKLIST.md` contain zero `*.vercel.app` URLs; `ENV_PUBLIC_APP_URL` and `ENV_VITE_API_BASE_URL` are empty; Vercel MCP `list_projects({ search: "meterline" })` returned `projects: []` (`count: 0`); `vercel` CLI is not installed locally.
- **Actual Backend API URL (Render):** **None found / Not provisioned**
  - Evidence checked: `README.md`, `DEPLOYMENT.md`, and `DEPLOYMENT_CHECKLIST.md` contain zero `*.onrender.com` URLs; `ENV_PUBLIC_API_URL` and `ENV_CORS_ORIGIN` are empty.
- **GitHub Remote (`git remote -v`):** **None configured** (empty output; Phases 6B–6D changes are also uncommitted locally in working tree).
- **Secrets & Environment State:** Only `.env.example` exists on disk; `HAS_SUPABASE_URL=False`, `HAS_RESEND_KEY=False`, `HAS_LLM_KEY=False`.

---

## 2. Deployment Platform Status Summary

| Platform / Service | Status | Observed Evidence |
| :--- | :--- | :--- |
| **GitHub Repository Remote** | **Not Configured** | `git remote -v` returned empty; `0273c1a` exists locally only with uncommitted Phase 6B–6D files in working tree |
| **Vercel Frontend (`apps/web` + `api/crawler-report.ts`)** | **Not Deployed** | Zero `.vercel/` folder, zero URLs in `ENV_VITE_API_BASE_URL`/`ENV_PUBLIC_APP_URL`, `vercel-plugin_vercel` `list_projects(search="meterline")` count = `0` |
| **Render API (`apps/api`)** | **Not Deployed** | Zero `onrender.com` URL configured in env or repository files |
| **Supabase PostgreSQL (`001_init_meterline.sql`)** | **Credentials Unavailable / Unverified** | `HAS_SUPABASE_URL=False`, `SUPABASE_SERVICE_ROLE_KEY` unset |
| **Resend Transactional Email** | **Credentials Unavailable / Unverified** | `HAS_RESEND_KEY=False`, `RESEND_FROM_EMAIL` unset |
| **External LLM Provider (`/api/intake`)** | **Credentials Unavailable** | `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, and `GEMINI_API_KEY` unset (`HAS_LLM_KEY=False`) |

---

## 3. Live Smoke-Test Results (`10` Required Checks)

| # | Smoke Check | Outcome | Blocking Reason & Evidence (`2026-12-17T18:47+05:30`) |
| :---: | :--- | :---: | :--- |
| **1** | **Frontend availability (`GET <VERCEL_URL>/`)** | **BLOCKED** | No live Vercel URL provisioned (`list_projects` count `0`; `PUBLIC_APP_URL` unset). |
| **2** | **API health (`GET <RENDER_URL>/health`)** | **BLOCKED** | No live Render URL provisioned (`PUBLIC_API_URL` unset). |
| **3** | **Frontend-to-backend CORS (`Origin` allowlist)** | **BLOCKED** | Requires both live Vercel and live Render URLs (`CORS_ORIGIN` unset). |
| **4** | **Live manual calculation (`POST /api/calculate`)** | **BLOCKED** | No live Render endpoint URL deployed (`VITE_API_BASE_URL` unset). |
| **5** | **Live natural-language intake (`POST /api/intake`)** | **NOT RUN (BLOCKED)** | No live Render endpoint deployed and no LLM provider API key configured (`HAS_LLM_KEY=False`). |
| **6** | **Live lead capture & Supabase persistence (`POST /api/leads`)** | **BLOCKED** | No live Render API and no Supabase credentials (`HAS_SUPABASE_URL=False`); cannot confirm live `001_init_meterline.sql` execution. |
| **7** | **Report generation & sanitized public access (`/r/:shareId`)** | **BLOCKED** | Blocked by #1, #2, and #6 (requires deployed Vercel SPA + live Render API + live Supabase). |
| **8** | **Live email delivery to authorized recipient (`Resend`)** | **NOT RUN (BLOCKED)** | `HAS_RESEND_KEY=False`, verified `RESEND_FROM_EMAIL` unset, and no authorized recipient provided for live send test. |
| **9** | **Live report revocation (`410` across JSON/HTML/`og.png`)** | **BLOCKED** | Blocked by #6 (no live Supabase `public.public_reports` rows to revoke and probe). |
| **10** | **Live crawler metadata & social preview (`api/crawler-report.ts`)** | **BLOCKED** | Requires live Vercel Edge routing (`vercel.json`) proxying to live Render `/r/:shareId` and `og.png`. |

*(Per strict verification rules, mocked local Vitest checks—which previously passed `80/80` across `14` files—are **not** reported as live deployment verification.)*

---

## 4. Remaining Production Risks

1. **Zero Cloud Telemetry / Live Verification Yet:** Live execution of PostgreSQL RPCs (`create_or_reuse_lead_report`, `claim_lead_email_dispatch`), Resend DNS `SPF`/`DKIM` external delivery, Vercel Edge `has: user-agent` rewriting, and Vercel compilation of `api/crawler-report.ts` remain unverified until cloud resources exist.
2. **Two-Step URL Synchronization Required During First Deploy:** Render must deploy first so Vercel builds with `VITE_API_BASE_URL=<RENDER_HTTPS_URL>`, and Render must then redeploy with `CORS_ORIGIN=<VERCEL_HTTPS_URL>` and `PUBLIC_APP_URL=<VERCEL_HTTPS_URL>`.
3. **Render Free-Plan Cold Starts (`render.yaml` `plan: free`):** Idle spin-down recovery (`30–50+` seconds) can exceed `api/crawler-report.ts`'s `8,000 ms` upstream timeout on the first post-idle social preview request.
4. **Process-Local In-Memory State:** `DailySpendTracker`, `express-rate-limit` `MemoryStore`, and `OgImageCache` require single-instance Render execution unless backed by Redis later.

---

## 5. Recommended Next Actions (To Unblock Live Verification)

1. Configure your GitHub remote (`git remote add origin <repo-url>`), commit reviewed working-tree updates when ready, and push `main` so GitHub Actions CI passes on remote commits.
2. Provision Supabase (`001_init_meterline.sql`), verify Resend sender DNS (`SPF`/`DKIM`), deploy Render API (`render.yaml`), deploy Vercel frontend (`vercel.json` with Render `VITE_API_BASE_URL` & `PUBLIC_API_URL`), and redeploy Render with Vercel `CORS_ORIGIN` & `PUBLIC_APP_URL` per [DEPLOYMENT.md](DEPLOYMENT.md) and [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md).
3. Record the live `<VERCEL_HTTPS_URL>` and `<RENDER_HTTPS_URL>` cleanly and re-run Phase 6D Task 3 live smoke checks #1–#10 using an explicitly authorized test email recipient.
