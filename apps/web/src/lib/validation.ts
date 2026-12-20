import {
  DEFAULT_OPTIMIZATION_ASSUMPTIONS,
  DEFAULT_PRICING_AS_OF,
  QUALITY_REQUIREMENTS,
  SUPPORTED_PROVIDERS,
  TASK_TYPES,
  getModelById,
  getModelsByProvider,
  isValidCalendarDate,
} from '@meterline/shared/catalog';
import type {
  IntakeWorkloadDraft,
  OptimizationAssumptions,
  WorkloadLineInput,
} from '@meterline/shared';
import type {
  AssumptionsFieldErrors,
  EditableIntakeDraft,
  OptimizationAssumptionsForm,
  WorkloadFieldErrors,
  WorkloadFormRow,
} from '../types/workload.js';

export function createDefaultWorkloadRow(index = 1): WorkloadFormRow {
  return {
    id: `workload-${index}-${Date.now()}`,
    name: index === 1 ? 'Customer Support Chat' : `Workload ${index}`,
    provider: 'openai',
    modelId: 'gpt-6.3-astra',
    monthlyRequests: '100000',
    averageInputTokens: '1200',
    averageOutputTokens: '400',
    taskType: 'chat',
    qualityRequirement: 'good_enough',
    repeatedPrefixPercent: '40',
    batchEligiblePercent: '25',
    aboveThresholdPercent: '',
  };
}

export function createDefaultAssumptionsForm(): OptimizationAssumptionsForm {
  return {
    pricingAsOf: DEFAULT_PRICING_AS_OF,
    routingEasyPercent: String(
      Math.round(DEFAULT_OPTIMIZATION_ASSUMPTIONS.routingEasyShare * 100),
    ),
    cacheHitPercent: String(
      Math.round(DEFAULT_OPTIMIZATION_ASSUMPTIONS.cacheHitRate * 100),
    ),
    assumeUniformRequestLengths:
      DEFAULT_OPTIMIZATION_ASSUMPTIONS.assumeUniformRequestLengths,
  };
}

function parseFiniteNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function isOneOf<T extends string>(value: string, options: readonly T[]): value is T {
  return (options as readonly string[]).includes(value);
}

