# Meterline — Phase 5 Security & Reliability Audit Review (`PHASE_5_REVIEW.md`)

**Status:** Phase 5 implemented, security/reliability audited, and verified locally (`npm.cmd run build`, `npm.cmd run typecheck`, `npm.cmd test` all pass with exit code `0`). No Git commit has been created yet; Phase 6 has not started.

---

## 1. Security & Reliability Audit Findings and Fixes

| Audit Area | Initial Risk Found | Implemented Fix |
| :--- | :--- | :--- |
| **1. Public report privacy** | `reportSanitizer.ts` kept user-entered `workloadName` and `workloadId` verbatim inside `sanitized_payload`, leaking custom project/client names onto public JSON and `/r/:shareId` UI. | `buildSanitizedPublicReportPayload()` now replaces `workloadId` with `workload-1`, `workload-2` and `workloadName` with `Workload 1`, `Workload 2`. `SanitizedPublicReportPayloadSchema` strictly validates this 1-based neutral format and `.strict()` rejects extra keys or PII. Both `ogImageService.ts` and `/r/:shareId` HTML use only aggregate summary figures and `pricingAsOf`. |
| **2. Concurrent duplicate submissions** | Two concurrent `POST /api/leads` requests could both pass `findReusableLeadReport()` before either committed, creating two separate `public_reports` rows and dispatching two emails (plus risking an orphan report if lead creation failed). | Added `report_hash` + `CONSTRAINT uq_leads_email_report_hash UNIQUE (email_normalized, report_hash)` on `public.leads`, plus PostgreSQL transactional RPC `create_or_reuse_lead_report(...)` using `pg_advisory_xact_lock` + `FOR UPDATE` row locks. Report + lead creation now commits or rolls back atomically in one Postgres transaction (zero orphans) and concurrent callers share the single canonical `shareId`. |
| **3. Email failure, retry & concurrent sends** | Failed Resend calls left `email_sent = false` without an explicit retry endpoint or DB-level concurrent send lock; two overlapping requests could still invoke Resend simultaneously. | Added email dispatch lease columns (`email_dispatch_status`, `email_dispatch_started_at`, `email_attempt_count`) and atomic RPC `claim_lead_email_dispatch(...)` with a 120s stale lease. Added rate-limited `POST /api/leads/retry-email` (matching both `shareId` and `emailNormalized`) and frontend **Retry Email Delivery** button. Email logs emit only 8-char `shareId` prefixes. |
| **4. Expiry, revocation & caching** | Public JSON, `/r/:shareId` HTML, and `og.png` emitted `Cache-Control: public, max-age=... stale-while-revalidate=...` and weak Express ETags, allowing CDNs/browsers to serve stale responses after revocation or expiration. | Added `app.disable('etag')`, forced `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` + `Pragma: no-cache` on all three public surfaces (`GET /api/reports/:shareId`, `GET /api/reports/:shareId/og.png`, `GET /r/:shareId`), and called `ogCache.invalidateByShareId()` whenever a report is missing, expired, or revoked. |

---

## 2. Files Created and Modified

### Created Files
- `supabase/migrations/001_init_meterline.sql` — Tables `public.public_reports` and `public.leads`, constraints (including `uq_leads_email_report_hash`), RLS policies enabled, transactional `create_or_reuse_lead_report(...)`, and atomic `claim_lead_email_dispatch(...)` RPC functions (restricted to `service_role`).
- `packages/shared/src/schemas/report.ts` — `ShareIdSchema`, `LeadEmailSchema`, `normalizeEmailAddress()`, `CreateLeadRequestSchema`, `SanitizedWorkloadCostBreakdownSchema`, `.strict()` `SanitizedPublicReportPayloadSchema`, `PublicReportResponseSchema`, `EmailDeliveryStatusSchema` (including `'in_progress'`), `CreateLeadResponseSchema`, `RetryLeadEmailRequestSchema`, and `RetryLeadEmailResponseSchema`.
- `apps/api/src/services/reportSanitizer.ts` — `generateShareId()`, neutral-label `buildSanitizedPublicReportPayload()`, and SHA-256 `computeCanonicalReportHash()`.
- `apps/api/src/services/persistenceService.ts` — `PersistenceError`, `ReportPersistenceRepository`, and `createSupabaseReportRepository()` invoking Supabase transactional RPCs + allowlisted public column reads.
- `apps/api/src/services/emailService.ts` — `buildReportEmailContent()` and `createResendEmailService()` with injectable `ResendEmailSender`.
- `apps/api/src/services/ogImageService.ts` — Pure-TypeScript `node:zlib` `1200x630` PNG renderer (`renderReportOgPng()`) and bounded `OgImageCache` with `invalidateByShareId()`.
- `apps/api/src/routes/leads.ts` — `POST /api/leads` and `POST /api/leads/retry-email`.
- `apps/api/src/routes/reports.ts` — `GET /api/reports/:shareId`, `GET /api/reports/:shareId/og.png`, and crawler-readable `GET /r/:shareId` with `no-store` caching headers.
- `apps/web/src/features/results/LeadCaptureCard.tsx` — Lead form, consent, shareable link display, copy button, and **Retry Email Delivery** action.
- `apps/web/src/features/reports/PublicReportPage.tsx` — Read-only `/r/:shareId` report view with neutral workload headings and `400`/`404`/`410` error states.
- `packages/shared/src/__tests__/report.test.ts` — 4 shared schema & strict sanitization tests.
- `apps/api/src/__tests__/leadsAndReports.test.ts` — 7 end-to-end API, concurrency, retry, privacy, revocation/cache, and Supabase RPC unit tests.
- `apps/web/src/__tests__/Phase5LeadAndPublicReport.test.tsx` — 2 frontend lead/retry/copy-link and public `/r/:shareId` route tests.

