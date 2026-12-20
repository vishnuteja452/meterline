export const SUPPORTED_PROVIDERS = [
  'openai',
  'anthropic',
  'google',
  'mistral',
  'deepseek',
  'together',
] as const;

export type SupportedProvider = (typeof SUPPORTED_PROVIDERS)[number];

export const CAPABILITY_TIERS = ['flagship', 'mid-tier', 'smallest'] as const;
export type CapabilityTier = (typeof CAPABILITY_TIERS)[number];

export const TASK_TYPES = [
  'chat',
  'classification_extraction',
  'summarisation',
  'code_generation',
  'rag_qa',
  'agentic_multi_step',
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const QUALITY_REQUIREMENTS = [
  'must_stay_frontier',
  'good_enough',
  'cheapest_that_works',
] as const;
export type QualityRequirement = (typeof QUALITY_REQUIREMENTS)[number];

export const TASK_SUITABILITY_TIERS = [
  'frontier',
  'strong',
  'economy',
  'unsuitable',
] as const;
export type TaskSuitabilityTier = (typeof TASK_SUITABILITY_TIERS)[number];

export const VERIFICATION_STATUSES = [
  'verified',
  'partial',
  'unavailable',
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const DEFAULT_PRICING_AS_OF = '2026-12-16' as const;

const ISO_DATE_CAPTURE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Validates that a string is strictly `YYYY-MM-DD` and represents a real Gregorian calendar date
 * (rejecting invalid months/days such as `2027-99-99` or non-leap-year `2026-02-29`).
 */
export function isValidCalendarDate(value: string): boolean {
  const match = ISO_DATE_CAPTURE_REGEX.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export const DEFAULT_OPTIMIZATION_ASSUMPTIONS = {
  cacheHitRate: 0.95,
  routingEasyShare: 0.4,
  committedCapacityDiscountRate: 0.2,
  pricingAsOf: DEFAULT_PRICING_AS_OF,
  assumeUniformRequestLengths: true,
} as const;
