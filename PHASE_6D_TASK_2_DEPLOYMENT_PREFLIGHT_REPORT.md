# Meterline — Phase 6D Task 2 Production Deployment Preflight Report (`PHASE_6D_TASK_2_DEPLOYMENT_PREFLIGHT_REPORT.md`)

**Date:** `2026-12-17`  
**Branch:** `main`  
**Committed HEAD:** `0273c1a` (`chore(phase-6a): add CI and production deployment configuration`)  
**Live Deployment Status:** **NO LIVE DEPLOYMENT PERFORMED.** No Supabase database, Resend sender domain, Render web service, or Vercel deployment was created or contacted; no emails were sent; no production URLs were fabricated; nothing was committed or pushed.

---

## 1. Exact Files Inspected & Changed

### Inspected
- Docs & Reports: `README.md`, `DEPLOYMENT.md`, `DEPLOYMENT_CHECKLIST.md`, `PHASE_6C_TASK_1_DEPLOYMENT_AUDIT.md`, `PHASE_6C_TASK_2_FIX_REPORT.md`, `PHASE_6C_TASK_3_RELEASE_READINESS_REPORT.md`
- Deployment & CI Config: `vercel.json`, `render.yaml`, `.github/workflows/ci.yml`, `package.json`, `tsconfig.crawler.json`
- Migration & Backend Code: `supabase/migrations/001_init_meterline.sql`, `apps/api/src/config/env.ts`, `apps/api/src/app.ts`, `apps/api/src/index.ts`, `apps/api/src/services/persistenceService.ts`, `apps/api/src/services/emailService.ts`, `apps/api/src/services/reportSanitizer.ts`, `apps/api/src/routes/leads.ts`, `apps/api/src/routes/reports.ts`, `api/crawler-report.ts`
- Frontend Client: `apps/web/src/services/apiClient.ts`, `apps/web/src/App.tsx`, `apps/web/src/features/reports/PublicReportPage.tsx`

### Modified / Created in Phase 6D Task 2
| File | Action | Summary |
| :--- | :--- | :--- |
| `DEPLOYMENT.md` | Modified | Added verified Render/Vercel/Resend config specifications and the numbered 10-step operator production runbook marking every dashboard-supplied variable |
| `DEPLOYMENT_CHECKLIST.md` | Modified | Updated service env matrix (marking exact dashboard sources), step-by-step preflight checkboxes (Steps 0–8), smoke-test verification list, and rollback checklist |
| `PHASE_6D_TASK_2_DEPLOYMENT_PREFLIGHT_REPORT.md` | Created | Final deployment preflight verification report |

---

## 2. Verified Configuration Findings

1. **Supabase Setup (`supabase/migrations/001_init_meterline.sql`, `persistenceService.ts`, `reportSanitizer.ts`):**
   - Valid PostgreSQL 15+ migration enabling `pgcrypto`, creating `public.public_reports` (`share_id` 16–64 regex check, `report_hash` 64-hex check, summary USD checks, `status` check) and `public.leads` (`email_normalized` lowercase-trimmed check, `consent_granted = true`, `uq_leads_email_report`, `uq_leads_email_report_hash`), plus indexes.
   - `ENABLE ROW LEVEL SECURITY` active on both tables with zero public/anon policies; `create_or_reuse_lead_report` (`pg_advisory_xact_lock`, `FOR UPDATE`) and `claim_lead_email_dispatch` are `SECURITY DEFINER` with `REVOKE ALL ... FROM PUBLIC` and `GRANT EXECUTE ... TO service_role`.
   - Backend uses `SUPABASE_SERVICE_ROLE_KEY` exclusively (`persistSession: false`), selects allowlisted columns (`share_id, status, expires_at, created_at, sanitized_payload` — never internal `id` UUID or PII), and strips custom workload names into neutral `Workload 1` / `workload-1` labels.
2. **Render Setup (`render.yaml`, `apps/api/src/config/env.ts`, `apps/api/src/app.ts`, `index.ts`):**
   - Root `.`, Node `20.18.0`, Build `npm ci && npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/api`, Start `npm run start --workspace=@meterline/api` (`node dist/index.js` binding `env.PORT`), Health Check `/health`.
   - `NODE_ENV=production` enables `trust proxy = 1` and logs a startup warning if `localhost` stays in origin vars; `parseCorsOrigins()` + `isCorsOriginAllowed()` normalize trailing slashes, enforce strict `http:`/`https:`, reject `*`/paths/empty values, and compare normalized `Origin` headers; single-instance deployment required initially for in-memory rate limits (`MemoryStore`), `DailySpendTracker`, and `OgImageCache`.
