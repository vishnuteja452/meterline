# Meterline — Phase 6B Task 1 Review Package (`PHASE_6B_TASK_1_REVIEW.md`)

---

# Part 1 — Complete Document Contents (Verbatim)

## 1. `GTM.md`

````markdown
# Meterline — Go-To-Market Strategy (`GTM.md`)

> **Honest Context & Labeling:** Meterline's core calculator, verified pricing catalog, plain-English intake, lead capture, and shareable public report flows are implemented and locally tested (Phases 1–6A), while live deployment and customer discovery conversations are still pending. All market positioning hypotheses, pricing tiers, and acquisition targets below are **unvalidated strategic hypotheses** until tested with real buyers.

---

## 1. Product Capabilities Today vs. Future Roadmap

### Implemented Today (Source of Truth: Phases 1–6A)
- **Verified Multi-Provider Catalog:** 23 models across 6 providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`) documented in `PRICING_SOURCES.md` (`2026-12-16` snapshot, with deterministic `pricingAsOf` support for time-bound promotions like `gemini-3.8-flash`).
- **Two Workload Input Modes:** Manual multi-workload builder (persisted locally in browser `localStorage`) and optional backend plain-English LLM extraction (`POST /api/intake`) with mandatory human review of `missingFields`, `inferredFields`, `uncertainFields`, and ambiguous model IDs.
- **Non-Double-Counting Waterfall Engine:** Sequential deterministic math across (1) quality-constrained model substitution (`must_stay_frontier`, `good_enough`, `cheapest_that_works`), (2) easy-traffic routing, (3) prompt caching, (4) Batch API eligibility, and (5) Meterline's assumed flat 20% committed-capacity scenario (`isAssumedDiscount: true`).
- **Honest Verification Flags:** Distinguishes `verified_request_level` math from `estimate_uniform_assumption`, `estimate_explicit_threshold_split`, and `withheld_unverified_pricing` (e.g., unverified >272K context cutoffs).
- **Privacy-Safe Shareable Reports & Email:** Stores private leads (`public.leads`) separately from sanitized public reports (`public.public_reports`, stripping email, company, role, internal UUIDs, and custom workload names into neutral `Workload 1` / `Workload 2` labels) with `/r/:shareId` views, `1200x630` OG PNG cards, and Resend email delivery/retry.

### Planned / Not Yet Implemented
- Automated live billing API / CSV invoice ingestion from provider consoles.
- Organization logins, persistent team workspaces, or automated Slack/email price-drop alert jobs (currently the `"Tell me when prices drop for my stack"` flow captures lead preferences rather than running a scheduled watcher).
- Direct Meterline committed-capacity procurement or routing proxy gateway runtime.

---

## 2. Target Customer Segments

1. **AI-Native Startups & Seed–Series B Engineering Teams (Primary Wedge):**
   - Running 1–10 LLM workloads in production (chatbots, ticket classification, RAG QA, code assistants, summarization pipelines) with monthly spend roughly between \$500 and \$25,000/month.
   - Often launched quickly on flagship models (`gpt-6.3-astra`, `claude-opus-5-5`, `gemini-4-carbon`) and lack dedicated FinOps staff to track context cliffs, cache hit ratios, or model tier updates.
2. **Product & Platform Leads Evaluating Cross-Provider Spend (Secondary):**
   - Need an objective, shareable executive artifact (`/r/:shareId`) showing CFOs/founders realistic savings ranges without uploading proprietary prompt logs or internal project names.
3. **Mid-Market / SaaS Engineering Organizations (\$10k–\$100k+/mo Spend):**
   - Potential future buyers for automated monitoring or committed-capacity negotiation if savings estimates (> \$1,000/mo savings banner) validate demand.

---

## 3. Initial Ideal Customer Profile (ICP)

- **Role:** CTO, VP/Head of Engineering, Founding Engineer, or Staff AI/Platform Engineer owning the monthly OpenAI/Anthropic/Gemini invoice.
- **Company Size:** 5–80 employees building an AI-powered B2B or consumer SaaS workflow.
- **Behavior Trigger:** Monthly LLM bill recently jumped (scaling user volume, hitting >100K/`272K` context cliffs, or expanding agentic steps) and leadership asked for a cost audit before renewing budget.
- **Why Meterline Fits:** Zero-login calculator gives defensible numbers in <3 minutes, respects quality tiers (`must_stay_frontier` never recommends `economy` downgrades), and generates a clean shareable link without sharing company/workload secrets publicly.

---

## 4. Customer Pain Points (Hypotheses to Validate in Interviews)

1. **Spreadsheet Fragility & Outdated Rates:** Engineers copy rates into one-off Google Sheets that quickly go stale and ignore cache writes, batch exclusions (e.g., Together AI serverless chat vs. DeepSeek off-peak windows), or context cliffs.
2. **Inflated "Up to 90% Off!" Savings Claims:** Naive calculators sum percentage discounts independently (`downgrade % + cache % + batch %`), producing impossible >95% projections that engineering leaders reject on sight.
3. **Quality-Fear Paralysis:** Teams stay on expensive flagship models because generic price comparisons ignore task-specific suitability (e.g., `ministral-3-3b` failing multi-step tool calling).
4. **Inability to Share Benchmarks Internally/Externally Cleanly:** Forwarding raw billing CSVs or internal workload descriptions risks exposing customer/project details.

---

## 5. Positioning, Differentiation & Competitor Alternatives

### Core Positioning Statement
> Meterline is a transparent, deterministic LLM cost optimizer that turns plain-English workload descriptions or structured specs into a non-double-counted savings roadmap across 6 major providers—complete with task-quality guardrails and PII-free shareable reports.

### Alternative Solutions & Trade-offs
- **Provider Pricing Pages & Ad-hoc Spreadsheets:** Accurate per provider if manually maintained, but slow to compare 23 models across 6 vendors and prone to double-counting caching + batching + routing.
- **LLM Observability / Gateway Platforms (e.g., Helicone, Portkey, LiteLLM Proxy):** *(General category observation; no unverified competitor pricing claims made.)* Gateways require SDK/proxy integration in the live inference path to measure traffic, creating adoption friction before a team even knows whether meaningful savings exist. Meterline works pre-integration with zero SDK changes.
- **Manual Consulting / Cloud FinOps Reviews:** High-touch and slow turnaround compared to an instant self-serve deterministic model + top-3 per-workload downgrade matrix.

---

## 6. Initial Acquisition Channels & Launch Strategy

1. **Developer & AI Founder Communities (Organic, Zero Paid CAC):**
   - Launch on Hacker News (`Show HN`), relevant engineering subreddits, Indie Hackers, and TypeScript/AI builder Discords focusing on the **open pricing transparency + non-double-counting waterfall methodology** (`PRICING_SOURCES.md` + `MODEL_TIERS.md`).
2. **Shareable Report Loop (`/r/:shareId` + Dynamic OG Previews):**
   - Engineers generate a sanitized `/r/:shareId` link to paste into Slack/Linear/email for co-founders or finance leads; rich Open Graph preview cards (`1200x630` PNG) drive curiosity clicks back to `"Analyze Your Own Workloads"`.
3. **Direct Outbound Customer Discovery (Immediate Next Step):**
   - Schedule 3–5 real 15-minute interviews with engineering leads/founders using `CUSTOMER_INTERVIEW_GUIDE.md` before building any live billing sync or paid tiers.
4. **Content / Benchmark Updates:**
   - Publish dated pricing diff notes whenever verified catalog thresholds or promo dates shift (e.g., ahead of `gemini-3.8-flash` Jan 1, 2027 expiry).

---

## 7. Pricing Hypotheses (Unvalidated — Require Interview Testing)

Meterline's free diagnostic calculator should remain free and login-optional as the top-of-funnel acquisition engine. Potential monetization paths to test in customer conversations:
- **Hypothesis A — Committed-Capacity / Procurement Partner Margin (Aligns with >\$1,000/mo CTA):** Take a percentage fee or committed-capacity spread only for high-spend teams (e.g., >\$5,000/mo current spend) where consolidated volume discounts apply.
- **Hypothesis B — Pro FinOps Monitoring SaaS (\$49–\$199/mo team plan):** Automated price-change alerts, scheduled CSV/API usage sync, saved multi-environment baselines, and CI/CD cost-regression checks.
- **Hypothesis C — Usage Audit Advisory / Migration Package:** Fixed-fee or short engagement helping teams execute `good_enough` routing and prompt-cache prefix refactoring safely with eval harnesses.

---

## 8. Key Risks & Unvalidated Assumptions

| Risk / Assumption | Why It Matters | How We Validate |
| :--- | :--- | :--- |
| **Savings threshold trust** | Engineers may distrust Meterline's assumed 20% committed discount if presented alongside verified list rates. | Test UI comprehension and trust in customer interviews (already explicitly labeled `isAssumedDiscount: true`). |
| **Catalog freshness burden** | 23 models across 6 vendors change rates, promos, and context cliffs frequently. | Validate whether buyers prioritize fresh provider coverage over automatic billing ingestion. |
| **Willingness to pay for calculator vs. workflow** | Free diagnostic tools often struggle to monetize unless paired with ongoing monitoring, alerts, or procurement savings. | Direct WTP questions in `CUSTOMER_INTERVIEW_GUIDE.md`. |
| **Quality tier acceptance** | Teams might override `MODEL_TIERS.md` heuristics unless backed by their own eval dataset. | Observe which quality requirements (`must_stay_frontier` vs `good_enough`) real users choose. |
````

---

## 2. `UNIT_ECONOMICS.md`

````markdown
# Meterline — Unit Economics Framework (`UNIT_ECONOMICS.md`)

> **Important Disclosure:** Meterline is pre-launch with zero live commercial customers. All traffic volumes, cloud tier costs, conversion rates, CAC figures, and revenue numbers below are **explicit scenario assumptions and planning estimates** built from actual Phase 1–6A architecture costs—not historical financial results.

---

## 1. Per-Session Variable Cost Structure (Technical Inputs Observed in Code)

### A. Plain-English LLM Intake (`POST /api/intake`)
- **Implementation bound:** `IntakeRequestSchema` caps input descriptions at `<= 2,000` characters (~500 tokens), `buildWorkloadIntakeSystemPrompt()` adds ~800 tokens, and `LLM_MAX_TOKENS` caps output at `1,200` tokens (`apps/api/src/config/env.ts`, default `LLM_DAILY_SPEND_CAP_USD = 5`).
- **Pre-call heuristic & catalog/fallback model cost (illustrative estimates):**
  - If using a low-cost catalog-tier extraction model (e.g., around `\$0.10–\$0.30 / 1M` input and `\$0.50–\$1.20 / 1M` output) for ~1,300 input + ~400 output tokens: roughly **\$0.0004 – \$0.0010 per intake call** (< 0.1 cent per extraction).
  - Using default uncataloged models under worst-case conservative admission rates (`\$5.00/1M` input, `\$25.00/1M` output for full `1,200` max output): admission estimator reserves roughly **\$0.036 per call** (actual billed cost depends on provider model invoice).
  - Manual calculations (`POST /api/calculate`) call **zero LLMs** (`\$0.00` variable LLM cost).

### B. Persistence, Email & OG Rendering (`POST /api/leads`, `/r/:shareId`)
- **PostgreSQL (Supabase):** Each saved report + lead stores roughly ~15–25 KB of `sanitized_payload` JSON + metadata (`public_reports` + `leads`). At Supabase free tier (`500 MB` DB) or Pro (`\$25/mo` base with `8 GB` disk), marginal DB storage per 1,000 reports (~25 MB) is well below **\$0.01 per 1,000 leads** inside base plan limits.
- **Transactional Email (Resend):** Base free tier covers `3,000 emails/month` (`100/day`); Resend Pro (`\$20/mo` assumed public tier baseline for `50,000 emails/mo`) implies ~**\$0.0004 per email sent** at scale once past free quota. Deduplication (`uq_leads_email_report_hash` + `claim_lead_email_dispatch`) prevents repeated sends for identical submissions.
- **OG Image Rendering (`ogImageService.ts`):** Pure TypeScript CPU + `node:zlib` in-memory `OgImageCache` (`500` entries) -> no external image-rendering API cost.

---

## 2. Estimated Monthly Infrastructure Fixed Baseline (Illustrative Tiers)

| Component | Early Validation Stage (Low Traffic) | Growing Production Stage (Assumed 10k Reports/Mo) | Notes |
| :--- | :---: | :---: | :--- |
| **Vercel Frontend + Serverless Proxy** | \$0 (Hobby tier, non-commercial testing) / \$20 (Pro seat) | \$20 / mo | Static SPA served via CDN; `api/crawler-report.ts` invokes only on crawler `/r/:shareId` hits. |
| **Render API (`meterline-api`)** | \$0 (Free tier, sleeps when idle) / \$7 (Starter always-on) | \$25 / mo (Standard 2GB) | Needed for predictable response times (`crawler-report.ts` 8s timeout) and higher concurrency. |
| **Supabase PostgreSQL** | \$0 (Free tier, pauses if idle 7d) | \$25 / mo (Pro) | Required once always-on SLA + automated daily backups matter. |
| **Resend Email** | \$0 (Free `<= 3k/mo`) | \$20 / mo (Pro `<= 50k/mo`) | Requires verified custom domain DNS. |
| **LLM Intake Cap (`<= \$5/day`)** | \$0 – \$15 / mo (actual light usage) | \$30 – \$150 / mo (hard daily cap `\$5/day = \$150/mo max` per instance) | Zero LLM cost if users choose manual entry. |
| **Total Fixed + Capped Base** | **~\$0 – \$42 / mo** | **~\$120 – \$240 / mo** | Excludes Redis if scaling horizontally across multiple API replicas. |

---

## 3. Potential Revenue Models (Unvalidated Hypotheses)

1. **Revenue Model A — Pro Monitoring & Alerting SaaS (`\$79 / mo` Assumed Average ARPA):**
   - Automated model price-change watches, multi-environment team workspaces, scheduled eval/billing drift checks.
2. **Revenue Model B — High-Savings Lead / Committed-Capacity Referral or Advisory Fee (`\$1,500` Assumed Net Contribution per Converted High-Spend Team):**
   - Only relevant to accounts whose modeled monthly savings exceed `\$1,000/month` (`isHighSavings`) that convert to paid optimization advisory or committed capacity.

---

## 4. Gross Margin & CAC Framework (Formulas & Illustrative Scenarios)

$$\text{Variable Cost per Active Lead} = (p_{\text{intake}} \times c_{\text{llm}}) + c_{\text{email}} + c_{\text{db}}$$

At an assumed 50% LLM-intake usage rate (`c_llm = \$0.002` realistic mini-model cost) plus `c_email = \$0.0004` + `c_db = \$0.0001`:
- **Estimated variable cost per lead:** ~**\$0.0015** (< 0.2 cents per captured lead), or roughly **\$1.50 per 1,000 leads** (even using worst-case `\$0.036` admission reserve per call: ~**\$18.50 per 1,000 leads**).
- **SaaS Gross Margin (at `\$79/mo` Pro plan, `\$150/mo` shared infra spread over 50 customers + negligible variable COGS):**
  - Shared infra per paying org = `\$3.00/mo` -> Illustrative Gross Margin $\approx \frac{79 - 3.05}{79} \approx \mathbf{96\%}$ *(excludes customer support & founder time)*.

### CAC Assumptions (Illustrative Only)
- **Organic Community / Viral `/r/:shareId` Loop:** Assumed \$0 direct ad spend (`CAC ~ \$50–\$150` if accounting for founder content time, or near-zero direct cash outlay).
- **Paid Search / Sponsored Developer Newsletters:** Assumed **\$300–\$600 CAC** at early B2B devtool click costs (`\$4–\$8 CPC`, 2–4% visitor-to-lead, 5–10% lead-to-paid).

---

## 5. Break-Even Scenarios & Sensitivity Analysis (Hypothetical Models)

### Break-Even Monthly Fixed Infrastructure (`\$240 / mo` Growth Stack Baseline)
- Under **Revenue Model A (`\$79 / mo` SaaS, ~\$76 contribution margin after \$3 variable/tenant cost):**
  - Fixed cost break-even requires $\lceil 240 / 76 \rceil = \mathbf{4 \text{ paying customers}}$ (excluding CAC payback and human labor).
- Under **Paid Acquisition (`\$450` assumed CAC, `\$76/mo` monthly gross contribution):**
  - CAC payback period = $450 / 76 \approx \mathbf{5.9 \text{ months}}$.

### Sensitivity Analysis: Organic Conversion vs. LLM Intake Abuse & Paid CAC

| Scenario (Assumed Parameters) | Monthly Infra + LLM Cost | Assumed Leads / Mo | Paid Conversion | Paying Customers | Monthly Gross Contribution | Net Cash Flow Before Salaries |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Bootstrap Organic (Low Usage)** | \$35 | 100 | 3% | 3 (`\$79/mo`) | \$237 | **+\$202 / mo** (`\$0` paid ads) |
| **Max Capped Free LLM Intake + Low Conv.** | \$240 (`\$150` LLM cap) | 500 | 1% | 5 (`\$79/mo`) | \$395 | **+\$155 / mo** (`\$0` paid ads) |
| **Paid Ads Stress Test (`\$450` CAC, 3 mo churn)** | \$240 + \$2,250 ads | 250 | 2% | 5 (`\$79/mo`) | \$395 (or `\$228` net over 3 mo LTV) | **Negative (-$2,095 mo 1)** — Paid ads fail if 3-mo retention < 6 mo! |
| **High-Spend Advisory Lead (`\$1,500` deal)** | \$240 + \$600 outreach | 150 | 1 deal / mo | 1 | \$1,500 | **+\$660 / mo** |

**Key Economic Takeaway:** Because variable cost per calculation/lead is fractions of a cent while free-tier users consume LLM intake tokens safely capped at `<= \$5/day`, Meterline's core technical economics are strong—**the dominant economic risk is paying high B2B CAC for low-retention self-serve users**. Customer interviews must validate whether buyers prefer ongoing SaaS monitoring (`\$79/mo`+) or high-savings implementation help before spending on paid acquisition.
````

---

## 3. `LANDING_COPY.md`

````markdown
# Meterline — Landing Page Copy (`LANDING_COPY.md`)

> **Scope Accuracy Note:** Every statement below corresponds strictly to implemented Meterline behavior in Phases 1–6A. No claims are made about automated billing-API sync, guaranteed 20% provider discounts, or live SOC 2 / enterprise SLAs.

---

## Hero Section

**Eyebrow:**
`VERIFIED PRICING & SEQUENTIAL SAVINGS ANALYTICS`

**Headline (H1):**
# Know what your LLM stack actually costs—and cut spend without breaking quality.

**Subheadline:**
Most teams launch on a flagship model and never revisit the bill. Routing simple classification, FAQ, or summarisation traffic without prompt caching or Batch pricing quietly multiplies monthly spend. Meterline evaluates your workloads deterministically against official rate cards across OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Together AI—without inflated or double-counted percentages.

**Primary CTA:**
`Analyze my LLM costs`

**Supporting Microcopy:**
`No account required. Workloads save automatically in your browser. Shareable reports strip private emails and custom workload names.`

---

## Value Pillars (3 Cards)

### 1. Plain English or Full Control
Describe your AI features in ordinary language—or enter exact request volumes, average input/output tokens, task types, and prompt reuse shares manually. Extracted drafts highlight every missing, inferred, or uncertain field so you confirm models before calculation.

### 2. Non-Double-Counting Savings Waterfall
Adding `downgrade % + cache % + batch %` together produces fictional >90% discounts. Meterline applies optimizations sequentially on mutually exclusive traffic cohorts:
1. Quality-filtered **Model Downgrade**
2. **Easy-Traffic Routing** (default 40%, disabled when `must stay frontier` is set)
3. **Prompt Caching** (read vs. write fees per provider)
4. **Batch API Pricing** (applied only to remaining post-cache spend)
5. **Meterline's Assumed 20% Committed Capacity** *(explicitly labeled as a modeled assumption, never disguised as a public provider rate)*

### 3. Honest Rate & Context Transparency
Every rate links to its official provider pricing page verified on `2026-12-16`, including time-bound promo transitions (`gemini-3.8-flash` on `2027-01-01`), Peak/Off-Peak UTC notes (`DeepSeek`), and explicit warnings or withheld savings when long-context thresholds (`>100K` / `>272K` input tokens) lack verified pricing.

---

## Quality Guardrail Section

**Section Heading:**
## Never downgrade a model blindly just because it's cheaper.

**Body Copy:**
Select a quality bar per workload line:
- **Must Stay Frontier:** Restricts recommendations strictly to `frontier` models for that task and disables small-model routing.
- **Good Enough is Fine:** Evaluates `frontier` and `strong` candidates while blocking `economy` shortcuts.
- **Cheapest That Works:** Unlocks `economy` models where appropriate—while blocking models marked `unsuitable` for complex code generation or multi-step tool calling.

Every workload line returns **its own top 3 eligible alternatives** with side-by-side monthly costs, task quality tiers, and concrete trade-offs.

---

## Shareable Public Reports Section

**Section Heading:**
## Share savings with leadership—not your private data.

**Body Copy:**
Generate a non-guessable `/r/:shareId` link and branded email summary in one click. Meterline saves your email privately while automatically replacing custom workload names (`"Workload 1"`, `"Workload 2"`) and stripping emails, company names, roles, and database IDs from public pages and social preview images.

---

## Conditional Results Messaging (Matches Implemented UI Logic)

- **When modeled savings exceed \$1,000/month:**
  > **High Optimization Potential (> \$1,000/month):** Save your sanitized report and request a Meterline review—remember that modeled estimates identify an optimization opportunity rather than a guaranteed billing outcome.
- **When modeled savings are under \$50/month or pricing requires manual review:**
  > **Your current setup has limited savings available today:** Under your quality constraints and volumes, there are minimal further savings right now (or context-threshold review is needed first). Save a snapshot or sign up to be notified when provider prices drop for your stack.

---

## FAQ

**Do you need my OpenAI or Anthropic API keys?**
No. You never enter your inference keys into Meterline. Manual calculations run deterministically without any LLM call at all; optional plain-English workload parsing runs solely on Meterline's backend when enabled.

**Are provider prices estimated by AI?**
Never. Every price comes from our versioned TypeScript catalog (`PRICING_SOURCES.md`), verified against official provider pricing docs, and calculated with deterministic functions.

**Is the 20% committed-capacity discount guaranteed by providers?**
No. The 20% committed discount is an explicit Meterline planning scenario applied multiplicatively at step 5 of the waterfall and shown separately from public list-price savings.
````

---

## 4. `METRICS.md`

````markdown
# Meterline — Product Metrics & Funnel Instrumentation Spec (`METRICS.md`)

> **Instrumentation Status (Honest Disclosure):** Client-side product analytics (e.g., PostHog, Vercel Analytics, GA4) and a dedicated event warehouse are **not implemented yet** in Phases 1–6A. Currently, only backend persistence timestamps/status columns (`public.public_reports.created_at`, `public.leads.created_at`, `email_sent`, `email_attempt_count`, `email_sent_at`, `summary_monthly_savings_usd`) and sanitized server logs (`[meterline-email] shareId=... status=...`) exist. The event taxonomy below defines what to instrument after customer interviews validate priority metrics.

---

## 1. Core Funnel Stages & Definitions

| Funnel Metric | Definition (Numerator / Denominator) | Planned Trigger / Current Proxy |
| :--- | :--- | :--- |
| **1. Activation** | % of unique landing visitors who either submit a natural-language intake (`POST /api/intake`) OR edit/add a workload and run their first cost calculation (`POST /api/calculate`). | **Planned event:** `activation_achieved`. *No visitor tracking implemented today.* |
| **2. Workload Creation Rate** | % of sessions creating/editing `>= 1` non-default workload (via manual builder `+ Add Workload` / field edit, or `+ Add Draft to Builder` from intake). Tracks average workload lines per analysis (`mean(workloads.length)`). | **Planned events:** `workload_added`, `workload_edited`, `intake_draft_added`. |
| **3. Calculation Completion Rate** | % of initiated calculation runs (`POST /api/calculate`) that succeed (`200 OK`) vs. client validation blocks or server errors (`400`/`500`). | **Planned events:** `calculation_started`, `calculation_completed`, `calculation_failed`. |
| **4. Lead Conversion Rate** | % of completed calculation sessions (`totalMonthlySavingsWithCommitted` visible) that submit `POST /api/leads` (`201 Created` new lead + report). Segmented by savings band (`>$1,000/mo`, `\$50–\$1,000/mo`, `<\$50/mo`). | **Partial backend proxy today:** Count of rows in `public.leads` (`email_normalized, report_hash` unique pairs), without total anonymous `POST /api/calculate` denominator logged. |
| **5. Share-Link Creation & Public Opens** | Total unique active share links created (`public.public_reports`), copy-button clicks (`Copy Share Link`), and unique `/r/:shareId` report views (`GET /api/reports/:shareId` + crawler previews). | **Partial backend proxy today:** `public.public_reports` row count (`status = 'active'`). Copy clicks and view counters not yet persisted. |
| **6. Email Delivery & Retry Success Rate** | `% initial_sent = count(email_attempt_count = 1 AND email_sent = true) / count(leads)` and `% eventual_sent = count(email_sent = true) / count(leads)` via `POST /api/leads/retry-email`. | **Implemented DB fields today:** `leads.email_sent`, `leads.email_dispatch_status`, `leads.email_attempt_count`, `leads.email_sent_at`. |
| **7. Return Usage / Multi-Session Retention** | % of browser users returning `>= 2` distinct days and recalculating with restored `localStorage` (`meterline.workloads.v1`) OR submitting another report hash (`count(distinct report_hash) > 1` per `email_normalized`). | **Partial backend proxy today:** Repeat `report_hash` submissions per `email_normalized` in `public.leads`. |
| **8. Optimization Savings Distribution** | Distribution (p25, median, p75, p90) of `summary_current_monthly_usd`, `summary_monthly_savings_usd`, `summary_annual_savings_usd`, and list-price vs. assumed-20% savings across saved reports. | **Implemented DB columns today:** `summary_current_monthly_usd`, `summary_optimized_monthly_usd`, `summary_monthly_savings_usd`, `summary_annual_savings_usd` on `public.public_reports`. |

---

## 2. Proposed Event Schema (To Implement Post-Validation)

Never include raw emails, company names, custom workload names, or prompt prose in client analytics payloads:

```ts
// Planned instrumentation taxonomy — NOT yet emitted in Phases 1–6A
type MeterlineMetricEvent =
  | { name: 'landing_cta_clicked'; source: 'hero' }
  | { name: 'intake_submitted'; charCountBucket: 'short' | 'medium' | 'long' }
  | { name: 'intake_completed'; status: 'ok' | 'unconfigured' | 'error'; draftCount: number; hadUncertainModel: boolean }
  | { name: 'intake_draft_added'; hadUncertainOverride: boolean }
  | { name: 'workload_line_mutated'; action: 'add' | 'remove' | 'reset'; workloadCount: number }
  | { name: 'calculation_completed'; workloadCount: number; savingsBucket: 'under_50' | '50_to_1000' | 'over_1000'; hasWithheldPricing: boolean }
  | { name: 'lead_captured'; duplicateReused: boolean; emailStatus: 'sent' | 'already_sent' | 'in_progress' | 'failed' | 'not_configured'; hasSpendBand: boolean }
  | { name: 'lead_email_retried'; emailStatus: 'sent' | 'already_sent' | 'in_progress' | 'failed' | 'not_configured' }
  | { name: 'share_link_copied'; surface: 'results_card' | 'public_report_page' }
  | { name: 'public_report_viewed'; outcome: 'active' | 'expired' | 'revoked' | 'not_found' };
