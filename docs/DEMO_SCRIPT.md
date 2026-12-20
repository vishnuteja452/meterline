# Meterline — Demo Presentation & 3–5 Minute Video Script (`docs/DEMO_SCRIPT.md`)

> **Target Length:** `3:15 – 4:00` minutes (inside the 3–5 minute requirement).  
> **Live Recording Target:** **`https://meterline-iota.vercel.app/`** *(actual deployed Vercel application — never fabricated mocks or `localhost`)*.  
> **Recorded Video File (Local Ready-to-Upload Master):** Generated locally as `docs/demo/meterline-demo.webm` *(add live voiceover or follow timestamps below before uploading to YouTube Unlisted/Public, then paste the real accessible URL into `README.md`)*.

---

## Pre-Recording & Honesty Rules

1. **Demonstrate real production behavior only:**
   - Calculation engine, Recharts visualizations, Supabase lead persistence, and PII-stripped `/r/:shareId` public reports are **live and functional** on `https://meterline-iota.vercel.app/`.
   - **LLM Natural-Language Extraction (`POST /api/intake`):** `OPENAI_API_KEY` is currently **not configured** in Vercel production, so clicking `Extract Workloads` returns `503 LLM_NOT_CONFIGURED` and surfaces the clean manual fallback banner. Never claim live OpenAI extraction works on the current deployment unless `OPENAI_API_KEY` has been added.
   - **Resend Email Delivery:** `RESEND_API_KEY` and sender-domain DNS are **not configured** (`BLOCKED`), so saving a report displays `emailDeliveryStatus: "not_configured"` while generating a real, live `/r/:shareId` link. Never claim email delivery succeeded in production without Resend DNS configured.
2. **Keep private credentials out of screen:** Never open `.env`, Supabase API keys, or Vercel environment value modals while recording.

---

## Final Timed Narration & Walkthrough (`3:25`)