export function validateWorkloadRow(row: WorkloadFormRow): {
  validInput: WorkloadLineInput | null;
  errors: WorkloadFieldErrors;
} {
  const errors: WorkloadFieldErrors = {};

  const trimmedName = row.name.trim();
  if (trimmedName.length === 0) {
    errors.name = 'String must contain at least 1 character(s)';
  } else if (trimmedName.length > 120) {
    errors.name = 'String must contain at most 120 character(s)';
  }

  if (!isOneOf(row.provider, SUPPORTED_PROVIDERS)) {
    errors.provider = 'Select a supported provider.';
  }

  const monthlyRequests = parseFiniteNumber(row.monthlyRequests);
  if (monthlyRequests === null || monthlyRequests < 0) {
    errors.monthlyRequests = 'Enter a valid monthly request count (0 or higher).';
  } else if (monthlyRequests > 1_000_000_000) {
    errors.monthlyRequests = 'Number must be less than or equal to 1000000000';
  }

  const averageInputTokens = parseFiniteNumber(row.averageInputTokens);
  if (averageInputTokens === null || averageInputTokens < 0) {
    errors.averageInputTokens = 'Enter valid average input tokens (0 or higher).';
  } else if (averageInputTokens > 2_000_000) {
    errors.averageInputTokens = 'Number must be less than or equal to 2000000';
  }

  const averageOutputTokens = parseFiniteNumber(row.averageOutputTokens);
  if (averageOutputTokens === null || averageOutputTokens < 0) {
    errors.averageOutputTokens = 'Enter valid average output tokens (0 or higher).';
  } else if (averageOutputTokens > 500_000) {
    errors.averageOutputTokens = 'Number must be less than or equal to 500000';
  }

  if (!isOneOf(row.taskType, TASK_TYPES)) {
    errors.taskType = 'Select a valid task type.';
  }

  if (!isOneOf(row.qualityRequirement, QUALITY_REQUIREMENTS)) {
    errors.qualityRequirement = 'Select a valid quality requirement.';
  }

  const repeatedPrefixPct = parseFiniteNumber(row.repeatedPrefixPercent);
  if (repeatedPrefixPct === null || repeatedPrefixPct < 0 || repeatedPrefixPct > 100) {
    errors.repeatedPrefixPercent = 'Enter a percentage between 0 and 100.';
  }

  const batchEligiblePct = parseFiniteNumber(row.batchEligiblePercent);
  if (batchEligiblePct === null || batchEligiblePct < 0 || batchEligiblePct > 100) {
    errors.batchEligiblePercent = 'Enter a percentage between 0 and 100.';
  }

  let aboveThresholdRequestShare: number | undefined;
  const trimmedAbove = row.aboveThresholdPercent.trim();
  if (trimmedAbove.length > 0) {
    const pct = parseFiniteNumber(trimmedAbove);
    if (pct === null || pct < 0 || pct > 100) {
      errors.aboveThresholdPercent = 'Enter a percentage between 0 and 100, or leave blank.';
    } else {
      aboveThresholdRequestShare = pct / 100;
    }
  }

  const trimmedModelId = row.modelId.trim();
  const catalogModel = getModelById(trimmedModelId);
  const providerModels = getModelsByProvider(row.provider);
  if (!trimmedModelId || trimmedModelId.length > 120 || !catalogModel) {
    errors.modelId = 'Select a verified catalog model.';
  } else if (!providerModels.some((m) => m.modelId === catalogModel.modelId)) {
    errors.modelId = 'Selected model does not belong to the chosen provider.';
  }

  if (Object.keys(errors).length > 0) {
    return { validInput: null, errors };
  }

  return {
    validInput: {
      id: (row.id.trim() || 'workload-1').slice(0, 80),
      name: trimmedName,
      provider: row.provider,
      modelId: trimmedModelId,
      monthlyRequests: monthlyRequests!,
      averageInputTokens: averageInputTokens!,
      averageOutputTokens: averageOutputTokens!,
      taskType: row.taskType,
      qualityRequirement: row.qualityRequirement,
      repeatedPrefixShare: repeatedPrefixPct! / 100,
      batchEligibleShare: batchEligiblePct! / 100,
      ...(aboveThresholdRequestShare !== undefined
        ? { aboveThresholdRequestShare }
        : {}),
    },
    errors: {},
  };
}

export function validateAssumptionsForm(form: OptimizationAssumptionsForm): {
  validAssumptions: OptimizationAssumptions | null;
  errors: AssumptionsFieldErrors;
} {
  const errors: AssumptionsFieldErrors = {};

  const trimmedDate = form.pricingAsOf.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
    errors.pricingAsOf = 'Date must use YYYY-MM-DD format.';
  } else if (!isValidCalendarDate(trimmedDate)) {
    errors.pricingAsOf = 'Invalid calendar date.';
  }

  const routingPct = parseFiniteNumber(form.routingEasyPercent);
  if (routingPct === null || routingPct < 0 || routingPct > 100) {
    errors.routingEasyPercent = 'Enter a routing share between 0% and 100%.';
  }

  const cacheHitPct = parseFiniteNumber(form.cacheHitPercent);
  if (cacheHitPct === null || cacheHitPct < 0 || cacheHitPct > 100) {
    errors.cacheHitPercent = 'Enter a cache hit rate between 0% and 100%.';
  }

  if (Object.keys(errors).length > 0) {
    return { validAssumptions: null, errors };
  }

  return {
    validAssumptions: {
      pricingAsOf: trimmedDate,
      routingEasyShare: (routingPct ?? 40) / 100,
      cacheHitRate: (cacheHitPct ?? 95) / 100,
      committedCapacityDiscountRate:
        DEFAULT_OPTIMIZATION_ASSUMPTIONS.committedCapacityDiscountRate,
      assumeUniformRequestLengths: form.assumeUniformRequestLengths,
    },
    errors: {},
  };
}