3. **Vercel Setup (`vercel.json`, `api/crawler-report.ts`, `tsconfig.crawler.json`, `apiClient.ts`):**
   - Root `.`, Install `npm ci`, Build `npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/web`, Output `apps/web/dist`.
   - **Critical timing:** `VITE_API_BASE_URL` is embedded at Vite build time (`apiClient.ts` falls back to `http://localhost:4000` if missing), whereas `PUBLIC_API_URL` is read at runtime by `api/crawler-report.ts`. Render must deploy first so both Vercel vars receive `<RENDER_HTTPS_URL>` *before* Vercel builds.
   - Rule 1 (`has: user-agent`) proxies social crawlers (including `MicrosoftPreview`, `SkypeUriPreview`, `Bluesky Cardyb`, `Cardyb`, Slack, X, LinkedIn, Discord, WhatsApp, Telegram, Applebot, Meta) to `GET <PUBLIC_API_URL>/r/<shareId>` (`no-store`, `400`/`404`/`410`/`502`/`503` loop-safe handling); Rule 2 serves `/index.html` to browsers and Electron `Teams` WebViews on `/r/:shareId` refreshes cleanly.
4. **Resend Setup (`apps/api/src/services/emailService.ts`, `apps/api/src/routes/leads.ts`):**
   - Requires verified domain DNS (`SPF`/`DKIM`) and `Display Name <email@verified-domain>` (`RESEND_FROM_EMAIL`) + backend-only `RESEND_API_KEY`; sandbox senders restrict delivery strictly to the owner's Resend account email.
   - `claim_lead_email_dispatch` lease prevents duplicate concurrent sends; failed sends preserve the working `shareUrl` (`emailSent: false`, `emailStatus: 'failed'`) and allow safe retry via `POST /api/leads/retry-email` without duplicating DB rows.

---

## 3. Remaining Blockers

1. **Uncommitted Working-Tree Changes:** Phase 6B documentation and Phase 6C/6D fixes/runbooks exist in the local working tree and must be committed and pushed to `main` before deploying via GitHub.
2. **Unprovisioned External Services & Secrets:** Production Supabase (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, executed `001_init_meterline.sql`), verified Resend domain (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`), Render service URL, Vercel project URL, and optional LLM API key (`OPENAI_API_KEY`/`ANTHROPIC_API_KEY`/`GEMINI_API_KEY` for `/api/intake`) are not yet provisioned.
3. **Render Free-Plan Idle Cold Starts:** `render.yaml` (`plan: free`) cold starts (`30–50+` seconds) can fail the first post-idle social crawler fetch against `api/crawler-report.ts`'s `8,000 ms` timeout (`502`) unless an always-on backend is used or first-hit wake failures are accepted.

---

## 4. Exact 10-Step Operator Runbook & Smoke Checklist Summary

1. Provision Supabase + execute `supabase/migrations/001_init_meterline.sql` + verify RLS & `service_role` RPCs.
2. Verify Resend custom sender domain DNS (`SPF`/`DKIM`) + create `RESEND_API_KEY` and `RESEND_FROM_EMAIL`.
3. Create Render service at root `.` (`render.yaml`) with Supabase/Resend/optional-LLM secrets and temporary placeholder origins.
4. Deploy Render first, capture `<RENDER_HTTPS_URL>`, set `PUBLIC_API_URL=<RENDER_HTTPS_URL>`, and confirm `GET /health` returns HTTP `200`.
5. Create Vercel project at root `.` (`vercel.json`) and configure `VITE_API_BASE_URL=<RENDER_HTTPS_URL>` + `PUBLIC_API_URL=<RENDER_HTTPS_URL>` **before** triggering the Vercel build.
6. Deploy Vercel and capture `<VERCEL_HTTPS_URL>`.
7. Update Render `CORS_ORIGIN=<VERCEL_HTTPS_URL>` and `PUBLIC_APP_URL=<VERCEL_HTTPS_URL>`.
8. Redeploy/restart Render so production CORS and email/report links use `<VERCEL_HTTPS_URL>` with zero `localhost` warnings.
9. Run full post-deploy smoke checks (`GET /health`, browser DevTools network URL check, `/api/calculate`, optional `/api/intake`, `/api/leads` + Supabase `sanitized_payload` inspection, Resend inbox + retry test, `/r/:shareId` hard-refresh, `curl -A "Slackbot-LinkExpanding 1.0"` OG HTML + `og.png` check, `410` revocation test, and mobile Lighthouse `Perf >= 85` / `A11y >= 90` / `BP >= 90`).
10. Keep rollback ready (Vercel Deployment promote, Render deploy rollback, non-destructive Supabase `status = 'revoked'` row update).

---

## 5. Final Validation Output (Observed Local Run on `2026-12-17`)

- **`npm.cmd run build`:** Exit `0` (`@meterline/shared` → `@meterline/api` → `@meterline/web`; Vite bundle `dist/assets/index-CrWf8jWQ.js` `869.61 kB`, `242.39 kB` gzip).
- **`npm.cmd run typecheck`:** Exit `0` (`@meterline/shared`, `@meterline/api`, `@meterline/web`, and `typecheck:crawler` via `tsconfig.crawler.json`).
- **`npm.cmd test`:** Exit `0` — **`80` passed, `0` failed, `0` skipped across `14` Vitest files** (`32` in `@meterline/shared`, `33` in `@meterline/api`, `15` in `@meterline/web`).
