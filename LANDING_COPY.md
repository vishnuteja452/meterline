# Meterline — Landing Page Copy (`LANDING_COPY.md`)

> **Scope Accuracy Note:** All product copy below strictly reflects implemented functionality from Phases 1–6A. No unimplemented live billing sync, user accounts, or guaranteed provider discounts are claimed.

---

## Hero Section

**Eyebrow:**
`VERIFIED PRICING & SEQUENTIAL SAVINGS ANALYTICS`

**Headline (H1 — 7 words):**
# Find LLM savings while respecting quality requirements.

**Subheadline (21 words):**
Calculate deterministic monthly savings across six major providers, apply sequential optimization levers safely, and share sanitized cost reports without signing up.

**Primary CTA:**
`Analyze my LLM costs`

**Supporting Microcopy:**
`No login required. Workloads persist locally in your browser. Public share links remove emails and custom workload names.`

---

## Illustrative Social Proof Block `[MOCKED — NOT A REAL TESTIMONIAL]`

> **[MOCKED — NOT A REAL TESTIMONIAL: Illustrative design placeholder only; 0 live customer testimonials or interviews have been conducted as of 2026-12-17.]**
>
> *"Seeing prompt caching and batch discounts calculated sequentially after downgrading our classification model gave our team realistic numbers we could actually present in our budget review."*  
> — **[Mocked Placeholder Role], Seed-Stage SaaS Team**

---

## Core Value Pillars

### 1. Plain English or Manual Precision
Describe workloads in plain English (`POST /api/intake`) or configure every provider, model, token count, repeated prefix percentage, and batch share manually. Extracted drafts mark missing, inferred, and uncertain fields for mandatory review before calculation.

### 2. Non-Double-Counting Savings Waterfall
Meterline never sums standalone discounts (`downgrade % + cache % + batch %`). Optimizations run sequentially on mutually exclusive traffic cohorts:
1. Quality-filtered **Model Downgrade**
2. **Easy-Traffic Routing** (default `40%`, disabled under `must stay frontier`)
3. **Prompt Caching** (provider cache read vs. cache write fees)
4. **Batch API Pricing** (applied only to remaining post-cache spend)
5. **Meterline's Assumed 20% Committed Capacity** *(explicitly labeled as a scenario assumption, not a published provider rate)*

### 3. Honest Pricing & Context Verification
Every catalog price links to its official provider page verified on `2026-12-16` across OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Together AI. These verified catalog prices represent published list-price snapshots—not actual customer invoices—and should be cross-checked alongside your provider billing. Quality tiers in `MODEL_TIERS.md` use task suitability rules and public benchmarks/docs rather than running automated evaluations on your application; teams should validate any recommended model against their own evaluation sets before switching production traffic. The calculator switches time-bound promotions deterministically via `pricingAsOf` (`gemini-3.8-flash` on `2027-01-01`), flags uniform-length assumptions, and withholds unverified long-context cuts (`>100K` / `>272K`).

---

## Conditional Results Messaging (Matches Implemented UI Behavior)

- **Savings > \$1,000/month:** Highlights Meterline's report-save CTA while stating that modeled savings identify an optimization opportunity rather than a guaranteed billing outcome.
- **Savings < \$50/month or already efficient:** States honestly that limited further savings exist today under your quality constraints and offers a `"Tell me when prices drop for my stack"` signup placeholder.
- **Note:** Not every workload achieves savings—workloads already using compact models under strict quality constraints or unverified context tiers show `$0` list savings honestly.

---

## Frequently Asked Questions (FAQ)

### 1. Is my data stored?
It depends on what you choose to do. Manual workloads and assumptions save **only in your own browser (`localStorage` key `meterline.workloads.v1`)** so page reloads don't lose your work—you can clear them anytime with **Reset Saved**. Optional plain-English descriptions are sent to our backend `POST /api/intake` route (`<= 2,000` characters) purely for JSON extraction and are not saved to public reports. Only if you explicitly submit the lead form with consent does our backend store your email, optional company/role/spend band, and report link privately in PostgreSQL (`public.leads` via Supabase with Row Level Security). Every public `/r/:shareId` report and Open Graph preview strips your email, company, role, and internal database IDs and replaces your workload names with neutral labels (`Workload 1`, `Workload 2`).

### 2. How accurate is this?
All arithmetic is deterministic TypeScript math (never LLM-generated) based on a dated snapshot (`2026-12-16`) verified directly against official provider rate cards (`PRICING_SOURCES.md`). Verified catalog prices are distinct from actual customer invoices, and quality recommendations are built from task-suitability heuristics and available public evidence—Meterline does **not** guarantee production quality or automatically test your application's prompts, so always validate model changes against your own evaluation suite. To avoid misleading estimates, Meterline displays explicit accuracy badges: **`verified_request_level`** when rates are flat per token, **`estimate_uniform_assumption`** or **`estimate_explicit_threshold_split`** when models have context-length pricing cliffs (`claude-haiku-5-5` `>100K`, `gpt-6.3-astra` `>272K`), and **`withheld_unverified_pricing`** when a long-context rate is unpublished. List-price savings are always shown separately from Meterline's assumed 20% committed-capacity scenario.

### 3. Do you need my OpenAI, Anthropic, or Google API keys?
No. You never paste personal provider inference keys into Meterline. Manual calculations run without calling any LLM at all, and optional plain-English parsing uses Meterline's backend API configuration only.

### 4. Does Meterline guarantee savings for every workload?
No. If your workload requires `must stay frontier` quality without repeatable prompts or batchable requests, or already runs on a low-cost model such as `ministral-3-3b`, Meterline shows minimal or zero savings honestly rather than inflating numbers.

### 5. How does the quality requirement filter recommendations?
`must stay frontier` restricts recommendations to `frontier` models for that task and turns off small-model routing. `good enough is fine` considers `frontier` and `strong` options while blocking `economy` models. `cheapest that works` opens `economy` models while still blocking models rated `unsuitable` for that task (`MODEL_TIERS.md`).
