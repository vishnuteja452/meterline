# Meterline — Simulated Customer Research Scenarios (`docs/CUSTOMER_RESEARCH_SIMULATIONS.md`)

> **MANDATORY TRANSPARENCY NOTICE:**  
> **These are simulated research scenarios, not real customer interviews. No participants were recruited, and no responses or quotations should be interpreted as actual customer evidence.**

---

## Purpose & Methodological Boundaries

Because `0 / 3` live customer interviews could be arranged prior to the submission deadline ([CUSTOMER_CONVERSATIONS.md](../CUSTOMER_CONVERSATIONS.md)), this document stress-tests Meterline's core assumptions across three plausible AI API user archetypes. All personas, workflows, objections, and simulated Q&A blocks below are **hypothetical design exercises** informed by Meterline's implemented architecture and documented public developer pain points ([SECONDARY_CUSTOMER_RESEARCH.md](SECONDARY_CUSTOMER_RESEARCH.md)).

**They do NOT validate product-market fit, willingness to pay, or customer demand.**

---

## Persona 1: Independent Software Developer Using LLM APIs (`Hypothetical Archetype`)

### Profile & Context
- **Hypothetical Role:** Solo software engineer building and monetizing a paid micro-SaaS or developer productivity plugin (`\$0–\$2,500/mo` SaaS revenue, self-funded).
- **Hypothetical Monthly LLM Spend:** `\$80–\$450/mo` out of personal funds or early SaaS cash flow.
- **Likely LLM Usage Patterns:**
  - Uses one default frontier SDK (`openai` or `anthropic`) to ship quickly, handling user chat, short JSON extraction, and occasional document summarization on the same flagship model.
  - Rarely configures separate batch pipelines or explicit cache breakpoints; system prompts vary between `400` and `2,500` tokens.
- **Main Cost-Management Frustrations:**
  - Fear of a sudden token spike from a user power-loop or malformed retry eroding thin micro-SaaS margins.
  - Confusion over whether switching to a smaller model or Gemini/DeepSeek actually saves meaningful dollars after engineering rewrite effort.
- **Existing Cost-Monitoring Methods:**
  - Checks provider billing dashboard (`OpenAI Usage`) manually once a week or relies on hard billing-cap alerts in the provider console.
- **Problems Meterline Might Solve:**
  - Instant, no-signup what-if comparison across `6` providers and `23` models showing exact dollar savings (`\$X/mo`) if simple tasks drop from flagship to `strong` or `economy` tiers.
  - Clear check on whether prompt caching actually reduces spend cleanly alongside model choice.
- **Potential Objections to Meterline:**
  - *"Why use a web calculator when I only spend ~\$150/month? Switching SDKs or QA-testing prompts costs more of my weekend than saving \$80/month."*
  - Skepticism toward any third-party tool pitching committed capacity or B2B sales calls to a solo developer.
- **Features Valued Most:**
  - Side-by-side **Top-3 Alternative Models** per task with honest engineering trade-offs (SDK migration, UTC off-peak windows, promo expiry dates).
  - Transparent **waterfall breakdown** showing savings *without* the assumed 20% committed-capacity discount.
- **Evidence Needed to Validate Assumptions:**
  - At least `5–10` real solo-developer sessions showing whether `<\$500/mo` users care enough to compare multi-provider pricing, and whether `"Tell me when prices drop"` (`<\$50/mo` flow) captures genuine opt-ins rather than bouncing.

### Hypothetical Simulated Interview Q&A (Simulated — NOT Real Evidence)
1. **Simulated Q1:** *"When did you last check your LLM API spend, and what made you look?"*  
   **Simulated Response (Hypothetical):** *"Last Tuesday when a customer ran bulk imports and my daily OpenAI usage alert pinged at \$45 for one day. I opened the provider billing usage tab just to see which day spiked."*
2. **Simulated Q2:** *"Have you switched models or tried prompt caching to bring that down?"*  
   **Simulated Response (Hypothetical):** *"I thought about swapping to a smaller model for classification, but I didn't know if the quality would drop silently on edge JSON schemas, and my prompts are under 1,000 tokens anyway."*
3. **Simulated Q3:** *"If a calculator showed you could save \$110/month by moving one feature to DeepSeek or Mistral, would you switch?"*  
   **Simulated Response (Hypothetical):** *"At \$110/month? Honestly probably not this week unless it works through the exact OpenAI SDK client cleanly without breaking structured outputs."*
4. **Simulated Q4:** *"How would you react if the tool highlighted an assumed 20% committed-capacity discount?"*  
   **Simulated Response (Hypothetical):** *"Committed capacity feels irrelevant at my spend level—I want the list-price math separated clearly so I don't feel upsold."*
5. **Simulated Q5:** *"Would you pay for an LLM cost audit or monitoring tool at your current stage?"*  
   **Simulated Response (Hypothetical):** *"Not a monthly SaaS subscription unless my bill passes \$1,000/month. Free calculators or price-drop alerts make sense today."*

