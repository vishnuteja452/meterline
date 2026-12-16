# Meterline — Phase 2 Code Review Package (Final)

Full verbatim contents of the updated Phase 2 schemas, deterministic calculation engine, pricing catalog, Vitest test suites, and pricing/quality/architecture documentation after the final Phase 2 review corrections.

## Table of Contents
1. [`packages/shared/src/schemas/pricing.ts`](#1-packages-shared-src-schemas-pricing-ts)
2. [`packages/shared/src/schemas/workload.ts`](#2-packages-shared-src-schemas-workload-ts)
3. [`packages/shared/src/schemas/calculation.ts`](#3-packages-shared-src-schemas-calculation-ts)
4. [`packages/shared/src/engine/calculator.ts`](#4-packages-shared-src-engine-calculator-ts)
5. [`packages/shared/src/pricing/catalog.ts`](#5-packages-shared-src-pricing-catalog-ts)
6. [`packages/shared/src/__tests__/calculator.test.ts`](#6-packages-shared-src-tests-calculator-test-ts)
7. [`packages/shared/src/__tests__/pricing.test.ts`](#7-packages-shared-src-tests-pricing-test-ts)
8. [`PRICING_SOURCES.md`](#8-pricing_sourcesmd)
9. [`MODEL_TIERS.md`](#9-model_tiersmd)
10. [`ARCHITECTURE.md` (Relevant Calculation & Limitation Sections)](#10-architecturemd-relevant-calculation--limitation-sections)

## 1. `packages/shared/src/schemas/pricing.ts`

```ts
import { z } from 'zod';

export const SUPPORTED_PROVIDERS = [
  'openai',
  'anthropic',
  'google',
  'mistral',
  'deepseek',
  'together',
] as const;

export const ProviderSchema = z.enum(SUPPORTED_PROVIDERS);
export type SupportedProvider = z.infer<typeof ProviderSchema>;

export const CAPABILITY_TIERS = ['flagship', 'mid-tier', 'smallest'] as const;
export const CapabilityTierSchema = z.enum(CAPABILITY_TIERS);
export type CapabilityTier = z.infer<typeof CapabilityTierSchema>;

export const TASK_TYPES = [
  'chat',
  'classification_extraction',
  'summarisation',
  'code_generation',
  'rag_qa',
  'agentic_multi_step',
] as const;
export const TaskTypeSchema = z.enum(TASK_TYPES);
export type TaskType = z.infer<typeof TaskTypeSchema>;

export const QUALITY_REQUIREMENTS = [
  'must_stay_frontier',
  'good_enough',
  'cheapest_that_works',
] as const;
export const QualityRequirementSchema = z.enum(QUALITY_REQUIREMENTS);
export type QualityRequirement = z.infer<typeof QualityRequirementSchema>;

export const TASK_SUITABILITY_TIERS = [
  'frontier',
  'strong',
  'economy',
  'unsuitable',
] as const;
export const TaskSuitabilityTierSchema = z.enum(TASK_SUITABILITY_TIERS);
export type TaskSuitabilityTier = z.infer<typeof TaskSuitabilityTierSchema>;

export const VERIFICATION_STATUSES = [
  'verified',
  'partial',
  'unavailable',
] as const;
export const VerificationStatusSchema = z.enum(VERIFICATION_STATUSES);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

const NonNegativePriceSchema = z.number().finite().min(0);

export const LongContextRatesSchema = z.object({
  inputCostPer1M: NonNegativePriceSchema,
  outputCostPer1M: NonNegativePriceSchema,
  cachedInputCostPer1M: NonNegativePriceSchema.nullable(),
  cacheWriteCostPer1M: NonNegativePriceSchema.nullable(),
  batchInputCostPer1M: NonNegativePriceSchema.nullable(),
  batchOutputCostPer1M: NonNegativePriceSchema.nullable(),
});

export type LongContextRates = z.infer<typeof LongContextRatesSchema>;

export const LongContextPolicySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('tiered_verified'),
    thresholdInputTokens: z.number().int().positive(),
    longContextRates: LongContextRatesSchema,
    notes: z.string().min(1).max(300),
  }),
  z.object({
    kind: z.literal('threshold_unverified'),
    thresholdInputTokens: z.number().int().positive(),
    notes: z.string().min(1).max(300),
  }),
]);

export type LongContextPolicy = z.infer<typeof LongContextPolicySchema>;

export const PromotionalPricingSchema = z.object({
  promotionalInputCostPer1M: NonNegativePriceSchema,
  promotionalOutputCostPer1M: NonNegativePriceSchema,
  promotionalCachedInputCostPer1M: NonNegativePriceSchema.nullable(),
  promotionalBatchInputCostPer1M: NonNegativePriceSchema.nullable(),
  promotionalBatchOutputCostPer1M: NonNegativePriceSchema.nullable(),
  promotionalExpiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  postExpiryEffectiveAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  postExpiryInputCostPer1M: NonNegativePriceSchema,
  postExpiryOutputCostPer1M: NonNegativePriceSchema,
  postExpiryCachedInputCostPer1M: NonNegativePriceSchema.nullable(),
  postExpiryBatchInputCostPer1M: NonNegativePriceSchema.nullable(),
  postExpiryBatchOutputCostPer1M: NonNegativePriceSchema.nullable(),
  note: z.string().min(1).max(400),
});

export type PromotionalPricingNotice = z.infer<typeof PromotionalPricingSchema>;

export const TaskTiersMapSchema = z.object({
  chat: TaskSuitabilityTierSchema,
  classification_extraction: TaskSuitabilityTierSchema,
  summarisation: TaskSuitabilityTierSchema,
  code_generation: TaskSuitabilityTierSchema,
  rag_qa: TaskSuitabilityTierSchema,
  agentic_multi_step: TaskSuitabilityTierSchema,
});
export type TaskTiersMap = z.infer<typeof TaskTiersMapSchema>;

export const ModelPricingSchema = z.object({
  provider: ProviderSchema,
  modelId: z.string().min(1).max(120),
  displayName: z.string().min(1).max(120),
  capabilityTier: CapabilityTierSchema,
  inputCostPer1M: NonNegativePriceSchema,
  outputCostPer1M: NonNegativePriceSchema,
  cachedInputCostPer1M: NonNegativePriceSchema.nullable(),
  cacheWriteCostPer1M: NonNegativePriceSchema.nullable(),
  batchInputCostPer1M: NonNegativePriceSchema.nullable(),
  batchOutputCostPer1M: NonNegativePriceSchema.nullable(),
  contextWindow: z.number().int().positive(),
  sourceUrl: z.string().url(),
  verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  verificationStatus: VerificationStatusSchema,
  pricingNotes: z.string().min(1).max(600),
  longContextPolicy: LongContextPolicySchema.optional(),
  promotionalPricing: PromotionalPricingSchema.optional(),
  taskTiers: TaskTiersMapSchema,
});

export type ModelPricingEntry = z.infer<typeof ModelPricingSchema>;

export const PricingCatalogSchema = z.object({
  version: z.string().min(1),
  lastVerifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  models: z.array(ModelPricingSchema).min(18),
});

export type PricingCatalog = z.infer<typeof PricingCatalogSchema>;
```

## 2. `packages/shared/src/schemas/workload.ts`

```ts
import { z } from 'zod';
import {
  ProviderSchema,
  QualityRequirementSchema,
  TaskTypeSchema,
} from './pricing.js';

export const DEFAULT_PRICING_AS_OF = '2026-12-16' as const;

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
  pricingAsOf: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .default(DEFAULT_PRICING_AS_OF),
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
```

## 3. `packages/shared/src/schemas/calculation.ts`

```ts
import { z } from 'zod';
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
  pricingAsOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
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
  pricingAsOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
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

## 4. `packages/shared/src/engine/calculator.ts`

```ts
import { PRICING_CATALOG } from '../pricing/catalog.js';
import {
  AggregateCostSummarySchema,
  CostCalculationResultSchema,
  WorkloadCostBreakdownSchema,
  type AggregateCostSummary,
  type CostCalculationResult,
  type DowngradeOption,
  type LeverBreakdownDetail,
  type PricingAccuracy,
  type PricingCondition,
  type StandaloneLeverSavings,
  type WaterfallStep,
  type WorkloadCostBreakdown,
} from '../schemas/calculation.js';
import type {
  LongContextRates,
  ModelPricingEntry,
  QualityRequirement,
  TaskSuitabilityTier,
  TaskType,
} from '../schemas/pricing.js';
import {
  CostCalculationRequestSchema,
  DEFAULT_OPTIMIZATION_ASSUMPTIONS,
  DEFAULT_PRICING_AS_OF,
  OptimizationAssumptionsSchema,
  WorkloadLineInputSchema,
  type OptimizationAssumptions,
  type WorkloadLineInput,
} from '../schemas/workload.js';

export type PricingErrorCode =
  | 'MODEL_NOT_FOUND'
  | 'PROVIDER_MISMATCH'
  | 'INVALID_PRICING'
  | 'INVALID_INPUT';

export class PricingValidationError extends Error {
  readonly code: PricingErrorCode;

  constructor(code: PricingErrorCode, message: string) {
    super(message);
    this.name = 'PricingValidationError';
    this.code = code;
  }
}

export interface EngineOptions {
  catalogModels?: readonly ModelPricingEntry[];
  assumptions?: Partial<OptimizationAssumptions>;
  pricingAsOf?: string;
}

interface ContextCohort {
  share: number;
  rates: LongContextRates;
  isLongContextTier: boolean;
}

interface CohortCostBreakdown {
  inputCost: number;
  outputCost: number;
  totalCost: number;
  cachingApplied: boolean;
  cachingSavings: number;
  batchApplied: boolean;
  batchSavings: number;
}

export interface EffectivePricingResolution {
  condition: PricingCondition;
  rates: LongContextRates | null;
  cohorts: ContextCohort[];
  usedUniformAssumption: boolean;
  warnings: string[];
  isLongContextTier: boolean;
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const SUITABILITY_RANK: Record<TaskSuitabilityTier, number> = {
  frontier: 3,
  strong: 2,
  economy: 1,
  unsuitable: 0,
};

function clampNonNegative(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return value;
}

function assertValidPricingAsOf(pricingAsOf: string): string {
  if (!ISO_DATE_REGEX.test(pricingAsOf)) {
    throw new PricingValidationError(
      'INVALID_INPUT',
      `Invalid pricingAsOf date "${pricingAsOf}". Expected YYYY-MM-DD.`,
    );
  }
  return pricingAsOf;
}

function assertValidRateSet(
  modelId: string,
  rates: Pick<
    LongContextRates,
    | 'inputCostPer1M'
    | 'outputCostPer1M'
    | 'cachedInputCostPer1M'
    | 'cacheWriteCostPer1M'
    | 'batchInputCostPer1M'
    | 'batchOutputCostPer1M'
  >,
): void {
  if (
    !Number.isFinite(rates.inputCostPer1M) ||
    rates.inputCostPer1M < 0 ||
    !Number.isFinite(rates.outputCostPer1M) ||
    rates.outputCostPer1M < 0
  ) {
    throw new PricingValidationError(
      'INVALID_PRICING',
      `Model "${modelId}" has invalid standard input/output pricing.`,
    );
  }
  if (
    rates.cachedInputCostPer1M !== null &&
    (!Number.isFinite(rates.cachedInputCostPer1M) ||
      rates.cachedInputCostPer1M < 0)
  ) {
    throw new PricingValidationError(
      'INVALID_PRICING',
      `Model "${modelId}" has invalid cached input pricing.`,
    );
  }
  if (
    rates.cacheWriteCostPer1M !== null &&
    (!Number.isFinite(rates.cacheWriteCostPer1M) ||
      rates.cacheWriteCostPer1M < 0)
  ) {
    throw new PricingValidationError(
      'INVALID_PRICING',
      `Model "${modelId}" has invalid cache write pricing.`,
    );
  }
  if (
    (rates.batchInputCostPer1M !== null &&
      (!Number.isFinite(rates.batchInputCostPer1M) ||
        rates.batchInputCostPer1M < 0)) ||
    (rates.batchOutputCostPer1M !== null &&
      (!Number.isFinite(rates.batchOutputCostPer1M) ||
        rates.batchOutputCostPer1M < 0))
  ) {
    throw new PricingValidationError(
      'INVALID_PRICING',
      `Model "${modelId}" has invalid batch pricing.`,
    );
  }
}

function assertValidModelPricing(model: ModelPricingEntry): void {
  assertValidRateSet(model.modelId, model);
  if (model.longContextPolicy?.kind === 'tiered_verified') {
    assertValidRateSet(model.modelId, model.longContextPolicy.longContextRates);
  }
  if (model.promotionalPricing) {
    const p = model.promotionalPricing;
    assertValidRateSet(model.modelId, {
      inputCostPer1M: p.promotionalInputCostPer1M,
      outputCostPer1M: p.promotionalOutputCostPer1M,
      cachedInputCostPer1M: p.promotionalCachedInputCostPer1M,
      cacheWriteCostPer1M: model.cacheWriteCostPer1M,
      batchInputCostPer1M: p.promotionalBatchInputCostPer1M,
      batchOutputCostPer1M: p.promotionalBatchOutputCostPer1M,
    });
    assertValidRateSet(model.modelId, {
      inputCostPer1M: p.postExpiryInputCostPer1M,
      outputCostPer1M: p.postExpiryOutputCostPer1M,
      cachedInputCostPer1M: p.postExpiryCachedInputCostPer1M,
      cacheWriteCostPer1M: model.cacheWriteCostPer1M,
      batchInputCostPer1M: p.postExpiryBatchInputCostPer1M,
      batchOutputCostPer1M: p.postExpiryBatchOutputCostPer1M,
    });
  }
}

function resolveDateAwareBaseRates(
  model: ModelPricingEntry,
  pricingAsOf: string,
): { rates: LongContextRates; promotionalWarning: string | null } {
  const validDate = assertValidPricingAsOf(pricingAsOf);
  const promo = model.promotionalPricing;

  if (!promo) {
    return {
      rates: {
        inputCostPer1M: model.inputCostPer1M,
        outputCostPer1M: model.outputCostPer1M,
        cachedInputCostPer1M: model.cachedInputCostPer1M,
        cacheWriteCostPer1M: model.cacheWriteCostPer1M,
        batchInputCostPer1M: model.batchInputCostPer1M,
        batchOutputCostPer1M: model.batchOutputCostPer1M,
      },
      promotionalWarning: null,
    };
  }

  if (validDate >= promo.postExpiryEffectiveAt) {
    return {
      rates: {
        inputCostPer1M: promo.postExpiryInputCostPer1M,
        outputCostPer1M: promo.postExpiryOutputCostPer1M,
        cachedInputCostPer1M: promo.postExpiryCachedInputCostPer1M,
        cacheWriteCostPer1M: model.cacheWriteCostPer1M,
        batchInputCostPer1M: promo.postExpiryBatchInputCostPer1M,
        batchOutputCostPer1M: promo.postExpiryBatchOutputCostPer1M,
      },
      promotionalWarning: `${model.displayName} evaluated as of ${validDate} using post-expiry standard rates ($${promo.postExpiryInputCostPer1M}/$${promo.postExpiryOutputCostPer1M} per 1M, effective ${promo.postExpiryEffectiveAt}).`,
    };
  }

  return {
    rates: {
      inputCostPer1M: promo.promotionalInputCostPer1M,
      outputCostPer1M: promo.promotionalOutputCostPer1M,
      cachedInputCostPer1M: promo.promotionalCachedInputCostPer1M,
      cacheWriteCostPer1M: model.cacheWriteCostPer1M,
      batchInputCostPer1M: promo.promotionalBatchInputCostPer1M,
      batchOutputCostPer1M: promo.promotionalBatchOutputCostPer1M,
    },
    promotionalWarning: `${model.displayName} evaluated as of ${validDate} using promotional rates ($${promo.promotionalInputCostPer1M}/$${promo.promotionalOutputCostPer1M} per 1M) expiring ${promo.promotionalExpiresAt}; standard rates ($${promo.postExpiryInputCostPer1M}/$${promo.postExpiryOutputCostPer1M} per 1M) apply from ${promo.postExpiryEffectiveAt}.`,
  };
}

/**
 * Resolves date-aware standard rates and context-threshold cohorts deterministically
 * using explicit `pricingAsOf`, optional `aboveThresholdRequestShare`, and
 * `assumeUniformRequestLengths`.
 */
export function resolveEffectiveModelRates(
  model: ModelPricingEntry,
  averageInputTokens: number,
  pricingAsOf: string = DEFAULT_PRICING_AS_OF,
  aboveThresholdRequestShare?: number,
  assumeUniformRequestLengths: boolean = DEFAULT_OPTIMIZATION_ASSUMPTIONS.assumeUniformRequestLengths,
): EffectivePricingResolution {
  assertValidModelPricing(model);
  const { rates: standardRates, promotionalWarning } = resolveDateAwareBaseRates(
    model,
    pricingAsOf,
  );
  const warnings: string[] = promotionalWarning ? [promotionalWarning] : [];

  const policy = model.longContextPolicy;
  if (!policy) {
    return {
      condition: 'verified',
      rates: standardRates,
      cohorts: [{ share: 1, rates: standardRates, isLongContextTier: false }],
      usedUniformAssumption: false,
      warnings,
      isLongContextTier: false,
    };
  }

  const thresholdFormatted = policy.thresholdInputTokens.toLocaleString('en-US');

  // Explicit request-share split provided by caller
  if (aboveThresholdRequestShare !== undefined) {
    const aboveShare = aboveThresholdRequestShare;
    const belowShare = 1 - aboveShare;

    if (aboveShare > 0 && policy.kind === 'threshold_unverified') {
      warnings.push(
        `${model.displayName} has ${(aboveShare * 100).toFixed(0)}% of requests above ${thresholdFormatted} input tokens, where higher long-context pricing applies but exact rates are not verified in the catalog. Cost and savings are withheld for manual review.`,
      );
      return {
        condition: 'needs_review_unverified_long_context',
        rates: null,
        cohorts: [],
        usedUniformAssumption: false,
        warnings,
        isLongContextTier: true,
      };
    }

    const cohorts: ContextCohort[] = [];
    if (belowShare > 0) {
      cohorts.push({
        share: belowShare,
        rates: standardRates,
        isLongContextTier: false,
      });
    }
    if (aboveShare > 0 && policy.kind === 'tiered_verified') {
      cohorts.push({
        share: aboveShare,
        rates: policy.longContextRates,
        isLongContextTier: true,
      });
      warnings.push(
        `${model.displayName} evaluated with ${(belowShare * 100).toFixed(0)}% <= ${thresholdFormatted} input tokens and ${(aboveShare * 100).toFixed(0)}% > ${thresholdFormatted} tokens using verified long-context rates ($${policy.longContextRates.inputCostPer1M}/$${policy.longContextRates.outputCostPer1M} per 1M).`,
      );
    } else {
      warnings.push(
        `${model.displayName} evaluated at <= ${thresholdFormatted}-token standard rates based on explicit 0% above-threshold request share.`,
      );
    }

    const representativeRates =
      aboveShare === 1 && policy.kind === 'tiered_verified'
        ? policy.longContextRates
        : standardRates;

    return {
      condition: aboveShare > 0 ? 'verified_long_context_tier' : 'verified',
      rates: representativeRates,
      cohorts,
      usedUniformAssumption: false,
      warnings,
      isLongContextTier: aboveShare > 0,
    };
  }

  // No request-level distribution supplied
  if (!assumeUniformRequestLengths) {
    warnings.push(
      `${model.displayName} applies ${policy.kind === 'tiered_verified' ? 'higher long-context rates' : 'unverified higher long-context rates'} above ${thresholdFormatted} input tokens, and assumeUniformRequestLengths is false. Supply aboveThresholdRequestShare (or enable assumeUniformRequestLengths) to model this workload; cost and savings are withheld for manual review.`,
    );
    return {
      condition: 'needs_review_missing_distribution',
      rates: null,
      cohorts: [],
      usedUniformAssumption: false,
      warnings,
      isLongContextTier: false,
    };
  }

  // Explicit uniform-request-length assumption enabled
  if (averageInputTokens <= policy.thresholdInputTokens) {
    warnings.push(
      `${model.displayName} applies ${policy.kind === 'tiered_verified' ? 'higher long-context rates' : 'unverified higher long-context rates'} above ${thresholdFormatted} input tokens. Request lengths are assumed uniform at ${averageInputTokens.toLocaleString('en-US')} average input tokens; this is an estimate, and any individual requests exceeding ${thresholdFormatted} tokens will incur higher charges.`,
    );
    return {
      condition: 'verified',
      rates: standardRates,
      cohorts: [{ share: 1, rates: standardRates, isLongContextTier: false }],
      usedUniformAssumption: true,
      warnings,
      isLongContextTier: false,
    };
  }

  if (policy.kind === 'tiered_verified') {
    const r = policy.longContextRates;
    warnings.push(
      `${model.displayName} average input (${averageInputTokens.toLocaleString('en-US')} tokens) exceeds its ${thresholdFormatted}-token threshold; whole-request long-context rates ($${r.inputCostPer1M}/$${r.outputCostPer1M} per 1M) applied under the uniform-length assumption. Mixed request lengths crossing this cutoff require an explicit aboveThresholdRequestShare or per-request telemetry.`,
    );
    return {
      condition: 'verified_long_context_tier',
      rates: r,
      cohorts: [{ share: 1, rates: r, isLongContextTier: true }],
      usedUniformAssumption: true,
      warnings,
      isLongContextTier: true,
    };
  }

  warnings.push(
    `${model.displayName} average input (${averageInputTokens.toLocaleString('en-US')} tokens) exceeds ${thresholdFormatted} tokens, where long-context pricing applies but exact rates are not verified in the catalog. Cost and savings are withheld for manual review.`,
  );
  return {
    condition: 'needs_review_unverified_long_context',
    rates: null,
    cohorts: [],
    usedUniformAssumption: true,
    warnings,
    isLongContextTier: true,
  };
}

export function isTierEligible(
  tier: TaskSuitabilityTier,
  requirement: QualityRequirement,
): boolean {
  if (tier === 'unsuitable') {
    return false;
  }
  if (requirement === 'must_stay_frontier') {
    return tier === 'frontier';
  }
  if (requirement === 'good_enough') {
    return tier === 'frontier' || tier === 'strong';
  }
  return true;
}

function resolveModel(
  workload: WorkloadLineInput,
  catalogModels: readonly ModelPricingEntry[],
): ModelPricingEntry {
  const model = catalogModels.find((m) => m.modelId === workload.modelId);
  if (!model) {
    throw new PricingValidationError(
      'MODEL_NOT_FOUND',
      `Unknown modelId "${workload.modelId}" in pricing catalog.`,
    );
  }
  if (model.provider !== workload.provider) {
    throw new PricingValidationError(
      'PROVIDER_MISMATCH',
      `Model "${workload.modelId}" belongs to provider "${model.provider}", not "${workload.provider}".`,
    );
  }
  assertValidModelPricing(model);
  return model;
}

export interface BaseMonthlyCost {
  pricingCondition: PricingCondition;
  effectiveInputCostPer1M: number;
  effectiveOutputCostPer1M: number;
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  monthlyInputCost: number;
  monthlyOutputCost: number;
  monthlyBaseCost: number;
  annualBaseCost: number;
}

/**
 * Deterministic base cost calculation using date-aware per-1M token prices
 * and verified context-threshold cohorts where applicable.
 */
export function calculateBaseMonthlyCost(
  workload: Pick<
    WorkloadLineInput,
    | 'monthlyRequests'
    | 'averageInputTokens'
    | 'averageOutputTokens'
    | 'aboveThresholdRequestShare'
  >,
  model: ModelPricingEntry,
  pricingAsOf: string = DEFAULT_PRICING_AS_OF,
  assumeUniformRequestLengths: boolean = DEFAULT_OPTIMIZATION_ASSUMPTIONS.assumeUniformRequestLengths,
): BaseMonthlyCost {
  const resolved = resolveEffectiveModelRates(
    model,
    workload.averageInputTokens,
    pricingAsOf,
    workload.aboveThresholdRequestShare,
    assumeUniformRequestLengths,
  );

  const monthlyInputTokens = clampNonNegative(
    workload.monthlyRequests * workload.averageInputTokens,
  );
  const monthlyOutputTokens = clampNonNegative(
    workload.monthlyRequests * workload.averageOutputTokens,
  );

  if (resolved.cohorts.length === 0) {
    return {
      pricingCondition: resolved.condition,
      effectiveInputCostPer1M: 0,
      effectiveOutputCostPer1M: 0,
      monthlyInputTokens,
      monthlyOutputTokens,
      monthlyInputCost: 0,
      monthlyOutputCost: 0,
      monthlyBaseCost: 0,
      annualBaseCost: 0,
    };
  }

  let monthlyInputCost = 0;
  let monthlyOutputCost = 0;
  let blendedInputRate = 0;
  let blendedOutputRate = 0;

  for (const cohort of resolved.cohorts) {
    monthlyInputCost +=
      (monthlyInputTokens * cohort.share * cohort.rates.inputCostPer1M) / 1_000_000;
    monthlyOutputCost +=
      (monthlyOutputTokens * cohort.share * cohort.rates.outputCostPer1M) / 1_000_000;
    blendedInputRate += cohort.share * cohort.rates.inputCostPer1M;
    blendedOutputRate += cohort.share * cohort.rates.outputCostPer1M;
  }

  monthlyInputCost = clampNonNegative(monthlyInputCost);
  monthlyOutputCost = clampNonNegative(monthlyOutputCost);
  const monthlyBaseCost = clampNonNegative(monthlyInputCost + monthlyOutputCost);
  const annualBaseCost = clampNonNegative(monthlyBaseCost * 12);

  return {
    pricingCondition: resolved.condition,
    effectiveInputCostPer1M: clampNonNegative(blendedInputRate),
    effectiveOutputCostPer1M: clampNonNegative(blendedOutputRate),
    monthlyInputTokens,
    monthlyOutputTokens,
    monthlyInputCost,
    monthlyOutputCost,
    monthlyBaseCost,
    annualBaseCost,
  };
}

function formatTaskLabel(taskType: TaskType): string {
  switch (taskType) {
    case 'chat':
      return 'chat';
    case 'classification_extraction':
      return 'classification/extraction';
    case 'summarisation':
      return 'summarisation';
    case 'code_generation':
      return 'code generation';
    case 'rag_qa':
      return 'RAG/Q&A';
    case 'agentic_multi_step':
      return 'agentic/multi-step';
  }
}

function buildTradeoffNote(
  currentModel: ModelPricingEntry,
  candidate: ModelPricingEntry,
  workload: WorkloadLineInput,
  pricingAsOf: string,
  assumeUniformRequestLengths: boolean = DEFAULT_OPTIMIZATION_ASSUMPTIONS.assumeUniformRequestLengths,
): string {
  const notes: string[] = [];
  const candidateResolved = resolveEffectiveModelRates(
    candidate,
    workload.averageInputTokens,
    pricingAsOf,
    workload.aboveThresholdRequestShare,
    assumeUniformRequestLengths,
  );

  if (candidate.provider !== currentModel.provider) {
    notes.push(`Requires migrating SDK/prompts from ${currentModel.provider} to ${candidate.provider}.`);
  }

  const currentTier = currentModel.taskTiers[workload.taskType];
  const candidateTier = candidate.taskTiers[workload.taskType];
  if (SUITABILITY_RANK[candidateTier] < SUITABILITY_RANK[currentTier]) {
    notes.push(
      `Steps down from ${currentTier} to ${candidateTier} tier for ${formatTaskLabel(workload.taskType)}.`,
    );
  }

  if (candidate.promotionalPricing) {
    const p = candidate.promotionalPricing;
    if (pricingAsOf >= p.postExpiryEffectiveAt) {
      notes.push(
        `Evaluated at post-expiry standard rates ($${p.postExpiryInputCostPer1M}/$${p.postExpiryOutputCostPer1M} per 1M, effective ${p.postExpiryEffectiveAt}).`,
      );
    } else {
      notes.push(
        `Promotional rate ($${p.promotionalInputCostPer1M}/$${p.promotionalOutputCostPer1M}) expires ${p.promotionalExpiresAt}, rising to $${p.postExpiryInputCostPer1M}/$${p.postExpiryOutputCostPer1M} on ${p.postExpiryEffectiveAt}.`,
      );
    }
  }

  if (candidate.modelId === 'claude-haiku-5-5') {
    if (candidateResolved.isLongContextTier) {
      notes.push('Evaluated with >100K long-context tier ($0.50/$2.50 per 1M); long-context Batch rates are unverified.');
    } else {
      notes.push('Prompts >100K tokens trigger a 5x rate jump ($0.50/$2.50 per 1M).');
    }
  } else if (candidate.provider === 'deepseek') {
    notes.push('DeepSeek pricing varies 2x between Peak and Off-Peak UTC windows (Chinese public holidays excluded from Peak) and lacks Batch API.');
  } else if (
    candidateResolved.rates &&
    candidateResolved.rates.batchInputCostPer1M === null &&
    workload.batchEligibleShare > 0
  ) {
    notes.push('Candidate does not publish a verified Batch API discount for this context tier.');
  } else if (
    candidateResolved.rates &&
    candidateResolved.rates.cachedInputCostPer1M === null &&
    workload.repeatedPrefixShare > 0
  ) {
    notes.push('Candidate does not publish a verified prompt-caching discount.');
  }

  if (notes.length === 0) {
    notes.push('Verify output tone and edge-case accuracy on a sample evaluation set before full cutover.');
  }

  return notes.join(' ');
}

/**
 * Finds up to 3 cheaper eligible model alternatives matching task quality requirements,
 * verified context-threshold rates, and `pricingAsOf`.
 */
export function calculateDowngradeOptions(
  workload: WorkloadLineInput,
  currentModel: ModelPricingEntry,
  catalogModels: readonly ModelPricingEntry[] = PRICING_CATALOG.models,
  pricingAsOf: string = DEFAULT_PRICING_AS_OF,
  assumeUniformRequestLengths: boolean = DEFAULT_OPTIMIZATION_ASSUMPTIONS.assumeUniformRequestLengths,
): DowngradeOption[] {
  const currentBase = calculateBaseMonthlyCost(
    workload,
    currentModel,
    pricingAsOf,
    assumeUniformRequestLengths,
  );
  if (
    currentBase.pricingCondition === 'needs_review_unverified_long_context' ||
    currentBase.pricingCondition === 'needs_review_missing_distribution' ||
    currentBase.monthlyBaseCost <= 0
  ) {
    return [];
  }
  const currentCost = currentBase.monthlyBaseCost;
  const requiredContext = workload.averageInputTokens + workload.averageOutputTokens;

  const candidates = catalogModels
    .filter((candidate) => {
      if (candidate.modelId === currentModel.modelId) {
        return false;
      }
      const candidateResolved = resolveEffectiveModelRates(
        candidate,
        workload.averageInputTokens,
        pricingAsOf,
        workload.aboveThresholdRequestShare,
        assumeUniformRequestLengths,
      );
      if (!candidateResolved.rates) {
        return false;
      }
      if (candidate.contextWindow < requiredContext) {
        return false;
      }
      const tier = candidate.taskTiers[workload.taskType];
      if (!isTierEligible(tier, workload.qualityRequirement)) {
        return false;
      }
      const candidateCost = calculateBaseMonthlyCost(
        workload,
        candidate,
        pricingAsOf,
        assumeUniformRequestLengths,
      ).monthlyBaseCost;
      return candidateCost < currentCost;
    })
    .map((candidate) => {
      const candidateCost = calculateBaseMonthlyCost(
        workload,
        candidate,
        pricingAsOf,
        assumeUniformRequestLengths,
      ).monthlyBaseCost;
      const monthlySavings = clampNonNegative(currentCost - candidateCost);
      const savingsPercent = clampNonNegative((monthlySavings / currentCost) * 100);
      const candidateTier = candidate.taskTiers[workload.taskType];

      return {
        candidate,
        option: {
          modelId: candidate.modelId,
          displayName: candidate.displayName,
          provider: candidate.provider,
          qualityTier: candidateTier,
          estimatedMonthlyCost: candidateCost,
          monthlySavings,
          annualSavings: clampNonNegative(monthlySavings * 12),
          savingsPercent: Math.min(100, savingsPercent),
          reason: `Meets "${workload.qualityRequirement}" requirement in the ${candidateTier} tier for ${formatTaskLabel(workload.taskType)} while cutting list-price spend by ${savingsPercent.toFixed(1)}%.`,
          tradeoff: buildTradeoffNote(
            currentModel,
            candidate,
            workload,
            pricingAsOf,
            assumeUniformRequestLengths,
          ),
        } satisfies DowngradeOption,
      };
    });

  candidates.sort((a, b) => {
    if (a.option.estimatedMonthlyCost !== b.option.estimatedMonthlyCost) {
      return a.option.estimatedMonthlyCost - b.option.estimatedMonthlyCost;
    }
    const rankDiff =
      SUITABILITY_RANK[b.option.qualityTier] - SUITABILITY_RANK[a.option.qualityTier];
    if (rankDiff !== 0) {
      return rankDiff;
    }
    return b.candidate.contextWindow - a.candidate.contextWindow;
  });

  return candidates.slice(0, 3).map((entry) => entry.option);
}

function calculateCachingForRateSet(
  requests: number,
  averageInputTokens: number,
  repeatedPrefixShare: number,
  cacheHitRate: number,
  rates: LongContextRates,
): { eligible: boolean; savings: number; postCacheInputCost: number } {
  const standardInputCost = clampNonNegative(
    (requests * averageInputTokens * rates.inputCostPer1M) / 1_000_000,
  );
  if (
    requests <= 0 ||
    averageInputTokens <= 0 ||
    repeatedPrefixShare <= 0 ||
    rates.cachedInputCostPer1M === null
  ) {
    return { eligible: false, savings: 0, postCacheInputCost: standardInputCost };
  }

  const prefixTokens = requests * averageInputTokens * repeatedPrefixShare;
  const uncachedTokens = requests * averageInputTokens * (1 - repeatedPrefixShare);
  const readRate = rates.cachedInputCostPer1M;
  const writeRate = rates.cacheWriteCostPer1M ?? rates.inputCostPer1M;

  const cachedPrefixCost =
    (prefixTokens * (cacheHitRate * readRate + (1 - cacheHitRate) * writeRate)) /
    1_000_000;
  const uncachedCost = (uncachedTokens * rates.inputCostPer1M) / 1_000_000;
  const postCacheInputCost = clampNonNegative(cachedPrefixCost + uncachedCost);
  const savings = standardInputCost - postCacheInputCost;

  if (savings <= 0) {
    return { eligible: false, savings: 0, postCacheInputCost: standardInputCost };
  }
  return { eligible: true, savings, postCacheInputCost };
}

/**
 * Deterministic prompt-caching calculation for a given request share on a specific model,
 * respecting `pricingAsOf` and context-threshold cache read/write rates.
 */
export function calculatePromptCachingSavings(
  workload: Pick<
    WorkloadLineInput,
    | 'monthlyRequests'
    | 'averageInputTokens'
    | 'repeatedPrefixShare'
    | 'aboveThresholdRequestShare'
  >,
  model: ModelPricingEntry,
  cacheHitRate = DEFAULT_OPTIMIZATION_ASSUMPTIONS.cacheHitRate,
  trafficShare = 1,
  pricingAsOf: string = DEFAULT_PRICING_AS_OF,
  assumeUniformRequestLengths: boolean = DEFAULT_OPTIMIZATION_ASSUMPTIONS.assumeUniformRequestLengths,
): LeverBreakdownDetail & { postCacheInputCost: number } {
  const resolved = resolveEffectiveModelRates(
    model,
    workload.averageInputTokens,
    pricingAsOf,
    workload.aboveThresholdRequestShare,
    assumeUniformRequestLengths,
  );

  if (resolved.cohorts.length === 0) {
    return {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation:
        resolved.warnings[resolved.warnings.length - 1] ??
        `${model.displayName} long-context caching rates are unverified.`,
      postCacheInputCost: 0,
    };
  }

  const effectiveRequests = workload.monthlyRequests * trafficShare;
  if (effectiveRequests <= 0 || workload.averageInputTokens <= 0) {
    return {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation: 'Zero input token volume.',
      postCacheInputCost: 0,
    };
  }

  const standardTotalInput = resolved.cohorts.reduce(
    (sum, c) =>
      sum +
      clampNonNegative(
        (effectiveRequests * c.share * workload.averageInputTokens * c.rates.inputCostPer1M) /
          1_000_000,
      ),
    0,
  );

  if (workload.repeatedPrefixShare <= 0) {
    return {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation: 'Repeated input prefix share is 0%.',
      postCacheInputCost: standardTotalInput,
    };
  }

  let totalSavings = 0;
  let totalPostCacheInputCost = 0;
  let anyEligible = false;

  for (const cohort of resolved.cohorts) {
    const res = calculateCachingForRateSet(
      effectiveRequests * cohort.share,
      workload.averageInputTokens,
      workload.repeatedPrefixShare,
      cacheHitRate,
      cohort.rates,
    );
    totalSavings += res.savings;
    totalPostCacheInputCost += res.postCacheInputCost;
    if (res.eligible) {
      anyEligible = true;
    }
  }

  if (!anyEligible || totalSavings <= 0) {
    const hasAnyCacheRate = resolved.cohorts.some(
      (c) => c.rates.cachedInputCostPer1M !== null,
    );
    return {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation: hasAnyCacheRate
        ? 'Cache write overhead equals or exceeds read savings at the configured cache hit rate.'
        : `${model.displayName} does not publish a verified cached input rate.`,
      postCacheInputCost: standardTotalInput,
    };
  }

  const primaryRates = resolved.rates ?? resolved.cohorts[0]!.rates;
  const readRate = primaryRates.cachedInputCostPer1M;
  const writeRate = primaryRates.cacheWriteCostPer1M ?? primaryRates.inputCostPer1M;

  return {
    eligible: true,
    monthlySavings: clampNonNegative(totalSavings),
    annualSavings: clampNonNegative(totalSavings * 12),
    explanation: `Applies ${model.displayName}${resolved.isLongContextTier ? ' (long-context tier)' : ''} cached read rate ($${readRate}/1M${primaryRates.cacheWriteCostPer1M !== null ? `, write $${writeRate}/1M` : ', no write surcharge'}) across ${(workload.repeatedPrefixShare * 100).toFixed(0)}% repeated prefix at ${(cacheHitRate * 100).toFixed(0)}% hit rate as of ${pricingAsOf}.`,
    postCacheInputCost: clampNonNegative(totalPostCacheInputCost),
  };
}

function calculateBatchForRateSet(
  batchEligibleShare: number,
  postCacheInputCost: number,
  outputCost: number,
  rates: LongContextRates,
): { eligible: boolean; savings: number; postBatchTotalCost: number } {
  const currentTotal = clampNonNegative(postCacheInputCost + outputCost);
  if (
    currentTotal <= 0 ||
    batchEligibleShare <= 0 ||
    rates.batchInputCostPer1M === null ||
    rates.batchOutputCostPer1M === null
  ) {
    return { eligible: false, savings: 0, postBatchTotalCost: currentTotal };
  }

  const inputMultiplier =
    rates.inputCostPer1M > 0
      ? Math.min(1, rates.batchInputCostPer1M / rates.inputCostPer1M)
      : 1;
  const outputMultiplier =
    rates.outputCostPer1M > 0
      ? Math.min(1, rates.batchOutputCostPer1M / rates.outputCostPer1M)
      : 1;

  const inputSavings = postCacheInputCost * batchEligibleShare * (1 - inputMultiplier);
  const outputSavings = outputCost * batchEligibleShare * (1 - outputMultiplier);
  const totalSavings = clampNonNegative(inputSavings + outputSavings);

  if (totalSavings <= 0) {
    return { eligible: false, savings: 0, postBatchTotalCost: currentTotal };
  }
  return {
    eligible: true,
    savings: totalSavings,
    postBatchTotalCost: clampNonNegative(currentTotal - totalSavings),
  };
}

/**
 * Deterministic Batch API savings for the share of requests able to wait up to 24 hours,
 * respecting `pricingAsOf` and context-threshold batch availability.
 */
export function calculateBatchSavings(
  batchEligibleShare: number,
  postCacheInputCost: number,
  outputCost: number,
  model: ModelPricingEntry,
  averageInputTokens = 0,
  pricingAsOf: string = DEFAULT_PRICING_AS_OF,
  aboveThresholdRequestShare?: number,
  assumeUniformRequestLengths: boolean = DEFAULT_OPTIMIZATION_ASSUMPTIONS.assumeUniformRequestLengths,
): LeverBreakdownDetail & { postBatchTotalCost: number } {
  const resolved = resolveEffectiveModelRates(
    model,
    averageInputTokens,
    pricingAsOf,
    aboveThresholdRequestShare,
    assumeUniformRequestLengths,
  );
  const currentTotalCost = clampNonNegative(postCacheInputCost + outputCost);

  if (resolved.cohorts.length === 0) {
    return {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation:
        resolved.warnings[resolved.warnings.length - 1] ??
        `${model.displayName} long-context batch rates are unverified.`,
      postBatchTotalCost: currentTotalCost,
    };
  }

  if (currentTotalCost <= 0) {
    return {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation: 'Zero token spend to batch.',
      postBatchTotalCost: 0,
    };
  }

  if (batchEligibleShare <= 0) {
    return {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation: 'Batch-eligible request share is 0%.',
      postBatchTotalCost: currentTotalCost,
    };
  }

  let totalSavings = 0;
  let totalPostBatchCost = 0;
  let anyEligible = false;

  const totalWeightedInput = resolved.cohorts.reduce(
    (sum, c) => sum + c.share * c.rates.inputCostPer1M,
    0,
  );
  const totalWeightedOutput = resolved.cohorts.reduce(
    (sum, c) => sum + c.share * c.rates.outputCostPer1M,
    0,
  );

  for (const cohort of resolved.cohorts) {
    const inputDollarShare =
      totalWeightedInput > 0
        ? (cohort.share * cohort.rates.inputCostPer1M) / totalWeightedInput
        : cohort.share;
    const outputDollarShare =
      totalWeightedOutput > 0
        ? (cohort.share * cohort.rates.outputCostPer1M) / totalWeightedOutput
        : cohort.share;

    const res = calculateBatchForRateSet(
      batchEligibleShare,
      postCacheInputCost * inputDollarShare,
      outputCost * outputDollarShare,
      cohort.rates,
    );
    totalSavings += res.savings;
    totalPostBatchCost += res.postBatchTotalCost;
    if (res.eligible) {
      anyEligible = true;
    }
  }

  if (!anyEligible || totalSavings <= 0) {
    const anyNullBatch = resolved.cohorts.some(
      (c) => c.rates.batchInputCostPer1M === null || c.rates.batchOutputCostPer1M === null,
    );
    return {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation:
        anyNullBatch && resolved.isLongContextTier
          ? `${model.displayName} long-context Batch API rates are not verified in the catalog.`
          : anyNullBatch
            ? `${model.displayName} does not publish a Batch API discount.`
            : `${model.displayName} batch rates equal standard rates.`,
      postBatchTotalCost: currentTotalCost,
    };
  }

  const batchCohortRates = resolved.cohorts.find(
    (c) => c.rates.batchInputCostPer1M !== null,
  )!.rates;

  return {
    eligible: true,
    monthlySavings: clampNonNegative(totalSavings),
    annualSavings: clampNonNegative(totalSavings * 12),
    explanation: `Applies ${model.displayName} Batch API rates ($${batchCohortRates.batchInputCostPer1M}/$${batchCohortRates.batchOutputCostPer1M} per 1M as of ${pricingAsOf}) to ${(batchEligibleShare * 100).toFixed(0)}% of eligible cohort spend.`,
    postBatchTotalCost: clampNonNegative(totalPostBatchCost),
  };
}

function findBestRoutingTarget(
  workload: WorkloadLineInput,
  baseModel: ModelPricingEntry,
  catalogModels: readonly ModelPricingEntry[],
  pricingAsOf: string,
  assumeUniformRequestLengths: boolean = DEFAULT_OPTIMIZATION_ASSUMPTIONS.assumeUniformRequestLengths,
): ModelPricingEntry | null {
  if (workload.qualityRequirement === 'must_stay_frontier') {
    return null;
  }

  const baseCostResult = calculateBaseMonthlyCost(
    workload,
    baseModel,
    pricingAsOf,
    assumeUniformRequestLengths,
  );
  if (
    baseCostResult.pricingCondition === 'needs_review_unverified_long_context' ||
    baseCostResult.pricingCondition === 'needs_review_missing_distribution' ||
    baseCostResult.monthlyBaseCost <= 0
  ) {
    return null;
  }

  const baseCost = baseCostResult.monthlyBaseCost;
  const requiredContext = workload.averageInputTokens + workload.averageOutputTokens;
  let bestTarget: ModelPricingEntry | null = null;
  let bestCost = baseCost;

  for (const candidate of catalogModels) {
    if (candidate.modelId === baseModel.modelId) {
      continue;
    }
    const candidateResolved = resolveEffectiveModelRates(
      candidate,
      workload.averageInputTokens,
      pricingAsOf,
      workload.aboveThresholdRequestShare,
      assumeUniformRequestLengths,
    );
    if (!candidateResolved.rates) {
      continue;
    }
    if (candidate.contextWindow < requiredContext) {
      continue;
    }
    const tier = candidate.taskTiers[workload.taskType];
    if (!isTierEligible(tier, workload.qualityRequirement)) {
      continue;
    }
    const candidateCost = calculateBaseMonthlyCost(
      workload,
      candidate,
      pricingAsOf,
      assumeUniformRequestLengths,
    ).monthlyBaseCost;
    if (candidateCost < bestCost) {
      bestCost = candidateCost;
      bestTarget = candidate;
    }
  }

  return bestTarget;
}

/**
 * Deterministic split-traffic model routing calculation respecting workload qualityRequirement,
 * `pricingAsOf`, and verified context-threshold rates.
 */
export function calculateRoutingSavings(
  workload: WorkloadLineInput,
  baseModel: ModelPricingEntry,
  routingEasyShare = DEFAULT_OPTIMIZATION_ASSUMPTIONS.routingEasyShare,
  catalogModels: readonly ModelPricingEntry[] = PRICING_CATALOG.models,
  pricingAsOf: string = DEFAULT_PRICING_AS_OF,
  assumeUniformRequestLengths: boolean = DEFAULT_OPTIMIZATION_ASSUMPTIONS.assumeUniformRequestLengths,
): StandaloneLeverSavings['modelRouting'] & { targetModel: ModelPricingEntry | null } {
  const baseCostResult = calculateBaseMonthlyCost(
    workload,
    baseModel,
    pricingAsOf,
    assumeUniformRequestLengths,
  );
  if (
    baseCostResult.pricingCondition === 'needs_review_unverified_long_context' ||
    baseCostResult.pricingCondition === 'needs_review_missing_distribution'
  ) {
    return {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation:
        baseCostResult.pricingCondition === 'needs_review_missing_distribution'
          ? 'Routing is withheld because assumeUniformRequestLengths is false and no aboveThresholdRequestShare was supplied.'
          : 'Routing is withheld because base model long-context rates are unverified.',
      targetModelId: null,
      targetDisplayName: null,
      easyTrafficShareApplied: 0,
      targetModel: null,
    };
  }

  const baseCost = baseCostResult.monthlyBaseCost;

  if (workload.qualityRequirement === 'must_stay_frontier') {
    return {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation:
        'Routing to smaller non-frontier models is disabled because quality requirement is "must stay frontier".',
      targetModelId: null,
      targetDisplayName: null,
      easyTrafficShareApplied: 0,
      targetModel: null,
    };
  }

  if (routingEasyShare <= 0 || baseCost <= 0) {
    return {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation: 'Routing easy traffic share is 0% or workload cost is $0.',
      targetModelId: null,
      targetDisplayName: null,
      easyTrafficShareApplied: 0,
      targetModel: null,
    };
  }

  const targetModel = findBestRoutingTarget(
    workload,
    baseModel,
    catalogModels,
    pricingAsOf,
    assumeUniformRequestLengths,
  );
  if (!targetModel) {
    return {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation: `${baseModel.displayName} is already the lowest-cost suitable model for this task.`,
      targetModelId: null,
      targetDisplayName: null,
      easyTrafficShareApplied: 0,
      targetModel: null,
    };
  }

  const targetCost = calculateBaseMonthlyCost(
    workload,
    targetModel,
    pricingAsOf,
    assumeUniformRequestLengths,
  ).monthlyBaseCost;
  const routedMonthlyCost =
    (1 - routingEasyShare) * baseCost + routingEasyShare * targetCost;
  const monthlySavings = clampNonNegative(baseCost - routedMonthlyCost);

  return {
    eligible: monthlySavings > 0,
    monthlySavings,
    annualSavings: clampNonNegative(monthlySavings * 12),
    explanation: `Assumes ${(routingEasyShare * 100).toFixed(0)}% of easy requests route to ${targetModel.displayName} while ${((1 - routingEasyShare) * 100).toFixed(0)}% remain on ${baseModel.displayName}.`,
    targetModelId: targetModel.modelId,
    targetDisplayName: targetModel.displayName,
    easyTrafficShareApplied: routingEasyShare,
    targetModel,
  };
}

/**
 * Meterline assumed committed-capacity scenario (flat 20% off list price by default).
 */
export function calculateCommittedCapacitySavings(
  listPriceMonthlyCost: number,
  discountRate = DEFAULT_OPTIMIZATION_ASSUMPTIONS.committedCapacityDiscountRate,
): {
  listPriceCostBefore: number;
  costAfterDiscount: number;
  incrementalMonthlySavings: number;
  annualSavings: number;
  discountRate: number;
  isAssumedDiscount: true;
  label: string;
} {
  const safeCost = clampNonNegative(listPriceMonthlyCost);
  const costAfterDiscount = clampNonNegative(safeCost * (1 - discountRate));
  const incrementalMonthlySavings = clampNonNegative(safeCost - costAfterDiscount);

  return {
    listPriceCostBefore: safeCost,
    costAfterDiscount,
    incrementalMonthlySavings,
    annualSavings: clampNonNegative(incrementalMonthlySavings * 12),
    discountRate,
    isAssumedDiscount: true,
    label: `Meterline assumed ${(discountRate * 100).toFixed(0)}% committed-capacity discount (not a verified public provider price)`,
  };
}

function evaluateCohortLevers(
  workload: WorkloadLineInput,
  model: ModelPricingEntry,
  trafficShare: number,
  assumptions: OptimizationAssumptions,
): CohortCostBreakdown {
  const resolved = resolveEffectiveModelRates(
    model,
    workload.averageInputTokens,
    assumptions.pricingAsOf,
    workload.aboveThresholdRequestShare,
    assumptions.assumeUniformRequestLengths,
  );

  let totalInputCost = 0;
  let totalOutputCost = 0;
  let totalCost = 0;
  let totalCachingSavings = 0;
  let totalBatchSavings = 0;
  let cachingApplied = false;
  let batchApplied = false;

  for (const contextCohort of resolved.cohorts) {
    const share = trafficShare * contextCohort.share;
    const cohortRequests = workload.monthlyRequests * share;
    const cohortInputCost = clampNonNegative(
      (cohortRequests * workload.averageInputTokens * contextCohort.rates.inputCostPer1M) /
        1_000_000,
    );
    const cohortOutputCost = clampNonNegative(
      (cohortRequests * workload.averageOutputTokens * contextCohort.rates.outputCostPer1M) /
        1_000_000,
    );

    const cachingRes = calculateCachingForRateSet(
      cohortRequests,
      workload.averageInputTokens,
      workload.repeatedPrefixShare,
      assumptions.cacheHitRate,
      contextCohort.rates,
    );
    const batchRes = calculateBatchForRateSet(
      workload.batchEligibleShare,
      cachingRes.postCacheInputCost,
      cohortOutputCost,
      contextCohort.rates,
    );

    totalInputCost += cohortInputCost;
    totalOutputCost += cohortOutputCost;
    totalCost += batchRes.postBatchTotalCost;
    totalCachingSavings += cachingRes.savings;
    totalBatchSavings += batchRes.savings;
    if (cachingRes.eligible && cachingRes.savings > 0) {
      cachingApplied = true;
    }
    if (batchRes.eligible && batchRes.savings > 0) {
      batchApplied = true;
    }
  }

  return {
    inputCost: clampNonNegative(totalInputCost),
    outputCost: clampNonNegative(totalOutputCost),
    totalCost: clampNonNegative(totalCost),
    cachingApplied,
    cachingSavings: clampNonNegative(totalCachingSavings),
    batchApplied,
    batchSavings: clampNonNegative(totalBatchSavings),
  };
}

function collectWarnings(
  models: readonly ModelPricingEntry[],
  averageInputTokens: number,
  pricingAsOf: string,
  aboveThresholdRequestShare?: number,
  assumeUniformRequestLengths: boolean = DEFAULT_OPTIMIZATION_ASSUMPTIONS.assumeUniformRequestLengths,
): { warnings: string[]; usedUniformAssumption: boolean } {
  const warnings = new Set<string>();
  let usedUniformAssumption = false;
  for (const model of models) {
    const resolved = resolveEffectiveModelRates(
      model,
      averageInputTokens,
      pricingAsOf,
      aboveThresholdRequestShare,
      assumeUniformRequestLengths,
    );
    if (resolved.usedUniformAssumption) {
      usedUniformAssumption = true;
    }
    for (const w of resolved.warnings) {
      warnings.add(w);
    }
  }
  return { warnings: [...warnings], usedUniformAssumption };
}

/**
 * Full deterministic analysis + non-double-counting optimization waterfall for one workload line.
 *
 * Waterfall order:
 * 1. Model Downgrade (100% of requests move to cheapest model meeting qualityRequirement)
 * 2. Model Routing (on post-downgrade model, split easyTrafficShare to smaller suitable model)
 * 3. Prompt Caching (applied to active cohort model(s) on repeated prefix input tokens)
 * 4. Batch Pricing (applied to batchEligibleShare on remaining post-caching token costs)
 * 5. Meterline Committed Capacity (assumed 20% off remaining list-price spend)
 */
export function analyzeWorkload(
  rawWorkload: WorkloadLineInput,
  options: EngineOptions = {},
): WorkloadCostBreakdown {
  const workload = WorkloadLineInputSchema.parse(rawWorkload);
  const assumptions = OptimizationAssumptionsSchema.parse({
    ...DEFAULT_OPTIMIZATION_ASSUMPTIONS,
    ...(options.assumptions ?? {}),
    ...(options.pricingAsOf ? { pricingAsOf: options.pricingAsOf } : {}),
  });
  const pricingAsOf = assertValidPricingAsOf(assumptions.pricingAsOf);
  const catalogModels = options.catalogModels ?? PRICING_CATALOG.models;

  const currentModel = resolveModel(workload, catalogModels);
  const currentResolved = resolveEffectiveModelRates(
    currentModel,
    workload.averageInputTokens,
    pricingAsOf,
    workload.aboveThresholdRequestShare,
    assumptions.assumeUniformRequestLengths,
  );
  const baseCost = calculateBaseMonthlyCost(
    workload,
    currentModel,
    pricingAsOf,
    assumptions.assumeUniformRequestLengths,
  );

  // If current model has unverified long-context rates or missing required distribution, withhold cost/savings
  if (
    currentResolved.condition === 'needs_review_unverified_long_context' ||
    currentResolved.condition === 'needs_review_missing_distribution'
  ) {
    const { warnings } = collectWarnings(
      [currentModel],
      workload.averageInputTokens,
      pricingAsOf,
      workload.aboveThresholdRequestShare,
      assumptions.assumeUniformRequestLengths,
    );
    const unavailableReason =
      warnings[warnings.length - 1] ??
      `${currentModel.displayName} requires manual context-distribution review.`;
    const withheldAccuracy: PricingAccuracy =
      currentResolved.condition === 'needs_review_missing_distribution'
        ? 'withheld_missing_distribution'
        : 'withheld_unverified_pricing';

    const withheldDetail: LeverBreakdownDetail = {
      eligible: false,
      monthlySavings: 0,
      annualSavings: 0,
      explanation: unavailableReason,
    };

    const withheldStandalone: StandaloneLeverSavings = {
      downgrade: withheldDetail,
      promptCaching: withheldDetail,
      batchPricing: withheldDetail,
      modelRouting: {
        ...withheldDetail,
        targetModelId: null,
        targetDisplayName: null,
        easyTrafficShareApplied: 0,
      },
      committedCapacity: {
        ...withheldDetail,
        discountRate: assumptions.committedCapacityDiscountRate,
        isAssumedDiscount: true,
      },
    };

    return WorkloadCostBreakdownSchema.parse({
      workloadId: workload.id,
      workloadName: workload.name,
      provider: currentModel.provider,
      modelId: currentModel.modelId,
      displayName: currentModel.displayName,
      taskType: workload.taskType,
      qualityRequirement: workload.qualityRequirement,
      pricingAsOf,
      pricingCondition: currentResolved.condition,
      pricingAccuracy: withheldAccuracy,
      savingsVerified: false,
      pricingWarnings: warnings,
      effectiveInputCostPer1M: 0,
      effectiveOutputCostPer1M: 0,
      monthlyInputTokens: baseCost.monthlyInputTokens,
      monthlyOutputTokens: baseCost.monthlyOutputTokens,
      monthlyInputCost: 0,
      monthlyOutputCost: 0,
      monthlyBaseCost: 0,
      annualBaseCost: 0,
      recommendedModels: [],
      standaloneLevers: withheldStandalone,
      waterfall: [
        {
          order: 1,
          lever: 'model_downgrade',
          label: 'Model Downgrade',
          costBefore: 0,
          incrementalMonthlySavings: 0,
          costAfter: 0,
          activeModelId: currentModel.modelId,
          applied: false,
          isAssumedDiscount: false,
          note: unavailableReason,
        },
        {
          order: 2,
          lever: 'model_routing',
          label: 'Easy-Traffic Model Routing',
          costBefore: 0,
          incrementalMonthlySavings: 0,
          costAfter: 0,
          activeModelId: currentModel.modelId,
          applied: false,
          isAssumedDiscount: false,
          note: unavailableReason,
        },
        {
          order: 3,
          lever: 'prompt_caching',
          label: 'Prompt Caching',
          costBefore: 0,
          incrementalMonthlySavings: 0,
          costAfter: 0,
          activeModelId: currentModel.modelId,
          applied: false,
          isAssumedDiscount: false,
          note: unavailableReason,
        },
        {
          order: 4,
          lever: 'batch_pricing',
          label: 'Batch API Pricing',
          costBefore: 0,
          incrementalMonthlySavings: 0,
          costAfter: 0,
          activeModelId: currentModel.modelId,
          applied: false,
          isAssumedDiscount: false,
          note: unavailableReason,
        },
        {
          order: 5,
          lever: 'committed_capacity',
          label: 'Meterline Committed Capacity (Assumed 20%)',
          costBefore: 0,
          incrementalMonthlySavings: 0,
          costAfter: 0,
          activeModelId: currentModel.modelId,
          applied: false,
          isAssumedDiscount: true,
          note: unavailableReason,
        },
      ],
      optimizedMonthlyCostBeforeCommitted: 0,
      optimizedMonthlyCostAfterCommitted: 0,
      listPriceMonthlySavings: 0,
      listPriceAnnualSavings: 0,
      committedIncrementalMonthlySavings: 0,
      committedIncrementalAnnualSavings: 0,
      totalMonthlySavingsWithCommitted: 0,
      totalAnnualSavingsWithCommitted: 0,
      summaryReason: unavailableReason,
    });
  }

  // Standalone recommendations & single-lever evaluations on currentModel
  const recommendedModels = calculateDowngradeOptions(
    workload,
    currentModel,
    catalogModels,
    pricingAsOf,
    assumptions.assumeUniformRequestLengths,
  );
  const bestDowngradeOption = recommendedModels[0] ?? null;
  const bestDowngradeModel = bestDowngradeOption
    ? catalogModels.find((m) => m.modelId === bestDowngradeOption.modelId) ?? currentModel
    : currentModel;

  const standaloneCaching = calculatePromptCachingSavings(
    workload,
    currentModel,
    assumptions.cacheHitRate,
    1,
    pricingAsOf,
    assumptions.assumeUniformRequestLengths,
  );
  const standaloneBatch = calculateBatchSavings(
    workload.batchEligibleShare,
    baseCost.monthlyInputCost,
    baseCost.monthlyOutputCost,
    currentModel,
    workload.averageInputTokens,
    pricingAsOf,
    workload.aboveThresholdRequestShare,
    assumptions.assumeUniformRequestLengths,
  );
  const standaloneRouting = calculateRoutingSavings(
    workload,
    currentModel,
    assumptions.routingEasyShare,
    catalogModels,
    pricingAsOf,
    assumptions.assumeUniformRequestLengths,
  );
  const standaloneCommitted = calculateCommittedCapacitySavings(
    baseCost.monthlyBaseCost,
    assumptions.committedCapacityDiscountRate,
  );

  const standaloneLevers: StandaloneLeverSavings = {
    downgrade: bestDowngradeOption
      ? {
          eligible: true,
          monthlySavings: bestDowngradeOption.monthlySavings,
          annualSavings: bestDowngradeOption.annualSavings,
          explanation: `Switching from ${currentModel.displayName} to ${bestDowngradeOption.displayName} saves $${bestDowngradeOption.monthlySavings.toFixed(2)}/mo.`,
        }
      : {
          eligible: false,
          monthlySavings: 0,
          annualSavings: 0,
          explanation: `${currentModel.displayName} is already the lowest-cost model meeting "${workload.qualityRequirement}" for ${formatTaskLabel(workload.taskType)}.`,
        },
    promptCaching: {
      eligible: standaloneCaching.eligible,
      monthlySavings: standaloneCaching.monthlySavings,
      annualSavings: standaloneCaching.annualSavings,
      explanation: standaloneCaching.explanation,
    },
    batchPricing: {
      eligible: standaloneBatch.eligible,
      monthlySavings: standaloneBatch.monthlySavings,
      annualSavings: standaloneBatch.annualSavings,
      explanation: standaloneBatch.explanation,
    },
    modelRouting: {
      eligible: standaloneRouting.eligible,
      monthlySavings: standaloneRouting.monthlySavings,
      annualSavings: standaloneRouting.annualSavings,
      explanation: standaloneRouting.explanation,
      targetModelId: standaloneRouting.targetModelId,
      targetDisplayName: standaloneRouting.targetDisplayName,
      easyTrafficShareApplied: standaloneRouting.easyTrafficShareApplied,
    },
    committedCapacity: {
      eligible: standaloneCommitted.incrementalMonthlySavings > 0,
      monthlySavings: standaloneCommitted.incrementalMonthlySavings,
      annualSavings: standaloneCommitted.annualSavings,
      explanation: standaloneCommitted.label,
      discountRate: standaloneCommitted.discountRate,
      isAssumedDiscount: true,
    },
  };

  // =========================================================================
  // WATERFALL (Mutually exclusive cohorts, strict sequential order)
  // =========================================================================
  const waterfall: WaterfallStep[] = [];

  // Step 1: Model Downgrade
  const step1Before = baseCost.monthlyBaseCost;
  const postDowngradeBase = calculateBaseMonthlyCost(
    workload,
    bestDowngradeModel,
    pricingAsOf,
    assumptions.assumeUniformRequestLengths,
  );
  const step1After = postDowngradeBase.monthlyBaseCost;
  const downgradeSavings = clampNonNegative(step1Before - step1After);
  const downgradeApplied = bestDowngradeModel.modelId !== currentModel.modelId && downgradeSavings > 0;

  waterfall.push({
    order: 1,
    lever: 'model_downgrade',
    label: 'Model Downgrade',
    costBefore: step1Before,
    incrementalMonthlySavings: downgradeSavings,
    costAfter: step1After,
    activeModelId: bestDowngradeModel.modelId,
    applied: downgradeApplied,
    isAssumedDiscount: false,
    note: downgradeApplied
      ? `Replaces ${currentModel.displayName} with ${bestDowngradeModel.displayName}. Subsequent levers run on ${bestDowngradeModel.displayName}'s actual rates.`
      : `Keeps ${currentModel.displayName} (already optimal for "${workload.qualityRequirement}").`,
  });

  // Step 2: Model Routing on post-downgrade model
  const routingOnActive = calculateRoutingSavings(
    workload,
    bestDowngradeModel,
    assumptions.routingEasyShare,
    catalogModels,
    pricingAsOf,
    assumptions.assumeUniformRequestLengths,
  );
  const step2Before = step1After;
  const routingTargetModel = routingOnActive.eligible ? routingOnActive.targetModel : null;
  const easyShare = routingTargetModel ? routingOnActive.easyTrafficShareApplied : 0;
  const primaryShare = 1 - easyShare;

  const step2After = routingTargetModel
    ? clampNonNegative(step2Before - routingOnActive.monthlySavings)
    : step2Before;
  const routingSavings = clampNonNegative(step2Before - step2After);

  waterfall.push({
    order: 2,
    lever: 'model_routing',
    label: 'Easy-Traffic Model Routing',
    costBefore: step2Before,
    incrementalMonthlySavings: routingSavings,
    costAfter: step2After,
    activeModelId: routingTargetModel
      ? `${bestDowngradeModel.modelId} + ${routingTargetModel.modelId}`
      : bestDowngradeModel.modelId,
    applied: routingSavings > 0,
    isAssumedDiscount: false,
    note: routingTargetModel
      ? `Routes ${(easyShare * 100).toFixed(0)}% easy requests to ${routingTargetModel.displayName} and keeps ${(primaryShare * 100).toFixed(0)}% on ${bestDowngradeModel.displayName}.`
      : routingOnActive.explanation,
  });

  // Step 3 & Step 4: Evaluate cohorts independently so caching & batch never double-count
  const primaryCohort = evaluateCohortLevers(
    workload,
    bestDowngradeModel,
    primaryShare,
    assumptions,
  );
  const routedCohort = routingTargetModel
    ? evaluateCohortLevers(workload, routingTargetModel, easyShare, assumptions)
    : {
        inputCost: 0,
        outputCost: 0,
        totalCost: 0,
        cachingApplied: false,
        cachingSavings: 0,
        batchApplied: false,
        batchSavings: 0,
      };

  const step3Before = step2After;
  const cachingSavings = clampNonNegative(
    primaryCohort.cachingSavings + routedCohort.cachingSavings,
  );
  const step3After = clampNonNegative(step3Before - cachingSavings);

  waterfall.push({
    order: 3,
    lever: 'prompt_caching',
    label: 'Prompt Caching',
    costBefore: step3Before,
    incrementalMonthlySavings: cachingSavings,
    costAfter: step3After,
    activeModelId: routingTargetModel
      ? `${bestDowngradeModel.modelId} + ${routingTargetModel.modelId}`
      : bestDowngradeModel.modelId,
    applied: cachingSavings > 0,
    isAssumedDiscount: false,
    note:
      cachingSavings > 0
        ? `Applies active model(s) cache read/write rates to ${(workload.repeatedPrefixShare * 100).toFixed(0)}% repeated prefix.`
        : `No caching savings applied on active model(s).`,
  });

  const step4Before = step3After;
  const batchSavings = clampNonNegative(
    primaryCohort.batchSavings + routedCohort.batchSavings,
  );
  const step4After = clampNonNegative(step4Before - batchSavings);

  waterfall.push({
    order: 4,
    lever: 'batch_pricing',
    label: 'Batch API Pricing',
    costBefore: step4Before,
    incrementalMonthlySavings: batchSavings,
    costAfter: step4After,
    activeModelId: routingTargetModel
      ? `${bestDowngradeModel.modelId} + ${routingTargetModel.modelId}`
      : bestDowngradeModel.modelId,
    applied: batchSavings > 0,
    isAssumedDiscount: false,
    note:
      batchSavings > 0
        ? `Applies Batch discount to ${(workload.batchEligibleShare * 100).toFixed(0)}% of post-caching spend.`
        : `No Batch discount available or 0% batch-eligible traffic.`,
  });

  // Step 5: Meterline Committed Capacity (20% assumed off remaining list-price spend)
  const committed = calculateCommittedCapacitySavings(
    step4After,
    assumptions.committedCapacityDiscountRate,
  );

  waterfall.push({
    order: 5,
    lever: 'committed_capacity',
    label: 'Meterline Committed Capacity (Assumed 20%)',
    costBefore: committed.listPriceCostBefore,
    incrementalMonthlySavings: committed.incrementalMonthlySavings,
    costAfter: committed.costAfterDiscount,
    activeModelId: routingTargetModel
      ? `${bestDowngradeModel.modelId} + ${routingTargetModel.modelId}`
      : bestDowngradeModel.modelId,
    applied: committed.incrementalMonthlySavings > 0,
    isAssumedDiscount: true,
    note: committed.label,
  });

  const optimizedBeforeCommitted = step4After;
  const optimizedAfterCommitted = committed.costAfterDiscount;
  const listPriceMonthlySavings = clampNonNegative(
    baseCost.monthlyBaseCost - optimizedBeforeCommitted,
  );
  const totalMonthlySavingsWithCommitted = clampNonNegative(
    baseCost.monthlyBaseCost - optimizedAfterCommitted,
  );

  const summaryReason = downgradeApplied
    ? `Switch to ${bestDowngradeModel.displayName}${routingTargetModel ? ` with ${(easyShare * 100).toFixed(0)}% routing to ${routingTargetModel.displayName}` : ''}, reducing list spend from $${baseCost.monthlyBaseCost.toFixed(2)}/mo to $${optimizedBeforeCommitted.toFixed(2)}/mo.`
    : listPriceMonthlySavings > 0
      ? `Keep ${currentModel.displayName} and apply ${[
          routingSavings > 0 ? 'routing' : null,
          cachingSavings > 0 ? 'prompt caching' : null,
          batchSavings > 0 ? 'batch pricing' : null,
        ]
          .filter(Boolean)
          .join(' + ')} to cut list spend by $${listPriceMonthlySavings.toFixed(2)}/mo.`
      : `${currentModel.displayName} has no additional list-price savings available under current constraints.`;

  const activeModelsForWarnings = [
    currentModel,
    bestDowngradeModel,
    ...(routingTargetModel ? [routingTargetModel] : []),
  ];
  const { warnings: pricingWarnings, usedUniformAssumption } = collectWarnings(
    activeModelsForWarnings,
    workload.averageInputTokens,
    pricingAsOf,
    workload.aboveThresholdRequestShare,
    assumptions.assumeUniformRequestLengths,
  );

  const anyThresholdModelActive = activeModelsForWarnings.some(
    (m) => m.longContextPolicy !== undefined,
  );

  let pricingAccuracy: PricingAccuracy;
  let savingsVerified: boolean;
  if (usedUniformAssumption) {
    pricingAccuracy = 'estimate_uniform_assumption';
    savingsVerified = false;
  } else if (anyThresholdModelActive && workload.aboveThresholdRequestShare !== undefined) {
    // Explicit request share still applies overall averageInputTokens across both cohorts;
    // it does not provide cohort-specific average token lengths or exact request-level billing.
    pricingAccuracy = 'estimate_explicit_threshold_split';
    savingsVerified = false;
  } else {
    pricingAccuracy = 'verified_request_level';
    savingsVerified = true;
  }

  return WorkloadCostBreakdownSchema.parse({
    workloadId: workload.id,
    workloadName: workload.name,
    provider: currentModel.provider,
    modelId: currentModel.modelId,
    displayName: currentModel.displayName,
    taskType: workload.taskType,
    qualityRequirement: workload.qualityRequirement,
    pricingAsOf,
    pricingCondition: currentResolved.condition,
    pricingAccuracy,
    savingsVerified,
    pricingWarnings,
    effectiveInputCostPer1M: baseCost.effectiveInputCostPer1M,
    effectiveOutputCostPer1M: baseCost.effectiveOutputCostPer1M,
    monthlyInputTokens: baseCost.monthlyInputTokens,
    monthlyOutputTokens: baseCost.monthlyOutputTokens,
    monthlyInputCost: baseCost.monthlyInputCost,
    monthlyOutputCost: baseCost.monthlyOutputCost,
    monthlyBaseCost: baseCost.monthlyBaseCost,
    annualBaseCost: baseCost.annualBaseCost,
    recommendedModels,
    standaloneLevers,
    waterfall,
    optimizedMonthlyCostBeforeCommitted: optimizedBeforeCommitted,
    optimizedMonthlyCostAfterCommitted: optimizedAfterCommitted,
    listPriceMonthlySavings,
    listPriceAnnualSavings: clampNonNegative(listPriceMonthlySavings * 12),
    committedIncrementalMonthlySavings: committed.incrementalMonthlySavings,
    committedIncrementalAnnualSavings: committed.annualSavings,
    totalMonthlySavingsWithCommitted,
    totalAnnualSavingsWithCommitted: clampNonNegative(
      totalMonthlySavingsWithCommitted * 12,
    ),
    summaryReason,
  });
}

/**
 * Runs deterministic analysis across 1..25 workload lines and aggregates totals.
 */
export function analyzeWorkloads(
  rawWorkloads: WorkloadLineInput[],
  options: EngineOptions = {},
): CostCalculationResult {
  const parsedRequest = CostCalculationRequestSchema.parse({
    workloads: rawWorkloads,
    assumptions: {
      ...DEFAULT_OPTIMIZATION_ASSUMPTIONS,
      ...(options.assumptions ?? {}),
      ...(options.pricingAsOf ? { pricingAsOf: options.pricingAsOf } : {}),
    },
  });

  const assumptions =
    parsedRequest.assumptions ?? DEFAULT_OPTIMIZATION_ASSUMPTIONS;
  const pricingAsOf = assertValidPricingAsOf(assumptions.pricingAsOf);

  const workloads = parsedRequest.workloads.map((line) =>
    analyzeWorkload(line, {
      catalogModels: options.catalogModels,
      assumptions,
      pricingAsOf,
    }),
  );

  let currentMonthlyCost = 0;
  let optimizedBeforeCommitted = 0;
  let optimizedAfterCommitted = 0;
  let modelDowngradeTotal = 0;
  let modelRoutingTotal = 0;
  let promptCachingTotal = 0;
  let batchPricingTotal = 0;
  let committedCapacityTotal = 0;
  const warningSet = new Set<string>();

  for (const w of workloads) {
    currentMonthlyCost += w.monthlyBaseCost;
    optimizedBeforeCommitted += w.optimizedMonthlyCostBeforeCommitted;
    optimizedAfterCommitted += w.optimizedMonthlyCostAfterCommitted;
    for (const warning of w.pricingWarnings) {
      warningSet.add(warning);
    }

    for (const step of w.waterfall) {
      switch (step.lever) {
        case 'model_downgrade':
          modelDowngradeTotal += step.incrementalMonthlySavings;
          break;
        case 'model_routing':
          modelRoutingTotal += step.incrementalMonthlySavings;
          break;
        case 'prompt_caching':
          promptCachingTotal += step.incrementalMonthlySavings;
          break;
        case 'batch_pricing':
          batchPricingTotal += step.incrementalMonthlySavings;
          break;
        case 'committed_capacity':
          committedCapacityTotal += step.incrementalMonthlySavings;
          break;
      }
    }
  }

  const listPriceMonthlySavings = clampNonNegative(
    currentMonthlyCost - optimizedBeforeCommitted,
  );
  const totalMonthlySavingsWithCommitted = clampNonNegative(
    currentMonthlyCost - optimizedAfterCommitted,
  );

  const summary: AggregateCostSummary = AggregateCostSummarySchema.parse({
    currentMonthlyCost: clampNonNegative(currentMonthlyCost),
    currentAnnualCost: clampNonNegative(currentMonthlyCost * 12),
    optimizedMonthlyCostBeforeCommitted: clampNonNegative(optimizedBeforeCommitted),
    optimizedMonthlyCostAfterCommitted: clampNonNegative(optimizedAfterCommitted),
    listPriceMonthlySavings,
    listPriceAnnualSavings: clampNonNegative(listPriceMonthlySavings * 12),
    committedIncrementalMonthlySavings: clampNonNegative(committedCapacityTotal),
    committedIncrementalAnnualSavings: clampNonNegative(committedCapacityTotal * 12),
    totalMonthlySavingsWithCommitted,
    totalAnnualSavingsWithCommitted: clampNonNegative(
      totalMonthlySavingsWithCommitted * 12,
    ),
    savingsPercentBeforeCommitted:
      currentMonthlyCost > 0
        ? Math.min(100, (listPriceMonthlySavings / currentMonthlyCost) * 100)
        : 0,
    savingsPercentWithCommitted:
      currentMonthlyCost > 0
        ? Math.min(100, (totalMonthlySavingsWithCommitted / currentMonthlyCost) * 100)
        : 0,
    leverTotals: {
      modelDowngrade: clampNonNegative(modelDowngradeTotal),
      modelRouting: clampNonNegative(modelRoutingTotal),
      promptCaching: clampNonNegative(promptCachingTotal),
      batchPricing: clampNonNegative(batchPricingTotal),
      committedCapacity: clampNonNegative(committedCapacityTotal),
    },
    hasUnverifiedPricingConditions: workloads.some(
      (w) =>
        w.pricingCondition === 'needs_review_unverified_long_context' ||
        w.pricingCondition === 'needs_review_missing_distribution',
    ),
    allSavingsVerifiedRequestLevel: workloads.every(
      (w) => w.savingsVerified && w.pricingAccuracy === 'verified_request_level',
    ),
    pricingAsOf,
    pricingWarnings: [...warningSet],
  });

  return CostCalculationResultSchema.parse({
    assumptions,
    workloads,
    summary,
  });
}
```

## 5. `packages/shared/src/pricing/catalog.ts`

```ts
import {
  PricingCatalogSchema,
  type ModelPricingEntry,
  type PricingCatalog,
  type SupportedProvider,
} from '../schemas/pricing.js';

export const PRICING_VERIFIED_DATE = '2026-12-16' as const;
export const PRICING_CATALOG_VERSION = '2026.12.16-v1' as const;

const RAW_MODELS: ModelPricingEntry[] = [
  // =========================================================================
  // 1. OPENAI — https://openai.com/api/pricing/
  // =========================================================================
  {
    provider: 'openai',
    modelId: 'gpt-6.3-astra',
    displayName: 'GPT-6.3 Astra',
    capabilityTier: 'flagship',
    inputCostPer1M: 8.0,
    outputCostPer1M: 40.0,
    cachedInputCostPer1M: 0.4,
    cacheWriteCostPer1M: 10.0,
    batchInputCostPer1M: 4.0,
    batchOutputCostPer1M: 20.0,
    contextWindow: 1_050_000,
    sourceUrl: 'https://openai.com/api/pricing/',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Standard speed tier up to 272K input tokens (>272K shifts the entire request to $16.00/$60.00 per 1M, cache read $0.80, 30m cache write $20.00). Cache write listed for 30-min TTL ($20.00/1M standard / $40.00/1M long-context for 12-hr TTL). Batch API offers 50% off standard rates.',
    longContextPolicy: {
      kind: 'tiered_verified',
      thresholdInputTokens: 272_000,
      longContextRates: {
        inputCostPer1M: 16.0,
        outputCostPer1M: 60.0,
        cachedInputCostPer1M: 0.8,
        cacheWriteCostPer1M: 20.0,
        batchInputCostPer1M: null,
        batchOutputCostPer1M: null,
      },
      notes:
        'Requests exceeding 272,000 input tokens apply long-context rates to the entire request; long-context Batch API rates were not separately verified.',
    },
    taskTiers: {
      chat: 'frontier',
      classification_extraction: 'frontier',
      summarisation: 'frontier',
      code_generation: 'frontier',
      rag_qa: 'frontier',
      agentic_multi_step: 'frontier',
    },
  },
  {
    provider: 'openai',
    modelId: 'gpt-6.2-sol',
    displayName: 'GPT-6.2 Sol',
    capabilityTier: 'mid-tier',
    inputCostPer1M: 2.0,
    outputCostPer1M: 10.0,
    cachedInputCostPer1M: 0.1,
    cacheWriteCostPer1M: 2.5,
    batchInputCostPer1M: 1.0,
    batchOutputCostPer1M: 5.0,
    contextWindow: 1_050_000,
    sourceUrl: 'https://openai.com/api/pricing/',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Standard speed tier up to 272K input tokens (>272K transitions to higher long-context tier; long-context rates not verified in catalog). Cache write listed for 30-min TTL. Batch API offers 50% off standard rates.',
    longContextPolicy: {
      kind: 'threshold_unverified',
      thresholdInputTokens: 272_000,
      notes:
        'OpenAI long-context surcharge applies above 272,000 input tokens, and exact >272K rates for GPT-6.2 Sol are not verified in this catalog.',
    },
    taskTiers: {
      chat: 'frontier',
      classification_extraction: 'frontier',
      summarisation: 'frontier',
      code_generation: 'strong',
      rag_qa: 'frontier',
      agentic_multi_step: 'strong',
    },
  },
  {
    provider: 'openai',
    modelId: 'gpt-6.1-terra',
    displayName: 'GPT-6.1 Terra',
    capabilityTier: 'mid-tier',
    inputCostPer1M: 1.0,
    outputCostPer1M: 5.0,
    cachedInputCostPer1M: 0.05,
    cacheWriteCostPer1M: 1.25,
    batchInputCostPer1M: 0.5,
    batchOutputCostPer1M: 2.5,
    contextWindow: 1_050_000,
    sourceUrl: 'https://openai.com/api/pricing/',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Standard speed tier up to 272K input tokens (>272K transitions to higher long-context tier; long-context rates not verified in catalog). Cache write listed for 30-min TTL. Batch API offers 50% off standard rates.',
    longContextPolicy: {
      kind: 'threshold_unverified',
      thresholdInputTokens: 272_000,
      notes:
        'OpenAI long-context surcharge applies above 272,000 input tokens, and exact >272K rates for GPT-6.1 Terra are not verified in this catalog.',
    },
    taskTiers: {
      chat: 'strong',
      classification_extraction: 'strong',
      summarisation: 'strong',
      code_generation: 'strong',
      rag_qa: 'strong',
      agentic_multi_step: 'strong',
    },
  },
  {
    provider: 'openai',
    modelId: 'gpt-6-luna',
    displayName: 'GPT-6 Luna',
    capabilityTier: 'smallest',
    inputCostPer1M: 0.1,
    outputCostPer1M: 0.5,
    cachedInputCostPer1M: 0.01,
    cacheWriteCostPer1M: 0.125,
    batchInputCostPer1M: 0.05,
    batchOutputCostPer1M: 0.25,
    contextWindow: 1_050_000,
    sourceUrl: 'https://openai.com/api/pricing/',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Standard speed tier up to 272K input tokens (>272K transitions to higher long-context tier; long-context rates not verified in catalog). Cache read is 10% of input ($0.01/1M). Batch API offers 50% off standard rates.',
    longContextPolicy: {
      kind: 'threshold_unverified',
      thresholdInputTokens: 272_000,
      notes:
        'OpenAI long-context surcharge applies above 272,000 input tokens, and exact >272K rates for GPT-6 Luna are not verified in this catalog.',
    },
    taskTiers: {
      chat: 'economy',
      classification_extraction: 'strong',
      summarisation: 'economy',
      code_generation: 'economy',
      rag_qa: 'economy',
      agentic_multi_step: 'economy',
    },
  },

  // =========================================================================
  // 2. ANTHROPIC — https://platform.claude.com/docs/en/about-claude/pricing
  // =========================================================================
  {
    provider: 'anthropic',
    modelId: 'claude-fable-5-2',
    displayName: 'Claude Fable 5.2',
    capabilityTier: 'flagship',
    inputCostPer1M: 8.0,
    outputCostPer1M: 40.0,
    cachedInputCostPer1M: 0.2,
    cacheWriteCostPer1M: 10.0,
    batchInputCostPer1M: 4.0,
    batchOutputCostPer1M: 20.0,
    contextWindow: 1_000_000,
    sourceUrl: 'https://platform.claude.com/docs/en/about-claude/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      '5-minute TTL cache write is 1.25x ($10.00/1M); 1-hour TTL write is 2x ($16.00/1M); cache read is $0.20/1M. Messages Batch API provides 50% off. US-only inference_geo applies 1.1x multiplier.',
    taskTiers: {
      chat: 'frontier',
      classification_extraction: 'frontier',
      summarisation: 'frontier',
      code_generation: 'frontier',
      rag_qa: 'frontier',
      agentic_multi_step: 'frontier',
    },
  },
  {
    provider: 'anthropic',
    modelId: 'claude-opus-5-5',
    displayName: 'Claude Opus 5.5',
    capabilityTier: 'flagship',
    inputCostPer1M: 4.0,
    outputCostPer1M: 20.0,
    cachedInputCostPer1M: 0.2,
    cacheWriteCostPer1M: 5.0,
    batchInputCostPer1M: 2.0,
    batchOutputCostPer1M: 10.0,
    contextWindow: 1_000_000,
    sourceUrl: 'https://platform.claude.com/docs/en/about-claude/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      '5-minute TTL cache write is 1.25x ($5.00/1M); cache read is $0.20/1M. Messages Batch API provides 50% off.',
    taskTiers: {
      chat: 'frontier',
      classification_extraction: 'frontier',
      summarisation: 'frontier',
      code_generation: 'frontier',
      rag_qa: 'frontier',
      agentic_multi_step: 'frontier',
    },
  },
  {
    provider: 'anthropic',
    modelId: 'claude-sonnet-5-5',
    displayName: 'Claude Sonnet 5.5',
    capabilityTier: 'mid-tier',
    inputCostPer1M: 2.0,
    outputCostPer1M: 10.0,
    cachedInputCostPer1M: 0.1,
    cacheWriteCostPer1M: 2.5,
    batchInputCostPer1M: 1.0,
    batchOutputCostPer1M: 5.0,
    contextWindow: 1_000_000,
    sourceUrl: 'https://platform.claude.com/docs/en/about-claude/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      '5-minute TTL cache write is 1.25x ($2.50/1M); cache read is $0.10/1M. Messages Batch API provides 50% off.',
    taskTiers: {
      chat: 'frontier',
      classification_extraction: 'frontier',
      summarisation: 'frontier',
      code_generation: 'frontier',
      rag_qa: 'frontier',
      agentic_multi_step: 'strong',
    },
  },
  {
    provider: 'anthropic',
    modelId: 'claude-haiku-5-5',
    displayName: 'Claude Haiku 5.5',
    capabilityTier: 'smallest',
    inputCostPer1M: 0.1,
    outputCostPer1M: 0.5,
    cachedInputCostPer1M: 0.01,
    cacheWriteCostPer1M: 0.125,
    batchInputCostPer1M: 0.05,
    batchOutputCostPer1M: 0.25,
    contextWindow: 1_000_000,
    sourceUrl: 'https://platform.claude.com/docs/en/about-claude/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Listed rates apply to prompts <=100K input tokens; prompts >100K shift the whole request to $0.50/1M input, $2.50/1M output, $0.05/1M cache read, and $0.625/1M 5-min cache write. Batch API offers 50% off standard rates.',
    longContextPolicy: {
      kind: 'tiered_verified',
      thresholdInputTokens: 100_000,
      longContextRates: {
        inputCostPer1M: 0.5,
        outputCostPer1M: 2.5,
        cachedInputCostPer1M: 0.05,
        cacheWriteCostPer1M: 0.625,
        batchInputCostPer1M: null,
        batchOutputCostPer1M: null,
      },
      notes:
        'Requests exceeding 100,000 input tokens shift input, output, cache read ($0.05/1M), and 5-min cache write ($0.625/1M) to long-context rates; >100K batch rates were not separately verified.',
    },
    taskTiers: {
      chat: 'economy',
      classification_extraction: 'strong',
      summarisation: 'economy',
      code_generation: 'economy',
      rag_qa: 'economy',
      agentic_multi_step: 'economy',
    },
  },

  // =========================================================================
  // 3. GOOGLE GEMINI — https://ai.google.dev/gemini-api/docs/pricing
  // =========================================================================
  {
    provider: 'google',
    modelId: 'gemini-4-carbon',
    displayName: 'Gemini 4 Carbon',
    capabilityTier: 'flagship',
    inputCostPer1M: 4.0,
    outputCostPer1M: 20.0,
    cachedInputCostPer1M: 0.2,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: 2.0,
    batchOutputCostPer1M: 10.0,
    contextWindow: 1_000_000,
    sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Paid tier. Output includes thinking tokens. Implicit context caching grants 95% read discount ($0.20/1M) with no current write surcharge (1.25x write surcharge scheduled Jan 12, 2027). Batch API offers 50% off.',
    taskTiers: {
      chat: 'frontier',
      classification_extraction: 'frontier',
      summarisation: 'frontier',
      code_generation: 'frontier',
      rag_qa: 'frontier',
      agentic_multi_step: 'frontier',
    },
  },
  {
    provider: 'google',
    modelId: 'gemini-4-neon',
    displayName: 'Gemini 4 Neon',
    capabilityTier: 'mid-tier',
    inputCostPer1M: 3.0,
    outputCostPer1M: 15.0,
    cachedInputCostPer1M: 0.15,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: 1.5,
    batchOutputCostPer1M: 7.5,
    contextWindow: 1_000_000,
    sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Paid tier. Implicit caching grants 95% read discount ($0.15/1M); 1.25x write surcharge scheduled Jan 12, 2027. Batch API offers 50% off.',
    taskTiers: {
      chat: 'frontier',
      classification_extraction: 'frontier',
      summarisation: 'frontier',
      code_generation: 'strong',
      rag_qa: 'frontier',
      agentic_multi_step: 'frontier',
    },
  },
  {
    provider: 'google',
    modelId: 'gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen',
    capabilityTier: 'mid-tier',
    inputCostPer1M: 1.5,
    outputCostPer1M: 7.5,
    cachedInputCostPer1M: 0.075,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: 0.75,
    batchOutputCostPer1M: 3.75,
    contextWindow: 1_000_000,
    sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Paid tier. Implicit caching grants 95% read discount ($0.075/1M). Batch API offers 50% off.',
    taskTiers: {
      chat: 'strong',
      classification_extraction: 'strong',
      summarisation: 'strong',
      code_generation: 'strong',
      rag_qa: 'strong',
      agentic_multi_step: 'strong',
    },
  },
  {
    provider: 'google',
    modelId: 'gemini-3.8-flash',
    displayName: 'Gemini 3.8 Flash',
    capabilityTier: 'mid-tier',
    inputCostPer1M: 0.75,
    outputCostPer1M: 3.75,
    cachedInputCostPer1M: 0.075,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: 0.375,
    batchOutputCostPer1M: 1.875,
    contextWindow: 1_000_000,
    sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Promotional Paid Tier rate ($0.75/$3.75 per 1M) expires Dec 31, 2026; standard rates of $1.50/$7.50 per 1M take effect Jan 1, 2027. Cache read is 90% off ($0.075/1M); Batch API offers 50% off. Output includes thinking tokens.',
    promotionalPricing: {
      promotionalInputCostPer1M: 0.75,
      promotionalOutputCostPer1M: 3.75,
      promotionalCachedInputCostPer1M: 0.075,
      promotionalBatchInputCostPer1M: 0.375,
      promotionalBatchOutputCostPer1M: 1.875,
      promotionalExpiresAt: '2026-12-31',
      postExpiryEffectiveAt: '2027-01-01',
      postExpiryInputCostPer1M: 1.5,
      postExpiryOutputCostPer1M: 7.5,
      postExpiryCachedInputCostPer1M: 0.15,
      postExpiryBatchInputCostPer1M: 0.75,
      postExpiryBatchOutputCostPer1M: 3.75,
      note:
        'Promotional Paid Tier rates ($0.75/$3.75, cache read $0.075, batch $0.375/$1.875) apply through 2026-12-31; standard rates ($1.50/$7.50, cache read $0.15, batch $0.75/$3.75) apply from 2027-01-01.',
    },
    taskTiers: {
      chat: 'strong',
      classification_extraction: 'strong',
      summarisation: 'strong',
      code_generation: 'economy',
      rag_qa: 'strong',
      agentic_multi_step: 'economy',
    },
  },
  {
    provider: 'google',
    modelId: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash-Lite',
    capabilityTier: 'smallest',
    inputCostPer1M: 0.3,
    outputCostPer1M: 2.5,
    cachedInputCostPer1M: 0.03,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: 0.15,
    batchOutputCostPer1M: 1.25,
    contextWindow: 1_000_000,
    sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Paid tier. Cache read is 90% off ($0.03/1M); Batch API offers 50% off.',
    taskTiers: {
      chat: 'economy',
      classification_extraction: 'economy',
      summarisation: 'economy',
      code_generation: 'economy',
      rag_qa: 'economy',
      agentic_multi_step: 'unsuitable',
    },
  },

  // =========================================================================
  // 4. MISTRAL — https://mistral.ai/pricing & https://docs.mistral.ai/getting-started/models
  // =========================================================================
  {
    provider: 'mistral',
    modelId: 'mistral-large-4',
    displayName: 'Mistral Large 4',
    capabilityTier: 'flagship',
    inputCostPer1M: 0.7,
    outputCostPer1M: 2.1,
    cachedInputCostPer1M: 0.07,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: 0.35,
    batchOutputCostPer1M: 1.05,
    contextWindow: 1_000_000,
    sourceUrl: 'https://mistral.ai/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'API alias mistral-large-latest. Cached input read is $0.07/1M (no cache write surcharge published). Batch API offers 50% off. Regional EU/US endpoints add ~10%.',
    taskTiers: {
      chat: 'strong',
      classification_extraction: 'strong',
      summarisation: 'strong',
      code_generation: 'strong',
      rag_qa: 'strong',
      agentic_multi_step: 'strong',
    },
  },
  {
    provider: 'mistral',
    modelId: 'mistral-small-4',
    displayName: 'Mistral Small 4',
    capabilityTier: 'mid-tier',
    inputCostPer1M: 0.15,
    outputCostPer1M: 0.6,
    cachedInputCostPer1M: null,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: 0.075,
    batchOutputCostPer1M: 0.3,
    contextWindow: 256_000,
    sourceUrl: 'https://mistral.ai/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'partial',
    pricingNotes:
      'API alias mistral-small-latest. Batch API offers 50% off ($0.075/$0.30). Cached input rate is not explicitly published in the verified rate card, so caching is marked unavailable.',
    taskTiers: {
      chat: 'economy',
      classification_extraction: 'strong',
      summarisation: 'economy',
      code_generation: 'economy',
      rag_qa: 'economy',
      agentic_multi_step: 'economy',
    },
  },
  {
    provider: 'mistral',
    modelId: 'ministral-3-14b',
    displayName: 'Ministral 3 (14B)',
    capabilityTier: 'mid-tier',
    inputCostPer1M: 0.2,
    outputCostPer1M: 0.2,
    cachedInputCostPer1M: null,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: 0.1,
    batchOutputCostPer1M: 0.1,
    contextWindow: 256_000,
    sourceUrl: 'https://mistral.ai/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'partial',
    pricingNotes:
      'Batch API offers 50% off ($0.10/$0.10). Cached input rate is not published on Mistral rate card.',
    taskTiers: {
      chat: 'economy',
      classification_extraction: 'economy',
      summarisation: 'economy',
      code_generation: 'economy',
      rag_qa: 'economy',
      agentic_multi_step: 'unsuitable',
    },
  },
  {
    provider: 'mistral',
    modelId: 'ministral-3-3b',
    displayName: 'Ministral 3 (3B)',
    capabilityTier: 'smallest',
    inputCostPer1M: 0.1,
    outputCostPer1M: 0.1,
    cachedInputCostPer1M: null,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: 0.05,
    batchOutputCostPer1M: 0.05,
    contextWindow: 131_072,
    sourceUrl: 'https://mistral.ai/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'partial',
    pricingNotes:
      'Edge/lightweight 3B model (131K–256K context depending on deployment). Batch API offers 50% off ($0.05/$0.05). Cached input rate not published. Unsuitable for code generation or multi-step agents.',
    taskTiers: {
      chat: 'economy',
      classification_extraction: 'economy',
      summarisation: 'economy',
      code_generation: 'unsuitable',
      rag_qa: 'economy',
      agentic_multi_step: 'unsuitable',
    },
  },

  // =========================================================================
  // 5. DEEPSEEK — https://api-docs.deepseek.com/quick_start/pricing
  // =========================================================================
  {
    provider: 'deepseek',
    modelId: 'deepseek-v4-pro',
    displayName: 'DeepSeek-V4-Pro',
    capabilityTier: 'flagship',
    inputCostPer1M: 1.32,
    outputCostPer1M: 3.96,
    cachedInputCostPer1M: 0.044,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: null,
    batchOutputCostPer1M: null,
    contextWindow: 1_000_000,
    sourceUrl: 'https://api-docs.deepseek.com/quick_start/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Peak baseline rates listed ($1.32/$3.96, cache hit $0.044). Peak hours are 01:00–04:00 and 06:00–10:00 UTC Monday–Friday excluding Chinese public holidays. Off-Peak (all other hours, weekends, and Chinese public holidays) is 50% lower ($0.66/$1.98, cache hit $0.022). Automatic prefix caching with no write fee. No Batch API discount published.',
    taskTiers: {
      chat: 'strong',
      classification_extraction: 'strong',
      summarisation: 'strong',
      code_generation: 'strong',
      rag_qa: 'strong',
      agentic_multi_step: 'strong',
    },
  },
  {
    provider: 'deepseek',
    modelId: 'deepseek-flash',
    displayName: 'DeepSeek-V4.1-Flash-1214',
    capabilityTier: 'smallest',
    inputCostPer1M: 0.3,
    outputCostPer1M: 1.2,
    cachedInputCostPer1M: 0.006,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: null,
    batchOutputCostPer1M: null,
    contextWindow: 1_000_000,
    sourceUrl: 'https://api-docs.deepseek.com/quick_start/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'API modelId deepseek-flash serves DeepSeek-V4.1-Flash-1214. Peak baseline rates listed ($0.30/$1.20, cache hit $0.006). Peak hours are 01:00–04:00 and 06:00–10:00 UTC Monday–Friday excluding Chinese public holidays; Off-Peak (other hours, weekends, and Chinese public holidays) is 50% lower ($0.15/$0.60, cache hit $0.003). Legacy deepseek-chat/deepseek-reasoner aliases retired; no separate mid-tier model or Batch API discount published.',
    taskTiers: {
      chat: 'strong',
      classification_extraction: 'strong',
      summarisation: 'strong',
      code_generation: 'strong',
      rag_qa: 'strong',
      agentic_multi_step: 'economy',
    },
  },

  // =========================================================================
  // 6. TOGETHER AI (Hosted Open-Weight) — https://docs.together.ai/docs/serverless-models
  // =========================================================================
  {
    provider: 'together',
    modelId: 'Qwen/Qwen4-Max',
    displayName: 'Qwen4 Max (Together AI)',
    capabilityTier: 'flagship',
    inputCostPer1M: 1.5,
    outputCostPer1M: 4.5,
    cachedInputCostPer1M: 0.075,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: null,
    batchOutputCostPer1M: null,
    contextWindow: 1_000_000,
    sourceUrl: 'https://www.together.ai/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Serverless open-weight flagship on Together AI ($1.50/$4.50 per 1M). Automatic fleet prefix cache read at $0.075/1M (no write surcharge published). Together AI 50% batch discount applies only to designated audio models, not serverless chat LLMs.',
    taskTiers: {
      chat: 'strong',
      classification_extraction: 'strong',
      summarisation: 'strong',
      code_generation: 'strong',
      rag_qa: 'strong',
      agentic_multi_step: 'strong',
    },
  },
  {
    provider: 'together',
    modelId: 'Qwen/Qwen3.7-Plus',
    displayName: 'Qwen3.7 Plus (Together AI)',
    capabilityTier: 'mid-tier',
    inputCostPer1M: 0.32,
    outputCostPer1M: 1.28,
    cachedInputCostPer1M: null,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: null,
    batchOutputCostPer1M: null,
    contextWindow: 1_000_000,
    sourceUrl: 'https://www.together.ai/pricing',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'partial',
    pricingNotes:
      'Serverless mid-tier model on Together AI. Cached input rate is not explicitly published in verified docs, and Together AI 50% batch discount applies only to selected audio models.',
    taskTiers: {
      chat: 'economy',
      classification_extraction: 'strong',
      summarisation: 'economy',
      code_generation: 'economy',
      rag_qa: 'economy',
      agentic_multi_step: 'economy',
    },
  },
  {
    provider: 'together',
    modelId: 'Qwen/Qwen3.5-9B',
    displayName: 'Qwen3.5 9B (Together AI)',
    capabilityTier: 'smallest',
    inputCostPer1M: 0.17,
    outputCostPer1M: 0.25,
    cachedInputCostPer1M: null,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: null,
    batchOutputCostPer1M: null,
    contextWindow: 262_144,
    sourceUrl: 'https://docs.together.ai/docs/serverless-models',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'partial',
    pricingNotes:
      'Serverless 9B open-weight model on Together AI. Cached input discount not published; no batch price discount on chat LLMs. Unsuitable for multi-step agentic workflows.',
    taskTiers: {
      chat: 'economy',
      classification_extraction: 'economy',
      summarisation: 'economy',
      code_generation: 'economy',
      rag_qa: 'economy',
      agentic_multi_step: 'unsuitable',
    },
  },
  {
    provider: 'together',
    modelId: 'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo',
    displayName: 'Llama 3.1 8B Instruct Turbo (Together AI)',
    capabilityTier: 'smallest',
    inputCostPer1M: 0.18,
    outputCostPer1M: 0.18,
    cachedInputCostPer1M: null,
    cacheWriteCostPer1M: null,
    batchInputCostPer1M: null,
    batchOutputCostPer1M: null,
    contextWindow: 131_072,
    sourceUrl: 'https://docs.together.ai/docs/serverless-models',
    verifiedAt: PRICING_VERIFIED_DATE,
    verificationStatus: 'verified',
    pricingNotes:
      'Together AI documentation notes prompt caching is not supported on Meta-Llama-3.1-8B-Instruct-Turbo, and batch 50% discount applies only to designated audio models.',
    taskTiers: {
      chat: 'economy',
      classification_extraction: 'economy',
      summarisation: 'economy',
      code_generation: 'unsuitable',
      rag_qa: 'economy',
      agentic_multi_step: 'unsuitable',
    },
  },
];

export const PRICING_CATALOG: PricingCatalog = PricingCatalogSchema.parse({
  version: PRICING_CATALOG_VERSION,
  lastVerifiedAt: PRICING_VERIFIED_DATE,
  models: RAW_MODELS,
});

export function listAllModels(): readonly ModelPricingEntry[] {
  return PRICING_CATALOG.models;
}

export function getModelsByProvider(
  provider: SupportedProvider,
): ModelPricingEntry[] {
  return PRICING_CATALOG.models.filter((m) => m.provider === provider);
}

export function getModelById(modelId: string): ModelPricingEntry | undefined {
  return PRICING_CATALOG.models.find((m) => m.modelId === modelId);
}
```

## 6. `packages/shared/src/__tests__/calculator.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import {
  PricingValidationError,
  analyzeWorkload,
  analyzeWorkloads,
  calculateBaseMonthlyCost,
  calculateBatchSavings,
  calculateCommittedCapacitySavings,
  calculateDowngradeOptions,
  calculatePromptCachingSavings,
  calculateRoutingSavings,
  getModelById,
  type ModelPricingEntry,
  type WorkloadLineInput,
} from '../index.js';

function mustGetModel(modelId: string): ModelPricingEntry {
  const model = getModelById(modelId);
  if (!model) {
    throw new Error(`Expected model ${modelId} in catalog`);
  }
  return model;
}

const BASE_WORKLOAD: WorkloadLineInput = {
  id: 'w-support',
  name: 'Customer Support Chat',
  provider: 'openai',
  modelId: 'gpt-6.3-astra',
  monthlyRequests: 100_000,
  averageInputTokens: 1_000,
  averageOutputTokens: 500,
  taskType: 'chat',
  qualityRequirement: 'good_enough',
  repeatedPrefixShare: 0.6,
  batchEligibleShare: 0.5,
};

describe('Deterministic cost engine', () => {
  it('1. calculates input and output token costs deterministically', () => {
    const astra = mustGetModel('gpt-6.3-astra');
    const result = calculateBaseMonthlyCost(BASE_WORKLOAD, astra);

    // 100,000 * 1,000 = 100M input tokens @ $8.00 / 1M = $800.00
    // 100,000 * 500 = 50M output tokens @ $40.00 / 1M = $2,000.00
    expect(result.monthlyInputTokens).toBe(100_000_000);
    expect(result.monthlyOutputTokens).toBe(50_000_000);
    expect(result.monthlyInputCost).toBeCloseTo(800, 6);
    expect(result.monthlyOutputCost).toBeCloseTo(2000, 6);
    expect(result.monthlyBaseCost).toBeCloseTo(2800, 6);
  });

  it('2. handles zero monthly requests safely with zero costs and zero savings', () => {
    const zeroWorkload: WorkloadLineInput = {
      ...BASE_WORKLOAD,
      monthlyRequests: 0,
    };
    const breakdown = analyzeWorkload(zeroWorkload);

    expect(breakdown.monthlyBaseCost).toBe(0);
    expect(breakdown.annualBaseCost).toBe(0);
    expect(breakdown.optimizedMonthlyCostBeforeCommitted).toBe(0);
    expect(breakdown.optimizedMonthlyCostAfterCommitted).toBe(0);
    expect(breakdown.totalMonthlySavingsWithCommitted).toBe(0);
    expect(breakdown.recommendedModels).toEqual([]);
  });

  it('3. rejects invalid inputs, unknown models, provider mismatches, and invalid pricing', () => {
    expect(() =>
      analyzeWorkload({
        ...BASE_WORKLOAD,
        modelId: 'invented-model-9000',
      }),
    ).toThrowError(PricingValidationError);

    expect(() =>
      analyzeWorkload({
        ...BASE_WORKLOAD,
        provider: 'anthropic',
        modelId: 'gpt-6.3-astra',
      }),
    ).toThrowError(PricingValidationError);

    expect(() =>
      analyzeWorkload({
        ...BASE_WORKLOAD,
        monthlyRequests: -10,
      }),
    ).toThrow();

    const brokenModel: ModelPricingEntry = {
      ...mustGetModel('gpt-6.3-astra'),
      inputCostPer1M: -5,
    };
    expect(() => calculateBaseMonthlyCost(BASE_WORKLOAD, brokenModel)).toThrowError(
      PricingValidationError,
    );
  });

  it('4. calculates annual baseline and annual savings as exact 12x monthly figures', () => {
    const breakdown = analyzeWorkload(BASE_WORKLOAD);

    expect(breakdown.annualBaseCost).toBeCloseTo(breakdown.monthlyBaseCost * 12, 6);
    expect(breakdown.listPriceAnnualSavings).toBeCloseTo(
      breakdown.listPriceMonthlySavings * 12,
      6,
    );
    expect(breakdown.totalAnnualSavingsWithCommitted).toBeCloseTo(
      breakdown.totalMonthlySavingsWithCommitted * 12,
      6,
    );
  });

  it('5. calculates prompt caching savings using read and write prices, clamping net-negative hit rates to 0', () => {
    const sonnet = mustGetModel('claude-sonnet-5-5');
    // 100k req * 1000 in = 100M input tokens @ $2.00/1M = $200.00
    // 60% repeated prefix = 60M prefix tokens, 40M uncached tokens ($80.00)
    // At 95% cache hit rate: 0.95 * $0.10 + 0.05 * $2.50 = $0.095 + $0.125 = $0.22 / 1M
    // 60M * $0.22 / 1M = $13.20 => postCacheInputCost = $80 + $13.20 = $93.20 => savings = $106.80
    const caching = calculatePromptCachingSavings(BASE_WORKLOAD, sonnet, 0.95, 1);
    expect(caching.eligible).toBe(true);
    expect(caching.postCacheInputCost).toBeCloseTo(93.2, 6);
    expect(caching.monthlySavings).toBeCloseTo(106.8, 6);

    // At 0% cache hit rate (100% cache write surcharge at 1.25x), caching would cost more -> clamp to 0
    const coldCaching = calculatePromptCachingSavings(BASE_WORKLOAD, sonnet, 0, 1);
    expect(coldCaching.eligible).toBe(false);
    expect(coldCaching.monthlySavings).toBe(0);
    expect(coldCaching.postCacheInputCost).toBeCloseTo(200, 6);
  });

  it('6. calculates batch pricing savings only on the batch-eligible traffic share', () => {
    const astra = mustGetModel('gpt-6.3-astra');
    // Base input $800, output $2,000, total $2,800. 50% batch eligible @ 50% discount => $700 savings
    const batch = calculateBatchSavings(0.5, 800, 2000, astra);
    expect(batch.eligible).toBe(true);
    expect(batch.monthlySavings).toBeCloseTo(700, 6);
    expect(batch.postBatchTotalCost).toBeCloseTo(2100, 6);
  });

  it('7. respects quality requirements and unsuitable task guards during model downgrade', () => {
    const strictFrontierWorkload: WorkloadLineInput = {
      ...BASE_WORKLOAD,
      qualityRequirement: 'must_stay_frontier',
    };
    const frontierOptions = calculateDowngradeOptions(
      strictFrontierWorkload,
      mustGetModel('gpt-6.3-astra'),
    );
    expect(frontierOptions.length).toBeGreaterThan(0);
    expect(frontierOptions.every((opt) => opt.qualityTier === 'frontier')).toBe(
      true,
    );

    // Agentic multi-step under cheapest_that_works must NEVER recommend 'unsuitable' models
    const agenticWorkload: WorkloadLineInput = {
      ...BASE_WORKLOAD,
      taskType: 'agentic_multi_step',
      qualityRequirement: 'cheapest_that_works',
    };
    const agenticOptions = calculateDowngradeOptions(
      agenticWorkload,
      mustGetModel('gpt-6.3-astra'),
    );
    expect(agenticOptions.some((opt) => opt.modelId === 'ministral-3-3b')).toBe(
      false,
    );
    expect(
      agenticOptions.some((opt) => opt.modelId === 'gemini-3.5-flash-lite'),
    ).toBe(false);
    expect(
      agenticOptions.some(
        (opt) => opt.modelId === 'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo',
      ),
    ).toBe(false);
    expect(agenticOptions.every((opt) => opt.qualityTier !== 'unsuitable')).toBe(
      true,
    );
  });

  it('8. calculates routing savings cleanly and enforces quality requirements', () => {
    const astra = mustGetModel('gpt-6.3-astra');

    // good_enough: may route to a cheaper strong model, must never route to economy
    const routedGoodEnough = calculateRoutingSavings(BASE_WORKLOAD, astra, 0.4);
    expect(routedGoodEnough.eligible).toBe(true);
    expect(routedGoodEnough.easyTrafficShareApplied).toBe(0.4);

    const goodEnoughTarget = mustGetModel(routedGoodEnough.targetModelId!);
    const goodEnoughTargetTier = goodEnoughTarget.taskTiers[BASE_WORKLOAD.taskType];
    expect(['strong', 'frontier']).toContain(goodEnoughTargetTier);
    expect(goodEnoughTargetTier).toBe('strong');
    expect(goodEnoughTargetTier).not.toBe('economy');

    const astraCost = calculateBaseMonthlyCost(BASE_WORKLOAD, astra).monthlyBaseCost;
    const targetCost = calculateBaseMonthlyCost(
      BASE_WORKLOAD,
      goodEnoughTarget,
    ).monthlyBaseCost;
    expect(targetCost).toBeLessThan(astraCost);
    expect(routedGoodEnough.monthlySavings).toBeCloseTo(
      astraCost - (0.6 * astraCost + 0.4 * targetCost),
      6,
    );

    // Waterfall under good_enough must not route traffic to an economy model
    const goodEnoughWaterfall = analyzeWorkload(BASE_WORKLOAD);
    const routingStep = goodEnoughWaterfall.waterfall.find(
      (s) => s.lever === 'model_routing',
    )!;
    if (routingStep.applied) {
      const routedId = routingStep.activeModelId.split(' + ')[1]!;
      const routedModel = mustGetModel(routedId);
      expect(routedModel.taskTiers[BASE_WORKLOAD.taskType]).not.toBe('economy');
    }

    // cheapest_that_works: may route to a cheaper economy model (excluding unsuitable)
    const cheapestWorkload: WorkloadLineInput = {
      ...BASE_WORKLOAD,
      qualityRequirement: 'cheapest_that_works',
    };
    const routedCheapest = calculateRoutingSavings(cheapestWorkload, astra, 0.4);
    expect(routedCheapest.eligible).toBe(true);
    const cheapestTarget = mustGetModel(routedCheapest.targetModelId!);
    expect(cheapestTarget.taskTiers[cheapestWorkload.taskType]).toBe('economy');

    // must_stay_frontier: must not route to a non-frontier model
    const frontierBlocked = calculateRoutingSavings(
      { ...BASE_WORKLOAD, qualityRequirement: 'must_stay_frontier' },
      astra,
      0.4,
    );
    expect(frontierBlocked.eligible).toBe(false);
    expect(frontierBlocked.monthlySavings).toBe(0);
    expect(frontierBlocked.targetModelId).toBeNull();
  });

  it('9. calculates Meterline assumed 20% committed-capacity discount on remaining list cost', () => {
    const committed = calculateCommittedCapacitySavings(1000, 0.2);
    expect(committed.isAssumedDiscount).toBe(true);
    expect(committed.listPriceCostBefore).toBe(1000);
    expect(committed.costAfterDiscount).toBe(800);
    expect(committed.incrementalMonthlySavings).toBe(200);
    expect(committed.annualSavings).toBe(2400);
  });

  it('10. prevents double-counting across the optimization waterfall', () => {
    const breakdown = analyzeWorkload(BASE_WORKLOAD);

    // Waterfall incremental savings must sum exactly to total savings
    const waterfallSum = breakdown.waterfall.reduce(
      (sum, step) => sum + step.incrementalMonthlySavings,
      0,
    );
    expect(waterfallSum).toBeCloseTo(
      breakdown.monthlyBaseCost - breakdown.optimizedMonthlyCostAfterCommitted,
      6,
    );

    // Naive sum of standalone levers must be strictly larger than combined waterfall savings
    const naiveSum =
      breakdown.standaloneLevers.downgrade.monthlySavings +
      breakdown.standaloneLevers.modelRouting.monthlySavings +
      breakdown.standaloneLevers.promptCaching.monthlySavings +
      breakdown.standaloneLevers.batchPricing.monthlySavings +
      breakdown.standaloneLevers.committedCapacity.monthlySavings;

    expect(breakdown.totalMonthlySavingsWithCommitted).toBeLessThan(naiveSum);

    // Step 5 (Committed Capacity) must be 20% of Step 4 costAfter, NOT 20% of original base cost
    const step4 = breakdown.waterfall.find((s) => s.lever === 'batch_pricing')!;
    const step5 = breakdown.waterfall.find(
      (s) => s.lever === 'committed_capacity',
    )!;
    expect(step5.costBefore).toBeCloseTo(step4.costAfter, 6);
    expect(step5.incrementalMonthlySavings).toBeCloseTo(step4.costAfter * 0.2, 6);
    expect(step5.incrementalMonthlySavings).toBeLessThan(
      breakdown.monthlyBaseCost * 0.2,
    );
  });

  it('11. guarantees optimized cost is never negative and never exceeds unoptimized cost even at 100% shares', () => {
    const extremeWorkload: WorkloadLineInput = {
      ...BASE_WORKLOAD,
      repeatedPrefixShare: 1,
      batchEligibleShare: 1,
    };
    const breakdown = analyzeWorkload(extremeWorkload, {
      assumptions: {
        cacheHitRate: 1,
        routingEasyShare: 1,
        committedCapacityDiscountRate: 0.2,
      },
    });

    expect(breakdown.optimizedMonthlyCostBeforeCommitted).toBeGreaterThanOrEqual(0);
    expect(breakdown.optimizedMonthlyCostAfterCommitted).toBeGreaterThanOrEqual(0);
    expect(breakdown.optimizedMonthlyCostBeforeCommitted).toBeLessThanOrEqual(
      breakdown.monthlyBaseCost,
    );
    expect(breakdown.optimizedMonthlyCostAfterCommitted).toBeLessThanOrEqual(
      breakdown.optimizedMonthlyCostBeforeCommitted,
    );
  });

  it('12. handles unsupported caching and unsupported batch features accurately', () => {
    // Llama 3.1 8B Instruct Turbo on Together AI: caching unsupported & LLM batch discount unsupported
    const llamaWorkload: WorkloadLineInput = {
      id: 'w-llama',
      name: 'Tagging Job',
      provider: 'together',
      modelId: 'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo',
      monthlyRequests: 100_000,
      averageInputTokens: 1_000,
      averageOutputTokens: 200,
      taskType: 'classification_extraction',
      qualityRequirement: 'cheapest_that_works',
      repeatedPrefixShare: 0.8,
      batchEligibleShare: 0.9,
    };
    const llamaBreakdown = analyzeWorkload(llamaWorkload);
    expect(llamaBreakdown.standaloneLevers.promptCaching.eligible).toBe(false);
    expect(llamaBreakdown.standaloneLevers.promptCaching.monthlySavings).toBe(0);
    expect(llamaBreakdown.standaloneLevers.batchPricing.eligible).toBe(false);
    expect(llamaBreakdown.standaloneLevers.batchPricing.monthlySavings).toBe(0);

    // DeepSeek-V4-Pro: caching supported, Batch API discount unavailable
    const deepseekWorkload: WorkloadLineInput = {
      id: 'w-ds',
      name: 'Code Assistant',
      provider: 'deepseek',
      modelId: 'deepseek-v4-pro',
      monthlyRequests: 50_000,
      averageInputTokens: 2_000,
      averageOutputTokens: 500,
      taskType: 'code_generation',
      qualityRequirement: 'good_enough',
      repeatedPrefixShare: 0.5,
      batchEligibleShare: 0.5,
    };
    const deepseekBreakdown = analyzeWorkload(deepseekWorkload);
    expect(deepseekBreakdown.standaloneLevers.promptCaching.eligible).toBe(true);
    expect(
      deepseekBreakdown.standaloneLevers.promptCaching.monthlySavings,
    ).toBeGreaterThan(0);
    expect(deepseekBreakdown.standaloneLevers.batchPricing.eligible).toBe(false);
    expect(deepseekBreakdown.standaloneLevers.batchPricing.monthlySavings).toBe(0);

    // Mistral Small 4: batch supported, caching unavailable in verified rate card
    const mistralWorkload: WorkloadLineInput = {
      ...llamaWorkload,
      id: 'w-mistral',
      provider: 'mistral',
      modelId: 'mistral-small-4',
    };
    const mistralBreakdown = analyzeWorkload(mistralWorkload);
    expect(mistralBreakdown.standaloneLevers.promptCaching.eligible).toBe(false);
    expect(mistralBreakdown.standaloneLevers.promptCaching.monthlySavings).toBe(0);
    expect(mistralBreakdown.standaloneLevers.batchPricing.eligible).toBe(true);
    expect(
      mistralBreakdown.standaloneLevers.batchPricing.monthlySavings,
    ).toBeGreaterThan(0);
  });

  it('13. filters out models whose contextWindow is smaller than prompt + output tokens', () => {
    const longContextWorkload: WorkloadLineInput = {
      ...BASE_WORKLOAD,
      averageInputTokens: 300_000,
      averageOutputTokens: 20_000,
      qualityRequirement: 'cheapest_that_works',
    };
    const options = calculateDowngradeOptions(
      longContextWorkload,
      mustGetModel('gpt-6.3-astra'),
    );

    // 256K / 131K models like mistral-small-4, ministral-3-14b, ministral-3-3b, Llama-3.1-8B must not appear
    const smallContextIds = new Set([
      'mistral-small-4',
      'ministral-3-14b',
      'ministral-3-3b',
      'Qwen/Qwen3.5-9B',
      'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo',
    ]);
    expect(options.every((opt) => !smallContextIds.has(opt.modelId))).toBe(true);
  });

  it('14. aggregates multiple workload lines deterministically in analyzeWorkloads', () => {
    const secondWorkload: WorkloadLineInput = {
      id: 'w-nightly',
      name: 'Nightly Ticket Tagging',
      provider: 'anthropic',
      modelId: 'claude-sonnet-5-5',
      monthlyRequests: 200_000,
      averageInputTokens: 600,
      averageOutputTokens: 100,
      taskType: 'classification_extraction',
      qualityRequirement: 'cheapest_that_works',
      repeatedPrefixShare: 0.4,
      batchEligibleShare: 1,
    };

    const result = analyzeWorkloads([BASE_WORKLOAD, secondWorkload]);
    expect(result.workloads).toHaveLength(2);

    const w0 = result.workloads[0]!;
    const w1 = result.workloads[1]!;

    expect(result.summary.currentMonthlyCost).toBeCloseTo(
      w0.monthlyBaseCost + w1.monthlyBaseCost,
      6,
    );
    expect(result.summary.optimizedMonthlyCostBeforeCommitted).toBeCloseTo(
      w0.optimizedMonthlyCostBeforeCommitted +
        w1.optimizedMonthlyCostBeforeCommitted,
      6,
    );
    expect(result.summary.optimizedMonthlyCostAfterCommitted).toBeCloseTo(
      w0.optimizedMonthlyCostAfterCommitted +
        w1.optimizedMonthlyCostAfterCommitted,
      6,
    );
    expect(result.summary.totalMonthlySavingsWithCommitted).toBeCloseTo(
      result.summary.currentMonthlyCost -
        result.summary.optimizedMonthlyCostAfterCommitted,
      6,
    );
  });

  it('15. handles GPT-6.3 Astra 272K context threshold below, at, and above 272,000 tokens', () => {
    const astra = mustGetModel('gpt-6.3-astra');

    const below = calculateBaseMonthlyCost(
      { monthlyRequests: 1_000, averageInputTokens: 271_999, averageOutputTokens: 1_000 },
      astra,
    );
    expect(below.pricingCondition).toBe('verified');
    expect(below.effectiveInputCostPer1M).toBe(8.0);
    expect(below.effectiveOutputCostPer1M).toBe(40.0);

    const exact = calculateBaseMonthlyCost(
      { monthlyRequests: 1_000, averageInputTokens: 272_000, averageOutputTokens: 1_000 },
      astra,
    );
    expect(exact.pricingCondition).toBe('verified');
    expect(exact.effectiveInputCostPer1M).toBe(8.0);
    expect(exact.effectiveOutputCostPer1M).toBe(40.0);
    expect(exact.monthlyInputCost).toBeCloseTo((272_000_000 * 8.0) / 1_000_000, 6);
    expect(exact.monthlyOutputCost).toBeCloseTo((1_000_000 * 40.0) / 1_000_000, 6);

    const above = calculateBaseMonthlyCost(
      { monthlyRequests: 1_000, averageInputTokens: 272_001, averageOutputTokens: 1_000 },
      astra,
    );
    expect(above.pricingCondition).toBe('verified_long_context_tier');
    expect(above.effectiveInputCostPer1M).toBe(16.0);
    expect(above.effectiveOutputCostPer1M).toBe(60.0);
    expect(above.monthlyInputCost).toBeCloseTo((272_001_000 * 16.0) / 1_000_000, 6);
    expect(above.monthlyOutputCost).toBeCloseTo((1_000_000 * 60.0) / 1_000_000, 6);

    // Long-context caching uses $0.80 read / $20.00 30m write; long-context batch is unverified (0)
    const longCaching = calculatePromptCachingSavings(
      { monthlyRequests: 1_000, averageInputTokens: 272_001, repeatedPrefixShare: 0.5 },
      astra,
      0.95,
      1,
    );
    expect(longCaching.eligible).toBe(true);
    expect(longCaching.explanation).toContain('$0.8/1M');
    expect(longCaching.explanation).toContain('$20/1M');

    const longBatch = calculateBatchSavings(0.5, above.monthlyInputCost, above.monthlyOutputCost, astra, 272_001);
    expect(longBatch.eligible).toBe(false);
    expect(longBatch.monthlySavings).toBe(0);
  });

  it('16. handles Claude Haiku 5.5 100K context threshold below, at, and above 100,000 tokens including cache reads and writes', () => {
    const haiku = mustGetModel('claude-haiku-5-5');

    const below = calculateBaseMonthlyCost(
      { monthlyRequests: 1_000, averageInputTokens: 99_999, averageOutputTokens: 1_000 },
      haiku,
    );
    expect(below.pricingCondition).toBe('verified');
    expect(below.effectiveInputCostPer1M).toBe(0.1);
    expect(below.effectiveOutputCostPer1M).toBe(0.5);

    const exact = calculateBaseMonthlyCost(
      { monthlyRequests: 1_000, averageInputTokens: 100_000, averageOutputTokens: 1_000 },
      haiku,
    );
    expect(exact.pricingCondition).toBe('verified');
    expect(exact.effectiveInputCostPer1M).toBe(0.1);
    expect(exact.effectiveOutputCostPer1M).toBe(0.5);

    const above = calculateBaseMonthlyCost(
      { monthlyRequests: 1_000, averageInputTokens: 100_001, averageOutputTokens: 1_000 },
      haiku,
    );
    expect(above.pricingCondition).toBe('verified_long_context_tier');
    expect(above.effectiveInputCostPer1M).toBe(0.5);
    expect(above.effectiveOutputCostPer1M).toBe(2.5);
    expect(above.monthlyInputCost).toBeCloseTo((100_001_000 * 0.5) / 1_000_000, 6);
    expect(above.monthlyOutputCost).toBeCloseTo((1_000_000 * 2.5) / 1_000_000, 6);

    // Cache read ($0.05/1M) and 5-min cache write ($0.625/1M) both step up 5x above 100K
    const longCaching = calculatePromptCachingSavings(
      { monthlyRequests: 1_000, averageInputTokens: 100_001, repeatedPrefixShare: 0.6 },
      haiku,
      0.95,
      1,
    );
    expect(longCaching.eligible).toBe(true);
    expect(longCaching.explanation).toContain('$0.05/1M');
    expect(longCaching.explanation).toContain('$0.625/1M');

    const prefixTokens = 1_000 * 100_001 * 0.6;
    const uncachedTokens = 1_000 * 100_001 * 0.4;
    const expectedPostCache =
      (prefixTokens * (0.95 * 0.05 + 0.05 * 0.625)) / 1_000_000 +
      (uncachedTokens * 0.5) / 1_000_000;
    expect(longCaching.postCacheInputCost).toBeCloseTo(expectedPostCache, 6);

    // Long-context batch rates for Haiku >100K are not verified -> 0 savings
    const longBatch = calculateBatchSavings(0.5, above.monthlyInputCost, above.monthlyOutputCost, haiku, 100_001);
    expect(longBatch.eligible).toBe(false);
    expect(longBatch.monthlySavings).toBe(0);
  });

  it('17. returns needs_review_unverified_long_context and withholds misleading savings when >272K rates are unverified', () => {
    const unverifiedLongWorkload: WorkloadLineInput = {
      ...BASE_WORKLOAD,
      modelId: 'gpt-6.2-sol',
      averageInputTokens: 272_001,
      averageOutputTokens: 2_000,
    };

    const result = analyzeWorkloads([unverifiedLongWorkload]);
    const w = result.workloads[0]!;

    expect(w.pricingCondition).toBe('needs_review_unverified_long_context');
    expect(w.savingsVerified).toBe(false);
    expect(w.recommendedModels).toEqual([]);
    expect(w.listPriceMonthlySavings).toBe(0);
    expect(w.totalMonthlySavingsWithCommitted).toBe(0);
    expect(w.pricingWarnings.length).toBeGreaterThan(0);
    expect(result.summary.hasUnverifiedPricingConditions).toBe(true);

    // Also ensure models with unverified >272K rates are excluded as downgrade/routing candidates
    const astraLongOptions = calculateDowngradeOptions(
      { ...BASE_WORKLOAD, averageInputTokens: 272_001, qualityRequirement: 'cheapest_that_works' },
      mustGetModel('gpt-6.3-astra'),
    );
    expect(astraLongOptions.some((opt) => opt.modelId === 'gpt-6.2-sol')).toBe(false);
    expect(astraLongOptions.some((opt) => opt.modelId === 'gpt-6.1-terra')).toBe(false);
    expect(astraLongOptions.some((opt) => opt.modelId === 'gpt-6-luna')).toBe(false);
  });

  it('18. switches Gemini 3.8 Flash base, caching, Batch, downgrade, and waterfall rates deterministically on 2026-12-31 vs 2027-01-01', () => {
    const geminiWorkload: WorkloadLineInput = {
      id: 'w-gemini-promo',
      name: 'High-Volume Summariser',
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

    const promoDay = analyzeWorkload(geminiWorkload, { pricingAsOf: '2026-12-31' });
    const promoDayRepeat = analyzeWorkload(geminiWorkload, {
      pricingAsOf: '2026-12-31',
    });
    expect(promoDay).toEqual(promoDayRepeat);
    expect(promoDay.pricingAsOf).toBe('2026-12-31');
    expect(promoDay.effectiveInputCostPer1M).toBe(0.75);
    expect(promoDay.effectiveOutputCostPer1M).toBe(3.75);
    // 200M input @ $0.75 = $150; 50M output @ $3.75 = $187.50 => $337.50
    expect(promoDay.monthlyBaseCost).toBeCloseTo(337.5, 6);
    // Standalone caching on $150 input (50% prefix = 100M tokens; 95% hit @ $0.075 + 5% miss @ $0.75 = $0.10875/1M -> $10.875 vs $75 -> $64.125)
    expect(promoDay.standaloneLevers.promptCaching.monthlySavings).toBeCloseTo(64.125, 6);
    // Standalone batch: 50% of $337.50 @ 50% discount = $84.375
    expect(promoDay.standaloneLevers.batchPricing.monthlySavings).toBeCloseTo(84.375, 6);

    const postExpiryDay = analyzeWorkload(geminiWorkload, {
      pricingAsOf: '2027-01-01',
    });
    expect(postExpiryDay.pricingAsOf).toBe('2027-01-01');
    expect(postExpiryDay.effectiveInputCostPer1M).toBe(1.5);
    expect(postExpiryDay.effectiveOutputCostPer1M).toBe(7.5);
    // Exactly 2x promotional base, caching, and batch rates
    expect(postExpiryDay.monthlyBaseCost).toBeCloseTo(675, 6);
    expect(postExpiryDay.standaloneLevers.promptCaching.monthlySavings).toBeCloseTo(
      128.25,
      6,
    );
    expect(postExpiryDay.standaloneLevers.batchPricing.monthlySavings).toBeCloseTo(
      168.75,
      6,
    );
    expect(
      postExpiryDay.pricingWarnings.some((m) =>
        m.includes('post-expiry standard rates'),
      ),
    ).toBe(true);

    // Aggregate result records pricingAsOf in both assumptions and summary
    const agg = analyzeWorkloads([geminiWorkload], { pricingAsOf: '2027-01-01' });
    expect(agg.assumptions.pricingAsOf).toBe('2027-01-01');
    expect(agg.summary.pricingAsOf).toBe('2027-01-01');
    expect(agg.summary.currentMonthlyCost).toBeCloseTo(675, 6);

    // Downgrade comparison & ranking also respond deterministically to pricingAsOf:
    // On 2026-12-31 ($262.50), gemini-3.8-flash is top-3 cheapest strong model; on 2027-01-01 ($525.00), cheaper strong models displace it from top-3
    const astraChat = { ...BASE_WORKLOAD, taskType: 'chat' as const, qualityRequirement: 'good_enough' as const };
    const promoDowngrades = calculateDowngradeOptions(
      astraChat,
      mustGetModel('gpt-6.3-astra'),
      undefined,
      '2026-12-31',
    );
    const postExpiryDowngrades = calculateDowngradeOptions(
      astraChat,
      mustGetModel('gpt-6.3-astra'),
      undefined,
      '2027-01-01',
    );
    expect(promoDowngrades.some((d) => d.modelId === 'gemini-3.8-flash')).toBe(true);
    expect(postExpiryDowngrades.some((d) => d.modelId === 'gemini-3.8-flash')).toBe(false);

    // Direct two-model downgrade & single-model waterfall confirm all 5 waterfall steps scale on 2027-01-01
    const twoModelCatalog = [mustGetModel('gpt-6.3-astra'), mustGetModel('gemini-3.8-flash')];
    const promoDirect = calculateDowngradeOptions(
      astraChat,
      mustGetModel('gpt-6.3-astra'),
      twoModelCatalog,
      '2026-12-31',
    );
    const postDirect = calculateDowngradeOptions(
      astraChat,
      mustGetModel('gpt-6.3-astra'),
      twoModelCatalog,
      '2027-01-01',
    );
    expect(promoDirect[0]?.estimatedMonthlyCost).toBeCloseTo(262.5, 6);
    expect(postDirect[0]?.estimatedMonthlyCost).toBeCloseTo(525.0, 6);

    const promoWaterfall = analyzeWorkload(geminiWorkload, {
      pricingAsOf: '2026-12-31',
      catalogModels: [mustGetModel('gemini-3.8-flash')],
    });
    const postWaterfall = analyzeWorkload(geminiWorkload, {
      pricingAsOf: '2027-01-01',
      catalogModels: [mustGetModel('gemini-3.8-flash')],
    });
    expect(promoWaterfall.waterfall).toHaveLength(5);
    expect(postWaterfall.waterfall).toHaveLength(5);
    for (let i = 0; i < promoWaterfall.waterfall.length; i += 1) {
      const promoStep = promoWaterfall.waterfall[i]!;
      const postStep = postWaterfall.waterfall[i]!;
      expect(postStep.lever).toBe(promoStep.lever);
      expect(postStep.costBefore).toBeCloseTo(promoStep.costBefore * 2, 6);
      expect(postStep.incrementalMonthlySavings).toBeCloseTo(
        promoStep.incrementalMonthlySavings * 2,
        6,
      );
      expect(postStep.costAfter).toBeCloseTo(promoStep.costAfter * 2, 6);
    }
    expect(postWaterfall.optimizedMonthlyCostAfterCommitted).toBeCloseTo(
      promoWaterfall.optimizedMonthlyCostAfterCommitted * 2,
      6,
    );

    // Invalid pricingAsOf format is rejected deterministically
    expect(() =>
      analyzeWorkload(geminiWorkload, { pricingAsOf: 'not-a-date' }),
    ).toThrow();
    expect(() =>
      calculateBaseMonthlyCost(
        geminiWorkload,
        mustGetModel('gemini-3.8-flash'),
        'not-a-date',
      ),
    ).toThrowError(PricingValidationError);
  });

  it('19. marks uniform-length context-threshold workloads as estimates with explicit warnings even below threshold', () => {
    // Baseline on gpt-6.3-astra with 1,000 average input tokens (well below 272K)
    const belowThreshold = analyzeWorkload(BASE_WORKLOAD);
    expect(belowThreshold.pricingCondition).toBe('verified');
    expect(belowThreshold.pricingAccuracy).toBe('estimate_uniform_assumption');
    expect(belowThreshold.savingsVerified).toBe(false);
    expect(
      belowThreshold.pricingWarnings.some(
        (w) =>
          w.includes('272,000') &&
          w.toLowerCase().includes('assumed uniform'),
      ),
    ).toBe(true);

    // Flat-rate models (no context threshold on current or recommended/routed models) are verified_request_level
    const flatRateWorkload: WorkloadLineInput = {
      id: 'w-flat',
      name: 'Flat-Rate Sonnet Assistant',
      provider: 'anthropic',
      modelId: 'claude-sonnet-5-5',
      monthlyRequests: 50_000,
      averageInputTokens: 2_000,
      averageOutputTokens: 400,
      taskType: 'rag_qa',
      qualityRequirement: 'good_enough',
      repeatedPrefixShare: 0.5,
      batchEligibleShare: 0.4,
    };
    const flatResult = analyzeWorkloads([flatRateWorkload]);
    expect(flatResult.workloads[0]!.pricingAccuracy).toBe('verified_request_level');
    expect(flatResult.workloads[0]!.savingsVerified).toBe(true);
    expect(flatResult.summary.allSavingsVerifiedRequestLevel).toBe(true);

    // Above threshold warning & estimate status
    const aboveHaiku = analyzeWorkload({
      ...BASE_WORKLOAD,
      provider: 'anthropic',
      modelId: 'claude-haiku-5-5',
      averageInputTokens: 100_001,
      averageOutputTokens: 500,
      qualityRequirement: 'cheapest_that_works',
    });
    expect(aboveHaiku.pricingCondition).toBe('verified_long_context_tier');
    expect(aboveHaiku.pricingAccuracy).toBe('estimate_uniform_assumption');
    expect(aboveHaiku.savingsVerified).toBe(false);
    expect(
      aboveHaiku.pricingWarnings.some((w) => w.includes('100,000-token threshold')),
    ).toBe(true);
  });

  it('20. supports explicit aboveThresholdRequestShare without inventing a distribution or unverified Batch savings', () => {
    const haiku = mustGetModel('claude-haiku-5-5');
    // 1,000 req, 50K avg input, 1K avg output: 60% <= 100K ($0.10/$0.50), 40% > 100K ($0.50/$2.50)
    const splitBase = calculateBaseMonthlyCost(
      {
        monthlyRequests: 1_000,
        averageInputTokens: 50_000,
        averageOutputTokens: 1_000,
        aboveThresholdRequestShare: 0.4,
      },
      haiku,
    );
    // Input: 50M total -> 30M @ $0.10 ($3.00) + 20M @ $0.50 ($10.00) = $13.00
    // Output: 1M total -> 0.6M @ $0.50 ($0.30) + 0.4M @ $2.50 ($1.00) = $1.30
    expect(splitBase.pricingCondition).toBe('verified_long_context_tier');
    expect(splitBase.monthlyInputCost).toBeCloseTo(13.0, 6);
    expect(splitBase.monthlyOutputCost).toBeCloseTo(1.3, 6);

    // Batch savings must apply ONLY to the 60% below-threshold cohort (0.6 * 50% batch = 30% of below-threshold spend), NEVER the 40% unverified >100K cohort
    const splitBatch = calculateBatchSavings(
      1.0,
      splitBase.monthlyInputCost,
      splitBase.monthlyOutputCost,
      haiku,
      50_000,
      '2026-12-16',
      0.4,
    );
    expect(splitBatch.eligible).toBe(true);
    // 60% cohort spend = $3.00 + $0.30 = $3.30; 50% batch discount = $1.65 (not 50% of $14.30!)
    expect(splitBatch.monthlySavings).toBeCloseTo(1.65, 6);

    // Full workload with explicit split still computes scenario estimates (not withheld),
    // but reports estimate_explicit_threshold_split and savingsVerified: false because
    // overall averageInputTokens is still shared across both cohorts.
    const splitWorkload: WorkloadLineInput = {
      id: 'w-split-haiku',
      name: 'Split Context Haiku',
      provider: 'anthropic',
      modelId: 'claude-haiku-5-5',
      monthlyRequests: 1_000,
      averageInputTokens: 50_000,
      averageOutputTokens: 1_000,
      taskType: 'chat',
      qualityRequirement: 'good_enough',
      repeatedPrefixShare: 0,
      batchEligibleShare: 1.0,
      aboveThresholdRequestShare: 0.4,
    };
    const splitAggregate = analyzeWorkloads([splitWorkload]);
    const splitResult = splitAggregate.workloads[0]!;
    expect(splitResult.pricingCondition).toBe('verified_long_context_tier');
    expect(splitResult.pricingAccuracy).toBe('estimate_explicit_threshold_split');
    expect(splitResult.savingsVerified).toBe(false);
    expect(splitResult.monthlyBaseCost).toBeCloseTo(14.3, 6);
    expect(splitResult.listPriceMonthlySavings).toBeGreaterThan(0);
    expect(splitAggregate.summary.allSavingsVerifiedRequestLevel).toBe(false);
    expect(splitAggregate.summary.hasUnverifiedPricingConditions).toBe(false);
    expect(
      splitResult.waterfall.reduce((s, step) => s + step.incrementalMonthlySavings, 0),
    ).toBeCloseTo(
      splitResult.monthlyBaseCost - splitResult.optimizedMonthlyCostAfterCommitted,
      6,
    );
  });

  it('21. honors assumeUniformRequestLengths true vs false on threshold-sensitive models', () => {
    // When assumeUniformRequestLengths is true (default), threshold model computes uniform estimate with warning
    const uniformEnabled = analyzeWorkloads([BASE_WORKLOAD], {
      assumptions: { assumeUniformRequestLengths: true },
    });
    expect(uniformEnabled.workloads[0]!.pricingCondition).toBe('verified');
    expect(uniformEnabled.workloads[0]!.pricingAccuracy).toBe(
      'estimate_uniform_assumption',
    );
    expect(uniformEnabled.workloads[0]!.savingsVerified).toBe(false);
    expect(uniformEnabled.workloads[0]!.monthlyBaseCost).toBeCloseTo(2800, 6);

    // When assumeUniformRequestLengths is false and aboveThresholdRequestShare is omitted,
    // threshold-sensitive workloads are withheld instead of silently assuming uniform lengths
    const uniformDisabled = analyzeWorkloads([BASE_WORKLOAD], {
      assumptions: { assumeUniformRequestLengths: false },
    });
    const withheld = uniformDisabled.workloads[0]!;
    expect(withheld.pricingCondition).toBe('needs_review_missing_distribution');
    expect(withheld.pricingAccuracy).toBe('withheld_missing_distribution');
    expect(withheld.savingsVerified).toBe(false);
    expect(withheld.monthlyBaseCost).toBe(0);
    expect(withheld.listPriceMonthlySavings).toBe(0);
    expect(withheld.totalMonthlySavingsWithCommitted).toBe(0);
    expect(withheld.recommendedModels).toEqual([]);
    expect(
      withheld.pricingWarnings.some((w) =>
        w.includes('assumeUniformRequestLengths is false'),
      ),
    ).toBe(true);
    expect(uniformDisabled.summary.hasUnverifiedPricingConditions).toBe(true);
    expect(uniformDisabled.summary.allSavingsVerifiedRequestLevel).toBe(false);

    // Supplying explicit aboveThresholdRequestShare allows scenario calculation even when assumeUniformRequestLengths is false
    const explicitWithUniformDisabled = analyzeWorkloads(
      [
        {
          ...BASE_WORKLOAD,
          provider: 'anthropic',
          modelId: 'claude-haiku-5-5',
          averageInputTokens: 50_000,
          averageOutputTokens: 1_000,
          aboveThresholdRequestShare: 0.4,
        },
      ],
      { assumptions: { assumeUniformRequestLengths: false } },
    );
    expect(explicitWithUniformDisabled.workloads[0]!.pricingAccuracy).toBe(
      'estimate_explicit_threshold_split',
    );
    expect(explicitWithUniformDisabled.workloads[0]!.savingsVerified).toBe(false);
    expect(
      explicitWithUniformDisabled.workloads[0]!.monthlyBaseCost,
    ).toBeGreaterThan(0);

    // Flat-rate workloads with assumeUniformRequestLengths: false still run, but skip threshold-sensitive candidates
    const flatWithUniformDisabled = analyzeWorkloads(
      [
        {
          id: 'w-flat-strict',
          name: 'Flat Sonnet Strict',
          provider: 'anthropic',
          modelId: 'claude-sonnet-5-5',
          monthlyRequests: 50_000,
          averageInputTokens: 2_000,
          averageOutputTokens: 400,
          taskType: 'rag_qa',
          qualityRequirement: 'cheapest_that_works',
          repeatedPrefixShare: 0.5,
          batchEligibleShare: 0.4,
        },
      ],
      { assumptions: { assumeUniformRequestLengths: false } },
    );
    expect(flatWithUniformDisabled.workloads[0]!.pricingAccuracy).toBe(
      'verified_request_level',
    );
    expect(flatWithUniformDisabled.workloads[0]!.savingsVerified).toBe(true);
    expect(
      flatWithUniformDisabled.workloads[0]!.recommendedModels.some(
        (m) => m.modelId === 'claude-haiku-5-5',
      ),
    ).toBe(false);
  });
});
```

## 7. `packages/shared/src/__tests__/pricing.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import {
  PRICING_CATALOG,
  SUPPORTED_PROVIDERS,
  getModelById,
  getModelsByProvider,
  listAllModels,
} from '../index.js';

describe('Pricing catalog integrity', () => {
  it('covers all 6 required providers and at least 18 verified models', () => {
    const models = listAllModels();
    expect(models.length).toBeGreaterThanOrEqual(18);
    expect(PRICING_CATALOG.models.length).toBe(models.length);

    for (const provider of SUPPORTED_PROVIDERS) {
      const providerModels = getModelsByProvider(provider);
      expect(providerModels.length).toBeGreaterThanOrEqual(2);
      expect(providerModels.some((m) => m.capabilityTier === 'flagship')).toBe(
        true,
      );
      expect(providerModels.some((m) => m.capabilityTier === 'smallest')).toBe(
        true,
      );
    }
  });

  it('includes official sourceUrl and verifiedAt date for every model', () => {
    for (const model of listAllModels()) {
      expect(model.sourceUrl).toMatch(/^https:\/\//);
      expect(model.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(model.pricingNotes.length).toBeGreaterThan(10);
    }
  });

  it('looks up individual models by exact modelId', () => {
    const astra = getModelById('gpt-6.3-astra');
    expect(astra?.provider).toBe('openai');
    expect(astra?.inputCostPer1M).toBe(8.0);
    expect(astra?.longContextPolicy?.kind).toBe('tiered_verified');
    expect(astra?.longContextPolicy?.thresholdInputTokens).toBe(272_000);
    expect(getModelById('non-existent-model')).toBeUndefined();
  });

  it('records verified Together AI Qwen4 Max rates, DeepSeek-V4.1-Flash-1214 metadata, Haiku 100K threshold, and Gemini 3.8 Flash promo expiry', () => {
    const qwen4Max = getModelById('Qwen/Qwen4-Max');
    expect(qwen4Max?.inputCostPer1M).toBe(1.5);
    expect(qwen4Max?.outputCostPer1M).toBe(4.5);
    expect(qwen4Max?.cachedInputCostPer1M).toBe(0.075);
    expect(qwen4Max?.sourceUrl).toBe('https://www.together.ai/pricing');

    const deepseekFlash = getModelById('deepseek-flash');
    expect(deepseekFlash?.displayName).toBe('DeepSeek-V4.1-Flash-1214');
    expect(deepseekFlash?.pricingNotes).toContain('Chinese public holidays');

    const haiku = getModelById('claude-haiku-5-5');
    expect(haiku?.longContextPolicy?.kind).toBe('tiered_verified');
    expect(haiku?.longContextPolicy?.thresholdInputTokens).toBe(100_000);

    const geminiFlash = getModelById('gemini-3.8-flash');
    expect(geminiFlash?.promotionalPricing).toEqual(
      expect.objectContaining({
        promotionalInputCostPer1M: 0.75,
        promotionalOutputCostPer1M: 3.75,
        promotionalCachedInputCostPer1M: 0.075,
        promotionalBatchInputCostPer1M: 0.375,
        promotionalBatchOutputCostPer1M: 1.875,
        promotionalExpiresAt: '2026-12-31',
        postExpiryEffectiveAt: '2027-01-01',
        postExpiryInputCostPer1M: 1.5,
        postExpiryOutputCostPer1M: 7.5,
        postExpiryCachedInputCostPer1M: 0.15,
        postExpiryBatchInputCostPer1M: 0.75,
        postExpiryBatchOutputCostPer1M: 3.75,
      }),
    );
  });
});
```

## 8. `PRICING_SOURCES.md`

````markdown
# Pricing Sources

All token prices below are expressed in **USD per 1M tokens** and represent a **dated pricing snapshot verified on 2026-12-16** directly from official provider pricing documentation. Because providers update promotional rates and context tiers over time, this catalogue must be refreshed before time-bound promotional periods expire (specifically **Google Gemini 3.8 Flash** before **2027-01-01**). Where a provider does not publish or support a rate (or where a context-threshold rate is unverified), that capability is marked **unavailable / unverified** rather than guessed.

> **Assumed Discount Note (Not a Public Provider Price):** Meterline's **20% committed-capacity discount** is an assumed platform scenario specified by the Meterline product brief (`0.20` off remaining list-price spend after public optimizations). It is **not** a published rate from OpenAI, Anthropic, Google, Mistral, DeepSeek, or Together AI.

---

## OpenAI
- `gpt-6.3-astra` (GPT-6.3 Astra — flagship):
  - Standard (<=272,000 input tokens): input $8.00 / output $40.00 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Prompt caching (<=272,000 input tokens): write (30m TTL) $10.00 (12-hr TTL $20.00) / read $0.40 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Batch API (<=272,000 input tokens, 50% off): input $4.00 / output $20.00 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Long-context tier (>272,000 input tokens, applies to whole request): input $16.00 / output $60.00 / cache read $0.80 / 30m cache write $20.00 (12-hr TTL $40.00) per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Long-context Batch API (>272,000 input tokens): unavailable / not separately verified in catalogue.
- `gpt-6.2-sol` (GPT-6.2 Sol — mid-tier):
  - Standard (<=272,000 input tokens): input $2.00 / output $10.00 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Prompt caching (<=272,000 input tokens): write (30m TTL) $2.50 / read $0.10 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Batch API (50% off): input $1.00 / output $5.00 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Long-context tier (>272,000 input tokens): unverified — requests >272K trigger `needs_review_unverified_long_context` and withhold savings.
- `gpt-6.1-terra` (GPT-6.1 Terra — mid-tier):
  - Standard (<=272,000 input tokens): input $1.00 / output $5.00 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Prompt caching (<=272,000 input tokens): write (30m TTL) $1.25 / read $0.05 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Batch API (50% off): input $0.50 / output $2.50 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Long-context tier (>272,000 input tokens): unverified — requests >272K trigger `needs_review_unverified_long_context` and withhold savings.
- `gpt-6-luna` (GPT-6 Luna — smallest):
  - Standard (<=272,000 input tokens): input $0.10 / output $0.50 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Prompt caching (<=272,000 input tokens): write (30m TTL) $0.125 / read $0.01 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Batch API (50% off): input $0.05 / output $0.25 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Long-context tier (>272,000 input tokens): unverified — requests >272K trigger `needs_review_unverified_long_context` and withhold savings.

---

## Anthropic
- `claude-fable-5-2` (Claude Fable 5.2 — flagship): input $8.00 / output $40.00 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Prompt caching: write (5m TTL) $10.00 / read $0.20 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Batch API (50% off): input $4.00 / output $20.00 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Notes: 1-hr TTL cache write is $16.00/1M (2x base input). US-only `inference_geo` adds a 1.1x multiplier.
- `claude-opus-5-5` (Claude Opus 5.5 — flagship): input $4.00 / output $20.00 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Prompt caching: write (5m TTL) $5.00 / read $0.20 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Batch API (50% off): input $2.00 / output $10.00 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
- `claude-sonnet-5-5` (Claude Sonnet 5.5 — mid-tier): input $2.00 / output $10.00 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Prompt caching: write (5m TTL) $2.50 / read $0.10 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Batch API (50% off): input $1.00 / output $5.00 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
- `claude-haiku-5-5` (Claude Haiku 5.5 — smallest):
  - Standard (<=100,000 input tokens): input $0.10 / output $0.50 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Prompt caching (<=100,000 input tokens): write (5m TTL) $0.125 (1-hr TTL $0.20) / read $0.01 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Batch API (<=100,000 input tokens, 50% off): input $0.05 / output $0.25 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Long-context tier (>100,000 input tokens, applies to whole request): input $0.50 / output $2.50 / cache read $0.05 / 5m cache write $0.625 (1-hr TTL $1.00) per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Long-context Batch API (>100,000 input tokens): unavailable / not separately verified in catalogue.

---

## Google Gemini
- `gemini-4-carbon` (Gemini 4 Carbon — flagship): input $4.00 / output $20.00 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (implicit caching active without separate write fee; 1.25x write surcharge scheduled Jan 12, 2027) / read $0.20 per 1M tokens (95% discount) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Batch API (50% off): input $2.00 / output $10.00 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
- `gemini-4-neon` (Gemini 4 Neon — mid-tier): input $3.00 / output $15.00 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (no current write surcharge) / read $0.15 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Batch API (50% off): input $1.50 / output $7.50 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
- `gemini-4-hydrogen` (Gemini 4 Hydrogen — mid-tier): input $1.50 / output $7.50 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (no current write surcharge) / read $0.075 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.75 / output $3.75 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
- `gemini-3.8-flash` (Gemini 3.8 Flash — mid-tier, time-sensitive promotional snapshot):
  - Current promotional Paid Tier (through December 31, 2026): input $0.75 / output $3.75 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Standard Paid Tier (effective January 1, 2027): input $1.50 / output $7.50 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Prompt caching: write unavailable / read $0.075 per 1M tokens through 2026-12-31 ($0.15 per 1M tokens from 2027-01-01; 90% discount) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.375 / output $1.875 per 1M tokens through 2026-12-31 ($0.75 / $3.75 per 1M tokens from 2027-01-01) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Notes: Engine switches deterministically between promotional and post-expiry rates via the injected `pricingAsOf` option (default snapshot `2026-12-16`; no wall-clock `Date.now()` inside calculations). Output includes thinking tokens.
- `gemini-3.5-flash-lite` (Gemini 3.5 Flash-Lite — smallest): input $0.30 / output $2.50 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Prompt caching: write unavailable / read $0.03 per 1M tokens (90% discount) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.15 / output $1.25 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16

---

## Mistral
- `mistral-large-4` (`mistral-large-latest` — flagship): input $0.70 / output $2.10 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (not published) / read $0.07 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.35 / output $1.05 per 1M tokens — https://docs.mistral.ai/getting-started/models — checked 2026-12-16
  - Notes: Regional EU/US inference endpoints add ~10%.
- `mistral-small-4` (`mistral-small-latest` — mid-tier): input $0.15 / output $0.60 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
  - Prompt caching: unavailable (exact cached input rate is not explicitly published in the verified rate card) — https://mistral.ai/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.075 / output $0.30 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
- `ministral-3-14b` (Ministral 3 14B — mid-tier): input $0.20 / output $0.20 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
  - Prompt caching: unavailable (not published in verified rate card) — https://mistral.ai/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.10 / output $0.10 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
- `ministral-3-3b` (Ministral 3 3B — smallest): input $0.10 / output $0.10 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
  - Prompt caching: unavailable (not published in verified rate card) — https://mistral.ai/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.05 / output $0.05 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16

---

## DeepSeek
- `deepseek-v4-pro` (served by `DeepSeek-V4-Pro-0813` — flagship, Peak baseline): input $1.32 / output $3.96 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (automatic prefix caching with no write fee) / read $0.044 per 1M tokens (Peak) — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-16
  - Batch API: unavailable (DeepSeek does not publish a separate Batch API discount; instead offers 50% lower Off-Peak pricing at $0.66 input / $1.98 output / $0.022 cache hit). Peak hours are 01:00–04:00 and 06:00–10:00 UTC Monday–Friday **excluding Chinese public holidays**; all other hours, weekends, and Chinese public holidays are Off-Peak — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-16
- `deepseek-flash` (served by `DeepSeek-V4.1-Flash-1214` — smallest/economical, Peak baseline): input $0.30 / output $1.20 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (automatic prefix caching with no write fee) / read $0.006 per 1M tokens (Peak) — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-16
  - Batch API: unavailable (Off-Peak rate is 50% lower at $0.15 input / $0.60 output / $0.003 cache hit). Peak hours are 01:00–04:00 and 06:00–10:00 UTC Monday–Friday **excluding Chinese public holidays**; all other hours, weekends, and Chinese public holidays are Off-Peak — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-16
  - Notes: DeepSeek officially retired legacy `deepseek-chat` and `deepseek-reasoner` aliases and currently publishes only two active first-party API models (`deepseek-v4-pro` and `deepseek-flash`). Meterline does not invent a third DeepSeek model.

---

## Together AI (Hosted Open-Weight Provider)
- `Qwen/Qwen4-Max` (flagship): input $1.50 / output $4.50 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (shared fleet automatic prefix cache) / read $0.075 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-16
  - Batch API: unavailable (Together AI's 50% batch discount applies only to designated audio models, not serverless chat LLMs) — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
- `Qwen/Qwen3.7-Plus` (mid-tier): input $0.32 / output $1.28 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-16
  - Prompt caching: unavailable (not explicitly published in verified docs) — https://www.together.ai/pricing — checked 2026-12-16
  - Batch API: unavailable (50% discount restricted to designated audio models) — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
- `Qwen/Qwen3.5-9B` (smallest): input $0.17 / output $0.25 per 1M tokens — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
  - Prompt caching: unavailable (not explicitly published) — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
  - Batch API: unavailable (50% discount restricted to designated audio models) — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
- `meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo` (smallest): input $0.18 / output $0.18 per 1M tokens — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
  - Prompt caching: unavailable (Together AI documentation states prompt caching is not supported on this model) — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
  - Batch API: unavailable (50% discount restricted to designated audio models) — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
````

## 9. `MODEL_TIERS.md`

````markdown
# Model Quality Tiers & Task Suitability

Meterline refuses to recommend a cheaper model solely because its per-token price is lower. Every model in `packages/shared/src/pricing/catalog.ts` is assigned an explicit **per-task suitability tier** across all six workload task types:

- **`frontier`**: Best-in-class reasoning, coding, and complex multi-step reliability. Eligible for all three quality requirements (`must_stay_frontier`, `good_enough`, `cheapest_that_works`).
- **`strong`**: High-competence production tier suitable for most commercial workloads with minor headroom trade-offs on the hardest edge cases. Eligible for `good_enough` and `cheapest_that_works`.
- **`economy`**: Fast, low-cost tier suited to high-volume, bounded, or straightforward tasks. Eligible **only** for `cheapest_that_works`.
- **`unsuitable`**: Never recommended for that task type—even under `cheapest_that_works`—because failure modes (hallucinated tool arguments, truncated code diffs, instruction drift) outweigh token savings.

---

## Quality Requirement Rules

1. **`must_stay_frontier`** — Only `frontier` models for the selected task type may be recommended. Small-model easy-traffic routing is **disabled**.
2. **`good_enough`** — `frontier` and `strong` models for the selected task type may be recommended; up to 40% (default configurable) of easy requests may route to a suitable `strong` or `frontier` model (never `economy`).
3. **`cheapest_that_works`** — `frontier`, `strong`, and `economy` models may be recommended, while `unsuitable` models are strictly blocked.

---

## A. Verified Benchmark & Provider Documentation Findings (Checked 2026-12-16)

Only figures directly observed in official model documentation or public leaderboards are listed here:

1. **Artificial Analysis Intelligence Index & Cost-per-Task** — https://artificialanalysis.ai/leaderboards/models
   - `gpt-6.3-astra`, `claude-opus-5-5`, and `claude-fable-5-2` anchor top intelligence tiers.
   - `gemini-4-neon`: **61.0** on the Intelligence Index (max reasoning effort).
   - `gemini-3.8-flash`: **59** on the Intelligence Index (high reasoning effort), driven by agentic and tool-use evaluations (e.g., $\tau^3$-Banking and Terminal-Bench).
   - `gpt-6.2-sol`: **~57** on the Intelligence Index (max reasoning effort), averaging ~$1.01/task with lower token verbosity than high-effort `claude-sonnet-5-5` (**~55–56**).
   - `deepseek-flash` (served as **DeepSeek-V4.1-Flash-1214**, Max configuration): up to **41** on the Intelligence Index.
   - `mistral-large-4`: **26–38** on the Intelligence Index depending on reasoning effort level.
2. **SWE-bench Pro / Multilingual & Terminal-Bench 4.x (Official Provider Docs)**
   - **OpenAI** (`https://platform.openai.com/docs/models`): `gpt-6.3-astra` scores **67.3%** on Terminal-Bench 4.1 and **89.6%** on Vals Code Migration v1.1.
   - **Anthropic** (`https://platform.claude.com/docs/en/about-claude/models/overview`): `claude-opus-5-5` scores **89.9%** on SWE-bench Pro, **93.9%** on SWE-bench Multilingual, and **~65.8%** on Terminal-Bench 4.1; `claude-sonnet-5-5` scores **81.3%** on SWE-bench Pro and **70.6%** on Terminal-Bench 4.0.
3. **Vals AI Index & GPQA Diamond** — https://www.vals.ai/
   - `gpt-6.3-astra` leads the Vals Index and Vals Science Index, closely followed by `claude-fable-5-2` and `gemini-4-neon`.
   - `gpt-6.2-sol` scores **96.0%** on GPQA Diamond (non-tool setting).
4. **LMArena (Chatbot Arena)** — https://lmarena.ai/
   - Human-preference Elo rankings informing `chat` and general instruction-following placements.
5. **Official Provider Model Documentation**
   - OpenAI Models: https://platform.openai.com/docs/models
   - Anthropic Models: https://platform.claude.com/docs/en/about-claude/models/overview
   - Google Gemini Models (`gemini-3.8-flash` documented as an agentic workhorse with configurable thinking levels, code execution, computer use, and function calling): https://ai.google.dev/gemini-api/docs/models & https://ai.google.dev/gemini-api/docs/pricing
   - Mistral Models: https://docs.mistral.ai/getting-started/models
   - DeepSeek Models & Pricing: https://api-docs.deepseek.com/quick_start/pricing
   - Together AI Serverless Models: https://docs.together.ai/docs/serverless-models

---

## B. Meterline Conservative Internal Suitability Judgments

Where standardized public per-task benchmarks are missing (such as domain-specific `summarisation`, enterprise `rag_qa`, strict-JSON `classification_extraction`, and small open-weight edge models), Meterline assigns **conservative operational heuristics** that require workload-specific evaluation before production cutover. **No missing benchmark scores are fabricated or extrapolated.**

### Task-by-Task Tier Matrix

| Model ID | Chat | Classification / Extraction | Summarisation | Code Gen | RAG / Q&A | Agentic / Multi-step |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `gpt-6.3-astra` | frontier | frontier | frontier | frontier | frontier | frontier |
| `gpt-6.2-sol` | frontier | frontier | frontier | strong | frontier | strong |
| `gpt-6.1-terra` | strong | strong | strong | strong | strong | strong |
| `gpt-6-luna` | economy | strong | economy | economy | economy | economy |
| `claude-fable-5-2` | frontier | frontier | frontier | frontier | frontier | frontier |
| `claude-opus-5-5` | frontier | frontier | frontier | frontier | frontier | frontier |
| `claude-sonnet-5-5` | frontier | frontier | frontier | frontier | frontier | strong |
| `claude-haiku-5-5` | economy | strong | economy | economy | economy | economy |
| `gemini-4-carbon` | frontier | frontier | frontier | frontier | frontier | frontier |
| `gemini-4-neon` | frontier | frontier | frontier | strong | frontier | frontier |
| `gemini-4-hydrogen` | strong | strong | strong | strong | strong | strong |
| `gemini-3.8-flash` | strong | strong | strong | economy | strong | economy |
| `gemini-3.5-flash-lite` | economy | economy | economy | economy | economy | **unsuitable** |
| `mistral-large-4` | strong | strong | strong | strong | strong | strong |
| `mistral-small-4` | economy | strong | economy | economy | economy | economy |
| `ministral-3-14b` | economy | economy | economy | economy | economy | **unsuitable** |
| `ministral-3-3b` | economy | economy | economy | **unsuitable** | economy | **unsuitable** |
| `deepseek-v4-pro` | strong | strong | strong | strong | strong | strong |
| `deepseek-flash` (`DeepSeek-V4.1-Flash-1214`) | strong | strong | strong | strong | strong | economy |
| `Qwen/Qwen4-Max` | strong | strong | strong | strong | strong | strong |
| `Qwen/Qwen3.7-Plus` | economy | strong | economy | economy | economy | economy |
| `Qwen/Qwen3.5-9B` | economy | economy | economy | economy | economy | **unsuitable** |
| `meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo` | economy | economy | economy | **unsuitable** | economy | **unsuitable** |

---

## Tier Rationale & Judgment Notes

1. **Gemini 3.8 Flash (`code_generation` & `agentic_multi_step` — Retained Conservative `economy`)**:
   - **Benchmark & Official Evidence**: Google's documentation (`https://ai.google.dev/gemini-api/docs/models`) positions `gemini-3.8-flash` as an "agentic workhorse" with configurable thinking levels, computer use, and code execution, and Artificial Analysis (`https://artificialanalysis.ai/leaderboards/models`) records **59** on the Intelligence Index at high reasoning effort.
   - **Conservative Judgment**: Meterline retains `economy` (rather than upgrading to `strong`/`frontier`) for `code_generation` and `agentic_multi_step` because: (a) achieving peak agentic scores requires high thinking effort, which increases billed thinking/output tokens (`$3.75/1M` promotional, rising to `$7.50/1M` on `2027-01-01`), and (b) public multi-file SWE-bench Pro parity against `claude-opus-5-5` (`89.9%`) or `claude-sonnet-5-5` (`81.3%`) is not established at default low-latency thinking settings. Teams should run a workload-specific evaluation before promoting it to `strong` in production.
2. **Claude Sonnet 5.5 (`code_generation` vs. `agentic_multi_step`)**:
   - `claude-sonnet-5-5` achieves `81.3%` on SWE-bench Pro (`frontier` for single-turn `code_generation`), while Artificial Analysis observes high token verbosity/cost-per-task at maximum effort; Meterline conservatively places it in `strong` for long-horizon `agentic_multi_step`, reserving `frontier` for `claude-opus-5-5`, `claude-fable-5-2`, `gpt-6.3-astra`, `gemini-4-carbon`, and `gemini-4-neon`.
3. **DeepSeek-V4.1-Flash-1214 (`deepseek-flash`)**:
   - Despite a mid-pack Intelligence Index ceiling (`41` Max on Artificial Analysis), `deepseek-flash` is engineered for high-volume coding and RAG workflows at `$0.30/$1.20` Peak (`$0.15/$0.60` Off-Peak). Meterline places it in `strong` for `chat`/`classification_extraction`/`summarisation`/`code_generation`/`rag_qa` as a conservative heuristic requiring repo-level validation, and `economy` for `agentic_multi_step` where multi-turn tool-recovery evidence is thinner than `deepseek-v4-pro`.
4. **Heuristic Placements Lacking Task-Specific Public Leaderboards**:
   - `classification_extraction` (`gpt-6-luna`, `claude-haiku-5-5`, `mistral-small-4`, `Qwen/Qwen3.7-Plus` in `strong`), `summarisation`, `rag_qa`, and small open-weight tiers (`ministral-3-14b`, `ministral-3-3b`, `Qwen/Qwen3.5-9B`, `Meta-Llama-3.1-8B-Instruct-Turbo`, `gemini-3.5-flash-lite`) lack standardized per-task public leaderboard breakdowns and are **heuristics requiring workload-specific evaluation**.
   - Ultra-compact models (`ministral-3-3b`, `Meta-Llama-3.1-8B-Instruct-Turbo`, `Qwen/Qwen3.5-9B`, `gemini-3.5-flash-lite`) are marked **`unsuitable`** for `agentic_multi_step` (and `3B`/`8B` for `code_generation`) because tool-argument and syntax errors compound across multi-step loops.
5. **Why Benchmark Scores Do Not Guarantee Identical Real-World Performance**:
   - **Thinking/reasoning token inflation**: High-effort modes emit hidden reasoning tokens billed at output rates, inverting per-1M list comparisons.
   - **Harness & prompt sensitivity**: Coding and agentic scores depend heavily on tool scaffolding and retry harnesses.
   - **Domain & format drift**: Enterprise terminology, multilingual prompts, and strict JSON schemas diverge from academic benchmarks like GPQA Diamond.
   - **Context cliffs**: `claude-haiku-5-5` (>100K) and `gpt-6.3-astra` (>272K) shift pricing tiers and recall characteristics at long contexts.
6. **Recommendations Avoided Under Strict Quality (`must_stay_frontier`)**:
   - When `must_stay_frontier` is selected, Meterline blocks **all** `strong`, `economy`, and `unsuitable` downgrades and disables small-model easy-traffic routing.
````

## 10. `ARCHITECTURE.md` (Relevant Calculation & Limitation Sections)

````markdown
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
