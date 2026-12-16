# Meterline — Phase 3 Code Review Package (Final)

Verbatim source code, test suites, configuration, and documentation for Phase 3 (Backend API & LLM Workload Intake) after the final audit corrections.

## Table of Contents
1. `packages/shared/src/schemas/dates.ts`
2. `packages/shared/src/schemas/intake.ts`
3. `packages/shared/src/schemas/workload.ts`
4. `packages/shared/src/schemas/calculation.ts`
5. `packages/shared/src/schemas/index.ts`
6. `apps/api/src/config/env.ts`
7. `apps/api/src/prompts/workloadIntakePrompt.ts`
8. `apps/api/src/services/llmIntakeService.ts`
9. `apps/api/src/middleware/errorHandler.ts`
10. `apps/api/src/routes/calculate.ts`
11. `apps/api/src/routes/intake.ts`
12. `apps/api/src/app.ts`
13. `apps/api/src/index.ts`
14. `apps/api/src/__tests__/health.test.ts`
15. `apps/api/src/__tests__/calculate.test.ts`
16. `apps/api/src/__tests__/intake.test.ts`
17. `packages/shared/src/engine/calculator.ts` (`assertValidPricingAsOf` date hardening)
18. `packages/shared/src/__tests__/calculator.test.ts` (Test 22: calendar-date hardening)
19. `.env.example`
20. `PROMPTS.md`
21. `README.md`
22. `ARCHITECTURE.md`
23. `BUILD_LOG.md`

## 1. `packages/shared/src/schemas/dates.ts`

```ts
import { z } from 'zod';

export const DEFAULT_PRICING_AS_OF = '2026-12-16' as const;

const ISO_DATE_CAPTURE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Validates that a string is strictly `YYYY-MM-DD` and represents a real Gregorian calendar date
 * (rejecting invalid months/days such as `2027-99-99` or non-leap-year `2026-02-29`).
 */
export function isValidCalendarDate(value: string): boolean {
  const match = ISO_DATE_CAPTURE_REGEX.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export const PricingAsOfDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.')
  .refine(isValidCalendarDate, {
    message: 'Invalid calendar date.',
  });
```

## 2. `packages/shared/src/schemas/intake.ts`

```ts
import { z } from 'zod';
import {
  ProviderSchema,
  QualityRequirementSchema,
  TaskTypeSchema,
} from './pricing.js';
import { WorkloadLineInputSchema } from './workload.js';

export const INTAKE_DESCRIPTION_MAX_CHARS = 2_000 as const;

export const INTAKE_WORKLOAD_FIELDS = [
  'name',
  'provider',
  'modelId',
  'monthlyRequests',
  'averageInputTokens',
  'averageOutputTokens',
  'taskType',
  'qualityRequirement',
  'repeatedPrefixShare',
  'batchEligibleShare',
  'aboveThresholdRequestShare',
] as const;

export const IntakeFieldNameSchema = z.enum(INTAKE_WORKLOAD_FIELDS);
export type IntakeFieldName = z.infer<typeof IntakeFieldNameSchema>;

export const REQUIRED_INTAKE_FIELDS: readonly IntakeFieldName[] = [
  'name',
  'provider',
  'modelId',
  'monthlyRequests',
  'averageInputTokens',
  'averageOutputTokens',
  'taskType',
  'qualityRequirement',
  'repeatedPrefixShare',
  'batchEligibleShare',
];

export const UncertainFieldSchema = z.object({
  field: IntakeFieldNameSchema,
  reason: z.string().trim().min(1).max(300),
});
export type UncertainField = z.infer<typeof UncertainFieldSchema>;

/**
 * Raw structured shape expected from the LLM extraction step.
 * Unspecified fields must be returned as `null` rather than invented.
 */
export const LlmExtractedWorkloadItemSchema = z.object({
  name: z.string().trim().min(1).max(120).nullable(),
  provider: ProviderSchema.nullable(),
  modelId: z.string().trim().min(1).max(120).nullable(),
  monthlyRequests: z.number().finite().min(0).max(1_000_000_000).nullable(),
  averageInputTokens: z.number().finite().min(0).max(2_000_000).nullable(),
  averageOutputTokens: z.number().finite().min(0).max(500_000).nullable(),
  taskType: TaskTypeSchema.nullable(),
  qualityRequirement: QualityRequirementSchema.nullable(),
  repeatedPrefixShare: z.number().finite().min(0).max(1).nullable(),
  batchEligibleShare: z.number().finite().min(0).max(1).nullable(),
  aboveThresholdRequestShare: z.number().finite().min(0).max(1).nullable().optional(),
  missingFields: z.array(IntakeFieldNameSchema).default([]),
  inferredFields: z.array(IntakeFieldNameSchema).default([]),
  uncertainFields: z.array(UncertainFieldSchema).default([]),
  assumptions: z.array(z.string().trim().min(1).max(300)).default([]),
});

export type LlmExtractedWorkloadItem = z.infer<
  typeof LlmExtractedWorkloadItemSchema
>;

export const LlmIntakeRawResultSchema = z.object({
  workloads: z.array(LlmExtractedWorkloadItemSchema).min(1).max(25),
  globalWarnings: z.array(z.string().trim().min(1).max(300)).default([]),
});

export type LlmIntakeRawResult = z.infer<typeof LlmIntakeRawResultSchema>;

export const IntakeRequestSchema = z.object({
  description: z
    .string({
      required_error: 'Workload description is required.',
      invalid_type_error: 'Workload description must be a string.',
    })
    .trim()
    .min(1, 'Workload description is required.')
    .max(
      INTAKE_DESCRIPTION_MAX_CHARS,
      `Workload description must not exceed ${INTAKE_DESCRIPTION_MAX_CHARS} characters.`,
    ),
});

export type IntakeRequest = z.infer<typeof IntakeRequestSchema>;

export const IntakeWorkloadDraftSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(120).nullable(),
  provider: ProviderSchema.nullable(),
  modelId: z.string().trim().min(1).max(120).nullable(),
  monthlyRequests: z.number().finite().min(0).max(1_000_000_000).nullable(),
  averageInputTokens: z.number().finite().min(0).max(2_000_000).nullable(),
  averageOutputTokens: z.number().finite().min(0).max(500_000).nullable(),
  taskType: TaskTypeSchema.nullable(),
  qualityRequirement: QualityRequirementSchema.nullable(),
  repeatedPrefixShare: z.number().finite().min(0).max(1).nullable(),
  batchEligibleShare: z.number().finite().min(0).max(1).nullable(),
  aboveThresholdRequestShare: z.number().finite().min(0).max(1).nullable(),
  missingFields: z.array(IntakeFieldNameSchema),
  inferredFields: z.array(IntakeFieldNameSchema),
  uncertainFields: z.array(UncertainFieldSchema),
  assumptions: z.array(z.string().trim().min(1).max(300)),
  readyForCalculation: z.boolean(),
});

export type IntakeWorkloadDraft = z.infer<typeof IntakeWorkloadDraftSchema>;

export const IntakeResponseSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  promptVersion: z.string().min(1),
  workloads: z.array(IntakeWorkloadDraftSchema).min(1).max(25),
  warnings: z.array(z.string()),
  readyForCalculation: z.boolean(),
  reviewRequired: z.literal(true),
});

export type IntakeResponse = z.infer<typeof IntakeResponseSchema>;

/**
 * API schema for POST /api/calculate accepting either `{ workloads: [...] }`
 * or a single `{ workload: {...} }` plus optional `assumptions` and `pricingAsOf`.
 */
export function buildReadyWorkloadCandidate(draft: IntakeWorkloadDraft) {
  return WorkloadLineInputSchema.safeParse({
    id: draft.id,
    name: draft.name,
    provider: draft.provider,
    modelId: draft.modelId,
    monthlyRequests: draft.monthlyRequests,
    averageInputTokens: draft.averageInputTokens,
    averageOutputTokens: draft.averageOutputTokens,
    taskType: draft.taskType,
    qualityRequirement: draft.qualityRequirement,
    repeatedPrefixShare: draft.repeatedPrefixShare,
    batchEligibleShare: draft.batchEligibleShare,
    ...(draft.aboveThresholdRequestShare !== null
      ? { aboveThresholdRequestShare: draft.aboveThresholdRequestShare }
      : {}),
  });
}
```

## 3. `packages/shared/src/schemas/workload.ts`

```ts
import { z } from 'zod';
import {
  DEFAULT_PRICING_AS_OF,
  PricingAsOfDateSchema,
} from './dates.js';
import {
  ProviderSchema,
  QualityRequirementSchema,
  TaskTypeSchema,
} from './pricing.js';

export { DEFAULT_PRICING_AS_OF, isValidCalendarDate, PricingAsOfDateSchema } from './dates.js';

export const WorkloadLineInputSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  provider: ProviderSchema,
  modelId: z.string().trim().min(1).max(120),
  monthlyRequests: z.number().finite().min(0).max(1_000_000_000),
  averageInputTokens: z.number().finite().min(0).max(2_000_000),
  averageOutputTokens: z.number().finite().min(0).max(500_000),
  taskType: TaskTypeSchema,
  qualityRequirement: QualityRequirementSchema,
  repeatedPrefixShare: z.number().finite().min(0).max(1),
  batchEligibleShare: z.number().finite().min(0).max(1),
  aboveThresholdRequestShare: z.number().finite().min(0).max(1).optional(),
});

export type WorkloadLineInput = z.infer<typeof WorkloadLineInputSchema>;

export const OptimizationAssumptionsSchema = z.object({
  cacheHitRate: z.number().finite().min(0).max(1).default(0.95),
  routingEasyShare: z.number().finite().min(0).max(1).default(0.4),
  committedCapacityDiscountRate: z.number().finite().min(0).max(0.9).default(0.2),
  pricingAsOf: PricingAsOfDateSchema.default(DEFAULT_PRICING_AS_OF),
  assumeUniformRequestLengths: z.boolean().default(true),
});

export type OptimizationAssumptions = z.infer<typeof OptimizationAssumptionsSchema>;

export const DEFAULT_OPTIMIZATION_ASSUMPTIONS: OptimizationAssumptions = {
  cacheHitRate: 0.95,
  routingEasyShare: 0.4,
  committedCapacityDiscountRate: 0.2,
  pricingAsOf: DEFAULT_PRICING_AS_OF,
  assumeUniformRequestLengths: true,
};

export const CostCalculationRequestSchema = z.object({
  workloads: z.array(WorkloadLineInputSchema).min(1).max(25),
  assumptions: OptimizationAssumptionsSchema.optional(),
});

export type CostCalculationRequest = z.infer<typeof CostCalculationRequestSchema>;

const SingleWorkloadCalculationApiSchema = z
  .object({
    workload: WorkloadLineInputSchema,
    assumptions: OptimizationAssumptionsSchema.partial().optional(),
    pricingAsOf: PricingAsOfDateSchema.optional(),
  })
  .strict();

const MultiWorkloadCalculationApiSchema = z
  .object({
    workloads: z.array(WorkloadLineInputSchema).min(1).max(25),
    assumptions: OptimizationAssumptionsSchema.partial().optional(),
    pricingAsOf: PricingAsOfDateSchema.optional(),
  })
  .strict();

export const CalculateApiRequestSchema = z.union([
  MultiWorkloadCalculationApiSchema,
  SingleWorkloadCalculationApiSchema,
]);

export type CalculateApiRequest = z.infer<typeof CalculateApiRequestSchema>;
```

## 4. `packages/shared/src/schemas/calculation.ts`

