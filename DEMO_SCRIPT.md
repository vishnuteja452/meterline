# Meterline — Demo Presentation & 3–5 Minute Video Script (`DEMO_SCRIPT.md`)

> **Canonical Script:** Also maintained at [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) with synchronized timestamps (`3:25`).  
> **Target Length:** `3:15 – 4:00` minutes (cleanly inside the 3–5 minute target).  
> **Live Recording Target:** **`https://meterline-iota.vercel.app/`** *(never record `localhost`)*.  
> **Output Hosting:** Upload `docs/demo/meterline-demo.webm` (after adding voiceover if desired) to YouTube (Unlisted/Public), Loom, or Google Drive (`Anyone with link can view`), then paste the real accessible URL into `README.md` and the Credex Google Form.

---

## Part 1 — Demo Presentation Structure (Quick Talking Points)

If presenting live or opening with a 30-second overview slide before clicking into the browser:

1. **The Problem:** Engineering teams pick one frontier LLM (`gpt-6.3-astra`, `claude-opus-5-5`) at launch and leave simple chat, classification, and extraction jobs on frontier pricing—ignoring prompt caching, Batch APIs, and easy-traffic routing.
2. **Meterline's Solution:** A free, no-login SaaS optimizer (`React + Vite + Tailwind + Recharts` frontend, `Node.js` Vercel Serverless API, `@meterline/shared` deterministic engine, `Supabase PostgreSQL`, `Resend` transactional email) built to audit real spend and capture qualified high-savings leads (`>$1,000/month`) for Meterline's committed-capacity & routing gateway.
3. **AI Judgment & Financial Rigor:** LLMs run **only** for structured plain-English workload extraction (`POST /api/intake`, schema-validated + budget-capped `<= $5/day`); all pricing (`23` verified models across `6` providers), quality filtering (`MODEL_TIERS.md`), and non-double-counting waterfall calculations execute in deterministic TypeScript.
4. **Trust, Privacy & Growth Loop:** Every saved lead produces a sanitized public `/r/:shareId` link replacing custom workload names with `"Workload 1"`, stripping emails/companies/UUIDs, and serving live Open Graph PNG previews to Slack/Teams/X/Bluesky with `no-store` immediate revocation.

---

## Part 2 — Pre-Recording Setup Checklist

1. **Software:** OBS Studio (`1920x1080`, `30fps`, `.mp4`), Loom, or Windows Snipping Tool / Xbox Game Bar + clear microphone audio.
2. **Browser Prep:**
   - Open `https://meterline-iota.vercel.app/` in an incognito Chromium window (`1440x900` or `1280x800` at `100%` zoom).
   - Click **Reset Saved Data** if old rows exist so the default state starts clean.
   - Keep one second clean incognito tab ready to open the generated `/r/:shareId` public share link.
   - Keep one terminal tab optional ONLY if showing `curl.exe -A "Slackbot-LinkExpanding 1.0"` or keep the demo 100% visual in the browser (do **not** show `.env` or secret keys).

---

## Part 3 — Complete 4-Minute Video Script (All 9 Required Scenes)

### Scene 1 (`0:00 – 0:25`) — Landing Page & Value Proposition
- **Screen:** `https://meterline-iota.vercel.app/` at top of page (`Header`, `HeroSection`, 3 value cards, `6` verified provider badges: `openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`).
- **Action:** Briefly pan/point to the headline, catalog snapshot date (`2026-12-16`), provider chips, and click **`Analyze my LLM costs`**.
- **Narration:**
  > *"Hi, I'm Vishnu, and this is Meterline — an LLM Cost Optimizer built to help founders and engineering leads audit their AI API spend in under two minutes with zero login. Teams launch on flagship models and rarely revisit the bill, overpaying on simple tasks and leaving caching and batch pricing untouched. Meterline models verified pricing across six providers without double-counting discounts."*

---

