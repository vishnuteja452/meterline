# Meterline — LLM Extraction Prompts & Validation Strategy (`PROMPTS.md`)

> **Scope Rule:** Meterline uses an LLM in **one place only** (`POST /api/intake`) to extract structured workload candidates from a user's plain-English description. All model pricing lookups, quality-tier filtering, cost arithmetic, and sequential 5-step waterfall savings execute deterministically in TypeScript inside `packages/shared/src/engine/calculator.ts`.

---

## 1. Active Extraction Prompt (`WORKLOAD_INTAKE_PROMPT_VERSION = "v1.0.0"`)

Source: [`apps/api/src/prompts/workloadIntakePrompt.ts`](apps/api/src/prompts/workloadIntakePrompt.ts)

### System Prompt (`buildWorkloadIntakeSystemPrompt`)

At runtime, the backend dynamically injects the exact verified enum values (`SUPPORTED_PROVIDERS`, `TASK_TYPES`, `QUALITY_REQUIREMENTS`) and all `23` verified catalog `modelId` + `displayName` entries from `PRICING_CATALOG.models`:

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
  ... (all 23 verified models injected dynamically from PRICING_CATALOG.models)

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

### User Prompt (`buildWorkloadIntakeUserPrompt`)

```text
Extract all LLM workloads described below using the strict JSON schema.
Leave omitted values as null and list them in missingFields.

USER_WORKLOAD_DESCRIPTION:
<validated description <= 2,000 chars>
```

---

## 2. Backend Provider Configuration, Validation & Rejection Behavior

Sources: [`packages/shared/src/schemas/intake.ts`](packages/shared/src/schemas/intake.ts) · [`apps/api/src/services/llmIntakeService.ts`](apps/api/src/services/llmIntakeService.ts)

1. **Provider Request Formatting (`createHttpLlmProviderCaller`):**
   - **OpenAI:** `POST https://api.openai.com/v1/chat/completions` with `temperature: 0`, `max_tokens`, and `response_format: { type: 'json_object' }`.
   - **Anthropic:** `POST https://api.anthropic.com/v1/messages` (`anthropic-version: 2023-06-01`) with `temperature: 0`, `max_tokens`, `system`, and JSON-strict prompt instructions.
   - **Gemini:** `POST https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent` (`x-goog-api-key` header) with `generationConfig: { temperature: 0, maxOutputTokens, responseMimeType: 'application/json' }`.
   - Every upstream request enforces `AbortSignal.timeout(LLM_TIMEOUT_MS)` (`504 LLM_TIMEOUT`), maps provider 429s to `429 LLM_RATE_LIMITED`, and falls back cleanly when unconfigured (`503 LLM_NOT_CONFIGURED`).
2. **Strict Schema Validation (`LlmIntakeRawResultSchema`):**
   - Enforces `1..25` workloads and bounded numeric limits (`monthlyRequests` `0..1,000,000,000`, `averageInputTokens` `0..2,000,000`, `averageOutputTokens` `0..500,000`, ratio fields `0..1`).
   - Non-JSON output fails immediately with `502 LLM_MALFORMED_JSON`; schema violations fail with `502 LLM_INVALID_OUTPUT`.
3. **Unknown / Conflicting Model Handling & Readiness Guard (`reconcileExtractedItem` & `validateAndNormalizeIntakeOutput`):**
   - Extracted `modelId` values not matching an exact entry in `PRICING_CATALOG.models` (or conflicting with an extracted `provider`, such as `provider: "openai"` + `modelId: "claude-opus-5-5"`) are **cleared to `null`**, added to `missingFields`, annotated in `uncertainFields` + `assumptions`, and never allowed to pass silently into pricing math.
   - Any `null` value across `REQUIRED_INTAKE_FIELDS` is deterministically backfilled into `missingFields`, even if omitted by the LLM.
   - **`readyForCalculation` Rule:** A draft is marked `readyForCalculation: true` **only** if `buildReadyWorkloadCandidate(draft).success === true`, `missingFields.length === 0`, **and** `uncertainFields` contains no entry for `modelId` (even when `modelId` matches a catalog entry). Every `/api/intake` response forces `reviewRequired: true` so users review and edit drafts in the UI before calling `POST /api/calculate`.
4. **Prompt Token Cost Admission Guard (`DailySpendTracker`):**
   - Before dispatch, `estimateMaxCallCostUsd()` estimates approximate pre-call spend from **both** `systemPrompt` and `userPrompt` lengths plus `LLM_MAX_TOKENS`, reserving synchronously against `LLM_DAILY_SPEND_CAP_USD` (`<= $5.00/day`). This is an in-memory admission-control guard (not a live provider billing cap).

---

## 3. Prompt Design Decisions & Verification Scope

- **Why strict nullable fields instead of default numeric values:** Prevents an LLM from fabricating plausible defaults (e.g., `1,000` tokens or `0.5` cache share) when users write vague phrases such as `"long system prompt"`.
- **Why dynamic `modelId` injection + post-parse catalog lookup:** Reduces informal naming drift (`"GPT-6 Astra"`), while backend reconciliation guarantees unverified model identifiers cannot trigger cost calculations.
- **Verification Scope Disclosure:** Prompt structure, strict JSON failures, invalid schemas, unknown/conflicting model clearing, `uncertainFields` readiness blocking, and provider HTTP parsing are verified via mocked Vitest suites (`apps/api/src/__tests__/intake.test.ts` — `12` tests). Live extraction accuracy across external OpenAI/Anthropic/Gemini accounts has not been evaluated against live API keys.
