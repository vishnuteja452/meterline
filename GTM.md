# Meterline — Go-To-Market Strategy (`GTM.md`)

> **Evidence Classification:** Meterline claims **no validated product-market fit or live customer demand**. Items below distinguish **Validated Facts** (verified code/live deployment), **Secondary Research Findings** ([SECONDARY_CUSTOMER_RESEARCH.md](docs/SECONDARY_CUSTOMER_RESEARCH.md)), **Product Hypotheses & Illustrative Assumptions** ([CUSTOMER_RESEARCH_SIMULATIONS.md](docs/CUSTOMER_RESEARCH_SIMULATIONS.md)), and **Unvalidated Pricing / WTP Assumptions** (`0 / 3` live interviews in [CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md)).

## 1. Ideal Customer Profile (ICP) & Trigger *(Product Hypothesis)*
- **Hypothetical Target Buyer:** **Staff AI Engineer** or **Head of Engineering** at a **Seed to Series A B2B SaaS startup (`10–35` employees)** spending **\$2,000–\$20,000/month** on LLM APIs across chat, extraction, and classification workloads (`gpt-6.3-astra`, `claude-opus-5-5`). *(Solo developers at `<\$500/mo` remain out-of-scope for revenue conversion, per Persona 1–2 simulations.)*
- **Hypothetical Buying Trigger:** Monthly OpenAI or Anthropic invoices spike 2x+ after adding uncached multi-step agent loops or long-context RAG right before a finance review.
- **Assumed Search Queries:** `"gpt-6.3-astra vs gpt-6.1-terra api pricing"`, `"claude-opus-5-5 prompt caching savings calculator"`, `"how to cut openai api bill without losing quality"`, `"llm cost calculator caching batch routing"`.

## 2. Positioning *(Validated Implementation + Unvalidated Value Hypothesis)*
- **Validated Fact (Implemented):** Meterline runs zero-login on `https://meterline-iota.vercel.app/`, modeling `23` catalog models across `6` providers (`PRICING_SOURCES.md`), quality tiers (`MODEL_TIERS.md`), sequential 5-step waterfall savings without double-counting, and PII-stripped `/r/:shareId` reports (`Workload 1`).
- **Secondary Research Alignment:** Public OpenAI/Anthropic docs, ProjectDiscovery's `59%` prompt-caching case study (`7% -> 84%` hit rate), `RouteLLM` (`>2x` cost reduction), and Hacker News threads (`#46290620`, `#42748063`, `#45595709`) confirm engineers face prefix-cache pitfalls and want transparent token math. However, those sources challenge naive defaults (`1,024`-token minimum cache threshold; low Day-1 cache hit rates) and do **not** validate Meterline's UX or B2B demand.

## 3. Organic Channels & 30-Day Plan to 100 Users *(Illustrative Plan — Unvalidated)*
- **Named Organic Channels (`\$0` Paid Ads):** Hacker News (`Show HN`), `r/LocalLLaMA`, `r/SaaS`, `r/MachineLearning`, `r/LangChain`, Indie Hackers, X (`#buildinpublic`), Latent Space Discord, TypeScript Discord, and organic submissions to *Latent Space*, *Ben's Bites*, and *TLDR AI*.
- **Illustrative Weekly User Targets (`100` Total):**
  - **Week 1 (`25`):** Direct outreach to `25` founder/engineering contacts paired with `10–15` minute discovery interviews (`CUSTOMER_INTERVIEW_GUIDE.md`) plus Indie Hackers and `r/SaaS` feedback posts.
  - **Week 2 (`30`; cumulative `55`):** `Show HN` technical post detailing Meterline's non-double-counting waterfall and public `PRICING_SOURCES.md` methodology, plus an `r/LocalLLaMA` discussion.
  - **Week 3 (`25`; cumulative `80`):** Publish concrete pricing-cliff notes (`claude-haiku-5-5` `>100K` context tier and `gemini-3.8-flash` `2027-01-01` promo expiry) across `r/LangChain`, Latent Space Discord, and newsletter submissions.
  - **Week 4 (`20`; cumulative `100`):** Organic `/r/:shareId` Open Graph preview cards shared inside team Slack/finance threads plus helpful replies to API bill threads on X and `r/MachineLearning`.

## 4. Exclusive Channel & Unvalidated Commercial Assumptions
- **Planned Exclusive Channel *(Hypothesis Only)*:** High-savings `/r/:shareId` executive reports pre-qualifying `>\$1,000/month` buyers via an explicit **assumed 20% committed-capacity scenario** (`isAssumedDiscount: true`). Unlike pure monitoring dashboards experiencing acquisition churn (`Tokonomics` 2026 guide), Meterline intends to monetize capacity brokerage and traffic routing—capabilities that **do not exist today**.
- **Unvalidated Pricing & Willingness-to-Pay (`WTP`) Assumptions:** All revenue numbers in [UNIT_ECONOMICS.md](UNIT_ECONOMICS.md) (`15%` brokerage spread / `\$500/mo` routing fee, `\$300` blended CAC, `2.0%` lead-to-paid conversion) are illustrative hypotheses requiring `0 -> 3+` live founder interviews to test direct-lab discount pushback and enterprise procurement friction.

## 5. Week-1 Measurable Validation Targets *(Hypotheses)*
- **`25`** unique users completing `POST /api/calculate` (`>= 15` multi-workload or `/api/intake` runs).
- **`>= 6`** saved `/api/leads` reports (`>= 24%` calc-to-lead) and **`>= 4`** shared `/r/:shareId` views.
- **`>= 3`** genuine `10–15` minute customer interviews logged in `CUSTOMER_CONVERSATIONS.md` to test ICP, trust, and unprompted WTP.
