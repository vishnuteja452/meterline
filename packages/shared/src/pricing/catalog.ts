import {
  PricingCatalogSchema,
  type ModelPricingEntry,
  type PricingCatalog,
  type SupportedProvider,
} from '../schemas/pricing.js';
import {
  PRICING_CATALOG_VERSION,
  PRICING_VERIFIED_DATE,
  RAW_PRICING_MODELS,
} from './catalogModels.js';

export { PRICING_CATALOG_VERSION, PRICING_VERIFIED_DATE };

export const PRICING_CATALOG: PricingCatalog = PricingCatalogSchema.parse({
  version: PRICING_CATALOG_VERSION,
  lastVerifiedAt: PRICING_VERIFIED_DATE,
  models: RAW_PRICING_MODELS,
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