```

---

## 3. Operational Guardrail Metrics

- **Intake Budget Utilization:** Daily ratio of reserved + actual estimated spend in `DailySpendTracker` relative to `LLM_DAILY_SPEND_CAP_USD` (`<= \$5/day`).
- **Rate-Limit Rejections:** Count of HTTP `429` responses across `/api`, `/api/intake`, and `/api/leads` (`RATE_LIMITED`, `INTAKE_RATE_LIMITED`, `LEAD_RATE_LIMITED`).
- **Pricing Catalog Freshness:** Days remaining before `promotionalPricing.validThrough` (`2026-12-31` for `gemini-3.8-flash`) triggers standard pricing changeover.
````

---

## 5. `RETRO.md`

````markdown
# Meterline — Engineering Retrospective (`RETRO.md`)

> Grounded strictly in the actual commit and development history across Phases 1–6A (`d86d12d` through `0273c1a`, recorded in `BUILD_LOG.md`).

---

## 1. Verified Achievements

- **Clean Monorepo Architecture (`d86d12d`):** Established `packages/shared`, `apps/api`, and `apps/web` under npm workspaces so Zod schemas, verified catalog prices, and deterministic waterfall arithmetic have a single canonical implementation.
- **Rigorous Verified Pricing & Deterministic Cost Engine (`f130290`):** Audited 6 providers and 23 active models directly against official pricing pages (`2026-12-16` snapshot), modeled real edge cases (time-bound `gemini-3.8-flash` promo via injectable `pricingAsOf`, `>100K` / `>272K` context cliffs, DeepSeek Peak/Off-Peak UTC exclusion of Chinese public holidays, Together AI audio-only batch constraint), and enforced a 5-step sequential non-double-counting waterfall.
- **Safe LLM Extraction Without LLM Math (`6294251`):** Isolated LLM calls to `POST /api/intake`, enforced strict Zod reconciliation that clears invalid model IDs and blocks ready calculation when `modelId` is uncertain, added per-IP rate limits and `AbortSignal.timeout`, and built `DailySpendTracker` with atomic process-local pre-call reservations.
- **Accessible Responsive Frontend (`a86c605`):** Connected React + Tailwind + Recharts directly to the backend API, added `localStorage` persistence (`meterline.workloads.v1`) with malformed-data recovery, rendered Top-3 alternatives per workload line, and verified desktop (`1280x800`) and mobile (`390x844`) views.
- **Privacy-First Persistence, Resend Email & Crawler Routing (`f6befd6`, `0273c1a`):** Built Supabase PostgreSQL migrations with RLS and transactional RPCs, added Zod `.strict()` + neutral `Workload 1` / `Workload 2` sanitization across JSON/HTML/PNG, wired pure-TypeScript `node:zlib` Open Graph PNGs, GitHub Actions CI, Render blueprint (`render.yaml`), and `User-Agent`-scoped Vercel crawler proxying (`vercel.json` + `api/crawler-report.ts`), reaching **75 passing Vitest tests across 13 files** (`npm.cmd run build`, `typecheck`, and `test` all green).

---

## 2. Mistakes & Bugs Caught During Audits

Reviewing each phase critically uncovered concrete bugs before deployment:

1. **Routing Quality-Tier Bypass (Phase 2):** `findBestRoutingTarget()` initially checked `'cheapest_that_works'` instead of `workload.qualityRequirement`, which would have routed `good_enough` traffic onto `economy` models. Fixed and covered with regression tests.
2. **Stale Promo & Silent Uniform Length Assumptions (Phase 2 Audit):** `gemini-3.8-flash` initially only surfaced warnings instead of switching Cache/Batch/Base rates after `2026-12-31`, and threshold-sensitive models marked `savingsVerified: true` under uniform averages. Fixed with `pricingAsOf`, `pricingAccuracy`, `aboveThresholdRequestShare`, and `assumeUniformRequestLengths` enforcement.
3. **Browser vs. Localhost Sandbox Verification Gap (Phase 4):** `localStorage` restoration initially fell back silently to the first catalog model on unknown/mismatched IDs; fixed to restore `modelId: ''` with an explicit `"Select a verified catalog model"` validation block.
4. **Phase 5 Audit Catches (`f6befd6`):**
   - `reportSanitizer.ts` initially kept custom `workloadName` strings (a PII/project-name leak risk on public `/r/:shareId` pages).
   - App-level SELECT-then-INSERT checks couldn't stop concurrent duplicate `POST /api/leads` submissions from creating two reports or sending two emails.
   - Public `og.png` / `/api/reports/:shareId` initially sent `Cache-Control: public, max-age=... stale-while-revalidate=...` and Express ETags, risking stale responses after report revocation.
5. **Phase 6A Malformed Percent-Encoding (Phase 6A Review):** `decodeURIComponent(pathMatch[1])` inside `api/crawler-report.ts` lacked a `try/catch` for malformed `%`-sequences (`URIError`). Fixed with a controlled `400` response and regression test.

---

## 3. Known Limitations Today

- **Unverified Live External Integrations:** Because live Supabase, Resend, Render, and Vercel credentials were not provisioned during Phases 1–6A, cloud deployments, live email delivery, and live social crawler unfurling remain unverified end-to-end.
- **Process-Local State:** Rate-limiters (`express-rate-limit`), `DailySpendTracker`, and `OgImageCache` (`500` entries) live in-memory per Node instance rather than Redis.
- **Static Pricing Snapshot:** The 23-model catalog requires manual verification updates before promotions expire (`2026-12-31` for `gemini-3.8-flash`) or providers revise rates.
- **No Automated Product Analytics:** Funnel events defined in `METRICS.md` are specified, not yet wired to telemetry software.

---

## 4. What We Would Improve Next

1. Deploy `render.yaml`, `vercel.json`, `001_init_meterline.sql`, and verified Resend DNS to live staging/production and test real unfurls on Slack/X/LinkedIn.
2. Conduct 3+ real customer discovery interviews (`CUSTOMER_INTERVIEW_GUIDE.md` -> `CUSTOMER_CONVERSATIONS.md`) before building billing-API imports or paid plans.
3. Add optional Redis backing (e.g., Upstash) if running multiple API replicas, and wire lightweight privacy-safe funnel events from `METRICS.md`.
````

---

## 6. `CUSTOMER_INTERVIEW_GUIDE.md`

````markdown
# Meterline — Customer Interview Guide (`CUSTOMER_INTERVIEW_GUIDE.md`)

**Target Duration:** 10–15 minutes  
**Target Participant:** CTO, VP/Head of Engineering, Founding Engineer, or Staff ML/Platform Engineer managing production LLM API spend.  
**Goal:** Validate real LLM cost pain points, workflow habits, trust requirements, privacy expectations, and willingness to pay—using non-leading questions focused on past behavior rather than hypothetical compliments.

---

## 10–15 Minute Interview Structure

| Segment | Target Time | Objective |
| :--- | :---: | :--- |
| 1. Introduction & Consent | 1 min | Set expectations, confirm recording/note permission and confidentiality. |
| 2. Screening & Context | 2 min | Confirm active LLM API usage, spend scale, and decision ownership. |
| 3. Current LLM Usage & Spend Tracking | 3 min | Understand how they calculate and review API bills today. |
| 4. Existing Optimization Practices | 3 min | Learn which levers they actually use (downgrades, routing, caching, batch) and where they got stuck. |
| 5. Trust, Pricing Accuracy & Data Privacy | 3 min | Test reaction to Meterline's transparency, assumed 20% committed discount, and PII-free `/r/:shareId` sharing. |
| 6. Willingness to Pay & Closing | 2 min | Probe budget ownership, pricing signals, and referrals. |

---

## Script

### 1. Introduction (1 min)
> "Thanks for taking 10–15 minutes. I'm researching how engineering teams actually estimate, audit, and reduce LLM API costs while building **Meterline**, a cost-optimization calculator. I'm not trying to sell you anything today—honest pushback helps me most. Do you consent to me taking anonymized notes on your workflow, role, and feedback? I won't publish your name, company, or exact private metrics without permission."

### 2. Screening Questions (2 min)
1. What is your role, and how involved are you in choosing LLM models or reviewing monthly AI API invoices?
2. Which LLM providers are currently in your stack (e.g., OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, hosted open-weight models like Together/Groq)?
3. Roughly what band is your monthly LLM API spend today (under \$500, \$500–\$2,500, \$2,500–\$10,000, \$10,000+)?

### 3. Current LLM Usage & Cost Management (3 min)
4. Walk me through the last time you tried to estimate or explain why your monthly LLM bill changed. What tools did you open?
5. How do you distinguish different workloads (like chat vs. classification/extraction vs. code gen vs. agentic workflows) when budgeting?
6. Where did manual spreadsheets, billing dashboards, or calculators fail or frustrate you most?

### 4. Existing Optimization Practices (3 min)
7. Have you tried switching any workloads off a flagship model to a cheaper model in the past 3 months? What happened—did quality hold up or break?
8. Are you actively using prompt caching or Batch APIs today? If not, what stopped your team from implementing them?
9. Do you route simple/routine prompts separately from complex prompts, or send everything to one default model?

### 5. Trust, Pricing Accuracy & Data Privacy (3 min)
*(Optional: screen-share Meterline running locally or share a sample workflow calculation during this block.)*
10. When an optimization tool shows projected savings, what makes you immediately dismiss it as fake or inflated vs. trust it enough to forward to your founder/CFO?
11. Meterline separates public list-price optimizations (downgrade, routing, caching, batch) from an assumed 20% committed-capacity discount scenario, and flags unverified long-context cutoffs (`>100K` / `>272K` input tokens) instead of guessing. Does that distinction help or confuse you?
12. If you generated a shareable optimization report URL to paste into Slack or send to finance, what information *must* be hidden before you'd feel comfortable sharing that link? *(Probe specifically whether stripping custom workload names into `Workload 1`, `Workload 2` is sufficient.)*

### 6. Willingness to Pay (2 min)
13. When you last evaluated a cost-saving or DevOps/FinOps tool, what did it take for your team to pay for it—vs. relying on a free calculator or script?
14. Looking at two options: (a) an ongoing paid monitoring/price-alert SaaS tier vs. (b) help capturing committed-capacity savings above ~\$1,000/mo—which, if either, would your team actually allocate budget to, and what rough price range feels reasonable?

### 7. Closing Question (1 min)
15. Is there anything about managing LLM spend that I didn't ask about that keeps coming up for your team—and is there one other founder or engineering lead you think I should speak with?
````

---

## 7. `CUSTOMER_CONVERSATIONS.md`

````markdown
# Meterline — Customer Conversations Evidence Log (`CUSTOMER_CONVERSATIONS.md`)

> **Integrity Notice (Honest Current Status):**  
> **0 real customer interviews have been conducted as of 2026-12-17.**  
> No participants, dates, quotes, objections, or willingness-to-pay signals have been fabricated. The three structured interview records below are **explicitly marked `PENDING`** and ready to be populated verbatim during genuine 10–15 minute discovery interviews using `CUSTOMER_INTERVIEW_GUIDE.md`.

---

## Summary Status

- **Completed interviews:** `0 / 3` minimum required
- **Next step:** Schedule and conduct 3 live interviews with real engineering leads / founders managing LLM API spend, log factual notes with participant consent below, and update cross-interview synthesis only after real evidence is collected.

---

## Conversation #1 — PENDING (Not Yet Conducted)

- **Status:** `PENDING — Awaiting real customer interview`
- **Date & Time:** _TBD_
- **Duration:** _TBD (Target: 10–15 min)_
- **Participant Role & Company Context (Anonymized if requested):** _TBD_
- **Verbal Consent for Anonymized Notes:** _TBD_
- **Current LLM Stack & Monthly Spend Band:** _TBD_
- **Top Pain Points Observed (Direct evidence / quotes only):**
  - _Pending real conversation_
- **Current Alternatives Used (Spreadsheets, provider dashboards, gateways, scripts):**
  - _Pending real conversation_
- **Objections & Trust Concerns (Quality fears, pricing accuracy, privacy/public sharing):**
  - _Pending real conversation_
- **Willingness-to-Pay (WTP) Signals:**
  - _Pending real conversation_
- **Concrete Product / Documentation Implications:**
  - _Pending real conversation_

---

## Conversation #2 — PENDING (Not Yet Conducted)

- **Status:** `PENDING — Awaiting real customer interview`
- **Date & Time:** _TBD_
- **Duration:** _TBD (Target: 10–15 min)_
- **Participant Role & Company Context (Anonymized if requested):** _TBD_
- **Verbal Consent for Anonymized Notes:** _TBD_
- **Current LLM Stack & Monthly Spend Band:** _TBD_
- **Top Pain Points Observed (Direct evidence / quotes only):**
  - _Pending real conversation_
- **Current Alternatives Used (Spreadsheets, provider dashboards, gateways, scripts):**
  - _Pending real conversation_
- **Objections & Trust Concerns (Quality fears, pricing accuracy, privacy/public sharing):**
  - _Pending real conversation_
- **Willingness-to-Pay (WTP) Signals:**
  - _Pending real conversation_
- **Concrete Product / Documentation Implications:**
  - _Pending real conversation_

---

## Conversation #3 — PENDING (Not Yet Conducted)

- **Status:** `PENDING — Awaiting real customer interview`
- **Date & Time:** _TBD_
- **Duration:** _TBD (Target: 10–15 min)_
- **Participant Role & Company Context (Anonymized if requested):** _TBD_
- **Verbal Consent for Anonymized Notes:** _TBD_
- **Current LLM Stack & Monthly Spend Band:** _TBD_
- **Top Pain Points Observed (Direct evidence / quotes only):**
  - _Pending real conversation_
- **Current Alternatives Used (Spreadsheets, provider dashboards, gateways, scripts):**
  - _Pending real conversation_
- **Objections & Trust Concerns (Quality fears, pricing accuracy, privacy/public sharing):**
  - _Pending real conversation_
- **Willingness-to-Pay (WTP) Signals:**
  - _Pending real conversation_
- **Concrete Product / Documentation Implications:**
  - _Pending real conversation_

---

## Cross-Conversation Synthesis (Locked Until >= 3 Real Interviews Logged)

- _No findings synthesized yet — hypotheses in `GTM.md`, `UNIT_ECONOMICS.md`, and `METRICS.md` remain unvalidated until real conversations are completed._
````

---

# Part 2 — Credex Assignment Compliance Audit

*(Measured against `Web_Dev_Assignment_2026_Credex.pdf` pages 5–7 and the requested audit criteria; word counts measured directly with PowerShell whitespace splitting on the current files on disk.)*

---

## 1. `GTM.md` Audit

- **Required Word Count:** `300–700` words
- **Actual Word Count:** `1,208` words (**FAIL** — `508` words over the `700`-word cap)
- **Required Sections Check:**
  - *Exact target user (job title at a company stage, not "AI startups"):* **Partial** — Section 3 names multiple roles (`CTO, VP/Head of Engineering, Founding Engineer, or Staff AI/Platform Engineer`) at `"5–80 employees"`, while Section 2 still includes `"AI-Native Startups & Seed–Series B Engineering Teams"`. Needs a single crisp ICP pair (e.g., exact job title + company stage).
  - *Trigger moment (what just happened + what they search for):* **Partial** — Mentions `"Monthly LLM bill recently jumped..."`, but **missing explicit search queries / what they search for**.
  - *Specific communities, newsletters, Discord servers, X lists:* **FAIL / Vague** — Says `"Hacker News (Show HN), relevant engineering subreddits, Indie Hackers, and TypeScript/AI builder Discords"` without naming concrete newsletters, concrete Discord servers, specific subreddits, or X lists.
  - *Concrete plan to acquire first 100 users in 30 days without paid advertising:* **FAIL / Missing** — Mentions broad channels and interviews, but **lacks a day/week numerical 30-day execution plan totaling 100 organic users**.
  - *One exclusive Meterline distribution channel ("One distribution channel only Meterline could use"):* **FAIL / Missing** — Describes the `/r/:shareId` sharing loop rather than a distribution channel uniquely tied to Meterline's business model (committed-use API capacity / routing gateway).
  - *Week-one success metrics ("What good week-1 numbers look like"):* **FAIL / Missing** — Not included.
- **Compliance Problems & Questionable Claims:** Section 1 duplicates product capability/roadmap details and Section 7 adds pricing hypotheses better handled briefly or in `UNIT_ECONOMICS.md`, causing a `1.7x` word-count overrun.

---

## 2. `UNIT_ECONOMICS.md` Audit

- **Required Word Count:** `300–700` words
- **Actual Word Count:** `1,122` words (**FAIL** — `422` words over the `700`-word cap)
- **Required Sections Check:**
  - *Customer value & margin assumptions (contract size, gross margin):* **Partial** — States `\$79/mo` SaaS (~96% SaaS margin) and `\$1,500` advisory fee, **but misses contract lifetime / full LTV calculation**, and focuses on hypothetical SaaS monitoring rather than Meterline's core PDF business model (reselling committed-use API capacity / routing gateway spread per Page 2 of the PDF).
  - *CAC for each acquisition channel in the GTM plan:* **FAIL / Incomplete** — Only compares generic `"Organic Community"` vs. `"Paid Search / Sponsored Developer Newsletters"` rather than pricing each specific GTM channel.
  - *Report → call booked → paying customer conversion rates required for profitability:* **FAIL / Missing** — Uses generic `Paid Conversion` (`3%`, `1%`, `2%`) without showing the three-step `report -> call booked -> paying customer` funnel conversion math.
  - *Worked `$1M ARR in 18 months` scenario:* **FAIL / Missing** — Completely absent.
- **Compliance Problems & Questionable Claims:** Detailed infrastructure server cost tables (`Render`, `Supabase`, `Vercel`, `Resend`, `LLM` cap) add valuable operational honesty, but push the file to `1,122` words while omitting the three core unit-economics calculations required by Page 6 of the PDF.

---

## 3. `LANDING_COPY.md` Audit

- **Required Word Count / Format Limits (Page 7):**
  - Hero headline: `<= 10` words
  - Subheadline: `<= 25` words
  - Primary CTA
  - Social proof block (mocked allowed if explicitly labeled as mocked)
  - 5 FAQs including `"Is my data stored?"` and `"How accurate is this?"`
- **Actual Measurements:**
  - Total file words: `686` words
  - Hero headline (`# Know what your LLM stack actually costs—and cut spend without breaking quality.`): **`12` whitespace-delimited words** (**FAIL** — exceeds `<= 10` word limit; em-dash token `costs—and` makes 13 lexical words)
  - Subheadline (`Most teams launch on a flagship model...`): **`52` words** (**FAIL** — more than `2x` the `<= 25` word limit)
  - Primary CTA: **PASS** (`Analyze my LLM costs`)
  - Social proof block (labeled as mocked if mocked): **FAIL / Missing** — Completely absent.
  - Five FAQs including `"Is my data stored?"` and `"How accurate is this?"`: **FAIL** — Only **3** FAQ questions present, and neither `"Is my data stored?"` nor `"How accurate is this?"` is asked by name (though data handling / accuracy are partially discussed under API keys and AI pricing questions).