### Derived Product Implications
- Keep list-price savings strictly separate from the assumed `20%` committed-capacity step (`ResultsDashboard.tsx` already separates them).
- Emphasize engineering migration trade-offs (`"Requires migrating SDK/prompts..."`) and low-savings honesty rather than pushing committed-capacity calls to small spenders.

---

## Persona 2: Student or Early-Stage Developer Building an AI Application (`Hypothetical Archetype`)

### Profile & Context
- **Hypothetical Role:** Computer science student, hackathon participant, or first-time builder developing a prototype, portfolio project, or MVP AI web app.
- **Hypothetical Monthly LLM Spend:** `\$0–\$50/mo` (using free tiers, starter credits, or personal debit card).
- **Likely LLM Usage Patterns:**
  - Heavy experimentation with long contexts (uploading PDFs, repos, or multi-turn agent loops during testing), unpredictable burst traffic during demos.
  - Rarely tracks token-per-request averages accurately; thinks in `"~500 chats/day"` or `"a couple PDF uploads"` rather than exact input/output token counts.
- **Main Cost-Management Frustrations:**
  - Not knowing ahead of time whether a demo prototype will burn through `\$20` of prepaid credits in an hour if context length exceeds `100K` or `272K` tokens.
  - Difficulty translating plain-English product ideas into structured token-cost spreadsheets.
- **Existing Cost-Monitoring Methods:**
  - Prepaid credit balance bar in OpenAI / Anthropic / Google AI Studio and guessing token limits in tutorials.
- **Problems Meterline Might Solve:**
  - **Plain-English AI Intake (`POST /api/intake`)** converting natural-language descriptions into editable workload rows while explicitly flagging missing/inferred fields before calculation.
  - Surfacing non-obvious pricing cliffs (such as Gemini promotional expiry on `2027-01-01` or `>100K` / `>272K` long-context jumps) that tutorials ignore.
- **Potential Objections to Meterline:**
  - *"I don't know my repeated prefix %, batch-eligible %, or average token length yet—too many sliders when I just want a rough pre-launch budget."*
  - *"Why do I need to enter my email to generate a shareable link?"* (Friction when sharing a class or hackathon project with teammates.)
- **Features Valued Most:**
  - Natural-language extraction with clear `"Inferred"` / `"Missing"` badges.
  - Low-spend mode (`<\$50/mo` honest message + price-drop notification option instead of generic enterprise sales pitches).
- **Evidence Needed to Validate Assumptions:**
  - Live usability sessions watching `5+` student/early builders use `IntakePanel` + `WorkloadBuilder` cleanly without confusion over `repeatedPrefixPercent` or `aboveThresholdPercent`.

### Hypothetical Simulated Interview Q&A (Simulated — NOT Real Evidence)
1. **Simulated Q1:** *"How did you estimate API costs before launching your last AI prototype?"*  
   **Simulated Response (Hypothetical):** *"Honestly I didn't calculate tokens properly—I loaded \$15 of credits, tested a few prompts, and watched how fast the balance dropped."*
2. **Simulated Q2:** *"What surprises you most when looking at LLM pricing pages?"*  
   **Simulated Response (Hypothetical):** *"Cached reads, cache writes, batch discounts, and huge long-context price jumps—every provider names things differently, so comparing across Google, Anthropic, and OpenAI takes forever."*
3. **Simulated Q3:** *"When a form asks for 'repeated prefix %' and 'batch-eligible %', do you know those numbers?"*  
   **Simulated Response (Hypothetical):** *"Not off the top of my head. Having plain-English intake infer sensible defaults while highlighting what it guessed helps a lot."*
4. **Simulated Q4:** *"What would keep you from trusting a savings estimate tool?"*  
   **Simulated Response (Hypothetical):** *"If it blindly tells me every workload saves 90% without warning about long-context cliffs or promotional rates expiring."*
5. **Simulated Q5:** *"Would you share a generated `/r/:shareId` link with your hackathon team or professor?"*  
   **Simulated Response (Hypothetical):** *"Yes, if there's zero login for viewers and I know it doesn't expose my email."*

### Derived Product Implications
- Early builders validate Meterline's plain-English intake + educational warning UX (`Inferred`, context thresholds, promo date), **not** Meterline's commercial B2B revenue model. Never treat `<\$50/mo` traffic as pipeline for committed-capacity ARR without separating ICP conversion metrics ([METRICS.md](../METRICS.md)).

---

## Persona 3: Startup Founder or Engineering Lead Responsible for AI Infrastructure Costs (`Hypothetical Archetype`)

### Profile & Context
- **Hypothetical Role:** Seed to Series A Co-Founder, CTO, Head of Engineering, or Staff AI Engineer managing a `5–35` person engineering org with multiple production LLM features (`\$2,000–\$20,000/mo` LLM spend).
- **Hypothetical Monthly LLM Spend:** `\$2,500–\$18,000/mo` across production chat, RAG Q&A, code/document extraction, and multi-step workflows.
- **Likely LLM Usage Patterns:**
  - Multi-provider or flagship-heavy (`gpt-6.3-astra` / `claude-opus-5-5`) after shipping fast for PMF; repeated `10K–100K+` system/tool prefixes in agentic or RAG loops; occasional long-context tail requests exceeding `100K` or `272K` tokens.