```ts
import { z } from 'zod';
import { PricingAsOfDateSchema } from './dates.js';
import {
  ProviderSchema,
  QualityRequirementSchema,
  TaskSuitabilityTierSchema,
  TaskTypeSchema,
} from './pricing.js';
import { OptimizationAssumptionsSchema } from './workload.js';

export const DowngradeOptionSchema = z.object({
  modelId: z.string(),
  displayName: z.string(),
  provider: ProviderSchema,
  qualityTier: TaskSuitabilityTierSchema,
  estimatedMonthlyCost: z.number().nonnegative(),
  monthlySavings: z.number().nonnegative(),
  annualSavings: z.number().nonnegative(),
  savingsPercent: z.number().min(0).max(100),
  reason: z.string(),
  tradeoff: z.string(),
});

export type DowngradeOption = z.infer<typeof DowngradeOptionSchema>;

export const LeverBreakdownDetailSchema = z.object({
  eligible: z.boolean(),
  monthlySavings: z.number().nonnegative(),
  annualSavings: z.number().nonnegative(),
  explanation: z.string(),
});

export type LeverBreakdownDetail = z.infer<typeof LeverBreakdownDetailSchema>;

export const StandaloneLeverSavingsSchema = z.object({
  downgrade: LeverBreakdownDetailSchema,
  promptCaching: LeverBreakdownDetailSchema,
  batchPricing: LeverBreakdownDetailSchema,
  modelRouting: LeverBreakdownDetailSchema.extend({
    targetModelId: z.string().nullable(),
    targetDisplayName: z.string().nullable(),
    easyTrafficShareApplied: z.number().min(0).max(1),
  }),
  committedCapacity: LeverBreakdownDetailSchema.extend({
    discountRate: z.number().min(0).max(1),
    isAssumedDiscount: z.literal(true),
  }),
});

export type StandaloneLeverSavings = z.infer<typeof StandaloneLeverSavingsSchema>;

export const WaterfallStepSchema = z.object({
  order: z.number().int().min(1),
  lever: z.enum([
    'model_downgrade',
    'model_routing',
    'prompt_caching',
    'batch_pricing',
    'committed_capacity',
  ]),
  label: z.string(),
  costBefore: z.number().nonnegative(),
  incrementalMonthlySavings: z.number().nonnegative(),
  costAfter: z.number().nonnegative(),
  activeModelId: z.string(),
  applied: z.boolean(),
  isAssumedDiscount: z.boolean(),
  note: z.string(),
});

export type WaterfallStep = z.infer<typeof WaterfallStepSchema>;

export const PricingConditionSchema = z.enum([
  'verified',
  'verified_long_context_tier',
  'needs_review_unverified_long_context',
  'needs_review_missing_distribution',
]);

export type PricingCondition = z.infer<typeof PricingConditionSchema>;

export const PricingAccuracySchema = z.enum([
  'verified_request_level',
  'estimate_explicit_threshold_split',
  'estimate_uniform_assumption',
  'withheld_unverified_pricing',
  'withheld_missing_distribution',
]);

export type PricingAccuracy = z.infer<typeof PricingAccuracySchema>;

export const WorkloadCostBreakdownSchema = z.object({
  workloadId: z.string(),
  workloadName: z.string(),
  provider: ProviderSchema,
  modelId: z.string(),
  displayName: z.string(),
  taskType: TaskTypeSchema,
  qualityRequirement: QualityRequirementSchema,
  pricingAsOf: PricingAsOfDateSchema,
  pricingCondition: PricingConditionSchema,
  pricingAccuracy: PricingAccuracySchema,
  savingsVerified: z.boolean(),
  pricingWarnings: z.array(z.string()),
  effectiveInputCostPer1M: z.number().nonnegative(),
  effectiveOutputCostPer1M: z.number().nonnegative(),
  monthlyInputTokens: z.number().nonnegative(),
  monthlyOutputTokens: z.number().nonnegative(),
  monthlyInputCost: z.number().nonnegative(),
  monthlyOutputCost: z.number().nonnegative(),
  monthlyBaseCost: z.number().nonnegative(),
  annualBaseCost: z.number().nonnegative(),
  recommendedModels: z.array(DowngradeOptionSchema).max(3),
  standaloneLevers: StandaloneLeverSavingsSchema,
  waterfall: z.array(WaterfallStepSchema),
  optimizedMonthlyCostBeforeCommitted: z.number().nonnegative(),
  optimizedMonthlyCostAfterCommitted: z.number().nonnegative(),
  listPriceMonthlySavings: z.number().nonnegative(),
  listPriceAnnualSavings: z.number().nonnegative(),
  committedIncrementalMonthlySavings: z.number().nonnegative(),
  committedIncrementalAnnualSavings: z.number().nonnegative(),
  totalMonthlySavingsWithCommitted: z.number().nonnegative(),
  totalAnnualSavingsWithCommitted: z.number().nonnegative(),
  summaryReason: z.string(),
});

export type WorkloadCostBreakdown = z.infer<typeof WorkloadCostBreakdownSchema>;

export const AggregateCostSummarySchema = z.object({
  currentMonthlyCost: z.number().nonnegative(),
  currentAnnualCost: z.number().nonnegative(),
  optimizedMonthlyCostBeforeCommitted: z.number().nonnegative(),
  optimizedMonthlyCostAfterCommitted: z.number().nonnegative(),
  listPriceMonthlySavings: z.number().nonnegative(),
  listPriceAnnualSavings: z.number().nonnegative(),
  committedIncrementalMonthlySavings: z.number().nonnegative(),
  committedIncrementalAnnualSavings: z.number().nonnegative(),
  totalMonthlySavingsWithCommitted: z.number().nonnegative(),
  totalAnnualSavingsWithCommitted: z.number().nonnegative(),
  savingsPercentBeforeCommitted: z.number().min(0).max(100),
  savingsPercentWithCommitted: z.number().min(0).max(100),
  leverTotals: z.object({
    modelDowngrade: z.number().nonnegative(),
    modelRouting: z.number().nonnegative(),
    promptCaching: z.number().nonnegative(),
    batchPricing: z.number().nonnegative(),
    committedCapacity: z.number().nonnegative(),
  }),
  hasUnverifiedPricingConditions: z.boolean(),
  allSavingsVerifiedRequestLevel: z.boolean(),
  pricingAsOf: PricingAsOfDateSchema,
  pricingWarnings: z.array(z.string()),
});

export type AggregateCostSummary = z.infer<typeof AggregateCostSummarySchema>;

export const CostCalculationResultSchema = z.object({
  assumptions: OptimizationAssumptionsSchema,
  workloads: z.array(WorkloadCostBreakdownSchema),
  summary: AggregateCostSummarySchema,
});

export type CostCalculationResult = z.infer<typeof CostCalculationResultSchema>;
```

## 5. `packages/shared/src/schemas/index.ts`

```ts
export * from './dates.js';
export * from './pricing.js';
export * from './workload.js';
export * from './calculation.js';
export * from './intake.js';
```

## 6. `apps/api/src/config/env.ts`

```ts
import { z } from 'zod';

export const LlmProviderTypeSchema = z.enum(['openai', 'anthropic', 'gemini']);
export type LlmProviderType = z.infer<typeof LlmProviderTypeSchema>;

const OptionalSecretSchema = z
  .string()
  .optional()
  .transform((val) => {
    const trimmed = val?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  });

export const ApiEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  LLM_PROVIDER: LlmProviderTypeSchema.default('openai'),
  LLM_MODEL: z
    .string()
    .optional()
    .transform((val) => {
      const trimmed = val?.trim();
      return trimmed && trimmed.length > 0 ? trimmed : undefined;
    }),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(500).max(60_000).default(15_000),
  LLM_MAX_TOKENS: z.coerce.number().int().min(256).max(4096).default(1200),
  LLM_DAILY_SPEND_CAP_USD: z.coerce.number().finite().min(0).max(5).default(5),
  OPENAI_API_KEY: OptionalSecretSchema,
  ANTHROPIC_API_KEY: OptionalSecretSchema,
  GEMINI_API_KEY: OptionalSecretSchema,
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1_000).default(15 * 60 * 1_000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(120),
  INTAKE_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .min(1_000)
    .default(15 * 60 * 1_000),
  INTAKE_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(20),
});

export type ApiEnvConfig = z.infer<typeof ApiEnvSchema>;

export const DEFAULT_LLM_MODELS: Record<LlmProviderType, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-haiku-4-5',
  gemini: 'gemini-2.5-flash',
};

export interface ResolvedLlmConfig {
  provider: LlmProviderType;
  model: string;
  apiKey: string | undefined;
  timeoutMs: number;
  maxTokens: number;
  dailySpendCapUsd: number;
}

export function parseApiEnv(
  rawEnv: Record<string, string | undefined> = process.env,
): ApiEnvConfig {
  return ApiEnvSchema.parse(rawEnv);
}

export function resolveLlmConfig(env: ApiEnvConfig): ResolvedLlmConfig {
  const apiKey =
    env.LLM_PROVIDER === 'openai'
      ? env.OPENAI_API_KEY
      : env.LLM_PROVIDER === 'anthropic'
        ? env.ANTHROPIC_API_KEY
        : env.GEMINI_API_KEY;

  return {
    provider: env.LLM_PROVIDER,
    model: env.LLM_MODEL ?? DEFAULT_LLM_MODELS[env.LLM_PROVIDER],
    apiKey,
    timeoutMs: env.LLM_TIMEOUT_MS,
    maxTokens: env.LLM_MAX_TOKENS,
    dailySpendCapUsd: env.LLM_DAILY_SPEND_CAP_USD,
  };
}

export function parseCorsOrigins(corsOrigin: string): string | string[] {
  const origins = corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);
  if (origins.length <= 1) {
    return origins[0] ?? 'http://localhost:5173';
  }
  return origins;
}
```

## 7. `apps/api/src/prompts/workloadIntakePrompt.ts`

```ts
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
```

## 8. `apps/api/src/services/llmIntakeService.ts`

```ts
import {
  IntakeResponseSchema,
  LlmIntakeRawResultSchema,
  PRICING_CATALOG,
  REQUIRED_INTAKE_FIELDS,
  buildReadyWorkloadCandidate,
  type IntakeFieldName,
  type IntakeResponse,
  type IntakeWorkloadDraft,
  type LlmExtractedWorkloadItem,
  type ModelPricingEntry,
  type UncertainField,
} from '@meterline/shared';
import {
  DEFAULT_LLM_MODELS,
  type ApiEnvConfig,
  type LlmProviderType,
  resolveLlmConfig,
} from '../config/env.js';
import {
  WORKLOAD_INTAKE_PROMPT_VERSION,
  buildWorkloadIntakeSystemPrompt,
  buildWorkloadIntakeUserPrompt,
} from '../prompts/workloadIntakePrompt.js';

export type IntakeErrorCode =
  | 'LLM_NOT_CONFIGURED'
  | 'DAILY_BUDGET_EXCEEDED'
  | 'LLM_TIMEOUT'
  | 'LLM_RATE_LIMITED'
  | 'LLM_PROVIDER_ERROR'
  | 'LLM_MALFORMED_JSON'
  | 'LLM_INVALID_OUTPUT';

export class IntakeServiceError extends Error {
  readonly code: IntakeErrorCode;
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(
    code: IntakeErrorCode,
    statusCode: number,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'IntakeServiceError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export interface LlmCallRequest {
  provider: LlmProviderType;
  model: string;
  apiKey: string;
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
  maxTokens: number;
}

export interface LlmCallResponse {
  rawText: string;
  inputTokens?: number;
  outputTokens?: number;
}

export type LlmProviderCaller = (req: LlmCallRequest) => Promise<LlmCallResponse>;

export interface ModelRateCeiling {
  inputCostPer1M: number;
  outputCostPer1M: number;
  hasVerifiedCeiling: boolean;
  sourceNote: string;
}

// Conservative fallback estimation rates (USD per 1M tokens) used ONLY for the
// estimated daily LLM budget/admission guard when the configured extraction model
// is outside Meterline's verified PRICING_CATALOG. These fallback rates are planning
// assumptions for admission control, NOT verified provider billing ceilings.
const CONSERVATIVE_FALLBACK_ESTIMATION_RATES: Readonly<{
  inputCostPer1M: number;
  outputCostPer1M: number;
}> = {
  inputCostPer1M: 5.0,
  outputCostPer1M: 25.0,
};

export function resolveModelRateCeiling(
  modelId: string,
  catalogModels: readonly ModelPricingEntry[] = PRICING_CATALOG.models,
): ModelRateCeiling {
  const catalogMatch = catalogModels.find(
    (m) => m.modelId.toLowerCase() === modelId.toLowerCase(),
  );

  if (!catalogMatch) {
    return {
      inputCostPer1M: CONSERVATIVE_FALLBACK_ESTIMATION_RATES.inputCostPer1M,
      outputCostPer1M: CONSERVATIVE_FALLBACK_ESTIMATION_RATES.outputCostPer1M,
      hasVerifiedCeiling: false,
      sourceNote: `Model "${modelId}" is outside PRICING_CATALOG; the estimated daily budget/admission guard uses conservative fallback rates ($${CONSERVATIVE_FALLBACK_ESTIMATION_RATES.inputCostPer1M}/$${CONSERVATIVE_FALLBACK_ESTIMATION_RATES.outputCostPer1M} per 1M, not a verified billing ceiling). Actual provider billing may exceed pre-call estimates.`,
    };
  }

  let maxInput = catalogMatch.inputCostPer1M;
  let maxOutput = catalogMatch.outputCostPer1M;
  let hasVerifiedCeiling = true;

  if (catalogMatch.promotionalPricing) {
    maxInput = Math.max(
      maxInput,
      catalogMatch.promotionalPricing.postExpiryInputCostPer1M,
    );
    maxOutput = Math.max(
      maxOutput,
      catalogMatch.promotionalPricing.postExpiryOutputCostPer1M,
    );
  }

  if (catalogMatch.longContextPolicy?.kind === 'tiered_verified') {
    maxInput = Math.max(
      maxInput,
      catalogMatch.longContextPolicy.longContextRates.inputCostPer1M,
    );
    maxOutput = Math.max(
      maxOutput,
      catalogMatch.longContextPolicy.longContextRates.outputCostPer1M,
    );
  } else if (catalogMatch.longContextPolicy?.kind === 'threshold_unverified') {
    // Unverified long-context tier means we do not have a verified catalog rate above threshold
    maxInput = Math.max(
      maxInput,
      CONSERVATIVE_FALLBACK_ESTIMATION_RATES.inputCostPer1M,
    );
    maxOutput = Math.max(
      maxOutput,
      CONSERVATIVE_FALLBACK_ESTIMATION_RATES.outputCostPer1M,
    );
    hasVerifiedCeiling = false;
  }

  return {
    inputCostPer1M: maxInput,
    outputCostPer1M: maxOutput,
    hasVerifiedCeiling,
    sourceNote: hasVerifiedCeiling
      ? `Using verified PRICING_CATALOG rates ($${maxInput}/$${maxOutput} per 1M) for "${catalogMatch.modelId}" in the estimated daily budget/admission guard.`
      : `Model "${catalogMatch.modelId}" has an unverified long-context tier; the estimated daily budget/admission guard uses conservative fallback rates ($${maxInput}/$${maxOutput} per 1M, not a verified billing ceiling). Actual provider billing may exceed pre-call estimates.`,
  };
}

export interface SpendReservation {
  readonly id: number;
  readonly dateKey: string;
  readonly reservedUsd: number;
  settled: boolean;
}

/**
 * Process-local atomic reservation-based estimated daily LLM budget/admission guard
 * keyed by UTC date. Synchronous pre-dispatch reservations prevent concurrent calls
 * from over-reserving remaining admitted budget, while actual settled costs are
 * retained in full (never clamped) and may exceed pre-call estimates for admitted
 * requests, especially on models outside PRICING_CATALOG.
 */
export class DailySpendTracker {
  private readonly committedByDate = new Map<string, number>();
  private readonly reservedByDate = new Map<string, number>();
  private readonly now: () => Date;
  private nextReservationId = 1;

  constructor(now: () => Date = () => new Date()) {
    this.now = now;
  }

  private getTodayKey(): string {
    return this.now().toISOString().slice(0, 10);
  }

  private getDateTotal(dateKey: string): number {
    return (
      (this.committedByDate.get(dateKey) ?? 0) +
      (this.reservedByDate.get(dateKey) ?? 0)
    );
  }

  getTodaySpendUsd(): number {
    return this.getDateTotal(this.getTodayKey());
  }

  getTodayCommittedUsd(): number {
    return this.committedByDate.get(this.getTodayKey()) ?? 0;
  }

  getTodayReservedUsd(): number {
    return this.reservedByDate.get(this.getTodayKey()) ?? 0;
  }

  canAfford(capUsd: number, estimatedRequestCostUsd: number): boolean {
    if (
      !Number.isFinite(capUsd) ||
      capUsd <= 0 ||
      !Number.isFinite(estimatedRequestCostUsd) ||
      estimatedRequestCostUsd < 0
    ) {
      return false;
    }
    return this.getTodaySpendUsd() + estimatedRequestCostUsd <= capUsd;
  }

  /**
   * Atomically checks remaining daily budget and reserves `estimatedRequestCostUsd`
   * before an LLM call is dispatched. Returns `null` if the reservation would exceed `capUsd`.
   */
  reserve(capUsd: number, estimatedRequestCostUsd: number): SpendReservation | null {
    if (
      !Number.isFinite(capUsd) ||
      capUsd <= 0 ||
      !Number.isFinite(estimatedRequestCostUsd) ||
      estimatedRequestCostUsd < 0
    ) {
      return null;
    }

    const dateKey = this.getTodayKey();
    const committed = this.committedByDate.get(dateKey) ?? 0;
    const reserved = this.reservedByDate.get(dateKey) ?? 0;

    if (committed + reserved + estimatedRequestCostUsd > capUsd) {
      return null;
    }

    const reservation: SpendReservation = {
      id: this.nextReservationId,
      dateKey,
      reservedUsd: estimatedRequestCostUsd,
      settled: false,
    };
    this.nextReservationId += 1;
    this.reservedByDate.set(dateKey, reserved + estimatedRequestCostUsd);
    return reservation;
  }

  /**
   * Releases the reservation and commits final estimated spend when BOTH reliable input and
   * output token counts are present (retaining full actual cost even if it exceeds the
   * reservation, without clamping). If usage telemetry is incomplete, retains the full
   * conservative reservation so missing usage cannot be treated as zero spend.
   */
  finalizeReservation(
    reservation: SpendReservation,
    inputTokens: number | undefined,
    outputTokens: number | undefined,
    rateCeiling: Pick<ModelRateCeiling, 'inputCostPer1M' | 'outputCostPer1M'>,
  ): number {
    if (reservation.settled) {
      return this.getDateTotal(reservation.dateKey);
    }

    reservation.settled = true;
    const prevReserved = this.reservedByDate.get(reservation.dateKey) ?? 0;
    this.reservedByDate.set(
      reservation.dateKey,
      Math.max(0, prevReserved - reservation.reservedUsd),
    );

    const hasReliableInput =
      typeof inputTokens === 'number' &&
      Number.isFinite(inputTokens) &&
      inputTokens >= 0;
    const hasReliableOutput =
      typeof outputTokens === 'number' &&
      Number.isFinite(outputTokens) &&
      outputTokens >= 0;

    const committedAmount =
      hasReliableInput && hasReliableOutput
        ? Math.max(
            0,
            (inputTokens * rateCeiling.inputCostPer1M) / 1_000_000 +
              (outputTokens * rateCeiling.outputCostPer1M) / 1_000_000,
          )
        : reservation.reservedUsd;

    const prevCommitted = this.committedByDate.get(reservation.dateKey) ?? 0;
    const updatedCommitted = prevCommitted + committedAmount;
    this.committedByDate.set(reservation.dateKey, updatedCommitted);
    return this.getDateTotal(reservation.dateKey);
  }

  /**
   * Commits the full reserved ceiling when an upstream request fails, times out, or
   * aborts after dispatch so failed calls cannot silently bypass budget accounting.
   */
  commitFailedReservation(reservation: SpendReservation): number {
    return this.finalizeReservation(reservation, undefined, undefined, {
      inputCostPer1M: 0,
      outputCostPer1M: 0,
    });
  }

  recordSpend(costUsd: number): number {
    if (!Number.isFinite(costUsd) || costUsd <= 0) {
      return this.getTodaySpendUsd();
    }
    const key = this.getTodayKey();
    const updated = (this.committedByDate.get(key) ?? 0) + costUsd;
    this.committedByDate.set(key, updated);
    return this.getDateTotal(key);
  }
}

/**
 * Computes an approximate pre-call cost estimate for admission control using:
 * - Both `systemPrompt` and `userPrompt` character lengths.
 * - A heuristic of ~2 characters per token plus 64 framing tokens.
 * - Configured `maxTokens` output limit.
 * - The selected estimated input/output rates (`rateCeiling`).
 *
 * Note: This is an admission-control estimate, not a guaranteed upper bound on provider billing.
 */
export function estimateMaxCallCostUsd(
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number,
  rateCeiling: Pick<ModelRateCeiling, 'inputCostPer1M' | 'outputCostPer1M'>,
): number {
  const conservativeInputTokens =
    Math.ceil((systemPrompt.length + userPrompt.length) / 2) + 64;
  return Math.max(
    0,
    (conservativeInputTokens * rateCeiling.inputCostPer1M) / 1_000_000 +
      (maxTokens * rateCeiling.outputCostPer1M) / 1_000_000,
  );
}

function dedupeFields(fields: readonly IntakeFieldName[]): IntakeFieldName[] {
  return [...new Set(fields)];
}

function dedupeUncertain(items: readonly UncertainField[]): UncertainField[] {
  const seen = new Set<string>();
  const out: UncertainField[] = [];
  for (const item of items) {
    const key = `${item.field}::${item.reason}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

