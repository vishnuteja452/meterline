# Meterline — Phase 6B Task 1 Final Correction Review (`PHASE_6B_TASK_1_FINAL_REVIEW.md`)

**Branch:** `main`  
**HEAD Commit:** `0273c1a` (`chore(phase-6a): add CI and production deployment configuration`)  
**Scope:** Documentation-only final correction pass for Phase 6B Task 1. Zero source-code, pricing-catalog, test-suite, CI/deployment, or Git-commit changes were made.

---

## 1. Files Modified / Created in This Pass

| File | Action | Status |
| :--- | :--- | :--- |
| `UNIT_ECONOMICS.md` | Modified | Fixed weighted blended CAC math & reproducible 18-month churn/acquisition arithmetic |
| `LANDING_COPY.md` | Modified | Updated hero H1 headline & added explicit non-guarantee / eval-set & catalog-vs-invoice disclosures |
| `METRICS.md` | Modified | Separated pivot-threshold denominators (`>= 200` high-savings vs. `>= 200` overall) & tightened to `<= 500` words |
| `RETRO.md` | Modified | Rewrote Q1–Q5 (`150–400` substantive words each) grounded in git/code evidence, Antigravity + ChatGPT disclosure, & proposed ratings marked awaiting personal confirmation |
| `PHASE_6B_TASK_1_FINAL_REVIEW.md` | Created | Final correction summary, word-count audit, unit-economics verification, and open items |
| `GTM.md` | Unchanged | Preserved (`raw=575`, `prose=552`) |
| `CUSTOMER_CONVERSATIONS.md` | Unchanged | Preserved (`0/3` pending interviews; zero fabricated interviews/quotes) |
| `CUSTOMER_INTERVIEW_GUIDE.md` | Unchanged | Preserved |

---

## 2. Exact Corrections Applied

### A. `UNIT_ECONOMICS.md`
1. **Weighted Blended CAC Derivation (`$300`):** Added explicit assumed channel mix and weighted arithmetic aligned with `GTM.md` planning assumptions (`10% × $150 = $15` Direct Founder Outreach + `50% × $250 = $125` Organic Community/Show HN/Reddit/Discord + `40% × $400 = $160` `/r/:shareId` Share Loop & CTA = **`$300` weighted blended CAC**). Labeled all channel weights and CAC figures as illustrative planning assumptions.
2. **Reproducible 18-Month Churn & Acquisition Math (`1.5%` Monthly Churn):** Replaced the unexplained `202` gross customers figure with exact discrete geometric compounding math:
   - Target ARR: **`$1,000,000`** (`$83,333/month` MRR) from Meterline net spread/fee revenue (**`$500/month` ARPA = `$6,000/year`**; pass-through customer LLM spend excluded).
   - Required active accounts at Month 18: `$1,000,000 / $6,000 = 167` active accounts (`$1,002,000` ARR).
   - Cumulative retention multiplier at `1.5%` monthly churn over `18` months: $\sum_{t=0}^{17} (1 - 0.015)^t = \frac{1 - 0.985^{18}}{0.015} \approx 15.879$.
   - Solving $N \ge 167 / 15.879$ yields **`10.6` gross new customers/month** (**`190` gross customers closed**), resulting in **`168` active customers at Month 18** (**`$1,008,000` target ARR**) after **`22` churned accounts** (`190 - 168 = 22`).
   - Required funnel volume at `2.0%` report-to-paying conversion (`10% × 20%`): **`9,500` saved reports** (`~528/month`) and **`950` booked calls** (`~53/month`).

### B. `LANDING_COPY.md`
1. Replaced hero headline `"Cut your LLM API bill without risking quality."` with the exact 7-word headline: **`# Find LLM savings while respecting quality requirements.`**
2. Clarified across the Value Pillars (`Quality Tiers + Top-3 Alternatives`) and FAQ #2 (`"How accurate is this?"`) that Meterline does **not** guarantee production output quality or automatically evaluate a team's prompts—tier placements rely on task suitability and public benchmarks/docs, and teams must validate recommended models against their own evaluation sets.
3. Preserved pricing verification date **`2026-12-16`** and explicitly distinguished verified public catalog list prices (`PRICING_SOURCES.md`) from actual customer invoices (which may reflect negotiated discounts, failed retries, system prompts, or rate-tier differences).

### C. `METRICS.md`
1. Resolved conflicting denominators in Section 4 (`Proposed Pivot Thresholds`) into two unambiguous decision rules:
   - **Rule A — Report-to-Lead Pivot (Denominator: `>= 200` qualifying high-savings calculations):** If `high_savings_lead_conv < 5%` (`< 10` qualified leads out of `>= 200` runs with `savings > $1,000/month` and non-withheld pricing), revise the post-result value proposition and CTA.
   - **Rule B — Spend-Mix Pivot (Denominator: `>= 200` total completed `POST /api/calculate` runs):** If `< 15%` (`< 30 / 200`) across all savings tiers exceed `$500/month` current spend, shift top-of-funnel channels/intake toward OpenAI/Anthropic billing CSV import.
2. Preserved explicit disclosure separating existing Supabase PostgreSQL tables (`public.leads`, `public.public_reports`) from proposed unimplemented analytics counters (`calculation_completed`, `intake_completed`, `share_link_copied`), and trimmed copy so total words stay strictly within `200–500` under both raw and prose counts.

