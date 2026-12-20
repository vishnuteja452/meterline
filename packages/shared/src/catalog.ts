import {
  PRICING_CATALOG_VERSION,
  PRICING_VERIFIED_DATE,
  RAW_PRICING_MODELS,
} from './pricing/catalogModels.js';
import type { ModelPricingEntry } from './schemas/pricing.js';
import type { SupportedProvider } from './constants.js';

export {
  CAPABILITY_TIERS,
  DEFAULT_OPTIMIZATION_ASSUMPTIONS,
  DEFAULT_PRICING_AS_OF,
  QUALITY_REQUIREMENTS,
  SUPPORTED_PROVIDERS,
  TASK_SUITABILITY_TIERS,
  TASK_TYPES,
  VERIFICATION_STATUSES,
  isValidCalendarDate,
} from './constants.js';
export type {
  CapabilityTier,
  QualityRequirement,
  SupportedProvider,
  TaskSuitabilityTier,
  TaskType,
  VerificationStatus,
} from './constants.js';
export {
  PRICING_CATALOG_VERSION,
  PRICING_VERIFIED_DATE,
  RAW_PRICING_MODELS,
};

export function listAllModels(): readonly ModelPricingEntry[] {
  return RAW_PRICING_MODELS;
}

export function getModelsByProvider(
  provider: SupportedProvider,
): ModelPricingEntry[] {
  return RAW_PRICING_MODELS.filter((m) => m.provider === provider);
}

export function getModelById(modelId: string): ModelPricingEntry | undefined {
  return RAW_PRICING_MODELS.find((m) => m.modelId === modelId);
}