function reconcileExtractedItem(
  item: LlmExtractedWorkloadItem,
  index: number,
  catalogModels: readonly ModelPricingEntry[],
): IntakeWorkloadDraft {
  let provider = item.provider;
  let modelId = item.modelId;
  const missingSet = new Set<IntakeFieldName>(item.missingFields);
  const inferredSet = new Set<IntakeFieldName>(item.inferredFields);
  const uncertainList: UncertainField[] = [...item.uncertainFields];
  const assumptions = [...item.assumptions];

  if (modelId !== null) {
    const exactMatch = catalogModels.find(
      (m) => m.modelId.toLowerCase() === modelId!.toLowerCase(),
    );
    if (!exactMatch) {
      uncertainList.push({
        field: 'modelId',
        reason: `Extracted model identifier "${modelId}" does not match an exact verified catalog modelId; select the exact model before calculation.`,
      });
      assumptions.push(
        `Cleared unverified model identifier "${modelId}" so no model pricing is assumed.`,
      );
      modelId = null;
      missingSet.add('modelId');
    } else {
      modelId = exactMatch.modelId;
      if (provider === null) {
        provider = exactMatch.provider;
        inferredSet.add('provider');
      } else if (provider !== exactMatch.provider) {
        uncertainList.push({
          field: 'modelId',
          reason: `Extracted provider "${provider}" conflicts with catalog provider "${exactMatch.provider}" for "${exactMatch.modelId}".`,
        });
        assumptions.push(
          `Cleared conflicting model identifier "${exactMatch.modelId}" (belongs to "${exactMatch.provider}", not "${provider}") for manual selection.`,
        );
        modelId = null;
        missingSet.add('modelId');
      }
    }
  }

  const draftValues: Record<IntakeFieldName, unknown> = {
    name: item.name,
    provider,
    modelId,
    monthlyRequests: item.monthlyRequests,
    averageInputTokens: item.averageInputTokens,
    averageOutputTokens: item.averageOutputTokens,
    taskType: item.taskType,
    qualityRequirement: item.qualityRequirement,
    repeatedPrefixShare: item.repeatedPrefixShare,
    batchEligibleShare: item.batchEligibleShare,
    aboveThresholdRequestShare: item.aboveThresholdRequestShare ?? null,
  };

  for (const requiredField of REQUIRED_INTAKE_FIELDS) {
    if (draftValues[requiredField] === null || draftValues[requiredField] === undefined) {
      missingSet.add(requiredField);
    }
  }

  const baseDraft: IntakeWorkloadDraft = {
    id: `intake-${index + 1}`,
    name: item.name,
    provider,
    modelId,
    monthlyRequests: item.monthlyRequests,
    averageInputTokens: item.averageInputTokens,
    averageOutputTokens: item.averageOutputTokens,
    taskType: item.taskType,
    qualityRequirement: item.qualityRequirement,
    repeatedPrefixShare: item.repeatedPrefixShare,
    batchEligibleShare: item.batchEligibleShare,
    aboveThresholdRequestShare: item.aboveThresholdRequestShare ?? null,
    missingFields: dedupeFields([...missingSet]),
    inferredFields: dedupeFields([...inferredSet]),
    uncertainFields: dedupeUncertain(uncertainList),
    assumptions: [...new Set(assumptions)],
    readyForCalculation: false,
  };

  const validatedCandidate = buildReadyWorkloadCandidate(baseDraft);
  const hasUncertainModelId = baseDraft.uncertainFields.some(
    (u) => u.field === 'modelId',
  );
  return {
    ...baseDraft,
    readyForCalculation:
      validatedCandidate.success &&
      baseDraft.missingFields.length === 0 &&
      !hasUncertainModelId,
  };
}

/**
 * Pure parser and Zod validator for raw LLM extraction JSON responses.
 * Rejects malformed JSON or schema violations cleanly without guessing missing values.
 */
export function validateAndNormalizeIntakeOutput(
  rawText: string,
  meta: { provider: string; model: string; promptVersion?: string } = {
    provider: 'openai',
    model: DEFAULT_LLM_MODELS.openai,
  },
  catalogModels: readonly ModelPricingEntry[] = PRICING_CATALOG.models,
): IntakeResponse {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new IntakeServiceError(
      'LLM_MALFORMED_JSON',
      502,
      'LLM returned an empty response instead of valid JSON workload data.',
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(trimmed);
  } catch {
    throw new IntakeServiceError(
      'LLM_MALFORMED_JSON',
      502,
      'LLM returned malformed JSON. Please review and enter workloads manually.',
    );
  }

  const parsedSchema = LlmIntakeRawResultSchema.safeParse(parsedJson);
  if (!parsedSchema.success) {
    throw new IntakeServiceError(
      'LLM_INVALID_OUTPUT',
      502,
      'LLM extraction output failed structured schema validation.',
      parsedSchema.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }

  const drafts = parsedSchema.data.workloads.map((item, idx) =>
    reconcileExtractedItem(item, idx, catalogModels),
  );

  const warnings = [...parsedSchema.data.globalWarnings];
  const anyMissing = drafts.some((d) => d.missingFields.length > 0);
  if (anyMissing) {
    warnings.push(
      'One or more required workload fields were not stated and are marked as missing. Fill or confirm them before running cost calculations.',
    );
  }

  return IntakeResponseSchema.parse({
    provider: meta.provider,
    model: meta.model,
    promptVersion: meta.promptVersion ?? WORKLOAD_INTAKE_PROMPT_VERSION,
    workloads: drafts,
    warnings: [...new Set(warnings)],
    readyForCalculation: drafts.every((d) => d.readyForCalculation),
    reviewRequired: true,
  });
}

function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  return err.name === 'AbortError' || err.name === 'TimeoutError';
}

export function createHttpLlmProviderCaller(
  fetchImpl: typeof fetch = fetch,
): LlmProviderCaller {
  return async (req: LlmCallRequest): Promise<LlmCallResponse> => {
    const signal = AbortSignal.timeout(req.timeoutMs);

    try {
      if (req.provider === 'openai') {
        const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${req.apiKey}`,
          },
          body: JSON.stringify({
            model: req.model,
            temperature: 0,
            max_tokens: req.maxTokens,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: req.systemPrompt },
              { role: 'user', content: req.userPrompt },
            ],
          }),
          signal,
        });

        if (res.status === 429) {
          throw new IntakeServiceError(
            'LLM_RATE_LIMITED',
            429,
            'Upstream LLM provider rate limit reached. Please try again shortly or use manual input.',
          );
        }
        if (!res.ok) {
          throw new IntakeServiceError(
            'LLM_PROVIDER_ERROR',
            502,
            `Upstream OpenAI extraction request failed with status ${res.status}.`,
          );
        }

        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string | null } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        return {
          rawText: data.choices?.[0]?.message?.content ?? '',
          inputTokens: data.usage?.prompt_tokens,
          outputTokens: data.usage?.completion_tokens,
        };
      }

      if (req.provider === 'anthropic') {
        const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': req.apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: req.model,
            temperature: 0,
            max_tokens: req.maxTokens,
            system: req.systemPrompt,
            messages: [{ role: 'user', content: req.userPrompt }],
          }),
          signal,
        });

        if (res.status === 429) {
          throw new IntakeServiceError(
            'LLM_RATE_LIMITED',
            429,
            'Upstream LLM provider rate limit reached. Please try again shortly or use manual input.',
          );
        }
        if (!res.ok) {
          throw new IntakeServiceError(
            'LLM_PROVIDER_ERROR',
            502,
            `Upstream Anthropic extraction request failed with status ${res.status}.`,
          );
        }

        const data = (await res.json()) as {
          content?: Array<{ type?: string; text?: string }>;
          usage?: { input_tokens?: number; output_tokens?: number };
        };
        const textBlock = data.content?.find((b) => b.type === 'text');
        return {
          rawText: textBlock?.text ?? '',
          inputTokens: data.usage?.input_tokens,
          outputTokens: data.usage?.output_tokens,
        };
      }

      // Gemini Developer API — key supplied strictly in x-goog-api-key header (never query string)
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(req.model)}:generateContent`;
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': req.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: req.userPrompt }] }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: req.maxTokens,
            responseMimeType: 'application/json',
          },
        }),
        signal,
      });

      if (res.status === 429) {
        throw new IntakeServiceError(
          'LLM_RATE_LIMITED',
          429,
          'Upstream LLM provider rate limit reached. Please try again shortly or use manual input.',
        );
      }
      if (!res.ok) {
        throw new IntakeServiceError(
          'LLM_PROVIDER_ERROR',
          502,
          `Upstream Gemini extraction request failed with status ${res.status}.`,
        );
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
        };
      };
      return {
        rawText: data.candidates?.[0]?.content?.parts?.[0]?.text ?? '',
        inputTokens: data.usageMetadata?.promptTokenCount,
        outputTokens: data.usageMetadata?.candidatesTokenCount,
      };
    } catch (err) {
      if (err instanceof IntakeServiceError) {
        throw err;
      }
      if (isTimeoutError(err)) {
        throw new IntakeServiceError(
          'LLM_TIMEOUT',
          504,
          `LLM extraction request timed out after ${req.timeoutMs}ms. Please try again or enter your workload manually.`,
        );
      }
      throw new IntakeServiceError(
        'LLM_PROVIDER_ERROR',
        502,
        'Unable to reach the configured LLM provider. Please enter your workload manually.',
      );
    }
  };
}

export interface WorkloadIntakeService {
  extractWorkloads(description: string): Promise<IntakeResponse>;
  isConfigured(): boolean;
}

export interface CreateWorkloadIntakeServiceOptions {
  env: ApiEnvConfig;
  callLlm?: LlmProviderCaller;
  fetchImpl?: typeof fetch;
  spendTracker?: DailySpendTracker;
}

