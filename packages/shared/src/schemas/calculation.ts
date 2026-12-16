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