### Scene 2 (`0:25 – 1:00`) — Natural-Language Intake (AI Extraction + Graceful Fallback)
- **Screen:** `Plain-English AI Intake` panel scrolled cleanly into view.
- **Action:**
  1. Click **`Fill Example Prompt`** so the plain-English multi-sentence description appears (`GPT-6.3 Astra`, `200,000 requests/mo`, `1,500 input / 300 output`, `40%` repeated prefix, `50%` batch-eligible).
  2. Click **`Extract Workloads`**.
  3. **If `OPENAI_API_KEY` is configured on Vercel:** Show the extracted draft review card highlighting `inferredFields` / `missingFields` / `uncertainFields` and confirm before clicking **`Add to Workload Builder`**.
  4. **If no LLM key is set:** Point out the clean **`Natural-language intake fallback`** banner (`503 LLM_NOT_CONFIGURED`) and explain that manual inputs stay 100% preserved and functional.
- **Narration:**
  > *"Estimating token counts is the hardest step for visitors, so Meterline provides plain-English intake backed by strict Zod JSON extraction, model catalog reconciliation, a 15-second timeout, per-IP rate limits, and a $5/day spend admission guard. Notice two critical AI-judgment choices: first, the LLM never calculates dollars; second, users must review extracted and inferred fields before calculation, and when no API key is configured, the app degrades gracefully straight into the manual builder."*

---

### Scene 3 (`1:00 – 1:40`) — Manual Workload Input & `localStorage` Persistence
- **Screen:** `Workload Lines & Optimization Assumptions` card.
- **Action:**
  1. Inspect **Workload #1** (`Customer Support Chat`, `OpenAI / GPT-6.3 Astra`, `150,000` req/mo, `1,500` in / `400` out, `Chat`, `Good enough is fine`, `50%` repeated prefix, `40%` batch-eligible).
  2. Click **`Add Workload`** and configure **Workload #2** (e.g., `"Nightly Ticket Tagger"`, `Anthropic / Claude Opus 5.5`, `80,000` requests/mo, `1,000` input / `200` output, `Classification / Extraction`, `Cheapest that works`, `60%` repeated prefix, `90%` batch-eligible).
  3. Refresh the browser page (`F5`) briefly to show **Workload #1 & #2 persist cleanly in `localStorage`**, then point at `Calculation & Scenario Assumptions` (`Pricing Snapshot Date`, `40%` easy-traffic routing share, `95%` cache hit rate, uniform-length toggle).
- **Narration:**
  > *"Here in the multi-workload builder, we can mix stacks across providers—like an interactive GPT-6.3 Astra chatbot paired with a nightly Claude Opus 5.5 classification job—setting task types, quality constraints, repeated prefix shares, and batch eligibility. State persists automatically in `localStorage` across page reloads, validating against shared Zod schemas so stale or mismatched models never substitute silently."*

---

### Scene 4 (`1:40 – 2:00`) — Cost Calculation & Savings Dashboard Headlines
- **Screen:** Click **`Calculate Savings`** and land on `ResultsDashboard`.
- **Action:** Pause at the top KPI cards (`Current Monthly Cost`, `Optimized Monthly Cost`, `Estimated Monthly Savings`, `Estimated Annual Savings`, `Savings Percentage`), pricing verification pill, `High Optimization Potential (> $1,000/month)` CTA banner, and pricing warnings box.
- **Narration:**
  > *"Clicking Calculate dispatches our validated payload to `/api/calculate`, running deterministic TypeScript pricing math—zero LLM involvement. At the top we immediately see current monthly spend versus optimized spend with and without Meterline's assumed 20% committed-capacity scenario, annualized savings, and honest verification warnings covering long-context cliffs above 100K or 272K tokens."*

---