export function createWorkloadIntakeService(
  options: CreateWorkloadIntakeServiceOptions,
): WorkloadIntakeService {
  const llmConfig = resolveLlmConfig(options.env);
  const caller =
    options.callLlm ?? createHttpLlmProviderCaller(options.fetchImpl ?? fetch);
  const spendTracker = options.spendTracker ?? new DailySpendTracker();

  return {
    isConfigured(): boolean {
      return Boolean(llmConfig.apiKey);
    },

    async extractWorkloads(description: string): Promise<IntakeResponse> {
      if (!llmConfig.apiKey) {
        throw new IntakeServiceError(
          'LLM_NOT_CONFIGURED',
          503,
          `Natural-language workload intake requires a configured API key for provider "${llmConfig.provider}". Manual calculation via POST /api/calculate remains available.`,
        );
      }

      const systemPrompt = buildWorkloadIntakeSystemPrompt();
      const userPrompt = buildWorkloadIntakeUserPrompt(description);
      const rateCeiling = resolveModelRateCeiling(llmConfig.model);
      const estimatedMaxUsd = estimateMaxCallCostUsd(
        systemPrompt,
        userPrompt,
        llmConfig.maxTokens,
        rateCeiling,
      );

      const reservation = spendTracker.reserve(
        llmConfig.dailySpendCapUsd,
        estimatedMaxUsd,
      );
      if (!reservation) {
        throw new IntakeServiceError(
          'DAILY_BUDGET_EXCEEDED',
          429,
          'Estimated daily LLM intake budget/admission limit reached. Natural-language intake is temporarily paused; please use the manual workload form.',
        );
      }

      let llmResponse: LlmCallResponse;
      try {
        llmResponse = await caller({
          provider: llmConfig.provider,
          model: llmConfig.model,
          apiKey: llmConfig.apiKey,
          systemPrompt,
          userPrompt,
          timeoutMs: llmConfig.timeoutMs,
          maxTokens: llmConfig.maxTokens,
        });
      } catch (err) {
        // Retain the conservative reservation on failure/timeout so failed calls
        // cannot silently bypass budget accounting if the provider processed tokens.
        spendTracker.commitFailedReservation(reservation);
        throw err;
      }

      spendTracker.finalizeReservation(
        reservation,
        llmResponse.inputTokens,
        llmResponse.outputTokens,
        rateCeiling,
      );

      const normalized = validateAndNormalizeIntakeOutput(llmResponse.rawText, {
        provider: llmConfig.provider,
        model: llmConfig.model,
        promptVersion: WORKLOAD_INTAKE_PROMPT_VERSION,
      });

      if (!rateCeiling.hasVerifiedCeiling) {
        return {
          ...normalized,
          warnings: [
            ...new Set([
              ...normalized.warnings,
              rateCeiling.sourceNote,
            ]),
          ],
        };
      }

      return normalized;
    },
  };
}
```

## 9. `apps/api/src/middleware/errorHandler.ts`

```ts
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { PricingValidationError } from '@meterline/shared';
import { ZodError, type ZodIssue } from 'zod';
import { IntakeServiceError } from '../services/llmIntakeService.js';

export interface FormattedValidationIssue {
  path: string;
  message: string;
}

function scoreUnionBranch(issues: readonly ZodIssue[]): number {
  let score = 0;
  for (const issue of issues) {
    if (issue.code === 'unrecognized_keys') {
      score -= 10;
    } else if (issue.path.length > 0 && issue.code !== 'invalid_type') {
      score += issue.path.length * 5;
    } else {
      score += issue.path.length * 2;
    }
  }
  return score;
}

function collectZodIssues(
  issues: readonly ZodIssue[],
  out: FormattedValidationIssue[] = [],
): FormattedValidationIssue[] {
  for (const issue of issues) {
    if (issue.code === 'invalid_union' && issue.unionErrors.length > 0) {
      let bestBranch = issue.unionErrors[0]!;
      let bestScore = scoreUnionBranch(bestBranch.issues);
      for (let i = 1; i < issue.unionErrors.length; i += 1) {
        const branch = issue.unionErrors[i]!;
        const s = scoreUnionBranch(branch.issues);
        if (s > bestScore) {
          bestScore = s;
          bestBranch = branch;
        }
      }
      collectZodIssues(bestBranch.issues, out);
      continue;
    }
    out.push({
      path: issue.path.length > 0 ? issue.path.join('.') : 'body',
      message: issue.message,
    });
  }
  return out;
}

export function formatZodError(err: ZodError): FormattedValidationIssue[] {
  const seen = new Set<string>();
  const collected = collectZodIssues(err.issues);
  const unique: FormattedValidationIssue[] = [];
  for (const item of collected) {
    const key = `${item.path}::${item.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }
  return unique;
}

export const jsonSyntaxErrorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains malformed JSON.',
      },
    });
    return;
  }
  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: unknown }).type === 'entity.too.large'
  ) {
    res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the maximum allowed size.',
      },
    });
    return;
  }
  next(err);
};

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Endpoint not found.',
    },
  });
};

export const apiErrorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed.',
        issues: formatZodError(err),
      },
    });
    return;
  }

  if (err instanceof PricingValidationError) {
    res.status(400).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  if (err instanceof IntakeServiceError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  // Never expose internal stack traces or environment secrets to clients
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred.',
    },
  });
};
```

## 10. `apps/api/src/routes/calculate.ts`

```ts
import { Router } from 'express';
import {
  CalculateApiRequestSchema,
  analyzeWorkloads,
} from '@meterline/shared';

export function createCalculateRouter(): Router {
  const router = Router();

  router.post('/calculate', (req, res, next) => {
    try {
      const parsed = CalculateApiRequestSchema.parse(req.body);
      const workloads =
        'workloads' in parsed ? parsed.workloads : [parsed.workload];
      const assumptions = {
        ...(parsed.assumptions ?? {}),
        ...(parsed.pricingAsOf ? { pricingAsOf: parsed.pricingAsOf } : {}),
      };

      const result = analyzeWorkloads(workloads, {
        assumptions,
        ...(assumptions.pricingAsOf
          ? { pricingAsOf: assumptions.pricingAsOf }
          : {}),
      });

      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
```

## 11. `apps/api/src/routes/intake.ts`

```ts
import { Router, type RequestHandler } from 'express';
import { IntakeRequestSchema } from '@meterline/shared';
import type { WorkloadIntakeService } from '../services/llmIntakeService.js';

export function createIntakeRouter(
  intakeService: WorkloadIntakeService,
  intakeRateLimiter: RequestHandler,
): Router {
  const router = Router();

  router.post('/intake', intakeRateLimiter, async (req, res, next) => {
    try {
      const parsed = IntakeRequestSchema.parse(req.body);
      const extracted = await intakeService.extractWorkloads(parsed.description);
      res.status(200).json(extracted);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
```

## 12. `apps/api/src/app.ts`

```ts
import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { HealthResponseSchema, SUPPORTED_PROVIDERS } from '@meterline/shared';
import {
  type ApiEnvConfig,
  parseApiEnv,
  parseCorsOrigins,
} from './config/env.js';
import {
  apiErrorHandler,
  jsonSyntaxErrorHandler,
  notFoundHandler,
} from './middleware/errorHandler.js';
import { createCalculateRouter } from './routes/calculate.js';
import { createIntakeRouter } from './routes/intake.js';
import {
  type DailySpendTracker,
  type LlmProviderCaller,
  type WorkloadIntakeService,
  createWorkloadIntakeService,
} from './services/llmIntakeService.js';

export interface CreateAppOptions {
  env?: Partial<ApiEnvConfig>;
  intakeService?: WorkloadIntakeService;
  callLlm?: LlmProviderCaller;
  fetchImpl?: typeof fetch;
  spendTracker?: DailySpendTracker;
}

/**
 * Creates the Express application instance without binding a network port,
 * allowing deterministic HTTP testing with Supertest.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const baseEnv = parseApiEnv();
  const env: ApiEnvConfig = {
    ...baseEnv,
    ...(options.env ?? {}),
  };

  const intakeService =
    options.intakeService ??
    createWorkloadIntakeService({
      env,
      callLlm: options.callLlm,
      fetchImpl: options.fetchImpl,
      spendTracker: options.spendTracker,
    });

  const apiLimiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests from this IP. Please try again later.',
      },
    },
  });

  const intakeLimiter = rateLimit({
    windowMs: env.INTAKE_RATE_LIMIT_WINDOW_MS,
    limit: env.INTAKE_RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: {
        code: 'INTAKE_RATE_LIMITED',
        message:
          'Too many natural-language intake requests from this IP. Please wait before trying again or use the manual workload form.',
      },
    },
  });

  const app = express();
  app.disable('x-powered-by');
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(helmet());
  app.use(
    cors({
      origin: parseCorsOrigins(env.CORS_ORIGIN),
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(express.json({ limit: '64kb' }));
  app.use(jsonSyntaxErrorHandler);

  app.get('/health', (_req, res) => {
    const payload = HealthResponseSchema.parse({
      status: 'ok',
      service: '@meterline/api',
      providers: [...SUPPORTED_PROVIDERS],
    });
    res.status(200).json(payload);
  });

  app.use('/api', apiLimiter);
  app.use('/api', createCalculateRouter());
  app.use('/api', createIntakeRouter(intakeService, intakeLimiter));

  app.use(notFoundHandler);
  app.use(apiErrorHandler);

  return app;
}
```

## 13. `apps/api/src/index.ts`

```ts
import 'dotenv/config';
import { createApp } from './app.js';
import { parseApiEnv } from './config/env.js';

const env = parseApiEnv();
const app = createApp({ env });

app.listen(env.PORT, () => {
  console.log(`Meterline API listening on http://localhost:${env.PORT}`);
});
```

## 14. `apps/api/src/__tests__/health.test.ts`

```ts
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';

describe('GET /health', () => {
  it('returns status ok and supported providers from @meterline/shared', async () => {
    const app = createApp();
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      service: '@meterline/api',
      providers: ['openai', 'anthropic', 'google', 'mistral', 'deepseek', 'together'],
    });
  });
});
```

## 15. `apps/api/src/__tests__/calculate.test.ts`

```ts
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { WorkloadLineInput } from '@meterline/shared';
import { createApp } from '../app.js';

const SINGLE_WORKLOAD: WorkloadLineInput = {
  id: 'w-support',
  name: 'Customer Support Chatbot',
  provider: 'openai',
  modelId: 'gpt-6.3-astra',
  monthlyRequests: 200_000,
  averageInputTokens: 1_500,
  averageOutputTokens: 300,
  taskType: 'chat',
  qualityRequirement: 'good_enough',
  repeatedPrefixShare: 0.4,
  batchEligibleShare: 0.5,
};

const SECOND_WORKLOAD: WorkloadLineInput = {
  id: 'w-summariser',
  name: 'Daily Summaries',
  provider: 'google',
  modelId: 'gemini-3.8-flash',
  monthlyRequests: 100_000,
  averageInputTokens: 2_000,
  averageOutputTokens: 500,
  taskType: 'summarisation',
  qualityRequirement: 'good_enough',
  repeatedPrefixShare: 0.5,
  batchEligibleShare: 0.5,
};

describe('POST /api/calculate', () => {
  it('calculates a single workload deterministically without any LLM API key configured', async () => {
    const app = createApp({
      env: {
        OPENAI_API_KEY: undefined,
        ANTHROPIC_API_KEY: undefined,
        GEMINI_API_KEY: undefined,
      },
    });

    const res = await request(app)
      .post('/api/calculate')
      .send({ workload: SINGLE_WORKLOAD });

    expect(res.status).toBe(200);
    // Helmet security header present
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();

    // 200k * 1,500 = 300M input @ $8 = $2,400; 200k * 300 = 60M output @ $40 = $2,400 -> $4,800/mo
    expect(res.body.summary.currentMonthlyCost).toBeCloseTo(4800, 6);
    expect(res.body.summary.currentAnnualCost).toBeCloseTo(57600, 6);
    expect(res.body.summary.optimizedMonthlyCostBeforeCommitted).toBeGreaterThanOrEqual(0);
    expect(res.body.summary.optimizedMonthlyCostAfterCommitted).toBeLessThan(
      res.body.summary.currentMonthlyCost,
    );
    expect(res.body.summary.totalMonthlySavingsWithCommitted).toBeGreaterThan(0);
    expect(res.body.summary.totalAnnualSavingsWithCommitted).toBeCloseTo(
      res.body.summary.totalMonthlySavingsWithCommitted * 12,
      6,
    );
    expect(res.body.workloads).toHaveLength(1);
    expect(res.body.workloads[0].waterfall).toHaveLength(5);
    expect(res.body.summary.pricingWarnings.length).toBeGreaterThan(0);
  });

  it('aggregates multiple workloads and applies pricingAsOf and assumptions consistently', async () => {
    const app = createApp();

    const promoRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [SINGLE_WORKLOAD, SECOND_WORKLOAD],
        pricingAsOf: '2026-12-31',
        assumptions: {
          cacheHitRate: 0.9,
          routingEasyShare: 0.4,
          committedCapacityDiscountRate: 0.2,
        },
      });

    expect(promoRes.status).toBe(200);
    expect(promoRes.body.workloads).toHaveLength(2);
    expect(promoRes.body.summary.pricingAsOf).toBe('2026-12-31');
    // Second workload on 2026-12-31 uses promotional $0.75/$3.75 => $150 + $187.50 = $337.50
    expect(promoRes.body.workloads[1].monthlyBaseCost).toBeCloseTo(337.5, 6);
    expect(promoRes.body.summary.currentMonthlyCost).toBeCloseTo(4800 + 337.5, 6);

    const postRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [SINGLE_WORKLOAD, SECOND_WORKLOAD],
        pricingAsOf: '2027-01-01',
      });

    expect(postRes.status).toBe(200);
    expect(postRes.body.summary.pricingAsOf).toBe('2027-01-01');
    // From 2027-01-01 Gemini 3.8 Flash doubles to $675.00
    expect(postRes.body.workloads[1].monthlyBaseCost).toBeCloseTo(675, 6);
    expect(postRes.body.summary.currentMonthlyCost).toBeCloseTo(4800 + 675, 6);
  });

  it('rejects invalid input, missing required workload fields, and invalid calendar dates with 400', async () => {
    const app = createApp();

    // Missing required fields
    const missingFieldsRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [
          {
            id: 'w-incomplete',
            name: 'Partial Workload',
            provider: 'openai',
            modelId: 'gpt-6.3-astra',
          },
        ],
      });
    expect(missingFieldsRes.status).toBe(400);
    expect(missingFieldsRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(missingFieldsRes.body.error.issues)).toBe(true);
    expect(missingFieldsRes.body.error.issues.length).toBeGreaterThan(0);

    // Negative requests / >1 share
    const negativeRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [
          {
            ...SINGLE_WORKLOAD,
            monthlyRequests: -50,
            repeatedPrefixShare: 1.5,
          },
        ],
      });
    expect(negativeRes.status).toBe(400);
    expect(negativeRes.body.error.code).toBe('VALIDATION_ERROR');

    // Invalid calendar date (2027-99-99 and non-leap 2026-02-29)
    const badDateRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [SINGLE_WORKLOAD],
        pricingAsOf: '2027-99-99',
      });
    expect(badDateRes.status).toBe(400);
    expect(badDateRes.body.error.code).toBe('VALIDATION_ERROR');

    const badLeapRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [SINGLE_WORKLOAD],
        assumptions: { pricingAsOf: '2026-02-29' },
      });
    expect(badLeapRes.status).toBe(400);
    expect(badLeapRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unsupported models, unknown providers, and provider/model mismatches with 400', async () => {
    const app = createApp();

    const unknownModelRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [
          {
            ...SINGLE_WORKLOAD,
            modelId: 'made-up-model-x',
          },
        ],
      });
    expect(unknownModelRes.status).toBe(400);
    expect(unknownModelRes.body.error.code).toBe('MODEL_NOT_FOUND');

    const mismatchRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [
          {
            ...SINGLE_WORKLOAD,
            provider: 'anthropic',
            modelId: 'gpt-6.3-astra',
          },
        ],
      });
    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.error.code).toBe('PROVIDER_MISMATCH');

    const unknownProviderRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [
          {
            ...SINGLE_WORKLOAD,
            provider: 'xai',
          },
        ],
      });
    expect(unknownProviderRes.status).toBe(400);
    expect(unknownProviderRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('handles malformed JSON payloads safely without exposing stack traces', async () => {
    const app = createApp();

    const res = await request(app)
      .post('/api/calculate')
      .set('Content-Type', 'application/json')
      .send('{"workloads": [broken json}');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
    expect(res.body.stack).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('SyntaxError');
  });
});
```

## 16. `apps/api/src/__tests__/intake.test.ts`

```ts
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import {
  DailySpendTracker,
  IntakeServiceError,
  createHttpLlmProviderCaller,
  createWorkloadIntakeService,
  estimateMaxCallCostUsd,
  resolveModelRateCeiling,
  validateAndNormalizeIntakeOutput,
} from '../services/llmIntakeService.js';
import {
  buildWorkloadIntakeSystemPrompt,
  buildWorkloadIntakeUserPrompt,
} from '../prompts/workloadIntakePrompt.js';

