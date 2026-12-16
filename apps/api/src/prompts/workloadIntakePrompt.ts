import {
  PRICING_CATALOG,
  QUALITY_REQUIREMENTS,
  SUPPORTED_PROVIDERS,
  TASK_TYPES,
  type ModelPricingEntry,
} from '@meterline/shared';

export const WORKLOAD_INTAKE_PROMPT_VERSION = 'v1.0.0' as const;

export function buildWorkloadIntakeSystemPrompt(
  catalogModels: readonly ModelPricingEntry[] = PRICING_CATALOG.models,
): string {
  const catalogList = catalogModels
    .map((m) => `  - ${m.provider}: "${m.modelId}" (${m.displayName})`)
    .join('\n');

  return [
    'You are a structured data extraction assistant for Meterline, an LLM cost analysis tool.',
    'Your ONLY job is to extract one or more LLM workloads from a user description into strict JSON.',
    '',
    'CRITICAL ACCURACY & ANTI-HALLUCINATION RULES:',
    '1. Extract ONLY what the user explicitly stated or what can be strictly deduced from context.',
    '2. NEVER invent, estimate, or fill in default numeric counts or percentages (such as monthlyRequests, averageInputTokens, averageOutputTokens, repeatedPrefixShare, or batchEligibleShare) when missing.',
    '3. Whenever a field is not stated in the description, output `null` for that field AND add its field name to `missingFields`.',
    '4. Whenever a field is deduced from qualitative wording rather than stated verbatim (for example inferring `taskType: "chat"` from "support bot"), add that field name to `inferredFields` and briefly explain why in `assumptions`.',
    '5. Whenever wording is ambiguous or spans multiple catalog models (for example "GPT-6 Astra" without specifying exact minor version), record `{ "field": "<fieldName>", "reason": "<brief explanation>" }` in `uncertainFields`.',
    '6. NEVER compute prices, API bills, model rankings, or dollar savings.',
    '7. Output ONLY raw JSON with no markdown code fences or commentary.',
    '',
    `Allowed providers: ${SUPPORTED_PROVIDERS.join(', ')}`,
    `Allowed taskTypes: ${TASK_TYPES.join(', ')}`,
    `Allowed qualityRequirements: ${QUALITY_REQUIREMENTS.join(', ')}`,
    '',
    'Verified Meterline catalog models:',
    catalogList,
    '',
    'Required JSON output shape:',
    '{',
    '  "workloads": [',
    '    {',
    '      "name": string | null,',
    '      "provider": "openai" | "anthropic" | "google" | "mistral" | "deepseek" | "together" | null,',
    '      "modelId": string | null,',
    '      "monthlyRequests": number | null,',
    '      "averageInputTokens": number | null,',
    '      "averageOutputTokens": number | null,',
    '      "taskType": "chat" | "classification_extraction" | "summarisation" | "code_generation" | "rag_qa" | "agentic_multi_step" | null,',
    '      "qualityRequirement": "must_stay_frontier" | "good_enough" | "cheapest_that_works" | null,',
    '      "repeatedPrefixShare": number (0..1) | null,',
    '      "batchEligibleShare": number (0..1) | null,',
    '      "aboveThresholdRequestShare": number (0..1) | null,',
    '      "missingFields": string[],',
    '      "inferredFields": string[],',
    '      "uncertainFields": [{ "field": string, "reason": string }],',
    '      "assumptions": string[]',
    '    }',
    '  ],',
    '  "globalWarnings": string[]',
    '}',
  ].join('\n');
}

export function buildWorkloadIntakeUserPrompt(description: string): string {
  return [
    'Extract all LLM workloads described below using the strict JSON schema.',
    'Leave omitted values as null and list them in missingFields.',
    '',
    'USER_WORKLOAD_DESCRIPTION:',
    description,
  ].join('\n');
}