### Modified Files
- `packages/shared/src/schemas/index.ts`, `apps/api/package.json`, `package-lock.json`, `apps/api/src/config/env.ts`, `.env.example`
- `apps/api/src/middleware/errorHandler.ts`, `apps/api/src/app.ts` (`app.disable('etag')`, `leadLimiter`, `ogCache` wired to metadata router)
- `apps/api/src/__tests__/intake.test.ts`
- `apps/web/src/services/apiClient.ts` (`submitLeadReport`, `fetchPublicReport`, `retryLeadEmail`)
- `apps/web/src/hooks/useMeterlineApp.ts`, `apps/web/src/features/results/ResultsDashboard.tsx`, `apps/web/src/App.tsx`
- `ARCHITECTURE.md`, `README.md`, `TESTS.md`, and `BUILD_LOG.md`

---

## 3. Database Constraints & Idempotency Approach

- **`public.leads`** enforces both `UNIQUE (email_normalized, report_id)` and `UNIQUE (email_normalized, report_hash)`.
- **`public.create_or_reuse_lead_report(...)`** runs inside a single PostgreSQL transaction:
  1. Acquires `pg_advisory_xact_lock(hashtext(p_email_normalized || ':' || p_report_hash))` and locks any matching row (`FOR UPDATE`).
  2. If an active, non-expired report already exists for `(email_normalized, report_hash)`, returns `{ duplicate_reused: true }` without inserting a second report row.
  3. If the previously linked report expired or was revoked, inserts a fresh active `public_reports` row and re-points the existing `leads` row atomically (`email_dispatch_status = 'pending'`).
  4. If no lead exists, inserts `public.public_reports` and `public.leads` in the same transaction so any constraint error rolls back both inserts with zero orphan reports.
- **Limitation**: In-memory rate-limit counters (`express-rate-limit`) and `OgImageCache` remain per-process; the database RPC and unique constraints handle cross-replica persistence/email idempotency once connected to live PostgreSQL.

---

## 4. Email Retry Strategy

- Every Resend dispatch (`POST /api/leads` and `POST /api/leads/retry-email`) must first acquire `public.claim_lead_email_dispatch(p_lead_id, p_now, p_stale_before)`.
- Only rows with `email_sent = false` and `email_dispatch_status IN ('pending', 'failed')` (or stalled `'sending'` older than 120 seconds) transition to `'sending'`.
- Concurrent callers see `'in_progress'` (`emailSent: false`) or `'already_sent'` (`emailSent: true`) without invoking Resend again.
- `POST /api/leads/retry-email` requires matching both `shareId` and `email` (plus active/non-expired/non-revoked status) and never creates duplicate `leads` or `public_reports` rows.
- Logs emit only `[meterline-email] shareId=<8-char-prefix> status=...`; zero email addresses, company names, private workload names, or secrets are logged.

---

## 5. Privacy Guarantees & Limitations

- **Guarantees**: Public JSON (`GET /api/reports/:shareId`), HTML metadata (`GET /r/:shareId`), and PNG preview (`GET /api/reports/:shareId/og.png`) expose only neutral labels (`Workload 1`, `Workload 2`), model/tier pricing metrics, assumptions, warnings, and `pricingAsOf`. Emails, company names, roles, consent flags, internal DB UUIDs, and client workload names/IDs are excluded and blocked by Zod `.strict()` validation.
- **Limitation**: Live PostgreSQL and Resend network behavior is verified here against mocked transactional repository and mocked `ResendEmailSender` adapters rather than live external Supabase/Resend accounts (credentials not provisioned in this workspace).

---

## 6. Automated Test Results

Executed `npm.cmd test` cleanly across all workspaces after final edits (**12 test files, 72 passing tests, 0 failed, 0 skipped**):

- **`@meterline/shared`** (`4` files, `32` tests passed):
  - `smoke.test.ts` (2), `pricing.test.ts` (4), `calculator.test.ts` (22), `report.test.ts` (4)
- **`@meterline/api`** (`4` files, `25` tests passed):
  - `health.test.ts` (1), `calculate.test.ts` (5), `intake.test.ts` (12), `leadsAndReports.test.ts` (7)
- **`@meterline/web`** (`4` files, `15` tests passed):
  - `App.test.tsx` (1), `storage.test.ts` (4), `MeterlineApp.test.tsx` (8), `Phase5LeadAndPublicReport.test.tsx` (2)

*(All database, Resend, and `fetch` interactions run under mocked adapters; live Supabase and Resend connectivity remains to be verified in deployment.)*

---

## 7. Build & Typecheck Results

- `npm.cmd run build` — **Exit 0** (`@meterline/shared`, `@meterline/api`, `@meterline/web`).
- `npm.cmd run typecheck` — **Exit 0** across all 3 workspaces.

---

## 8. Remaining Unresolved Risks / Manual Setup Required

1. Apply [supabase/migrations/001_init_meterline.sql](file:///c:/Users/admin/OneDrive/Desktop/meterline/supabase/migrations/001_init_meterline.sql) to live Supabase PostgreSQL so `create_or_reuse_lead_report` and `claim_lead_email_dispatch` exist in production.
2. Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `PUBLIC_APP_URL`, and `PUBLIC_API_URL` in deployment environments.
3. Route social crawler traffic for `/r/:shareId` to the backend metadata handler in production deployment routing while browsers load the SPA.
4. Note: `rate-limit` counters and `DailySpendTracker` are still process-local in-memory stores for single-instance deployment.
