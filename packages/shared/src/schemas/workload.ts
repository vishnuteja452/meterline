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
