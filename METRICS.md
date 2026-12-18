# Meterline — Product Metrics & Measurement Plan (`METRICS.md`)

> **Instrumentation Disclosure:** Client-side analytics SDKs are **not implemented yet** in Phases 1–6A. Today, only Supabase PostgreSQL tables (`public.leads`, `public.public_reports`) and non-PII email status logs exist. Event pipelines and thresholds below are **proposed instrumentation and decision rules**, not observed data.

---

## 1. North Star Metric (NSM)
**Weekly Qualified High-Savings Leads Created:** Count of unique `(email_normalized, report_hash)` leads saved per week (`POST /api/leads` returning `201`) where verified non-withheld modeled monthly savings exceed **`\$1,000/month`**.

- **Why This Beats DAU, Page Views, or Signups:** Engineering leads audit LLM bills periodically—not daily—so **DAU** fits poorly for a diagnostic product. Page views and generic signups ignore realized savings. Because Meterline requests email only *after* showing results, saved `>\$1,000/month` reports confirm delivered value and commercial intent.

---

## 2. Three Input Metrics Driving the North Star

1. **Completed Calculation Rate (`calc_completion_rate`):**
   - *Formula:* `count(POST /api/calculate 200 responses) / count(sessions starting builder or intake)`.
   - *Why it drives NSM:* Tracks whether users overcome token-estimation friction (`POST /api/intake` or manual entry) to view results.
2. **High-Savings Calculation Share (`high_savings_calc_share`):**
   - *Formula:* `count(completed calculations with savings > $1,000/mo, non-withheld pricing) / count(completed calculations)`.
   - *Why it drives NSM:* Measures channel-audience fit for sufficiently large LLM workloads.
3. **High-Savings Report-to-Lead Conversion Rate (`high_savings_lead_conv`):**
   - *Formula:* `count(new POST /api/leads 201 with savings > $1,000/mo) / count(high-savings completed calculations)`.
   - *Why it drives NSM:* Measures trust in waterfall accuracy, privacy, and `/r/:shareId` sharing.

---

## 3. Instrumentation Priorities (Implemented vs. First to Add)

- **Already Implemented (`persistenceService.ts`):**
  - `public.public_reports`: `summary_current_monthly_usd`, `summary_monthly_savings_usd`, `pricing_as_of`, `status`, `created_at`.
  - `public.leads`: unique `(email_normalized, report_hash)`, `monthly_ai_spend_band`, `email_sent`, `email_dispatch_status`, `email_attempt_count`, `created_at`.
- **Priority 1 (Add First):** Emit two PII-free backend counters (`calculation_completed` with `savingsBucket` + `hasWithheldPricing`, and `intake_completed` with `status`) so denominators for **Completed Calculation Rate** and **Report-to-Lead Conversion Rate** pair cleanly with `public.leads`.
- **Priority 2:** Log `share_link_copied` and `/r/:shareId` view counts without PII or custom workload names.

---

## 4. Proposed Pivot Thresholds (Decision Rules)
- **Observation Window:** First **30 days** post-launch *(proposed rule, not historical evidence; requires Priority 1 counters first)*.
- **Rule A — Report-to-Lead Pivot (Denominator: `>= 200` qualifying high-savings calculations):** Across **`>= 200` qualifying high-savings runs** (`savings > \$1,000/month`, non-withheld pricing), if **`high_savings_lead_conv < 5%`** (`< 10` qualified leads), revise the post-result report value proposition and lead/share CTA before scaling outreach.
- **Rule B — Spend-Mix Pivot (Denominator: `>= 200` completed calculations overall):** Across **`>= 200` total `POST /api/calculate` runs** (all savings tiers), if **`< 15%`** (`< 30 / 200`) exceed **`\$500/month` current spend**, pivot acquisition channels and intake toward OpenAI/Anthropic billing CSV import.
