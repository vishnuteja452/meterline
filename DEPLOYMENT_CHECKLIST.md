# Meterline — Operator Production Deployment Checklist (`DEPLOYMENT_CHECKLIST.md`)

> **Hosting Architecture:** **Vercel-Only (`https://meterline-iota.vercel.app`) + Supabase (`aqjvmbhrjjvvaxlybmew`)**. Render is not used. Never commit `.env` files or expose backend secrets (`SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, LLM keys) with a `VITE_` prefix.

---

## 1. Environment Variable Checklist (Vercel Project `prj_7BxxFIsKoBUn3MxpOrhB0DNqj2qS`)

| Variable | Target | Required? | Source / Format |
| :--- | :--- | :---: | :--- |
| `NODE_ENV` | Auto (Vercel) | Auto | Provided automatically by Vercel (`--include=dev` in `vercel.json` protects `npm ci`) |
| `SUPABASE_URL` | Vercel Server Env | Yes | `https://aqjvmbhrjjvvaxlybmew.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel Sensitive Env **only** | Yes (Persistence) | `<SUPABASE SETTINGS -> API -> service_role secret>` |
| `PUBLIC_APP_URL` | Vercel Server Env | Yes | `https://meterline-iota.vercel.app` |
| `PUBLIC_API_URL` | Vercel Server Env | Yes | `https://meterline-iota.vercel.app` |
| `CORS_ORIGIN` | Vercel Server Env | Yes | `https://meterline-iota.vercel.app` *(wildcard `*` rejected)* |
| `VITE_API_BASE_URL` | Client Build Env | **Leave UNSET** | Empty in Vercel Prod so `apps/web` uses same-origin `/api/*` |
| `REPORT_DEFAULT_TTL_DAYS` | Vercel Server Env | Optional | `90` (`0` = non-expiring) |
| `LLM_PROVIDER` / `LLM_MODEL` | Vercel Server Env | Optional | `openai` / blank default (`gpt-4o-mini`, `claude-haiku-4-5`, `gemini-2.5-flash`) |
| `LLM_DAILY_SPEND_CAP_USD` | Vercel Server Env | Optional | `5` (`<= 5` USD; process-local admission guard) |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | Vercel Sensitive Env **only** | Optional (`/api/intake`) | `<LLM PROVIDER CONSOLE>` *(manual calculation works without keys)* |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Vercel Sensitive Env **only** | Blocked until DNS verified | `<RESEND DASHBOARD>` *(marked BLOCKED until domain verified)* |

> **Strict Security Check:** Confirm none of `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, or `OPENAI_API_KEY`/`ANTHROPIC_API_KEY`/`GEMINI_API_KEY` use `VITE_` or appear in `apps/web/dist/assets/*.js`.

---

## 2. Deployment Order Checkboxes

- [x] **0. Pre-flight Git & CI:** Local `npm run build`, `npm run typecheck` (including `typecheck:crawler`), and `npm test` pass cleanly; pushed to `main` (`https://github.com/vishnuteja452/meterline`).
- [x] **1. Supabase DB & Migrations:** Existing project `aqjvmbhrjjvvaxlybmew` provisioned (`ACTIVE_HEALTHY`); [001_init_meterline.sql](supabase/migrations/001_init_meterline.sql) and [002_revoke_rpc_anon_authenticated.sql](supabase/migrations/002_revoke_rpc_anon_authenticated.sql) applied & verified (`0` security advisor warnings).
- [x] **2. Vercel Server Env Configuration:** Non-secret URLs/defaults set + `SUPABASE_SERVICE_ROLE_KEY` configured as Sensitive server env (`production`, `preview`) in Vercel Project Settings → Environment Variables (`hiddenProductionEnvCount: 0`).
- [x] **3. Vercel Production Deploy:** Built from root `.` (`npm run build --workspace=@meterline/shared && npm run build --workspace=@meterline/api && npm run build --workspace=@meterline/web`), output `apps/web/dist`, `8` Node.js 26 ESM functions `api/*.ts` live (`dpl_BSmtb2cn5htynhqeCU8jpMLhn7iT` `READY`).
- [ ] **4. Resend Sender Verification (`BLOCKED`):** Add domain + `SPF`/`DKIM` DNS records in Resend, then save `RESEND_API_KEY` & `RESEND_FROM_EMAIL` in Vercel.

---

## 3. Live Post-Deployment Verification Checklist (`https://meterline-iota.vercel.app`)

- [x] **Health:** `GET https://meterline-iota.vercel.app/health` returns `200 OK` JSON with all 6 supported providers.
- [x] **No Localhost in Bundle:** Built client JS (`apps/web/dist/assets/*.js`) contains zero references to `localhost:4000`; UI requests hit same-origin `/api/*`.
- [x] **Deterministic Calculation (`POST /api/calculate`):** Valid workload request returns `200 OK` with accurate baseline/optimized costs, waterfall steps, and Top-3 alternatives.
- [x] **Intake Degradation (`POST /api/intake`):** Without LLM key configured, returns safe `503 LLM_NOT_CONFIGURED` so UI falls back cleanly to manual editing.
- [x] **Lead Capture & Supabase Persistence (`POST /api/leads`):** Returns `201 Created` + real `https://meterline-iota.vercel.app/r/<shareId>`; Supabase stores sanitized payload with neutral `Workload 1` labels (`emailStatus: 'not_configured'` while Resend is blocked; verified QA rows cleaned up afterward).
- [x] **Public Report Privacy & Invalid/Expired/Revoked States:**
  - `GET /api/reports/<shareId>` returns `200 OK` with zero PII, zero internal UUIDs, zero private workload names, and `Cache-Control: no-store`.
  - Unknown share IDs return `404`; malformed IDs return `400`; expired/revoked test reports return `410` immediately across `/api/reports/:shareId`, `/api/reports/:shareId/og.png`, and crawler `/r/:shareId`.
- [x] **Crawler Metadata & OG PNG:** `Slackbot-LinkExpanding 1.0`, `MicrosoftPreview/2.0`, and `Bluesky Cardyb/1.1` on `/r/<shareId>` return `200 OK` OG HTML pointing `og:image` to `https://meterline-iota.vercel.app/api/reports/<shareId>/og.png`; fetching `og.png` returns `200 OK` `image/png` (`17,549` bytes, valid PNG signature) with `no-store`.
- [ ] **Resend Email (`BLOCKED`):** Marked `BLOCKED` until authenticated Resend setup and verified sender DNS are complete.
