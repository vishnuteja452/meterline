# Meterline — Go-To-Market Strategy (`GTM.md`)

> **Planning Disclosure:** All market targets, 30-day projections, and exclusive channel ideas below are **unvalidated hypotheses** until live customer interviews (`CUSTOMER_CONVERSATIONS.md`) and deployment verification run.

## 1. Ideal Customer Profile (ICP) & Buying Trigger
- **Target Buyer:** **Staff AI Engineer** or **Head of Engineering** at a **Seed to Series A B2B SaaS startup (10–35 employees)** spending **\$2,000–\$20,000/month** on LLM APIs across customer-facing chat, document summarisation, and background classification pipelines (e.g., running `gpt-6.3-astra` or `claude-opus-5-5`).
- **Buying Trigger Moment:** Monthly OpenAI or Anthropic spend spikes 2x+ after shipping long-context RAG or multi-step agent loops right before a quarterly finance or board review, prompting leadership to demand fast cost cuts without degrading product quality.
- **Exact Search Queries Used:** `"gpt-6.3-astra vs gpt-6.1-terra api pricing"`, `"claude-opus-5-5 prompt caching savings calculator"`, `"how to cut openai api bill without losing quality"`, and `"llm cost calculator caching batch routing"`.

## 2. Positioning & Differentiation
Unlike generic spreadsheets (which quickly become stale and double-count caching + batching discounts) or production LLM gateways (which require live inference SDK integration before showing value), Meterline requires zero login or code changes. It extracts workloads from plain English (`POST /api/intake`) or manual specs, enforces task-suitability tiers (`MODEL_TIERS.md`), runs a deterministic 5-step sequential waterfall against cited `PRICING_SOURCES.md` rates, and exports PII-free `/r/:shareId` reports replacing custom workload names with `"Workload 1"`.

## 3. Organic Channels & 30-Day Plan to 100 Users (\$0 Paid Ads)
- **Specific Channels (Organic Only):**
  - Hacker News (`Show HN` launch), Reddit (`r/LocalLLaMA`, `r/SaaS`, `r/MachineLearning`, `r/LangChain`), Indie Hackers, X (`#buildinpublic` threads), Latent Space Discord, and TypeScript Discord showcase channels.
  - Pitching technical cost-audit breakdowns to AI engineering newsletters (*Latent Space*, *Ben's Bites*, *TLDR AI*) as community submissions.
- **Week-by-Week Execution Plan (Target = 100 Users):**
  - **Week 1 (25 users):** Personal outreach to 25 founder/engineering contacts paired with 15-minute discovery calls (`CUSTOMER_INTERVIEW_GUIDE.md`) plus an Indie Hackers and `r/SaaS` feedback post (`25 users`).
  - **Week 2 (30 users; cumulative 55):** `Show HN` launch showcasing Meterline's non-double-counting waterfall and public `PRICING_SOURCES.md` methodology, followed by a technical thread on `r/LocalLLaMA` (`30 users`).
  - **Week 3 (25 users; cumulative 80):** Publish a concrete catalog insight thread analyzing real `claude-haiku-5-5` (`>100K` context cliff) and `gemini-3.8-flash` (`2027-01-01` promo expiry) math, shared in `r/LangChain`, Latent Space Discord, and submitted to *Ben's Bites* / *TLDR AI* (`25 users`).
  - **Week 4 (20 users; cumulative 100):** Organic share-loop conversions when engineers paste `/r/:shareId` Open Graph preview cards into team Slack/finance threads, plus targeted replies to teams posting API bill spikes on `r/MachineLearning` and X (`20 users`). **Total: 100 organic users.**

## 4. Exclusive Meterline Distribution Channel (Planned Hypothesis)
- **Channel:** **Committed-Capacity & Routing Qualification Inside High-Savings Reports (`/r/:shareId`).**
- **Why Only Meterline Can Use It:** Generic calculators or observability blogs earn nothing from underlying token spend. Meterline's business model centers on brokering committed-use API capacity and routing easy traffic. By highlighting a dedicated `>$1,000/month` optimization banner alongside an explicit **assumed 20% committed-capacity scenario** (`isAssumedDiscount: true`), Meterline pre-qualifies high-spend engineering buyers directly inside the executive summary they already forward to finance. *(Future capability: live routing gateway and capacity brokerage are not yet implemented.)*

## 5. Measurable Week-1 Success Targets (Hypotheses)
- **25** unique users running at least one `POST /api/calculate` analysis.
- **>= 15** customized multi-workload or plain-English intake runs (`>= 60%` of active users).
- **>= 6** saved lead/report submissions (`>= 24%` calculation-to-lead rate).
- **>= 4** `/r/:shareId` links shared/re-opened and **>= 3** live discovery interviews completed.
