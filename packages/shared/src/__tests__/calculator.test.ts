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
  isValidCalendarDate,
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