const UNAMBIGUOUS_INFERRED_LLM_RESPONSE_JSON = JSON.stringify({
  workloads: [
    {
      name: 'Customer Support Chatbot',
      provider: 'openai',
      modelId: 'gpt-6.3-astra',
      monthlyRequests: 200_000,
      averageInputTokens: 1_500,
      averageOutputTokens: 300,
      taskType: 'chat',
      qualityRequirement: 'good_enough',
      repeatedPrefixShare: 0.4,
      batchEligibleShare: 0.5,
      aboveThresholdRequestShare: null,
      missingFields: [],
      inferredFields: ['taskType'],
      uncertainFields: [],
      assumptions: ['Mapped customer support chatbot to taskType "chat".'],
    },
  ],
  globalWarnings: [],
});

const VALID_LLM_RESPONSE_JSON = JSON.stringify({
  workloads: [
    {
      name: 'Customer Support Chatbot',
      provider: 'openai',
      modelId: 'gpt-6.3-astra',
      monthlyRequests: 200_000,
      averageInputTokens: 1_500,
      averageOutputTokens: 300,
      taskType: 'chat',
      qualityRequirement: 'good_enough',
      repeatedPrefixShare: 0.4,
      batchEligibleShare: 0.5,
      aboveThresholdRequestShare: null,
      missingFields: [],
      inferredFields: ['taskType'],
      uncertainFields: [
        {
          field: 'modelId',
          reason:
            'Description said "GPT-6 Astra"; matched closest flagship gpt-6.3-astra for user confirmation.',
        },
      ],
      assumptions: ['Mapped customer support chatbot to taskType "chat".'],
    },
  ],
  globalWarnings: [],
});

const PARTIAL_LLM_RESPONSE_JSON = JSON.stringify({
  workloads: [
    {
      name: 'Support Bot',
      provider: 'openai',
      modelId: null,
      monthlyRequests: 40_000,
      averageInputTokens: null,
      averageOutputTokens: null,
      taskType: 'chat',
      qualityRequirement: null,
      repeatedPrefixShare: null,
      batchEligibleShare: null,
      aboveThresholdRequestShare: null,
      missingFields: ['modelId', 'averageInputTokens', 'averageOutputTokens'],
      inferredFields: ['taskType'],
      uncertainFields: [
        {
          field: 'repeatedPrefixShare',
          reason: '"Long system prompt" indicates caching potential without an exact percentage.',
        },
      ],
      assumptions: ['Did not guess omitted token counts or percentage shares.'],
    },
  ],
  globalWarnings: [],
});