---

## 4. `METRICS.md` Audit

- **Required Word Count:** `200–500` words (Page 7)
- **Actual Word Count:** `663` words (**FAIL** — `163` words over the `500`-word cap)
- **Required Sections Check:**
  - *Your North Star metric and why:* **FAIL / Missing** — Presents an 8-row funnel table with no chosen North Star metric and rationale.
  - *Three input metrics that drive it:* **FAIL** — Lists 8 funnel metrics + 3 operational guardrails instead of identifying 3 input drivers of a North Star.
  - *What you'd instrument first:* **Partial / Unclear** — Provides a 10-event TypeScript schema labeled `"NOT yet emitted"`, without explicitly naming what **first** instrumentation step would ship first and why.
  - *A measurable change-direction threshold ("What number would make you change direction"):* **FAIL / Missing** — Completely absent.
- **Compliance Problems & Questionable Claims:** Does well avoiding the `DAU` anti-pattern and honestly disclosing that analytics are not yet implemented, but misses all four explicit prompt items on Page 7 while exceeding 500 words.

---

## 5. `RETRO.md` Audit

- **Required Format & Word Counts (Pages 5–6):** Answer all **five exact assignment questions**, `150–400` words **each** (`750–2,000` words total):
  1. Hardest bug hit & how found (suspected, tried, worked).
  2. A decision reversed during the week & what changed your mind.
  3. How intake prompt evolved (one breaking input + fix).
  4. Honest AI coding tool usage (which ones, what for, what not trusted with, and one time they were wrong and caught).
  5. Self-rating `1–10` on discipline, code quality, design sense, problem-solving, and product thinking, with one sentence of reasoning each.
