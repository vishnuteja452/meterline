# Meterline — Unit Economics Framework (`UNIT_ECONOMICS.md`)

> **Important Disclosure:** Meterline is pre-launch with zero paying customers. All channel weights, volumes, discounts, take rates, CAC estimates, churn assumptions, and revenue scenarios below are **illustrative planning assumptions**, not observed financial results.

## 1. Core Business Model vs. Implemented Functionality
- **Implemented Today (Live on Vercel + Supabase):** Free self-serve cost calculator, optional plain-English LLM intake (`<= \$5/day` cap), Supabase PostgreSQL lead/report storage, Resend email delivery integration, and PII-stripped `/r/:shareId` shareable reports.
- **Intended Business Model (Unvalidated Hypothesis, Not Yet Implemented):** Meterline aims to monetize by brokering **committed-use API capacity** (wholesale volume discounts) and operating an **easy-traffic routing gateway** for high-spend accounts surfaced by the `>$1,000/month` lead flow. *(A Pro monitoring SaaS tier remains a separate optional hypothesis.)*
- **Revenue vs. Pass-Through Spend Rule:** Underlying customer API spend routed through Meterline's future gateway is **pass-through supplier volume**, never Meterline revenue or ARR. Only Meterline's net fee or capacity spread counts as revenue.

## 2. Customer Value, Margin & Variable Cost Assumptions
- **Target Customer Spend:** **`\$6,000/month` (`\$72,000/yr`)** baseline list spend across production workloads.
- **Resale / Take-Rate Assumption:** Assume Meterline secures a `20%` wholesale committed discount on `\$5,000/month` of routable spend (`\$4,000/month` wholesale cost) and bills the customer `\$4,500/month`—delivering **\$500/month net customer savings** while retaining a **`\$500/month` (`\$6,000/year`) net spread (ARPA)** (`10%` effective take rate on managed spend).
- **Direct Delivery Costs & Gross Margin (Hypothetical Future Gateway):**
  - Ongoing proxy infra + DB/Resend overhead per paying customer: **`\$20/month`**, yielding **`\$480/month` gross profit** (`96%` gross margin on `\$500/mo` net fee revenue; `9.6%` if compared against `\$5,000/mo` pass-through volume).
  - Pre-sale calculator variable cost: `<= \$0.002` per LLM intake call (at ~50% intake share) + negligible Resend/Supabase marginal cost (`~\$0.0015/lead`).

## 3. Channel-Specific & Weighted Blended CAC Assumptions (Aligned with `GTM.md`)

| Organic Acquisition Channel *(Planning Assumptions)* | Assumed Channel Mix | Est. Time/Sales CAC | Weighted Contribution |
| :--- | :---: | :---: | :---: |
| Direct Founder Outreach & Discovery Calls | `10%` | **\$150** | \$15 |
| `Show HN`, Reddit (`r/LocalLLaMA`, `r/SaaS`, `r/LangChain`), Discords | `50%` | **\$250** | \$125 |
| `/r/:shareId` Share Loop & Committed-Capacity CTA | `40%` | **\$400** | \$160 |
| **Blended Early CAC (`0.10×150 + 0.50×250 + 0.40×400`)** | **`100%`** | Direct cash ad spend: \$0 | **\$300** |

## 4. Funnel Conversion Math (`Report -> Call Booked -> Paying Customer`)
- Assumed funnel rates for qualified high-spend reports:
  - **`10%`** of saved reports (`POST /api/leads`) book a scoping call (`10:1`).
  - **`20%`** of booked calls convert into paying customers (`5:1`).
  - **Net report-to-paying conversion = `10% × 20% = 2.0%`** (**`50` saved reports per paying customer**).
- **Acquisition Cost Check:** 50 reports cost `~\$0.08` in compute/email plus `\$300` weighted qualification CAC = **`\$300.08`** against **`\$480/month`** gross profit per paying customer.

## 5. Target Scenario: \$1M ARR Within 18 Months (Hypothetical)
- **Target:** **`\$1,000,000` ARR (`\$83,333/month` MRR)** strictly from Meterline net fee revenue (`\$500/month` ARPA = `\$6,000/year` per customer).
- **Exact Churn & Acquisition Arithmetic (`1.5%` monthly logo churn):**
  - Active customers needed at Month 18: `\$1,000,000 / \$6,000 = 167 active customers` (`167 × \$6,000 = \$1,002,000` target ARR; underlying managed API spend is pass-through volume and excluded from ARR).
  - Under constant monthly acquisition $N$ and discrete monthly churn $r = 0.015$ over $18$ months:
    $\text{Active}_{18} = N \times \frac{1 - (1 - 0.015)^{18}}{0.015} \approx 15.879 N$.
  - Solving $N \ge 167 / 15.879$ requires **`10.6` new customers/month** (**`190` gross customers closed over 18 months**), yielding **`168` active customers at Month 18** (`\$1,008,000` target ARR) after **`22` churned accounts** (`190 - 168 = 22`).
  - At `2.0%` report-to-paying conversion: requires **`9,500` saved reports** (`~528/month`) and **`950` booked calls** (`~53/month`).
- **Why This Target Is Ambitious:** Neither the routing gateway nor wholesale capacity brokerage is implemented yet; closing ~11 B2B infrastructure contracts/month requires proving production SLAs and zero quality regression first.

## 6. Break-Even & CAC Payback
- **Fixed Cloud Stack (`Vercel` + `Supabase` + `Resend`, `\$45–\$140/month`):** Covered by **1 paying customer (`\$480/month` gross profit)**.
- **CAC Payback:** `\$300 / \$480 = 0.63 months` (`~19 days` at assumed weighted organic CAC; `3.0 months` even at `\$1,440` sales CAC).
