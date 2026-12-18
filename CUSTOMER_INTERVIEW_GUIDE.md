# Meterline — Customer Interview Guide (`CUSTOMER_INTERVIEW_GUIDE.md`)

**Target Duration:** 10–15 minutes  
**Target Participant:** CTO, VP/Head of Engineering, Founding Engineer, or Staff ML/Platform Engineer managing production LLM API spend.  
**Goal:** Understand actual LLM cost workflows, model-selection trade-offs, trust thresholds, privacy requirements, and willingness to pay using neutral, past-behavior questions rather than product pitches.

---

## Concise Interviewer Checklist

- **Consent:** Before starting discovery questions, confirm explicit permission to take notes (or record) and agree on how findings can be attributed (real name/role or anonymized identifier, company stage, and spend disclosure limits).
- **Note-taking:** Capture concrete tools opened, recent billing events, actual providers/models named, and whether spend figures came from memory or checked invoices. Tag every follow-up hypothesis separately from observed facts.
- **Avoiding leading questions:** Focus on what the participant *already did* rather than hypothetical excitement ("Would you use this?"). Do not defend Meterline, pitch features, or suggest dollar prices/billing percentages before hearing the open-ended willingness-to-pay response (Q13). Allow pauses instead of suggesting answers.
- **Distinguishing direct quotes from interpretation:** Record at least **three exact, word-for-word participant quotes** inside `"quotation marks"` immediately during/after the call; log all interviewer summaries, surprise tags, and implied product changes in separate interpretation fields in `CUSTOMER_CONVERSATIONS.md`.

---

## 10–15 Minute Interview Structure

| Segment | Target Time | Objective |
| :--- | :---: | :--- |
| 1. Introduction & Consent | 1 min | Explain research purpose, get note/anonymity consent, invite blunt pushback. |
| 2. Screening & Context | 2 min | Confirm active production LLM usage, role, and spend ownership. |
| 3. Current LLM Usage & Cost Tracking | 3 min | Trace how bills and workload costs are tracked today. |
| 4. Existing Optimization Practices | 3 min | Learn which cost levers were tried or skipped, and why. |
| 5. Trust, Pricing Transparency & Privacy | 3 min | Understand what makes savings estimates credible and safe to share. |
| 6. Willingness to Pay & Closing | 2 min | Capture unprompted WTP signals before any pricing framing, plus referrals. |

---

## Interview Script (Neutral, Non-Leading)

### 1. Introduction & Consent (1 min)
> "Thanks for taking 10–15 minutes. I'm researching how engineering teams actually estimate, review, and manage LLM API spend while building **Meterline**, a cost-analysis tool. I'm not selling anything today—candid critique of what doesn't work is most helpful. Do I have your consent to take notes and use anonymized findings for research, without publishing your name, company, or exact private metrics unless you explicitly approve?"

### 2. Screening & Context (2 min)
1. What is your role and company stage, and how are you involved when choosing models or reviewing monthly AI API invoices?
2. Which LLM providers and specific models are running in your stack today?
3. If you're comfortable sharing, roughly how much is your team spending on LLM APIs per month right now?

### 3. Current LLM Usage & Cost Management (3 min)
4. Walk me through the last time you tried to estimate a new AI feature's cost or explain an unexpected change in your monthly LLM bill. What tools or tabs did you open?
5. How do you track different workloads separately (for example, chat vs. extraction vs. coding vs. multi-step workflows) when reviewing spend?
6. Where did manual spreadsheets, provider dashboards, or existing estimators fall short or create extra work for you?

### 4. Existing Optimization Practices (3 min)
7. Have you changed which models power any production workloads in the last 3 months? What triggered that review, and how did you evaluate whether the change held up?
8. How does your team decide whether to use features like prompt caching or batch processing—have you adopted either, or decided against them?
9. How are prompts routed across models in your application today (one default model, or separate paths by task/complexity), and what shaped that setup?

### 5. Trust, Pricing Accuracy & Data Privacy (3 min)
*(Optional: show the local Meterline results view without pitching projected savings as guaranteed.)*
10. When an external cost calculator estimates potential savings, what makes you trust those numbers enough to share internally versus dismiss them immediately?
11. How do you react when a calculator separates public list-price savings from an unverified committed-discount scenario and flags unverified long-context cliffs (`>100K` / `>272K` input tokens) as requiring review instead of showing one blended number?
12. If you generated a shareable optimization report link (`/r/:shareId`) to forward inside your company, which specific fields would *have* to be stripped or hidden before you would send it? *(Ask openly first, then check whether replacing workload names with generic labels like `Workload 1` covers privacy concerns.)*

### 6. Willingness to Pay (Open-Ended First — 2 min)
13. **Open-ended WTP (ask BEFORE mentioning any price, fee, or business model):** Assuming a tool reliably helped your team audit and reduce LLM spend, how would you expect or prefer to pay for something like that—if you'd pay at all—and what price level or ROI threshold would feel reasonable inside your budget?
14. Tell me about the last cost-optimization, observability, or DevOps tool your team decided to pay for rather than keeping a free script or spreadsheet. How was it priced, and what made internal approval easy or hard?
15. *(Optional follow-up ONLY after recording unprompted answers to Q13–Q14):* Which billing model—if any—would fit how your company buys infrastructure tools (for example: one-time audit, monthly software fee, or performance/routed-spend pricing), and why?

### 7. Closing Question (1 min)
16. What is the biggest day-to-day headache around managing LLM costs or model quality that I didn't ask about—and is there another engineer or founder dealing with similar spend whom you'd recommend I talk to?