- **Actual State (`635` words total):** **FAIL** — Written as a generic 4-part retrospective (`Verified Achievements`, `Mistakes & Bugs Caught During Audits`, `Known Limitations Today`, `What We Would Improve Next`).
  - *Q1 (Hardest bug):* **Partial** — Lists 5 short audit fixes (<60 words each) without detailing one hardest bug through "suspected -> tried -> worked".
  - *Q2 (Decision reversed):* **FAIL / Missing**.
  - *Q3 (Prompt evolution + breaking example):* **FAIL / Missing** (must cite concrete `PROMPTS.md` / `workloadIntakePrompt.ts` input & fix).
  - *Q4 (Honest AI tool disclosure):* **FAIL / Missing**.
  - *Q5 (5 self-ratings 1–10 + 1 sentence each):* **FAIL / Missing**.

---

## 6. `CUSTOMER_INTERVIEW_GUIDE.md` Audit

- **Required Scope (Preparation Task 3):** Not a graded root file in the Credex PDF itself, requested as interview preparation in Phase 6B Task 1.
- **Actual Word Count:** `719` words.
- **Checklist Check:**
  - Short introduction + consent: **PASS** (1 min).
  - Screening questions: **PASS** (2 min, 3 questions).
  - LLM usage & cost management: **PASS** (3 min, 3 questions).
  - Existing optimization practices: **PASS** (3 min, 3 questions).
  - Trust, pricing accuracy & data privacy: **PASS** (3 min, 3 questions).
  - Willingness to pay & closing question: **PASS** (2 min + 1 min).
  - 10–15 minute interview structure: **PASS** (15-minute table).
