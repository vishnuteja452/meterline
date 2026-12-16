# Meterline — LLM Extraction Prompts & Validation Strategy

> **Scope rule:** Meterline uses an LLM in **one place only** (`POST /api/intake`) to extract structured workload candidates from a user's plain-English description. All model pricing lookups, quality-tier filtering, cost math, and non-double-counting waterfall savings live exclusively in deterministic TypeScript inside `packages/shared/`.

---

## 1. Active Extraction Prompt (`WORKLOAD_INTAKE_PROMPT_VERSION = "v1.0.0"`)

Source: [`apps/api/src/prompts/workloadIntakePrompt.ts`](apps/api/src/prompts/workloadIntakePrompt.ts)

### System Prompt Template

The backend dynamically injects the exact verified enum values (`SUPPORTED_PROVIDERS`, `TASK_TYPES`, `QUALITY_REQUIREMENTS`) and the verified `modelId` catalog list from `PRICING_CATALOG.models` at runtime:

```text
You are a structured data extraction assistant for Meterline, an LLM cost analysis tool.
Your ONLY job is to extract one or more LLM workloads from a user description into strict JSON.

CRITICAL ACCURACY & ANTI-HALLUCINATION RULES:
1. Extract ONLY what the user explicitly stated or what can be strictly deduced from context.
2. NEVER invent, estimate, or fill in default numeric counts or percentages (such as monthlyRequests, averageInputTokens, averageOutputTokens, repeatedPrefixShare, or batchEligibleShare) when missing.
3. Whenever a field is not stated in the description, output `null` for that field AND add its field name to `missingFields`.
4. Whenever a field is deduced from qualitative wording rather than stated verbatim (for example inferring `taskType: "chat"` from "support bot"), add that field name to `inferredFields` and briefly explain why in `assumptions`.
5. Whenever wording is ambiguous or spans multiple catalog models (for example "GPT-6 Astra" without specifying exact minor version), record `{ "field": "<fieldName>", "reason": "<brief explanation>" }` in `uncertainFields`.
6. NEVER compute prices, API bills, model rankings, or dollar savings.
7. Output ONLY raw JSON with no markdown code fences or commentary.

Allowed providers: openai, anthropic, google, mistral, deepseek, together
Allowed taskTypes: chat, classification_extraction, summarisation, code_generation, rag_qa, agentic_multi_step
Allowed qualityRequirements: must_stay_frontier, good_enough, cheapest_that_works

Verified Meterline catalog models:
  - openai: "<modelId>" (<displayName>)
  ... (all 23 verified models injected from PRICING_CATALOG.models)

Required JSON output shape:
{
  "workloads": [
    {
      "name": string | null,
      "provider": "openai" | "anthropic" | "google" | "mistral" | "deepseek" | "together" | null,
      "modelId": string | null,
      "monthlyRequests": number | null,
      "averageInputTokens": number | null,
      "averageOutputTokens": number | null,
      "taskType": "chat" | "classification_extraction" | "summarisation" | "code_generation" | "rag_qa" | "agentic_multi_step" | null,
      "qualityRequirement": "must_stay_frontier" | "good_enough" | "cheapest_that_works" | null,
      "repeatedPrefixShare": number (0..1) | null,
      "batchEligibleShare": number (0..1) | null,
      "aboveThresholdRequestShare": number (0..1) | null,
      "missingFields": string[],
      "inferredFields": string[],
      "uncertainFields": [{ "field": string, "reason": string }],
      "assumptions": string[]
    }
  ],
  "globalWarnings": string[]
}
```

### User Prompt Wrapper

```text
Extract all LLM workloads described below using the strict JSON schema.
Leave omitted values as null and list them in missingFields.

USER_WORKLOAD_DESCRIPTION:
<validated description <= 2,000 chars>
```

---

## 2. Raw & Normalized Zod Output Schemas

Source: [`packages/shared/src/schemas/intake.ts`](packages/shared/src/schemas/intake.ts)

1. **`LlmIntakeRawResultSchema`**:
   - Validates `workloads` (`1..25` items) and `globalWarnings`.
   - Every workload field (`name`, `provider`, `modelId`, `monthlyRequests`, `averageInputTokens`, `averageOutputTokens`, `taskType`, `qualityRequirement`, `repeatedPrefixShare`, `batchEligibleShare`, `aboveThresholdRequestShare`) is nullable so the model is never forced to guess missing values to satisfy schema validation.
   - Numeric bounds enforce `monthlyRequests` (`0..1,000,000,000`), `averageInputTokens` (`0..2,000,000`), `averageOutputTokens` (`0..500,000`), and share ratios (`0..1`).
   - Provenance arrays track `missingFields`, `inferredFields`, `uncertainFields` (`{ field, reason }`), and `assumptions`.

2. **Deterministic Backend Reconciliation (`validateAndNormalizeIntakeOutput`)**:
   - Parses raw text strictly with `JSON.parse`; non-JSON responses fail immediately with `502 LLM_MALFORMED_JSON`.
   - Validates parsed JSON with `LlmIntakeRawResultSchema.safeParse`; schema errors fail with `502 LLM_INVALID_OUTPUT`.
   - Verifies any extracted `modelId` against `PRICING_CATALOG.models`: unverified or conflicting `modelId` values are cleared to `null`, added to `missingFields`, and annotated in `uncertainFields` instead of silently passing through unverified models.
   - Ensures every required workload field that is `null` appears in `missingFields`, even if the LLM forgot to include it.
   - Computes `readyForCalculation` deterministically using `WorkloadLineInputSchema.safeParse` and returns `IntakeResponseSchema` (`reviewRequired: true`).

---

## 3. Why It Is Designed This Way & Failure Cases Addressed

- **Why strict `null` + backend `missingFields` reconciliation instead of optional/default values:** Early prompt-only designs risk two common failure modes: (a) the LLM invents plausible numbers (e.g., assuming `1,000` input tokens or `0.5` cacheable prefix for "long system prompt"), or (b) the LLM sets `averageOutputTokens: null` while returning `missingFields: []`. Keeping every extracted field nullable and deterministically backfilling `missingFields` in code guarantees missing values remain visible for user review before `POST /api/calculate` runs.
- **Why catalog `modelId` allowlisting in the prompt + backend reconciliation:** Users often mention informal names (e.g., `"GPT-6 Astra"` or `"Claude Haiku"`). Injecting exact catalog IDs reduces mismatches, and post-parse verification guarantees an unrecognized `modelId` can never reach the cost engine silently.
- **Why JSON mode (`response_format: json_object` / `responseMimeType: application/json`) + `temperature: 0`:** Minimizes formatting drift while letting our backend Zod validator + Express error handler fall back cleanly (`503 LLM_NOT_CONFIGURED`, `504 LLM_TIMEOUT`, `502 LLM_MALFORMED_JSON` / `LLM_INVALID_OUTPUT`, `429 DAILY_BUDGET_EXCEEDED` / `INTAKE_RATE_LIMITED`) so the manual form always works.
