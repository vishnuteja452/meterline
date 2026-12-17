import {
  DEFAULT_OPTIMIZATION_ASSUMPTIONS,
  DEFAULT_PRICING_AS_OF,
  OptimizationAssumptionsSchema,
  PricingAsOfDateSchema,
  WorkloadLineInputSchema,
  getModelById,
  getModelsByProvider,
  type IntakeWorkloadDraft,
  type OptimizationAssumptions,
  type WorkloadLineInput,
} from '@meterline/shared';
import type {
  AssumptionsFieldErrors,
  EditableIntakeDraft,
  OptimizationAssumptionsForm,
  WorkloadFieldErrors,
  WorkloadFieldKey,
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

function mapIssuePathToField(pathKey: string | number | undefined): WorkloadFieldKey {
  switch (pathKey) {
    case 'name':
      return 'name';
    case 'provider':
      return 'provider';
    case 'modelId':
      return 'modelId';
    case 'monthlyRequests':
      return 'monthlyRequests';
    case 'averageInputTokens':
      return 'averageInputTokens';
    case 'averageOutputTokens':
      return 'averageOutputTokens';
    case 'taskType':
      return 'taskType';
    case 'qualityRequirement':
      return 'qualityRequirement';
    case 'repeatedPrefixShare':
      return 'repeatedPrefixPercent';
    case 'batchEligibleShare':
      return 'batchEligiblePercent';
    case 'aboveThresholdRequestShare':
      return 'aboveThresholdPercent';
    default:
      return 'name';
  }
}

export function validateWorkloadRow(row: WorkloadFormRow): {
  validInput: WorkloadLineInput | null;
  errors: WorkloadFieldErrors;
} {
  const errors: WorkloadFieldErrors = {};

  const monthlyRequests = parseFiniteNumber(row.monthlyRequests);
  if (monthlyRequests === null) {
    errors.monthlyRequests = 'Enter a valid monthly request count (0 or higher).';
  }

  const averageInputTokens = parseFiniteNumber(row.averageInputTokens);
  if (averageInputTokens === null) {
    errors.averageInputTokens = 'Enter valid average input tokens (0 or higher).';
  }

  const averageOutputTokens = parseFiniteNumber(row.averageOutputTokens);
  if (averageOutputTokens === null) {
    errors.averageOutputTokens = 'Enter valid average output tokens (0 or higher).';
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

  const catalogModel = getModelById(row.modelId);
  const providerModels = getModelsByProvider(row.provider);
  if (!row.modelId || !catalogModel) {
    errors.modelId = 'Select a verified catalog model.';
  } else if (!providerModels.some((m) => m.modelId === row.modelId)) {
    errors.modelId = 'Selected model does not belong to the chosen provider.';
  }

  const candidatePayload = {
    id: row.id.trim() || 'workload-1',
    name: row.name,
    provider: row.provider,
    modelId: row.modelId,
    monthlyRequests: monthlyRequests ?? -1,
    averageInputTokens: averageInputTokens ?? -1,
    averageOutputTokens: averageOutputTokens ?? -1,
    taskType: row.taskType,
    qualityRequirement: row.qualityRequirement,
    repeatedPrefixShare:
      repeatedPrefixPct !== null ? repeatedPrefixPct / 100 : -1,
    batchEligibleShare: batchEligiblePct !== null ? batchEligiblePct / 100 : -1,
    ...(aboveThresholdRequestShare !== undefined
      ? { aboveThresholdRequestShare }
      : {}),
  };

  const parsed = WorkloadLineInputSchema.safeParse(candidatePayload);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = mapIssuePathToField(issue.path[0]);
      if (!errors[key]) {
        errors[key] = issue.message;
      }
    }
  }

  if (Object.keys(errors).length > 0 || !parsed.success) {
    return { validInput: null, errors };
  }

  return { validInput: parsed.data, errors: {} };
}

export function validateAssumptionsForm(form: OptimizationAssumptionsForm): {
  validAssumptions: OptimizationAssumptions | null;
  errors: AssumptionsFieldErrors;
} {
  const errors: AssumptionsFieldErrors = {};

  const dateCheck = PricingAsOfDateSchema.safeParse(form.pricingAsOf.trim());
  if (!dateCheck.success) {
    errors.pricingAsOf =
      dateCheck.error.issues[0]?.message ?? 'Enter a valid YYYY-MM-DD calendar date.';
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

  const parsed = OptimizationAssumptionsSchema.safeParse({
    pricingAsOf: form.pricingAsOf.trim(),
    routingEasyShare: (routingPct ?? 40) / 100,
    cacheHitRate: (cacheHitPct ?? 95) / 100,
    committedCapacityDiscountRate:
      DEFAULT_OPTIMIZATION_ASSUMPTIONS.committedCapacityDiscountRate,
    assumeUniformRequestLengths: form.assumeUniformRequestLengths,
  });

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (key === 'pricingAsOf' && !errors.pricingAsOf) {
        errors.pricingAsOf = issue.message;
      } else if (key === 'routingEasyShare' && !errors.routingEasyPercent) {
        errors.routingEasyPercent = issue.message;
      } else if (key === 'cacheHitRate' && !errors.cacheHitPercent) {
        errors.cacheHitPercent = issue.message;
      }
    }
    return { validAssumptions: null, errors };
  }

  return { validAssumptions: parsed.data, errors: {} };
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