export function toEditableIntakeDraft(
  draft: IntakeWorkloadDraft,
): EditableIntakeDraft {
  const hasUncertainModel = draft.uncertainFields.some(
    (u) => u.field === 'modelId',
  );
  return {
    id: draft.id,
    name: draft.name ?? '',
    provider: draft.provider ?? '',
    modelId: draft.modelId ?? '',
    monthlyRequests:
      draft.monthlyRequests !== null ? String(draft.monthlyRequests) : '',
    averageInputTokens:
      draft.averageInputTokens !== null ? String(draft.averageInputTokens) : '',
    averageOutputTokens:
      draft.averageOutputTokens !== null ? String(draft.averageOutputTokens) : '',
    taskType: draft.taskType ?? '',
    qualityRequirement: draft.qualityRequirement ?? '',
    repeatedPrefixPercent:
      draft.repeatedPrefixShare !== null
        ? String(Number((draft.repeatedPrefixShare * 100).toFixed(2)))
        : '',
    batchEligiblePercent:
      draft.batchEligibleShare !== null
        ? String(Number((draft.batchEligibleShare * 100).toFixed(2)))
        : '',
    aboveThresholdPercent:
      draft.aboveThresholdRequestShare !== null
        ? String(Number((draft.aboveThresholdRequestShare * 100).toFixed(2)))
        : '',
    missingFields: draft.missingFields,
    inferredFields: draft.inferredFields,
    uncertainFields: draft.uncertainFields,
    assumptions: draft.assumptions,
    modelConfirmed: !hasUncertainModel && draft.modelId !== null,
  };
}

export function validateEditableIntakeDraft(draft: EditableIntakeDraft): {
  workloadRow: WorkloadFormRow | null;
  errors: WorkloadFieldErrors;
  needsModelConfirmation: boolean;
} {
  const errors: WorkloadFieldErrors = {};

  if (!draft.name.trim()) {
    errors.name = 'Provide a workload name.';
  }
  if (!draft.provider) {
    errors.provider = 'Select a provider.';
  }
  if (!draft.modelId) {
    errors.modelId = 'Select a verified catalog model.';
  }
  if (!draft.taskType) {
    errors.taskType = 'Select a task type.';
  }
  if (!draft.qualityRequirement) {
    errors.qualityRequirement = 'Select a quality requirement.';
  }

  const candidateRow: WorkloadFormRow = {
    id: `workload-intake-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: draft.name,
    provider: draft.provider || 'openai',
    modelId: draft.modelId,
    monthlyRequests: draft.monthlyRequests,
    averageInputTokens: draft.averageInputTokens,
    averageOutputTokens: draft.averageOutputTokens,
    taskType: draft.taskType || 'chat',
    qualityRequirement: draft.qualityRequirement || 'good_enough',
    repeatedPrefixPercent: draft.repeatedPrefixPercent,
    batchEligiblePercent: draft.batchEligiblePercent,
    aboveThresholdPercent: draft.aboveThresholdPercent,
  };

  const rowResult = validateWorkloadRow(candidateRow);
  const mergedErrors: WorkloadFieldErrors = {
    ...rowResult.errors,
    ...errors,
  };

  const hasUncertainModel = draft.uncertainFields.some(
    (u) => u.field === 'modelId',
  );
  const needsModelConfirmation = hasUncertainModel && !draft.modelConfirmed;

  if (needsModelConfirmation && !mergedErrors.modelId) {
    mergedErrors.modelId =
      'Confirm or replace the uncertain model selection before adding.';
  }

  if (
    Object.keys(mergedErrors).length > 0 ||
    !rowResult.validInput ||
    !draft.provider ||
    !draft.taskType ||
    !draft.qualityRequirement
  ) {
    return {
      workloadRow: null,
      errors: mergedErrors,
      needsModelConfirmation,
    };
  }

  return {
    workloadRow: candidateRow,
    errors: {},
    needsModelConfirmation: false,
  };
}