- **Main Cost-Management Frustrations:**
  - Engineering teams lack time to build an internal cost simulator that models cascading savings honestly without double-counting model downgrade, caching, and batching.
  - Finance / board prep demands a credible savings brief before engineering commits `2–4` sprints to refactoring prompts or introducing a router.
  - Strict refusal to connect production API keys or share private customer workload descriptions with an unproven third-party calculator.
- **Existing Cost-Monitoring Methods:**
  - Ad-hoc Google Sheets tracking token volumes, provider billing CSV exports, or observability logs (`Langfuse` / gateway dashboards) that show historical spend rather than modeling multi-lever optimization scenarios.
- **Problems Meterline Might Solve:**
  - Zero-SDK audit of multi-line workloads (`POST /api/calculate`) separating **model suitability** (`must_stay_frontier` vs. `good_enough` vs. `cheapest_that_works`), sequential non-double-counting waterfall savings, and `>100K` / `>272K` unverified cliff warnings.
  - Executive-ready sanitized `/r/:shareId` link stripping private workload names (`Workload 1`) and PII so it can be dropped straight into `#eng-infra` Slack or a finance review.
- **Potential Objections to Meterline:**
  - *"Why should I trust static tier labels (`MODEL_TIERS.md`) for my proprietary legal/medical RAG eval accuracy?"*
  - *"Our workloads have skewed input-token distributions (median 2K, p99 350K); an average-token estimate could understate long-context bills."*
  - *"We already talk directly to Anthropic/OpenAI account reps for enterprise discounts—why would we route capacity through a young startup?"*
- **Features Valued Most:**
  - `aboveThresholdRequestShare` & `estimate_uniform_assumption` honesty flags (`savingsVerified: false`) so finance doesn't treat scenario estimates as guaranteed savings.
  - Strict PII stripping on public reports (`Workload 1`) + immediate revocation (`410`) + multi-workload Top-3 alternatives table.
- **Evidence Needed to Validate Assumptions:**
  - Actual `10–15` minute discovery interviews ([CUSTOMER_INTERVIEW_GUIDE.md](../CUSTOMER_INTERVIEW_GUIDE.md)) confirming: (a) how teams audit spend pre-board review, (b) whether sanitized `/r/:shareId` links overcome internal sharing privacy objections, and (c) whether third-party committed capacity or routing elicits genuine buyer interest vs. hard enterprise pushback.

### Hypothetical Simulated Interview Q&A (Simulated — NOT Real Evidence)
1. **Simulated Q1:** *"Walk me through the last time finance or leadership pushed back on your LLM API invoice."*  
   **Simulated Response (Hypothetical):** *"Last quarter our gross margin dipped 4 points after launching an agent workflow. Finance asked for a 30% AI COGS reduction plan before approving new infra spend, and I spent a Sunday evening rebuilding a messy spreadsheet."*
2. **Simulated Q2:** *"What breaks most often when engineers build quick LLM cost-savings spreadsheets?"*  
   **Simulated Response (Hypothetical):** *"People multiply discounts together—like assuming 80% off from switching models AND another 75% off caching calculated off the original bill—or they forget long-context step pricing when long docs hit the tail."*
3. **Simulated Q3:** *"Would a tool flagging `savingsVerified: false` on uniform-length estimates annoy you or help you?"*  
   **Simulated Response (Hypothetical):** *"Help, definitely. If I take an inflated savings number to my CFO and the real invoice only drops half as much because of p99 context spikes, I lose credibility."*
4. **Simulated Q4:** *"What would prevent you from sharing a generated optimization report URL in team Slack?"*  
   **Simulated Response (Hypothetical):** *"If internal product feature names, customer names, prompt snippets, or my work email appear on a public link—even if it's unlisted."*
5. **Simulated Q5:** *"Assuming a tool identified \$4,000/month in savings, how would you expect it to monetize?"*  
   **Simulated Response (Hypothetical):** *"For pure calculation, maybe nothing—it feels top-of-funnel. We might pay a flat SaaS fee if it continuously tracks drift or runs offline evals on cheaper models before we switch. Committed-capacity brokerage would face strict security and procurement scrutiny unless SLAs matched direct providers."*

### Derived Product Implications
- **Trust beats hype:** Meterline's refusal to double-count, explicit `pricingAccuracy` flags, and sanitized `Workload 1` reports align strongly with Persona 3 engineering skepticism—though **only real interviews can verify this**.
- **Major unvalidated commercial risk:** Persona 3 highlights that committed-capacity brokerage may face serious enterprise procurement, reliability, and direct-lab-discount objections, meaning **unit-economics take-rate assumptions remain completely unvalidated** until tested with real founders/CTOs.