- **Notes / Minor Improvements:** Question 14 offers two unvalidated monetization options slightly prescriptively; adding a purely open-ended anchor question ("When did your team last pay for a cost/FinOps tool, and how much?") before comparing options would reduce bias.

---

## 7. `CUSTOMER_CONVERSATIONS.md` Audit

- **Required Format & Word Counts (Page 7):** `3` **real** conversations (`10–15` min each), **`150–300` words each**, containing: name or initials, role, company stage, approximate monthly LLM spend, `3+` direct quotes, most surprising thing said, and what it changed in the product.
- **Actual Word Count:** `481` words total (all 3 entries are `PENDING`, ~110 words of stub labels per entry).
- **Honesty & Anti-Fabrication Check:** **PASS** — Correctly refuses to invent participants, dates, quotes, or findings, explicitly stating `0 / 3` real interviews completed.
- **Template Structural Gaps for When Real Interviews Occur:** Each pending record should add explicit labeled slots for **`Name or Initials`**, **`3+ Direct Quotes`**, and **`Most Surprising Thing They Said`** so real interview notes naturally satisfy Page 7's exact checklist and reach `150–300` words per entry.

---

# Part 3 — Final Status Summary

### What Passes
- **Zero fabrication / high honesty:** `CUSTOMER_CONVERSATIONS.md` honestly records `0 / 3` pending interviews; `UNIT_ECONOMICS.md` and `METRICS.md` honestly separate implemented product behavior from unimplemented telemetry and pre-launch assumptions.
- **`CUSTOMER_INTERVIEW_GUIDE.md`:** Ready to conduct genuine 10–15 minute discovery interviews cleanly.
- **Product-grounding:** Every capability cited across all docs (`PRICING_SOURCES.md` `2026-12-16` snapshot, 6 providers / 23 models, sequential 5-step waterfall, `Workload 1` privacy stripping, `$5/day` intake cap) strictly matches the committed Phase 1–6A codebase.