describe('LLM output Zod validation (unit tests)', () => {
  it('accepts valid structured LLM JSON and preserves missing or uncertain modelId readiness checks', () => {
    // Non-critical inferred field with unambiguous modelId IS ready for calculation
    const unambiguous = validateAndNormalizeIntakeOutput(
      UNAMBIGUOUS_INFERRED_LLM_RESPONSE_JSON,
      {
        provider: 'openai',
        model: 'gpt-4o-mini',
      },
    );
    expect(unambiguous.reviewRequired).toBe(true);
    expect(unambiguous.readyForCalculation).toBe(true);
    expect(unambiguous.workloads).toHaveLength(1);
    expect(unambiguous.workloads[0]!.modelId).toBe('gpt-6.3-astra');
    expect(unambiguous.workloads[0]!.monthlyRequests).toBe(200_000);
    expect(unambiguous.workloads[0]!.inferredFields).toContain('taskType');
    expect(unambiguous.workloads[0]!.uncertainFields).toHaveLength(0);

    // Catalog-matching modelId with unresolved uncertainFields entry for modelId must stay NOT ready
    const uncertainModel = validateAndNormalizeIntakeOutput(VALID_LLM_RESPONSE_JSON, {
      provider: 'openai',
      model: 'gpt-4o-mini',
    });
    expect(uncertainModel.reviewRequired).toBe(true);
    expect(uncertainModel.readyForCalculation).toBe(false);
    expect(uncertainModel.workloads[0]!.readyForCalculation).toBe(false);
    expect(uncertainModel.workloads[0]!.modelId).toBe('gpt-6.3-astra');
    expect(uncertainModel.workloads[0]!.uncertainFields).toEqual([
      {
        field: 'modelId',
        reason:
          'Description said "GPT-6 Astra"; matched closest flagship gpt-6.3-astra for user confirmation.',
      },
    ]);

    // Partial output with omitted required fields stays incomplete and preserves nulls
    const partial = validateAndNormalizeIntakeOutput(PARTIAL_LLM_RESPONSE_JSON, {
      provider: 'openai',
      model: 'gpt-4o-mini',
    });

    expect(partial.readyForCalculation).toBe(false);
    expect(partial.workloads[0]!.averageInputTokens).toBeNull();
    expect(partial.workloads[0]!.averageOutputTokens).toBeNull();
    expect(partial.workloads[0]!.qualityRequirement).toBeNull();
    // Even if LLM omitted some missing fields from missingFields[], backend enforces all null required fields
    expect(partial.workloads[0]!.missingFields).toEqual(
      expect.arrayContaining([
        'modelId',
        'averageInputTokens',
        'averageOutputTokens',
        'qualityRequirement',
        'repeatedPrefixShare',
        'batchEligibleShare',
      ]),
    );
  });

  it('clears unknown hallucinated modelId instead of passing unverified pricing IDs through', () => {
    const withHallucinatedModel = JSON.stringify({
      workloads: [
        {
          name: 'Support Bot',
          provider: 'openai',
          modelId: 'gpt-99-ultra-imaginary',
          monthlyRequests: 10_000,
          averageInputTokens: 1_000,
          averageOutputTokens: 200,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixShare: 0.2,
          batchEligibleShare: 0,
          aboveThresholdRequestShare: null,
          missingFields: [],
          inferredFields: [],
          uncertainFields: [],
          assumptions: [],
        },
      ],
      globalWarnings: [],
    });

    const normalized = validateAndNormalizeIntakeOutput(withHallucinatedModel);
    expect(normalized.workloads[0]!.modelId).toBeNull();
    expect(normalized.workloads[0]!.readyForCalculation).toBe(false);
    expect(normalized.workloads[0]!.missingFields).toContain('modelId');
    expect(normalized.workloads[0]!.uncertainFields[0]!.field).toBe('modelId');
  });

  it('clears conflicting provider/model pairs and keeps valid workloads with inferred fields ready', () => {
    const mismatched = JSON.stringify({
      workloads: [
        {
          name: 'Conflicting Model Spec',
          provider: 'anthropic',
          modelId: 'gpt-6.3-astra',
          monthlyRequests: 10_000,
          averageInputTokens: 1_000,
          averageOutputTokens: 200,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixShare: 0.2,
          batchEligibleShare: 0,
          aboveThresholdRequestShare: null,
          missingFields: [],
          inferredFields: ['taskType'],
          uncertainFields: [],
          assumptions: [],
        },
      ],
      globalWarnings: [],
    });

    const mismatchResult = validateAndNormalizeIntakeOutput(mismatched);
    expect(mismatchResult.reviewRequired).toBe(true);
    expect(mismatchResult.workloads[0]!.modelId).toBeNull();
    expect(mismatchResult.workloads[0]!.readyForCalculation).toBe(false);
    expect(mismatchResult.workloads[0]!.missingFields).toContain('modelId');
    expect(mismatchResult.workloads[0]!.uncertainFields[0]!.field).toBe('modelId');

    // Non-critical inferred field does not block a valid complete workload
    const inferredButValid = validateAndNormalizeIntakeOutput(
      UNAMBIGUOUS_INFERRED_LLM_RESPONSE_JSON,
    );
    expect(inferredButValid.reviewRequired).toBe(true);
    expect(inferredButValid.readyForCalculation).toBe(true);
    expect(inferredButValid.workloads[0]!.inferredFields).toContain('taskType');
  });

  it('rejects malformed JSON and schema-invalid structured LLM output cleanly', () => {
    expect(() => validateAndNormalizeIntakeOutput('{bad json')).toThrowError(
      IntakeServiceError,
    );
    expect(() => validateAndNormalizeIntakeOutput('')).toThrowError(
      IntakeServiceError,
    );

    try {
      validateAndNormalizeIntakeOutput('{bad json');
    } catch (err) {
      expect(err).toBeInstanceOf(IntakeServiceError);
      expect((err as IntakeServiceError).code).toBe('LLM_MALFORMED_JSON');
      expect((err as IntakeServiceError).statusCode).toBe(502);
    }

    // Invalid types, negative token counts, invalid taskType enum
    const invalidSchemaJson = JSON.stringify({
      workloads: [
        {
          name: 'Broken Output',
          provider: 'openai',
          modelId: 'gpt-6.3-astra',
          monthlyRequests: -100,
          averageInputTokens: 500,
          averageOutputTokens: 100,
          taskType: 'unsupported_task',
          qualityRequirement: 'good_enough',
          repeatedPrefixShare: 2.5,
          batchEligibleShare: 0,
        },
      ],
    });

    try {
      validateAndNormalizeIntakeOutput(invalidSchemaJson);
      expect.unreachable('Expected schema-invalid LLM JSON to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(IntakeServiceError);
      expect((err as IntakeServiceError).code).toBe('LLM_INVALID_OUTPUT');
      expect((err as IntakeServiceError).statusCode).toBe(502);
    }
  });
});

describe('POST /api/intake', () => {
  it('extracts structured workload fields via mocked LLM and marks inferred/missing/uncertain values', async () => {
    const app = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        OPENAI_API_KEY: 'sk-test-never-exposed',
      },
      callLlm: async () => ({
        rawText: VALID_LLM_RESPONSE_JSON,
        inputTokens: 450,
        outputTokens: 180,
      }),
    });

    const res = await request(app)
      .post('/api/intake')
      .send({
        description:
          'I operate a customer support chatbot using GPT-6 Astra. We process 200,000 requests per month, averaging 1,500 input tokens and 300 output tokens per request. Around 40% of prompts are repeated. Quality should be good enough, and 50% of requests are eligible for batch processing.',
      });

    expect(res.status).toBe(200);
    expect(res.body.reviewRequired).toBe(true);
    expect(res.body.readyForCalculation).toBe(false);
    expect(res.body.workloads[0].uncertainFields).toHaveLength(1);
    expect(res.body.workloads[0]).toMatchObject({
      provider: 'openai',
      modelId: 'gpt-6.3-astra',
      monthlyRequests: 200_000,
      averageInputTokens: 1_500,
      averageOutputTokens: 300,
      taskType: 'chat',
      qualityRequirement: 'good_enough',
      repeatedPrefixShare: 0.4,
      batchEligibleShare: 0.5,
    });
    expect(JSON.stringify(res.body)).not.toContain('sk-test-never-exposed');
  });

  it('rejects missing, blank, or oversized descriptions with 400 validation errors', async () => {
    const app = createApp({
      env: { OPENAI_API_KEY: 'sk-test-key' },
      callLlm: async () => ({ rawText: VALID_LLM_RESPONSE_JSON }),
    });

    const missingRes = await request(app).post('/api/intake').send({});
    expect(missingRes.status).toBe(400);
    expect(missingRes.body.error.code).toBe('VALIDATION_ERROR');

    const blankRes = await request(app)
      .post('/api/intake')
      .send({ description: '    ' });
    expect(blankRes.status).toBe(400);
    expect(blankRes.body.error.code).toBe('VALIDATION_ERROR');

    const oversizedRes = await request(app)
      .post('/api/intake')
      .send({ description: 'a'.repeat(2_001) });
    expect(oversizedRes.status).toBe(400);
    expect(oversizedRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 502 cleanly when mocked LLM outputs malformed JSON or invalid schema', async () => {
    const malformedApp = createApp({
      env: { OPENAI_API_KEY: 'sk-test-key' },
      callLlm: async () => ({ rawText: 'Not valid JSON at all' }),
    });
    const malformedRes = await request(malformedApp)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k/mo on gpt-6.3-astra' });
    expect(malformedRes.status).toBe(502);
    expect(malformedRes.body.error.code).toBe('LLM_MALFORMED_JSON');

    const invalidSchemaApp = createApp({
      env: { OPENAI_API_KEY: 'sk-test-key' },
      callLlm: async () => ({ rawText: JSON.stringify({ workloads: [] }) }),
    });
    const invalidRes = await request(invalidSchemaApp)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k/mo on gpt-6.3-astra' });
    expect(invalidRes.status).toBe(502);
    expect(invalidRes.body.error.code).toBe('LLM_INVALID_OUTPUT');
  });

  it('returns 503 configuration error when API key is missing without breaking server startup', async () => {
    const app = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        OPENAI_API_KEY: undefined,
      },
    });

    const intakeRes = await request(app)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k requests monthly.' });

    expect(intakeRes.status).toBe(503);
    expect(intakeRes.body.error.code).toBe('LLM_NOT_CONFIGURED');

    const healthRes = await request(app).get('/health');
    expect(healthRes.status).toBe(200);
  });

  it('handles LLM timeout and upstream provider errors safely without leaking secrets', async () => {
    const timeoutFetch = (async () => {
      const err = new Error('The operation was aborted due to timeout');
      err.name = 'TimeoutError';
      throw err;
    }) as unknown as typeof fetch;

    const timeoutApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        OPENAI_API_KEY: 'sk-secret-timeout-test',
        LLM_TIMEOUT_MS: 500,
      },
      fetchImpl: timeoutFetch,
    });

    const timeoutRes = await request(timeoutApp)
      .post('/api/intake')
      .send({ description: 'Nightly job tagging 200k support tickets.' });

    expect(timeoutRes.status).toBe(504);
    expect(timeoutRes.body.error.code).toBe('LLM_TIMEOUT');
    expect(JSON.stringify(timeoutRes.body)).not.toContain('sk-secret-timeout-test');

    const failureFetch = (async () =>
      new Response('upstream error', { status: 500 })) as unknown as typeof fetch;

    const failureApp = createApp({
      env: {
        LLM_PROVIDER: 'anthropic',
        ANTHROPIC_API_KEY: 'sk-ant-secret-failure',
      },
      fetchImpl: failureFetch,
    });

    const failureRes = await request(failureApp)
      .post('/api/intake')
      .send({ description: 'Nightly job tagging 200k support tickets.' });

    expect(failureRes.status).toBe(502);
    expect(failureRes.body.error.code).toBe('LLM_PROVIDER_ERROR');
    expect(JSON.stringify(failureRes.body)).not.toContain('sk-ant-secret-failure');
  });

  it('enforces the daily LLM spend cap and per-IP intake rate limiting', async () => {
    const spendTracker = new DailySpendTracker(() => new Date('2026-12-16T10:00:00Z'));
    spendTracker.recordSpend(5.0);

    const budgetApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        OPENAI_API_KEY: 'sk-test-budget',
        LLM_DAILY_SPEND_CAP_USD: 5,
      },
      spendTracker,
      callLlm: async () => ({ rawText: VALID_LLM_RESPONSE_JSON }),
    });

    const budgetRes = await request(budgetApp)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k/mo on gpt-6.3-astra.' });
    expect(budgetRes.status).toBe(429);
    expect(budgetRes.body.error.code).toBe('DAILY_BUDGET_EXCEEDED');

    const rateLimitedApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        OPENAI_API_KEY: 'sk-test-ratelimit',
        INTAKE_RATE_LIMIT_MAX_REQUESTS: 2,
        INTAKE_RATE_LIMIT_WINDOW_MS: 60_000,
      },
      callLlm: async () => ({ rawText: VALID_LLM_RESPONSE_JSON }),
    });

    const r1 = await request(rateLimitedApp)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k/mo.' });
    const r2 = await request(rateLimitedApp)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k/mo.' });
    const r3 = await request(rateLimitedApp)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k/mo.' });

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('INTAKE_RATE_LIMITED');
  });

  it('prevents concurrent over-spending via atomic reservations and retains spend on incomplete usage or failures', async () => {
    const description = 'Customer support chatbot running 40k chats/mo on GPT-6.3 Astra.';
    const systemPrompt = buildWorkloadIntakeSystemPrompt();
    const userPrompt = buildWorkloadIntakeUserPrompt(description);

    // Configured catalog model ceiling is resolved deterministically; models outside catalog or
    // with unverified long-context tiers fall back to the conservative ceiling (hasVerifiedCeiling: false)
    const verifiedCeiling = resolveModelRateCeiling('claude-haiku-5-5');
    expect(verifiedCeiling.hasVerifiedCeiling).toBe(true);
    expect(verifiedCeiling.inputCostPer1M).toBe(0.5);
    expect(verifiedCeiling.outputCostPer1M).toBe(2.5);

    const unverifiedThresholdCeiling = resolveModelRateCeiling('gpt-6-luna');
    expect(unverifiedThresholdCeiling.hasVerifiedCeiling).toBe(false);

    const fallbackCeiling = resolveModelRateCeiling('gpt-4o-mini');
    expect(fallbackCeiling.hasVerifiedCeiling).toBe(false);

    // Reservation estimate must incorporate both systemPrompt and userPrompt
    const estimatedForFull = estimateMaxCallCostUsd(
      systemPrompt,
      userPrompt,
      1200,
      fallbackCeiling,
    );
    const estimatedWithoutSystem = estimateMaxCallCostUsd(
      '',
      userPrompt,
      1200,
      fallbackCeiling,
    );
    expect(estimatedForFull).toBeGreaterThan(estimatedWithoutSystem);

    // Give exact room for 1 reservation (plus small epsilon), not 2 simultaneous calls
    const capUsd = Number((estimatedForFull * 1.1).toFixed(6));
    const concurrentTracker = new DailySpendTracker(
      () => new Date('2026-12-16T12:00:00Z'),
    );

    // 1) Service-level simultaneous Promise.all execution proves synchronous atomic reservation
    let serviceCallCount = 0;
    let releaseServiceCall!: () => void;
    const serviceGate = new Promise<void>((resolve) => {
      releaseServiceCall = resolve;
    });
    const serviceTracker = new DailySpendTracker(
      () => new Date('2026-12-16T12:00:00Z'),
    );
    const service = createWorkloadIntakeService({
      env: {
        NODE_ENV: 'test',
        PORT: 4000,
        CORS_ORIGIN: 'http://localhost:5173',
        LLM_PROVIDER: 'openai',
        LLM_MODEL: 'gpt-4o-mini',
        OPENAI_API_KEY: 'sk-concurrent-service',
        LLM_TIMEOUT_MS: 5_000,
        LLM_MAX_TOKENS: 1200,
        LLM_DAILY_SPEND_CAP_USD: capUsd,
        RATE_LIMIT_WINDOW_MS: 60_000,
        RATE_LIMIT_MAX_REQUESTS: 100,
        INTAKE_RATE_LIMIT_WINDOW_MS: 60_000,
        INTAKE_RATE_LIMIT_MAX_REQUESTS: 100,
      },
      spendTracker: serviceTracker,
      callLlm: async () => {
        serviceCallCount += 1;
        await serviceGate;
        return {
          rawText: VALID_LLM_RESPONSE_JSON,
          inputTokens: 900,
          outputTokens: 200,
        };
      },
    });

    const p1 = service.extractWorkloads(description);
    const p2 = service.extractWorkloads(description).catch((err) => err);
    const secondOutcome = await p2;
    expect(secondOutcome).toBeInstanceOf(IntakeServiceError);
    expect((secondOutcome as IntakeServiceError).code).toBe('DAILY_BUDGET_EXCEEDED');
    expect(serviceCallCount).toBe(1);
    expect(serviceTracker.getTodayReservedUsd()).toBeCloseTo(estimatedForFull, 6);

    releaseServiceCall();
    const firstOutcome = await p1;
    expect(firstOutcome.workloads).toHaveLength(1);

    // 2) HTTP POST /api/intake concurrency check: second request arrives while first is in-flight
    let callCount = 0;
    let firstCallEntered!: () => void;
    const enteredPromise = new Promise<void>((resolve) => {
      firstCallEntered = resolve;
    });
    let releaseFirstCall!: () => void;
    const firstCallGate = new Promise<void>((resolve) => {
      releaseFirstCall = resolve;
    });

    const concurrentApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        LLM_MODEL: 'gpt-4o-mini',
        OPENAI_API_KEY: 'sk-concurrent-test',
        LLM_MAX_TOKENS: 1200,
        LLM_DAILY_SPEND_CAP_USD: capUsd,
      },
      spendTracker: concurrentTracker,
      callLlm: async () => {
        callCount += 1;
        firstCallEntered();
        await firstCallGate;
        return {
          rawText: VALID_LLM_RESPONSE_JSON,
          inputTokens: 900,
          outputTokens: 200,
        };
      },
    });

    const res1Promise = request(concurrentApp)
      .post('/api/intake')
      .send({ description })
      .then((r) => r);

    await enteredPromise;
    expect(callCount).toBe(1);
    expect(concurrentTracker.getTodayReservedUsd()).toBeCloseTo(
      estimatedForFull,
      6,
    );

    const res2 = await request(concurrentApp)
      .post('/api/intake')
      .send({ description });
    expect(res2.status).toBe(429);
    expect(res2.body.error.code).toBe('DAILY_BUDGET_EXCEEDED');
    expect(callCount).toBe(1);

    releaseFirstCall();
    const res1 = await res1Promise;
    expect(res1.status).toBe(200);
    expect(callCount).toBe(1);

    // Reliable usage released unused reservation down to actual cost
    const expectedActual =
      (900 * fallbackCeiling.inputCostPer1M + 200 * fallbackCeiling.outputCostPer1M) /
      1_000_000;
    expect(concurrentTracker.getTodayReservedUsd()).toBe(0);
    expect(concurrentTracker.getTodayCommittedUsd()).toBeCloseTo(expectedActual, 6);

    // Missing outputTokens (or inputTokens) must retain full conservative reservation, never treat missing as 0
    const partialUsageTracker = new DailySpendTracker(
      () => new Date('2026-12-16T12:00:00Z'),
    );
    const partialApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        LLM_MODEL: 'gpt-4o-mini',
        OPENAI_API_KEY: 'sk-partial-usage',
        LLM_MAX_TOKENS: 1200,
        LLM_DAILY_SPEND_CAP_USD: 5,
      },
      spendTracker: partialUsageTracker,
      callLlm: async () => ({
        rawText: VALID_LLM_RESPONSE_JSON,
        inputTokens: 900,
        // outputTokens intentionally omitted
      }),
    });
    const partialRes = await request(partialApp)
      .post('/api/intake')
      .send({ description });
    expect(partialRes.status).toBe(200);
    expect(partialUsageTracker.getTodaySpendUsd()).toBeCloseTo(estimatedForFull, 6);

    // Failed / timed-out requests must retain the conservative reservation rather than releasing to 0
    const failedCallTracker = new DailySpendTracker(
      () => new Date('2026-12-16T12:00:00Z'),
    );
    const failedApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        LLM_MODEL: 'gpt-4o-mini',
        OPENAI_API_KEY: 'sk-fail-usage',
        LLM_MAX_TOKENS: 1200,
        LLM_DAILY_SPEND_CAP_USD: 5,
      },
      spendTracker: failedCallTracker,
      fetchImpl: (async () => {
        const err = new Error('Timed out');
        err.name = 'TimeoutError';
        throw err;
      }) as unknown as typeof fetch,
    });
    const failedRes = await request(failedApp)
      .post('/api/intake')
      .send({ description });
    expect(failedRes.status).toBe(504);
    expect(failedCallTracker.getTodayReservedUsd()).toBe(0);
    expect(failedCallTracker.getTodayCommittedUsd()).toBeCloseTo(
      estimatedForFull,
      6,
    );

    // If actual settled usage exceeds the pre-call reservation and configured budget,
    // retain the full actual cost (never clamp) and reject subsequent requests
    const overrunTracker = new DailySpendTracker(
      () => new Date('2026-12-16T12:00:00Z'),
    );
    let overrunCallCount = 0;
    const overrunApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        LLM_MODEL: 'gpt-4o-mini',
        OPENAI_API_KEY: 'sk-overrun-test',
        LLM_MAX_TOKENS: 1200,
        LLM_DAILY_SPEND_CAP_USD: 1.0,
      },
      spendTracker: overrunTracker,
      callLlm: async () => {
        overrunCallCount += 1;
        return {
          rawText: UNAMBIGUOUS_INFERRED_LLM_RESPONSE_JSON,
          // Deliberately large usage whose settled cost ($5.00 + $0.03 = $5.03) exceeds both
          // the pre-call reservation (~$0.04) and the $1.00 budget guard
          inputTokens: 1_000_000,
          outputTokens: 1_200,
        };
      },
    });

    const firstOverrunRes = await request(overrunApp)
      .post('/api/intake')
      .send({ description });
    expect(firstOverrunRes.status).toBe(200);
    expect(overrunCallCount).toBe(1);

    const expectedOverrunUsd =
      (1_000_000 * fallbackCeiling.inputCostPer1M +
        1_200 * fallbackCeiling.outputCostPer1M) /
      1_000_000;
    expect(expectedOverrunUsd).toBeGreaterThan(estimatedForFull);
    expect(expectedOverrunUsd).toBeGreaterThan(1.0);
    expect(overrunTracker.getTodayReservedUsd()).toBe(0);
    expect(overrunTracker.getTodayCommittedUsd()).toBeCloseTo(
      expectedOverrunUsd,
      6,
    );
    expect(overrunTracker.getTodaySpendUsd()).toBeCloseTo(expectedOverrunUsd, 6);

    const blockedSubsequentRes = await request(overrunApp)
      .post('/api/intake')
      .send({ description });
    expect(blockedSubsequentRes.status).toBe(429);
    expect(blockedSubsequentRes.body.error.code).toBe('DAILY_BUDGET_EXCEEDED');
    expect(overrunCallCount).toBe(1);
  });
});

