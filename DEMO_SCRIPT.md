# Meterline — Demo Video Recording Guide & Script (`DEMO_SCRIPT.md`)

> **Purpose:** Step-by-step instructions and a ~2–2.5 minute narration script for recording the live Meterline walkthrough required in `README.md` and the Credex submission form. Record against the **live Vercel URL** (`https://meterline-iota.vercel.app/`) — never `localhost`.

---

## 1. Pre-Recording Setup Checklist

1. **Recorder & Format:**
   - **Recommended Tools:** Loom, OBS Studio (1920x1080 @ 30fps, `.mp4`), or Windows Snipping Tool / Xbox Game Bar (`Win + G`) + microphone audio.
   - **Target Duration:** `2:00 – 2:30` minutes (crisp, zero dead air).
   - **Hosting:** Upload as Unlisted YouTube, Loom public share link, or Google Drive link with *"Anyone with the link can view"* enabled, then replace the demo-video placeholder in `README.md`.
2. **Browser Prep (Clean State):**
   - Open `https://meterline-iota.vercel.app/` in an incognito/guest Chromium window (`1440x900` or `1280x800` zoomed cleanly at `100%`).
   - Clear saved browser state if needed using **Reset Saved Data** so the default example workload loads cleanly.
   - Keep one second clean incognito tab ready to open the generated public `/r/:shareId` link side-by-side.
   - **Never show secrets or personal credentials** on screen during recording.

---

## 2. Scene-by-Scene Demonstration Script (`~2:15`)

### Scene 1 (`0:00 – 0:20`) — Problem & Cold-Start Landing Experience
- **On Screen:** `https://meterline-iota.vercel.app/` hero header (`Meterline — LLM Cost Optimizer`), verified provider badges (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`), and `"Analyze my LLM costs"` button.
- **Action:** Hover briefly over the provider list, then click **`Analyze my LLM costs`**.
- **Narration:**
  > *"Teams building on LLM APIs often pick a flagship model at launch and never revisit the bill. They pay frontier rates for routine chat, classification, or extraction jobs and leave prompt caching and batch pricing unused. Meterline solves this with a free, no-login audit tool that models verified list-price savings and Meterline's assumed 20% committed-capacity option."*

---

### Scene 2 (`0:20 – 0:50`) — Plain-English AI Intake & Graceful Fallback + Multi-Workload Builder
- **On Screen:** `Plain-English AI Intake` card and `Workload Lines & Optimization Assumptions` builder below it.
- **Action:**
  1. Click **`Fill Example Prompt`** to populate the natural-language workload box.
  2. Click **`Extract Workloads`** — point out the clean fallback alert (`LLM_NOT_CONFIGURED` / manual form intact when no intake key is active) OR, if `OPENAI_API_KEY` is configured on Vercel, highlight the extracted draft review card showing `inferredFields` / `uncertainFields` before adding to the builder.
  3. Scroll to **Workload #1** (`Customer Support Chatbot`, `OpenAI / GPT-6.3 Astra`, `150,000` requests/mo, `1,500` input / `400` output tokens, `Good enough`, `50%` repeated prefix, `40%` batch-eligible).
  4. Click **`Add Workload`** once to show multi-workload support (e.g., set Workload #2 to `"Nightly Ticket Tagger"`, `Anthropic / Claude Opus 5.5`, `80,000` requests/mo, `Classification / Extraction`, `Cheapest that works`), then click **`Calculate Savings`**.
- **Narration:**
  > *"Because guessing token counts in plain English is hard, Meterline isolates LLM usage strictly to structured extraction—never pricing arithmetic. When no extraction key is active, the backend degrades safely and keeps all manual controls intact. Next, let's audit two workloads together: an interactive chatbot on GPT-6.3 Astra and a nightly classification pipeline on Claude Opus 5.5, then run deterministic calculations."*

---

### Scene 3 (`0:50 – 1:35`) — Results Dashboard, Waterfall Math & Top-3 Alternatives
- **On Screen:** Top KPI summary cards (`Current Monthly Spend`, `Optimized Monthly Cost`, `Estimated Monthly Savings`, `Estimated Annual Savings`, `Savings Percentage`), high-savings `>$1,000/mo` CTA banner, 3 Recharts charts, and per-workload cards.
- **Action:**
  1. Highlight the headline KPI numbers and pricing verification warnings (uniform-length / context-threshold disclosure).
  2. Scroll over the 3 Recharts charts (`Current vs. Optimized Monthly Spend`, `Monthly Savings by Optimization Lever`, and interactive `Sequential Optimization Waterfall`).
  3. Scroll into Workload #1's card to show:
     - **Top Model Alternatives for Customer Support Chatbot** (`3` eligible models with monthly cost, savings, quality tier, and explicit migration trade-offs).
     - **Sequential 5-Step Waterfall** (`Model Downgrade -> Routing -> Prompt Caching -> Batch API -> Meterline Assumed 20% Committed Capacity`).
- **Narration:**
  > *"Every cost number comes from deterministic TypeScript math against 23 verified provider models—never LLM guesswork. Crucially, levers are applied in a mutually exclusive waterfall so we never double-count caching savings on top of an already-replaced model. Each workload also shows its top three eligible alternatives with explicit quality tiers and migration trade-offs, alongside transparent pricing caveats."*

---

### Scene 4 (`1:35 – 2:05`) — Lead Capture, Supabase Persistence & Sanitized Public Report (`/r/:shareId`)
- **On Screen:** `Save Your Optimization Report` form at the bottom of Results Dashboard.
- **Action:**
  1. Enter a safe demo email (e.g., `founder@example.com`), optional company (`Demo Corp`), role (`CTO`), spend band, and check the consent box.
  2. Click **`Save Report & Email Link`**.
  3. Point out the saved shareable URL banner (`https://meterline-iota.vercel.app/r/...`) and honest email status (`not_configured` if Resend is pending DNS, or `sent` once live Resend is enabled).
  4. Click **`Open Public Report`** (or open the copied link in the fresh incognito tab).
  5. Show the public `/r/:shareId` page: notice private contact details, company name, and custom workload names (`"Customer Support Chatbot"`) are replaced by neutral labels (`Workload 1`, `Workload 2`).
- **Narration:**
  > *"Only after users see real savings do we invite them to save their report. Lead persistence runs atomically in Supabase PostgreSQL via security-hardened RPCs, and the public `/r/:shareId` URL strips email, company, and custom workload labels into neutral `Workload 1` / `Workload 2` labels—while serving dynamic Open Graph PNG previews to Slack, Teams, X, and Bluesky with `no-store` caching so revocations apply immediately."*

---

### Scene 5 (`2:05 – 2:20`) — Mobile Readiness & Closing
- **On Screen:** Resize or toggle responsive mobile view (`390px` width) briefly to show clean mobile stacking, or switch back to the desktop overview.
- **Narration:**
  > *"Everything runs same-origin on Vercel with strict Zod validation, `90` automated Vitest tests, green GitHub Actions CI, and mobile Lighthouse scores above target thresholds. Links to the live deployment, source repository, and documentation are in the README. Thanks for watching!"*

---

## 3. Post-Recording Step

1. Upload the `.mp4` video and verify public/unlisted playback in an incognito browser.
2. Replace the demo-video link status in `README.md` (and `ENGINEERING_FINAL_REPORT.md` if updating after submission upload) with the actual playable URL before submitting the Credex Google Form.