### What Fails Credex Assignment Automated & Human Rubric Checks Today
1. **`GTM.md`:** Over word limit (`1,208` vs. `300–700`), generic communities/channels, no concrete 30-day 100-user organic plan, no exclusive Meterline channel, and no week-1 success metrics.
2. **`UNIT_ECONOMICS.md`:** Over word limit (`1,122` vs. `300–700`), missing `report -> call booked -> paying customer` funnel math, missing per-channel CAC matching GTM, and missing worked `$1M ARR in 18 months` math.
3. **`LANDING_COPY.md`:** H1 is `12` words (`<= 10` required), subheadline is `52` words (`<= 25` required), missing mocked social proof block, and only 3 FAQs instead of 5 (missing `"Is my data stored?"` and `"How accurate is this?"`).
4. **`METRICS.md`:** Over word limit (`663` vs. `200–500`), missing explicit North Star metric, 3 input metrics, prioritized first instrumentation target, and measurable change-direction threshold.
5. **`RETRO.md`:** Does not follow the 5 mandatory Credex questions (`150–400` words each) and omits Q2 (decision reversed), Q3 (prompt evolution + failing input), Q4 (honest AI-tool disclosure), and Q5 (5 self-ratings 1–10).
6. **`CUSTOMER_CONVERSATIONS.md`:** Fails submission readiness (`0 / 3` completed) and lacks explicit `Name/Initials`, `3+ Direct Quotes`, and `Most Surprising Thing They Said` fields in its pending templates.

