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
  isValidCalendarDate,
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