describe('HTTP LLM provider adapters (mocked fetch)', () => {
  it('parses successful OpenAI, Anthropic, and Gemini responses with expected endpoints, headers, and usage', async () => {
    // 1. OpenAI
    let capturedOpenAiUrl = '';
    let capturedOpenAiInit: RequestInit | undefined;
    const openAiCaller = createHttpLlmProviderCaller((async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      capturedOpenAiUrl = String(url);
      capturedOpenAiInit = init;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_LLM_RESPONSE_JSON } }],
          usage: { prompt_tokens: 512, completion_tokens: 140 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch);

    const openAiRes = await openAiCaller({
      provider: 'openai',
      model: 'gpt-4o-mini',
      apiKey: 'sk-openai-adapter-test',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 5_000,
      maxTokens: 1200,
    });
    expect(capturedOpenAiUrl).toBe('https://api.openai.com/v1/chat/completions');
    expect((capturedOpenAiInit?.headers as Record<string, string>).Authorization).toBe(
      'Bearer sk-openai-adapter-test',
    );
    const openAiBody = JSON.parse(String(capturedOpenAiInit?.body));
    expect(openAiBody).toMatchObject({
      model: 'gpt-4o-mini',
      temperature: 0,
      max_tokens: 1200,
      response_format: { type: 'json_object' },
    });
    expect(openAiRes).toEqual({
      rawText: VALID_LLM_RESPONSE_JSON,
      inputTokens: 512,
      outputTokens: 140,
    });

    // 2. Anthropic
    let capturedAnthropicUrl = '';
    let capturedAnthropicInit: RequestInit | undefined;
    const anthropicCaller = createHttpLlmProviderCaller((async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      capturedAnthropicUrl = String(url);
      capturedAnthropicInit = init;
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: VALID_LLM_RESPONSE_JSON }],
          usage: { input_tokens: 610, output_tokens: 155 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch);

    const anthropicRes = await anthropicCaller({
      provider: 'anthropic',
      model: 'claude-haiku-4-5',
      apiKey: 'sk-ant-adapter-test',
      systemPrompt: 'sys-ant',
      userPrompt: 'usr-ant',
      timeoutMs: 5_000,
      maxTokens: 1000,
    });
    expect(capturedAnthropicUrl).toBe('https://api.anthropic.com/v1/messages');
    const antHeaders = capturedAnthropicInit?.headers as Record<string, string>;
    expect(antHeaders['x-api-key']).toBe('sk-ant-adapter-test');
    expect(antHeaders['anthropic-version']).toBe('2023-06-01');
    const antBody = JSON.parse(String(capturedAnthropicInit?.body));
    expect(antBody).toMatchObject({
      model: 'claude-haiku-4-5',
      temperature: 0,
      max_tokens: 1000,
      system: 'sys-ant',
    });
    expect(anthropicRes).toEqual({
      rawText: VALID_LLM_RESPONSE_JSON,
      inputTokens: 610,
      outputTokens: 155,
    });

    // 3. Gemini
    let capturedGeminiUrl = '';
    let capturedGeminiInit: RequestInit | undefined;
    const geminiCaller = createHttpLlmProviderCaller((async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      capturedGeminiUrl = String(url);
      capturedGeminiInit = init;
      return new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: VALID_LLM_RESPONSE_JSON }] } },
          ],
          usageMetadata: { promptTokenCount: 480, candidatesTokenCount: 125 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch);

    const geminiRes = await geminiCaller({
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      apiKey: 'sk-gem-adapter-test',
      systemPrompt: 'sys-gem',
      userPrompt: 'usr-gem',
      timeoutMs: 5_000,
      maxTokens: 900,
    });
    expect(capturedGeminiUrl).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    );
    expect(capturedGeminiUrl).not.toContain('sk-gem-adapter-test');
    const gemHeaders = capturedGeminiInit?.headers as Record<string, string>;
    expect(gemHeaders['x-goog-api-key']).toBe('sk-gem-adapter-test');
    const gemBody = JSON.parse(String(capturedGeminiInit?.body));
    expect(gemBody).toMatchObject({
      systemInstruction: { parts: [{ text: 'sys-gem' }] },
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 900,
        responseMimeType: 'application/json',
      },
    });
    expect(geminiRes).toEqual({
      rawText: VALID_LLM_RESPONSE_JSON,
      inputTokens: 480,
      outputTokens: 125,
    });
  });
});
```

## 17. `packages/shared/src/engine/calculator.ts` (`assertValidPricingAsOf` date hardening)

```ts
import {
  CostCalculationRequestSchema,
  DEFAULT_OPTIMIZATION_ASSUMPTIONS,
  DEFAULT_PRICING_AS_OF,
  OptimizationAssumptionsSchema,
  WorkloadLineInputSchema,
  isValidCalendarDate,
  type OptimizationAssumptions,
  type WorkloadLineInput,
} from '../schemas/workload.js';

// ...
}

function assertValidPricingAsOf(pricingAsOf: string): string {
  if (!ISO_DATE_REGEX.test(pricingAsOf) || !isValidCalendarDate(pricingAsOf)) {
    throw new PricingValidationError(
      'INVALID_INPUT',
      `Invalid pricingAsOf calendar date "${pricingAsOf}". Expected a valid YYYY-MM-DD date.`,
    );
  }
  return pricingAsOf;
}

function assertValidRateSet(
  modelId: string,
```

## 18. `packages/shared/src/__tests__/calculator.test.ts` (Test 22: calendar-date hardening)

```ts
  it('22. rejects invalid calendar dates like 2027-99-99 and non-leap 2026-02-29 in pricingAsOf', () => {
    expect(isValidCalendarDate('2026-12-31')).toBe(true);
    expect(isValidCalendarDate('2024-02-29')).toBe(true);
    expect(isValidCalendarDate('2027-99-99')).toBe(false);
    expect(isValidCalendarDate('2026-02-29')).toBe(false);
    expect(isValidCalendarDate('2026-04-31')).toBe(false);

    expect(() =>
      calculateBaseMonthlyCost(
        BASE_WORKLOAD,
        mustGetModel('gpt-6.3-astra'),
        '2027-99-99',
      ),
    ).toThrowError(PricingValidationError);

    expect(() =>
      analyzeWorkload(BASE_WORKLOAD, { pricingAsOf: '2026-02-29' }),
    ).toThrow();

    expect(() =>
      analyzeWorkloads([BASE_WORKLOAD], { pricingAsOf: '2027-99-99' }),
    ).toThrow();
  });
});

```

## 19. `.env.example`

````env
# =============================================================================
# Meterline — Environment Configuration Example
# Copy values into local .env files (never commit real secrets).
# =============================================================================

# --- Backend API (apps/api) ---
PORT=4000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173

# --- Rate Limiting (apps/api) ---
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=120
INTAKE_RATE_LIMIT_WINDOW_MS=900000
INTAKE_RATE_LIMIT_MAX_REQUESTS=20

# --- LLM Natural-Language Intake (backend-only; manual /api/calculate works without keys) ---
# Supported LLM_PROVIDER values: openai | anthropic | gemini
LLM_PROVIDER=openai
# Optional override; defaults to gpt-4o-mini (openai), claude-haiku-4-5 (anthropic), or gemini-2.5-flash (gemini)
LLM_MODEL=
LLM_TIMEOUT_MS=15000
LLM_MAX_TOKENS=1200
# Estimated daily spend guard for /api/intake (USD, max 5; admission guard, not a provider billing cap)
LLM_DAILY_SPEND_CAP_USD=5

# Configure the key matching LLM_PROVIDER (leave blank to run without LLM intake)
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GEMINI_API_KEY=

# --- Supabase PostgreSQL (backend-only, upcoming phase) ---
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=

# --- Resend Email (backend-only, upcoming phase) ---
RESEND_API_KEY=
RESEND_FROM_EMAIL=

# --- Frontend Web (apps/web) ---
VITE_API_BASE_URL=http://localhost:4000
````

## 20. `PROMPTS.md`

````markdown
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
````

## 21. `README.md`

````markdown
# Meterline — LLM Cost Optimizer

Meterline helps developers, engineering leads, and AI product teams audit their monthly LLM API spend across major providers, extract structured workloads from plain English, and model realistic, non-double-counted savings from model switching, easy-traffic routing, prompt caching, Batch APIs, and Meterline's assumed 20% committed-capacity discount.

> **Current implementation status (through Phase 3):** The shared pricing catalog, deterministic cost & waterfall optimization engine (`packages/shared`), and Express API backend (`apps/api`: `GET /health`, `POST /api/calculate`, `POST /api/intake`) are implemented and tested locally. The full frontend interactive UI, Supabase lead persistence, Resend emails, public shareable reports, and live deployment URL will be added in Phases 4–5.

---

## Implemented Architecture & API Endpoints

- **`@meterline/shared` (`packages/shared`)**: Single source of truth for Zod validation schemas (`WorkloadLineInputSchema`, `CalculateApiRequestSchema`, `IntakeRequestSchema`, `IntakeResponseSchema`, `LlmIntakeRawResultSchema`, `PricingAsOfDateSchema`), 23 verified model price entries across 6 providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`), quality tiers (`MODEL_TIERS.md`), and the deterministic 5-step optimization waterfall engine.
- **`@meterline/api` (`apps/api`)**:
  - `GET /health` — Health check and supported providers from `@meterline/shared`.
  - `POST /api/calculate` — Validates single (`{ workload }`) or multi-line (`{ workloads }`) requests plus `pricingAsOf` and `assumptions`, runs `analyzeWorkloads()`, and returns monthly/annual baseline costs, optimized costs, savings breakdowns, 5-step waterfall attribution, top-3 model alternatives, and pricing warnings. Works **without** any LLM API key configured.
  - `POST /api/intake` — Accepts a bounded plain-English `description` (`<= 2,000` chars), sends it to a backend-configured LLM (`openai`, `anthropic`, or `gemini`), parses and validates JSON with Zod, reconciles model IDs against the verified catalog, explicitly flags `missingFields`, `inferredFields`, `uncertainFields`, and `assumptions`, and uses per-IP rate limiting, timeouts, and a process-local **estimated daily LLM budget/admission guard** (`<= $5/day` configurable cap; actual provider billing can exceed pre-call estimates for admitted requests, particularly on models outside `PRICING_CATALOG` — see [ARCHITECTURE.md](ARCHITECTURE.md)).
- **`@meterline/web` (`apps/web`)**: React + TypeScript + Vite + Tailwind CSS workspace (full interactive calculator and report UI planned in Phase 4).

---

## Quick Start (Local Development)

### Prerequisites
- Node.js `>= 20.0.0`
- npm `>= 10.0.0`

### 1. Install Dependencies
```bash
npm install
```
*(On Windows PowerShell where script execution policies restrict `npm.ps1`, use `npm.cmd`.)*

### 2. Configure Environment Variables
Copy `.env.example` values into `apps/api/.env` (or root `.env`) and leave LLM keys blank if you only need health checks and deterministic cost calculations:

| Variable | Required | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `4000` | API server listening port |
| `NODE_ENV` | No | `development` | Runtime mode (`development`, `test`, `production`) |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Allowed frontend origin(s), comma-separated |
| `RATE_LIMIT_WINDOW_MS` | No | `900000` | General `/api` rate-limit window (ms) |
| `RATE_LIMIT_MAX_REQUESTS` | No | `120` | Max `/api` requests per IP per window |
| `INTAKE_RATE_LIMIT_WINDOW_MS` | No | `900000` | `/api/intake` rate-limit window (ms) |
| `INTAKE_RATE_LIMIT_MAX_REQUESTS` | No | `20` | Max `/api/intake` requests per IP per window |
| `LLM_PROVIDER` | No | `openai` | Intake LLM provider (`openai`, `anthropic`, `gemini`) |
| `LLM_MODEL` | No | Provider default | Optional model override (`gpt-4o-mini`, `claude-haiku-4-5`, `gemini-2.5-flash`) |
| `LLM_TIMEOUT_MS` | No | `15000` | Upstream LLM request timeout (ms) |
| `LLM_MAX_TOKENS` | No | `1200` | Maximum completion tokens for extraction |
| `LLM_DAILY_SPEND_CAP_USD` | No | `5` | Estimated daily LLM budget/admission guard in USD (`<= 5`, max; not a provider billing guarantee) for `/api/intake` |
| `OPENAI_API_KEY` | Intake only | — | Backend secret when `LLM_PROVIDER=openai` |
| `ANTHROPIC_API_KEY` | Intake only | — | Backend secret when `LLM_PROVIDER=anthropic` |
| `GEMINI_API_KEY` | Intake only | — | Backend secret when `LLM_PROVIDER=gemini` |
| `VITE_API_BASE_URL` | No | `http://localhost:4000` | API base URL used by `apps/web` |

### 3. Build, Typecheck, and Run Tests
```bash
npm run build
npm run typecheck
npm run test
```

### 4. Start Local API Server
```bash
npm run dev:api
```

---

## Documentation Index

- [ARCHITECTURE.md](ARCHITECTURE.md) — System diagram, intake flow, deterministic waterfall math, security & cost bounds, and known limitations.
- [PRICING_SOURCES.md](PRICING_SOURCES.md) — Official provider pricing URLs and verification dates for all 23 catalog models.
- [MODEL_TIERS.md](MODEL_TIERS.md) — Task-type suitability tiers and benchmark/evidence notes.
- [PROMPTS.md](PROMPTS.md) — Full LLM extraction system prompt, raw/normalized Zod schemas, and validation/fallback strategy.
- [BUILD_LOG.md](BUILD_LOG.md) — Dated daily engineering progress log.
````

## 22. `ARCHITECTURE.md`

````markdown
# Architecture — Meterline LLM Cost Optimizer

## 1. System Architecture

```mermaid
flowchart LR
  User["Visitor Browser (React + Vite + Tailwind + Recharts)"]
  Shared["@meterline/shared (Zod Schemas, Verified Pricing Catalog, Deterministic Waterfall Engine)"]
  API["@meterline/api (Express + Helmet + Rate Limit + Zod Validation)"]
  LLM["External LLM Provider (Plain-English Intake Extraction Only)"]
  DB["Supabase PostgreSQL (Leads & Sanitized Public Report Snapshots)"]
  Email["Resend Transactional Email"]

  User -- "Manual/Reviewed Workloads" --> Shared
  User -- "POST /api/intake (plain English)" --> API
  API -- "Bounded Prompt + JSON Schema (apps/api)" --> LLM
  API -- "POST /api/calculate" --> Shared
  API -. "Upcoming Phases: Leads & Public Reports" .-> DB
  API -. "Upcoming Phases: Transactional Email" .-> Email
```

---

## 2. Data Flow (Plain-English Intake to Shareable Report)

1. **Input (Manual or Plain-English Intake)**:
   - Manual workload lines are validated directly against shared Zod schemas (`CalculateApiRequestSchema` / `WorkloadLineInputSchema`).
   - Plain-English descriptions (`<= 2,000` chars) are sent to `POST /api/intake` on `apps/api`, handled by `createWorkloadIntakeService()` in `apps/api/src/services/llmIntakeService.ts` using the versioned prompt in `apps/api/src/prompts/workloadIntakePrompt.ts`.
   - This is the **only** backend path that ever calls an external LLM (`openai`, `anthropic`, or `gemini`, configurable via `LLM_PROVIDER` and `LLM_MODEL`). If the LLM API key is missing (`503 LLM_NOT_CONFIGURED`), times out (`504 LLM_TIMEOUT`), hits rate/budget caps (`429`), or returns malformed/schema-invalid JSON (`502`), the API returns a safe error so users fall back cleanly to manual input.
   - `validateAndNormalizeIntakeOutput()` parses JSON strictly, validates against `LlmIntakeRawResultSchema`, reconciles `modelId` against `PRICING_CATALOG.models` (clearing unverified IDs rather than guessing), and marks `missingFields`, `inferredFields`, `uncertainFields`, and `assumptions` for user editing **before** calculation.
2. **Deterministic Cost & Optimization Engine (`POST /api/calculate` -> `packages/shared`)**:
   - Validated single (`{ workload }`) or multi-line (`{ workloads }`) payloads plus `pricingAsOf` (validated against real Gregorian calendar dates via `isValidCalendarDate`) and `assumptions` are passed straight to `analyzeWorkloads()`. No arithmetic or model ranking ever runs in Express routes or via an LLM.
3. **Results, Lead Capture & Sanitized Public Reports (Phases 4–5 Upcoming)**:
   - Frontend dashboard rendering, optional post-result email capture (`leads`), Resend delivery, and stripped public report URLs (`/r/:shareId`) will consume these same `@meterline/shared` and `@meterline/api` contracts in subsequent phases.

---

## 3. Stack Justification

