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