### Scene 5 (`2:00 – 2:35`) — Savings Dashboard Charts & Sequential Optimization Waterfall
- **Screen:** Scroll cleanly to `Spend & Optimization Visualizations` (`3` Recharts charts) and Workload #1's **Sequential 5-Step Waterfall Table**.
- **Action:**
  1. Point at **`Current vs. Optimized Monthly Spend`** and **`Monthly Savings by Optimization Lever`**.
  2. Scroll to **`Sequential Optimization Waterfall`** (switch selector between Workload #1 and Workload #2 if showing multiple lines) and highlight steps `1 -> 5` inside Workload #1's card.
- **Narration:**
  > *"These Recharts visualizations trace where savings actually come from. Crucially, levers run in a strict mutually exclusive waterfall—Model Downgrade first, then Easy-Traffic Routing, Prompt Caching on the replacement model's actual rates, Batch APIs on remaining non-cached spend, and finally Meterline's assumed 20% committed-capacity discount—guaranteeing zero double-counting and exact reconciliation from baseline to final spend."*

---

### Scene 6 (`2:35 – 3:00`) — Per-Workload Top-3 Model Alternatives
- **Screen:** Scroll into Workload #1's and Workload #2's **`Top Model Alternatives`** comparison tables.
- **Action:** Show all `3` ranked alternative models returned for Workload #1 (e.g., `DeepSeek-V4.1-Flash-1214`, `Mistral Large 4`, `Gemini 3.8 Flash`) and point out the `Quality Tier`, estimated monthly spend, dollar/percent savings, and explicit `Trade-off / Notes` (SDK migration, DeepSeek Peak UTC vs Off-Peak, Gemini `2026-12-31` promo expiry).
- **Narration:**
  > *"For each individual workload line, Meterline surfaces up to the top three eligible alternative models backed by `MODEL_TIERS.md` and `PRICING_SOURCES.md`—respecting quality constraints so a `good enough` workload never downgrades to an economy tier, and listing real engineering trade-offs like UTC peak windows or promotional expiry dates."*

---

### Scene 7 (`3:00 – 3:25`) — Lead Capture & Supabase Persistence
- **Screen:** Scroll to **`Save & Share Optimization Report`** at the bottom of the Results Dashboard.
- **Action:**
  1. Click submit once empty (briefly show Zod inline validation errors for email + consent) OR fill cleanly (`demo-lead@example.com`, optional company `Acme Demo`, role `Staff AI Engineer`, spend band `$5k–$20k/mo`, check consent).
  2. Click **`Save Report & Email Link`**.
  3. Point to the saved report confirmation showing the unique generated share URL (`https://meterline-iota.vercel.app/r/...`) and email delivery status (`not_configured` if Resend DNS is pending, or `sent` once Resend is active).
- **Narration:**
  > *"Only after the user sees concrete savings do we ask for their email to save the report. Submitting hits `/api/leads`, recomputes costs server-side to prevent tampering, deduplicates concurrent submissions atomically via a PostgreSQL RPC with `pg_advisory_xact_lock`, and hands off email delivery to Resend—or degrades safely with your live share link ready to copy."*

---

### Scene 8 (`3:25 – 4:00`) — Public Shareable Report (`/r/:shareId`), Privacy & Mobile View
- **Screen:** Click **`Open Public Report`** (or paste the share URL into the second incognito browser tab).
- **Action:**
  1. Show the public `/r/:shareId` page (`Public Sanitized Report` badge, `Snapshot` & `Expires` dates).
  2. Point out that **`Customer Support Chat` and `Nightly Ticket Tagger` became neutral `Workload 1` and `Workload 2`**, and zero email, company, role, or internal UUID appears anywhere on the page.
  3. Briefly toggle mobile width (`390x844` in DevTools or responsive resize) to demonstrate clean zero-overflow mobile rendering, and close with **GitHub Actions CI / Vitest (`90/90` tests)**.
- **Narration:**
  > *"Opening the shareable `/r/:shareId` URL in a fresh incognito session proves our privacy boundary: private contact details, company names, and custom workload titles are stripped into neutral `Workload 1` / `Workload 2` labels. Meanwhile, crawlers like Slack, Teams, X, and Bluesky receive dynamic 1200x630 Open Graph PNG cards served with `Cache-Control: no-store` so expired or revoked links stop working immediately across every surface. Everything runs on Vercel with 90 passing tests, green CI, and verified live persistence. Thanks for watching!"*