- **React + Vite + TypeScript + Tailwind CSS (`apps/web`)**: Fast client interactivity, static deployment on Vercel, zero SSR complexity for an interactive calculator, and full strict TypeScript sharing with `packages/shared`.
- **npm Workspaces Monorepo (`packages/shared`, `apps/api`, `apps/web`)**: Guarantees identical Zod validation schemas, pricing rates, and deterministic math on both client and server without duplicating business logic.
- **Node.js + Express + TypeScript (`apps/api`)**: Straightforward hosting on Render with explicit middleware control (`helmet`, `cors`, payload size caps, per-IP rate limiting, and daily LLM spend caps).
- **PostgreSQL via Supabase + Resend**: Managed relational storage for leads and immutable public report snapshots, paired with reliable transactional email delivery.

---

## 4. Deterministic Cost Formulas & Non-Double-Counting Waterfall

### Base Cost Formulas
For each workload line on model $M$:

$$\text{monthlyInputCost} = \frac{\text{monthlyRequests} \times \text{averageInputTokens} \times \text{inputPricePer1M}}{1{,}000{,}000}$$

$$\text{monthlyOutputCost} = \frac{\text{monthlyRequests} \times \text{averageOutputTokens} \times \text{outputPricePer1M}}{1{,}000{,}000}$$

$$\text{monthlyBaseCost} = \text{monthlyInputCost} + \text{monthlyOutputCost}, \quad \text{annualBaseCost} = \text{monthlyBaseCost} \times 12$$

### Why Levers Are Ordered in a Sequential Waterfall
Simply adding standalone percentage discounts across model switching, routing, caching, batching, and committed capacity double-counts savings (and can even produce >100% savings or negative costs). Meterline enforces **mutually exclusive traffic cohorts** and evaluates each lever strictly on the remaining spend from the prior step:

1. **Step 1 — Model Downgrade (`model_downgrade`)**:
   - Replaces the current model with the cheapest eligible model meeting `qualityRequirement` (`must_stay_frontier`, `good_enough`, `cheapest_that_works`) and `contextWindow`, excluding `unsuitable` models for `taskType`.
   - All subsequent levers (caching, batching) run on the **replacement model's actual prices**, never the retired model's prices.
2. **Step 2 — Easy-Traffic Model Routing (`model_routing`)**:
   - Disabled if `qualityRequirement === 'must_stay_frontier'`.
   - Otherwise, splits requests into two mutually exclusive cohorts: `routingEasyShare` (default `40%`, configurable) routed to the cheapest suitable small model (only if cheaper than the post-downgrade model), and `1 - routingEasyShare` (`60%`) kept on the post-downgrade model.
   - Default `40%` rationale: enterprise chat, support, and RAG traffic typically contains ~35–45% routine intents (greetings, FAQ lookups, simple formatting) that do not need mid-tier reasoning.
3. **Step 3 — Prompt Caching (`prompt_caching`)**:
   - Applied independently to each active cohort's input tokens (`repeatedPrefixShare`), using that model's verified `cachedInputCostPer1M` and `cacheWriteCostPer1M` (default `95%` cache hit rate, `5%` write/refresh). If a model does not publish a cached rate (`null`), caching savings for that cohort equal `$0`.
4. **Step 4 — Batch API Pricing (`batch_pricing`)**:
   - Applied to `batchEligibleShare` of each active cohort's **remaining post-caching** input cost and output cost—preventing batch discounts from being claimed on input dollars already saved by caching. If a model lacks Batch pricing (`null`), batch savings equal `$0`.
5. **Step 5 — Meterline Committed Capacity (`committed_capacity`)**:
   - Applies Meterline's assumed flat **20% discount** multiplicatively to the post-lever list-price spend (`costAfter = listOptimizedCost * 0.80`), rather than 20% of original unoptimized spend. Explicitly flagged `isAssumedDiscount: true`.

### Mathematical Guarantees
- Every step satisfies $C_{\text{before}} \ge C_{\text{after}} \ge 0$.
- The sum of incremental monthly savings across Steps 1–5 equals $C_0 - C_5$ exactly.
- Final optimized cost can never be negative or exceed unoptimized baseline cost.

---

## 5. Security, Abuse Protection & Bounding LLM Cost/Latency (API Layer)
- **HTTP Security & Body Caps**: `apps/api/src/app.ts` enables `helmet()` security headers, disables `x-powered-by`, enforces configurable `cors` origin allowlisting (`CORS_ORIGIN`), caps JSON payloads to `64kb`, and uses centralized error middleware (`apps/api/src/middleware/errorHandler.ts`) that converts malformed JSON, Zod errors, and `PricingValidationError`/`IntakeServiceError` exceptions into structured JSON without exposing stack traces or secret keys.
- **Bounded Plain-English Intake (`POST /api/intake`)**:
  - `IntakeRequestSchema` caps descriptions at `<= 2,000` characters and rejects empty/blank strings (`400 VALIDATION_ERROR`).
  - General `/api` traffic is bounded by `express-rate-limit` (`RATE_LIMIT_MAX_REQUESTS`, default `120` / 15 min) and `/api/intake` has a stricter dedicated limiter (`INTAKE_RATE_LIMIT_MAX_REQUESTS`, default `20` / 15 min).
  - External LLM calls use `AbortSignal.timeout(LLM_TIMEOUT_MS)` (default `15,000` ms), `temperature: 0`, and `max_tokens`/`maxOutputTokens` capped by `LLM_MAX_TOKENS` (default `1,200`).
  - `DailySpendTracker` acts as a **process-local estimated daily LLM budget/admission guard** backed by synchronous pre-dispatch reservations against `LLM_DAILY_SPEND_CAP_USD` (schema-capped `<= $5.00/day`), preventing concurrent requests from simultaneously reserving the same remaining budget.
  - Pre-call cost estimation (`estimateMaxCallCostUsd`) includes **both** `systemPrompt` and `userPrompt` token estimates plus `LLM_MAX_TOKENS`, priced via `resolveModelRateCeiling()`: if the configured `LLM_MODEL` is in `PRICING_CATALOG` with verified tiers, those catalog rates are used; if outside `PRICING_CATALOG` (including defaults `gpt-4o-mini`, `claude-haiku-4-5`, `gemini-2.5-flash`, or custom models) or above an unverified long-context cutoff, Meterline uses conservative fallback assumption rates (`$5.00/1M` input, `$25.00/1M` output) and surfaces a warning. These fallback rates are admission-control assumptions, **not** verified ceilings.
  - Unused reservation is released **only** when both `inputTokens` and `outputTokens` are reliably returned; if actual settled cost exceeds the reservation, the full uncapped actual cost is retained and subsequent requests are rejected once committed + reserved spend reaches or exceeds the cap. Incomplete telemetry or failed/timed-out requests commit the full reserved estimate so failures cannot silently bypass budget accounting.
  - **Budget Scope Limitations**: Because both input token pre-estimation and fallback model rates are approximations—and because reservations are in-memory per Node process—actual provider billing can exceed the configured estimate for an already-admitted request (especially on models outside `PRICING_CATALOG`), and multi-replica deployments require an external atomic store (e.g., Redis) for shared admission control.
- **No-Key Startup & Manual Fallback**: `parseApiEnv()` leaves LLM keys optional so `GET /health` and `POST /api/calculate` operate deterministically even when no LLM key is set (`POST /api/intake` returns `503 LLM_NOT_CONFIGURED`).

---

## 6. Known Limitations & Scaling to 10,000 Reports/Day
- **Date-Aware Pricing (`pricingAsOf`)**: Time-sensitive promotional pricing (e.g., `gemini-3.8-flash` stepping from `$0.75/$3.75` to `$1.50/$7.50`, cache read `$0.075` to `$0.15`, and batch `$0.375/$1.875` to `$0.75/$3.75` on `2027-01-01`) is selected deterministically via an explicit injectable `pricingAsOf` (`YYYY-MM-DD`, defaulting to the `2026-12-16` snapshot). The calculation engine never reads `new Date()` or `Date.now()`.
- **Context-Threshold Pricing Accuracy Modes (`pricingAccuracy`)**: Meterline distinguishes four explicit pricing-accuracy outcomes (plus a strict opt-out when uniform lengths are disabled):
  - **`verified_request_level` (`savingsVerified: true`)**: Every active model in the workload (`currentModel`, selected downgrade, and routing target) uses flat token rates with no context-length threshold, so aggregate `averageInputTokens` yields exact list-price token math without per-request distribution ambiguity (`allSavingsVerifiedRequestLevel: true` only when every workload in the analysis meets this bar).
  - **`estimate_explicit_threshold_split` (`savingsVerified: false`)**: Caller supplied `aboveThresholdRequestShare` on a threshold-sensitive model with verified long-context rates (`gpt-6.3-astra` >272K or `claude-haiku-5-5` >100K). Meterline computes scenario costs and waterfall savings using those cohorts, but flags `savingsVerified: false` (and aggregate `allSavingsVerifiedRequestLevel: false`) because supplying a percentage of requests above threshold still applies the overall `averageInputTokens` to both cohorts—it does not supply cohort-specific mean token lengths or prove exact request-level billing.
  - **`estimate_uniform_assumption` (`savingsVerified: false`)**: `assumeUniformRequestLengths: true` (default) and no `aboveThresholdRequestShare` is supplied on a threshold-sensitive model (`claude-haiku-5-5`, OpenAI GPT-6 models). Even when `averageInputTokens` is below the cutoff, individual requests exceeding the threshold incur higher billing; Meterline therefore attaches explicit warnings and marks `savingsVerified: false`.
  - **`withheld_unverified_pricing` / `withheld_missing_distribution` (`savingsVerified: false`)**: Cost and savings are withheld (`needs_review_unverified_long_context` or `needs_review_missing_distribution`) when either a model exceeds a threshold whose long-context rates are not published (`threshold_unverified` on `gpt-6.2-sol`, `gpt-6.1-terra`, `gpt-6-luna`), or `assumeUniformRequestLengths` is set to `false` without supplying `aboveThresholdRequestShare` (in which case threshold-sensitive candidates are also excluded from downgrade/routing recommendations).
- **Additional Pricing Assumptions**: DeepSeek Peak vs. Off-Peak UTC windows and hidden reasoning/thinking token multipliers are documented in `PRICING_SOURCES.md` and `MODEL_TIERS.md` rather than modeled as per-request time-series logs.
- **Scaling to 10,000 Reports/Day**:
  - Move `public_reports` reads behind a CDN/edge cache with immutable `Cache-Control` headers by `shareId`.
  - Pre-render or cache Open Graph PNGs in object storage (Supabase Storage / S3) instead of generating images per crawler hit.
  - Replace in-memory rate-limit/spend counters with Redis (Upstash) across horizontal API replicas, and enqueue Resend emails via an async job queue.
````

## 23. `BUILD_LOG.md`

````markdown
# Meterline — Build Log

## Day 1 — 2026-12-16
**Hours worked:** 3.5
**Shipped today:**
- Phase 1: Initialized npm workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`), Git repository on `main`, strict TypeScript base config, Tailwind CSS v3 PostCSS pipeline, and Vitest smoke suites (`d86d12d`).
- Phase 2: Inspected the 8-page Credex assignment PDF and researched official pricing pages across 6 providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`). Implemented 23 verified model entries in `packages/shared/src/pricing/catalog.ts`, shared Zod schemas in `packages/shared/src/schemas/`, the deterministic cost & 5-step non-double-counting optimization waterfall engine in `packages/shared/src/engine/calculator.ts`, and Vitest suites (`pricing.test.ts` + `calculator.test.ts`). Authored `PRICING_SOURCES.md`, `MODEL_TIERS.md`, and `ARCHITECTURE.md` at the repo root.
- Phase 2 Audit Corrections: Fixed routing quality-tier constraint in `findBestRoutingTarget()` (`good_enough` restricted to `strong`/`frontier`); updated `Qwen/Qwen4-Max` pricing (`$1.50/$4.50`, cache read `$0.075`); implemented context-threshold pricing (`gpt-6.3-astra` >272K, `claude-haiku-5-5` >100K including cache reads/writes, and `needs_review_unverified_long_context` withholding for unverified >272K tiers); implemented injectable `pricingAsOf` date-aware switching for `gemini-3.8-flash` (promotional `$0.75/$3.75/$0.075/$0.375/$1.875` through `2026-12-31`, standard `$1.50/$7.50/$0.15/$0.75/$3.75` from `2027-01-01`); made uniform-length context-threshold uncertainty explicit (`pricingAccuracy`, `savingsVerified`, `assumeUniformRequestLengths` enforcement for `true`/`false`, optional `aboveThresholdRequestShare` flagged as `estimate_explicit_threshold_split` with `savingsVerified: false`, and explicit warnings even below thresholds); updated `deepseek-flash` (`DeepSeek-V4.1-Flash-1214`) & Chinese public holiday peak-hour notes; separated verified benchmark evidence (`41` on DeepSeek V4.1 Flash 1214, `59` on Gemini 3.8 Flash) from conservative suitability heuristics in `MODEL_TIERS.md`. Committed as `f130290`.
- Phase 3: Hardened calendar-date validation (`isValidCalendarDate` + `PricingAsOfDateSchema` rejecting dates such as `2027-99-99` and `2026-02-29`) and added shared intake/calculation Zod schemas in `packages/shared`. Built Express routes `POST /api/calculate` and `POST /api/intake`, configurable backend-only LLM extraction service (`openai`, `anthropic`, `gemini`) with `AbortSignal.timeout`, Zod output validation, catalog-ID and uncertainty reconciliation (`uncertainFields` on `modelId` blocks `readyForCalculation`), process-local atomic reservation-based estimated daily LLM budget/admission guard (`DailySpendTracker`, retaining uncapped actual spend when usage exceeds reservation and retaining reserved estimates on incomplete usage or failed calls), stricter `/api/intake` rate limiting, `helmet`, `cors`, `64kb` body cap, and safe centralized error handling. Added concurrency, budget-overrun, uncertainty readiness, provider adapter (`OpenAI`/`Anthropic`/`Gemini`), Supertest HTTP, and LLM validation tests (47 tests passing across 7 suites), and created `README.md` + `PROMPTS.md`.
**Learned:**
- Windows Application Control blocks native `.node` Rollup addons (`ERR_DLOPEN_FAILED`), which is cleanly resolved via `@rollup/wasm-node` and pure-JS Tailwind CSS v3 without altering system policies.
- Official pricing nuances matter: DeepSeek uses 2x Peak/Off-Peak UTC pricing with two active first-party models (`deepseek-v4-pro`, `deepseek-flash`) and no Batch API; Together AI's 50% batch discount only covers designated audio models, not serverless chat LLMs; Anthropic's `claude-haiku-5-5` jumps 5x above 100K input tokens.
**Stuck on:**
- Briefly hit missing transitive dependencies during reinstall until nested workspace `node_modules` directories were cleaned alongside root `node_modules`.
**Tomorrow:**
- Implement Phase 3 (Express API routes, Zod environment validation, security middleware, and integration tests) once Phase 2 is reviewed and approved.
````