### D. `RETRO.md`
Rewrote all five sections cleanly inside **`150–400` substantive words** per answer (grounded solely in repository evidence `BUILD_LOG.md`, `PROMPTS.md`, `TESTS.md`, and commits `d86d12d`–`0273c1a`):
1. **Q1:** Phase 5 concurrent `POST /api/leads` race + weak ETag / `max-age` caching bug resolved via `report_hash`, `UNIQUE (email_normalized, report_hash)`, PostgreSQL transactional RPCs (`create_or_reuse_lead_report`, `claim_lead_email_dispatch`), `app.disable('etag')`, `Cache-Control: no-store`, and `OgImageCache.invalidateByShareId()`.
2. **Q2:** Architectural shift from application-level SELECT-then-insert deduplication and permissive public caching/custom workload names toward database-level transactional locks, neutral `Workload 1` / `Workload 2` labels, strict `no-store` responses, and `pricingAsOf` / empty `modelId: ''` safety.
3. **Q3:** `PROMPTS.md` + `workloadIntakePrompt.ts` (`v1.0.0`) evolution showing the breaking partial-metric/informal-name input fixed via dynamic catalog injection and deterministic `validateAndNormalizeIntakeOutput()` `missingFields` + `uncertainFields` enforcement.
4. **Q4:** Explicitly discloses both **Antigravity** and **ChatGPT** tool usage across implementation and code review, detailing the Phase 4 `apps/web/src/lib/storage.ts` `sanitizeRestoredRow()` defect (silently replacing stale/mismatched `modelId`s with the first catalog entry for that provider) caught during review and verified via `storage.test.ts` and `MeterlineApp.test.tsx`.
5. **Q5:** Presents proposed draft self-ratings (**Discipline: 9/10**, **Code quality: 8/10**, **Design sense: 7/10**, **Problem-solving: 8/10**, **Product thinking: 8/10**) explicitly marked as **proposed draft ratings awaiting developer personal confirmation**, paired with `[USER INPUT REQUIRED: ...]` markers on all five sections.

---

## 3. Verified Word Counts & Format Compliance

| Document / Section | Assignment Constraint | Raw Whitespace Count | Prose / Substantive Count | Status |
| :--- | :--- | :---: | :---: | :---: |
| `GTM.md` | `300–700` words | `575` | `552` | Pass |
| `UNIT_ECONOMICS.md` | `300–700` words | `696` | `637` | Pass |
| `LANDING_COPY.md` H1 | `<= 10` words | `7` (`Find LLM savings while respecting quality requirements.`) | `7` | Pass |
| `LANDING_COPY.md` Subheadline | `<= 25` words | `21` | `21` | Pass |
| `METRICS.md` | `200–500` words | `431` | `407` | Pass |
| `CUSTOMER_CONVERSATIONS.md` | `3 × 150–300` words when completed | `549` *(template + log)* | `491` | Pending (`0/3` interviews) |
| `RETRO.md` Q1 | `150–400` words | `200` *(incl. marker)* | `173` *(excl. marker)* | Pass (awaiting confirmation) |
| `RETRO.md` Q2 | `150–400` words | `185` *(incl. marker)* | `166` *(excl. marker)* | Pass (awaiting confirmation) |
| `RETRO.md` Q3 | `150–400` words | `214` *(incl. marker)* | `188` *(excl. marker)* | Pass (awaiting confirmation) |
| `RETRO.md` Q4 | `150–400` words | `191` *(incl. marker)* | `171` *(excl. marker)* | Pass (awaiting confirmation) |
| `RETRO.md` Q5 | `150–400` words | `235` *(incl. marker)* | `219` *(excl. marker)* | Pass (awaiting confirmation) |

---

## 4. Remaining Personal Confirmations Required (`RETRO.md`)

All five `[USER INPUT REQUIRED: ...]` markers remain intact in `RETRO.md` and require the developer's direct confirmation or personal edits before final assignment submission:
- **Q1:** Confirm whether the Phase 5 race/caching issue was personally the hardest bug debugged and note any additional manual debugging hypotheses.
- **Q2:** Confirm the narrative of reversing app-side deduplication and permissive caching as a personal architectural trade-off decision.
- **Q3:** Optionally paste any earlier live LLM failure sample tested before `v1.0.0` prompt reconciliation was added.
- **Q4:** Confirm which parts of code review or official pricing verification you cross-checked manually between Antigravity and ChatGPT.
- **Q5:** Confirm, accept, or adjust the five proposed draft self-ratings (`Discipline 9/10`, `Code quality 8/10`, `Design sense 7/10`, `Problem-solving 8/10`, `Product thinking 8/10`) as your personal self-assessment.

---

## 5. Remaining Uncompleted Assignment Deliverables

1. **Genuine Customer Interviews (`CUSTOMER_CONVERSATIONS.md`):** Currently **`0/3`** completed interviews. Three real 10–15 minute discovery conversations (each 150–300 words with required fields and three direct quotes) must be conducted and logged after real calls.
2. **Production Deployment & Live Verification:** Phases 6A CI/deployment config (`vercel.json`, `render.yaml`, `api/crawler-report.ts`) is committed locally on `main` (`0273c1a`), but live Vercel/Render/Supabase/Resend deployment and live smoke verification remain pending.
3. **Final Submission Media & Commit:** Demo video, final desktop/mobile screenshots from the deployed build, and final Git commit once Phase 6B documentation and interviews are complete.