### What Needs Improvement (Can Be Fixed Immediately Without Fabricating Data)
- Tighten `GTM.md` (`300–700` words), `UNIT_ECONOMICS.md` (`300–700` words), and `METRICS.md` (`200–500` words) to hit all Credex sections and strict word ranges cleanly.
- Rewrite `LANDING_COPY.md` Hero H1 (`<= 10` words), subheadline (`<= 25` words), explicitly labeled `[MOCKED]` social proof block, and 5 FAQs including `"Is my data stored?"` and `"How accurate is this?"`.
- Restructure `RETRO.md` around the exact 5 assignment questions (`150–400` words each) grounded strictly in verified Phases 1–6A history, actual `workloadIntakePrompt.ts` design/reconciliation fixes, honest AI-coding-tool disclosure (e.g., Antigravity catches like the Phase 2 routing bug / Phase 5 concurrency & privacy fixes / Phase 6A `decodeURIComponent` catch), and honest 1–10 self-ratings.
- Add explicit `Name/Initials`, `Direct Quotes (3+)`, and `Most Surprising Thing They Said` fields inside `CUSTOMER_CONVERSATIONS.md` while keeping status `PENDING`.

### What Cannot Be Completed Until Genuine Customer Interviews Happen
- Populating the three `150–300` word conversation records in `CUSTOMER_CONVERSATIONS.md` with real participants, real spend bands, real direct quotes, surprising findings, and actual product changes triggered by their feedback.
- Replacing unvalidated GTM, conversion-funnel, pricing, and WTP assumptions in `GTM.md`, `UNIT_ECONOMICS.md`, and `METRICS.md` with observed customer evidence.
