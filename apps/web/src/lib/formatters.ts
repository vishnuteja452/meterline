import type {
  PricingAccuracy,
  PricingCondition,
  QualityRequirement,
  SupportedProvider,
  TaskSuitabilityTier,
  TaskType,
} from '@meterline/shared';

const USD_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const USD_COMPACT_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const NUMBER_FORMATTER = new Intl.NumberFormat('en-US');

export function formatUsd(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '$0.00';
  }
  return USD_FORMATTER.format(amount);
}

export function formatUsdCompact(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '$0';
  }
  if (Math.abs(amount) < 100 && Math.abs(amount) > 0) {
    return USD_FORMATTER.format(amount);
  }
  return USD_COMPACT_FORMATTER.format(amount);
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  return NUMBER_FORMATTER.format(value);
}

export function formatPercent(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) {
    return '0%';
  }
  return `${value.toFixed(decimals)}%`;
}

export const PROVIDER_LABELS: Record<SupportedProvider, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google Gemini',
  mistral: 'Mistral',
  deepseek: 'DeepSeek',
  together: 'Together AI',
};

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  chat: 'Chat / Assistant',
  classification_extraction: 'Classification / Extraction',
  summarisation: 'Summarisation',
  code_generation: 'Code Generation',
  rag_qa: 'RAG / Q&A',
  agentic_multi_step: 'Agentic / Multi-Step',
};

export const QUALITY_REQUIREMENT_LABELS: Record<QualityRequirement, string> = {
  must_stay_frontier: 'Must stay frontier',
  good_enough: 'Good enough is fine',
  cheapest_that_works: 'Cheapest that works',
};

export const SUITABILITY_TIER_LABELS: Record<TaskSuitabilityTier, string> = {
  frontier: 'Frontier',
  strong: 'Strong',
  economy: 'Economy',
  unsuitable: 'Unsuitable',
};

export const PRICING_ACCURACY_META: Record<
  PricingAccuracy,
  { label: string; tone: 'verified' | 'estimate' | 'withheld' }
> = {
  verified_request_level: {
    label: 'Verified Request-Level Rates',
    tone: 'verified',
  },
  estimate_explicit_threshold_split: {
    label: 'Estimated (Explicit Context Split)',
    tone: 'estimate',
  },
  estimate_uniform_assumption: {
    label: 'Estimated (Uniform Length Assumption)',
    tone: 'estimate',
  },
  withheld_unverified_pricing: {
    label: 'Withheld (Unverified Long-Context Rates)',
    tone: 'withheld',
  },
  withheld_missing_distribution: {
    label: 'Withheld (Context Split Required)',
    tone: 'withheld',
  },
};

export const PRICING_CONDITION_LABELS: Record<PricingCondition, string> = {
  verified: 'Published List Rates',
  verified_long_context_tier: 'Long-Context Tier Rates',
  needs_review_unverified_long_context: 'Needs Review (Unverified Long-Context)',
  needs_review_missing_distribution: 'Needs Review (Distribution Needed)',
};
