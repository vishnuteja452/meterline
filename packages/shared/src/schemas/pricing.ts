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