### `0:00 – 0:25` — Landing Page & Problem Framing (`HeroSection`)
- **On Screen (`https://meterline-iota.vercel.app/`):** Show header (`Catalog snapshot: 2026-12-16`), headline (`Meterline — LLM Cost Optimizer`), 3 value cards (`Quality-Tier Aware`, `Sequential Waterfall`, `PII-Safe Public Links`), and all `6` supported provider chips (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`). Click **`Analyze my LLM costs`**.
- **Narration:**
  > *"Hi, I'm Vishnu, and this is Meterline — an LLM Cost Optimizer deployed live on Vercel with a React, TypeScript, Tailwind, and Recharts frontend, Node.js serverless API functions, and Supabase PostgreSQL. Teams pick frontier models at launch and leave simple chat, classification, or extraction jobs on flagship rates without caching or batching. Let's walk through the live app."*

---

### `0:25 – 0:55` — Plain-English AI Intake & Honest Fallback Disclosure
- **On Screen (`Plain-English AI Intake`):** Click **`Fill Example Prompt`**, then click **`Extract Workloads`** to show the real `503 LLM_NOT_CONFIGURED` fallback alert (`Natural-language intake fallback`).
- **Narration:**
  > *"Meterline includes a plain-English workload extractor designed to convert descriptions into structured workload rows using schema-validated JSON extraction, catalog ID reconciliation, and a `$5/day` admission guard—used strictly for text extraction, never for dollar arithmetic. On this live deployment, `OPENAI_API_KEY` is intentionally not configured yet, so Meterline degrades cleanly with this fallback banner and preserves manual input instead of breaking."*

---

### `0:55 – 1:35` — Multi-Line Workload Builder & Scenario Assumptions
- **On Screen (`Workload Lines & Optimization Assumptions`):**
  1. Show **Workload #1** (`Customer Support Chat`, `OpenAI / GPT-6.3 Astra`, `150,000` req/mo, `1,500` in / `400` out, `Chat`, `Good enough is fine`, `50%` prefix, `40%` batch).
  2. Click **`Add Workload`** and configure **Workload #2** (`Nightly Ticket Tagger`, `Anthropic / Claude Opus 5.5`, `80,000` req/mo, `1,000` in / `200` out, `Classification / Extraction`, `Cheapest that works`, `60%` prefix, `90%` batch).
  3. Scroll to **`Calculation & Scenario Assumptions`** (`2026-12-16`, `40%` easy-traffic routing share, `95%` cache hit rate, uniform-length assumption toggle).
- **Narration:**
  > *"Below intake, teams can enter multiple workloads manually with local browser persistence. We have a GPT-6.3 Astra customer support chatbot paired with an Anthropic Claude Opus 5.5 nightly ticket tagger. Notice the explicit quality constraints—`Good enough is fine` vs. `Cheapest that works`—and deterministic scenario assumptions including pricing snapshot date and uniform-length disclosure. Click **Calculate Savings**."*

---

### `1:35 – 2:00` — Results Dashboard Headlines, Pricing Warnings & Deterministic Math
- **On Screen (`ResultsDashboard` KPIs):** Point to **Current Monthly Cost**, **Optimized Monthly Cost (List Rates)** vs. **After Assumed 20% Committed Discount**, **Estimated Monthly & Annual Savings**, **Savings %**, pricing accuracy status, pricing warnings (`>100K` / `>272K` context cliffs), and the `High Optimization Potential (> $1,000/month)` banner.
- **Narration:**
  > *"All math runs deterministically in TypeScript inside our shared `@meterline/shared` engine against verified official provider rate cards—never by an LLM. At the top we compare baseline monthly spend against optimized spend both at public list rates and with Meterline's clearly labeled assumed 20% committed-capacity scenario, alongside annual savings and honest long-context warnings."*

---

### `2:00 – 2:35` — Savings Charts, 5-Step Sequential Waterfall & Top-3 Alternatives
- **On Screen (`Spend & Optimization Visualizations` + Workload Breakdown Cards):**
  1. Scroll through all `3` Recharts charts (`Current vs. Optimized Monthly Spend`, `Monthly Savings by Optimization Lever`, `Sequential Optimization Waterfall`).
  2. Show Workload #1 and Workload #2 cards with **Sequential 5-Step Waterfall** (`Model Downgrade -> Easy-Traffic Routing -> Prompt Caching -> Batch API -> Assumed 20% Committed Capacity`) and **Top-3 Model Alternatives** per workload line (`Quality Tier`, savings, and engineering trade-offs).
- **Narration:**
  > *"These charts and per-workload tables show a strict sequential waterfall—each optimization applies to remaining spend only, so savings never double-count. For every workload, Meterline also ranks up to three verified alternative models meeting its quality requirement, highlighting SDK migration, Peak UTC pricing windows, and promo expiration dates."*

---

### `2:35 – 3:05` — Lead Capture & Supabase Persistence
- **On Screen (`Save & Share Optimization Report`):** Fill email, company, role, and spend band, check consent, and click **`Save Report & Email Link`**. Highlight the returned share URL (`https://meterline-iota.vercel.app/r/...`) and honest email status notice (`not_configured` because Resend DNS/API credentials are not yet configured).
- **Narration:**
  > *"Submitting the report calls `/api/leads`, recomputes costs server-side to prevent client tampering, deduplicates concurrent submissions atomically in Supabase PostgreSQL, and creates a shareable link. Notice Resend email delivery honestly shows not configured until a verified sending domain is connected, while persistence and link generation work live."*

---

### `3:05 – 3:25` — Public Shareable Report (`/r/:shareId`) & Privacy Boundary
- **On Screen (`/r/:shareId` Public View):** Click **`Open Public Report`**. Show `Public Sanitized Report` badge, `Workload 1` and `Workload 2` labels (proving custom workload names and lead email/company PII are stripped), scroll cleanly over charts/alternatives, and close cleanly on the deployed URL.
- **Narration:**
  > *"Opening the public `/r/:shareId` page demonstrates our privacy boundary: personal emails, company metadata, and private workload names such as 'Nightly Ticket Tagger' are stripped into neutral `Workload 1` and `Workload 2` labels, while crawler routes serve live Open Graph PNG previews with `no-store` revocation headers. Everything runs live on Vercel with 90 passing automated tests and green GitHub Actions CI. Thanks for watching."*
