import {
  QUALITY_REQUIREMENTS,
  SUPPORTED_PROVIDERS,
  TASK_TYPES,
  getModelById,
  getModelsByProvider,
  type QualityRequirement,
  type SupportedProvider,
  type TaskType,
} from '@meterline/shared/catalog';
import type {
  OptimizationAssumptionsForm,
  WorkloadFormRow,
} from '../types/workload.js';
import {
  createDefaultAssumptionsForm,
  createDefaultWorkloadRow,
} from './validation.js';

export const WORKLOAD_STORAGE_KEY = 'meterline.workloads.v1' as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringWithMax(value: unknown, max: number, min = 0): value is string {
  return typeof value === 'string' && value.length >= min && value.length <= max;
}

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === 'string' && (options as readonly string[]).includes(value);
}

function parseStoredRow(raw: unknown): WorkloadFormRow | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (
    !isStringWithMax(raw.id, 100, 1) ||
    !isStringWithMax(raw.name, 120) ||
    !isOneOf<SupportedProvider>(raw.provider, SUPPORTED_PROVIDERS) ||
    !isStringWithMax(raw.modelId, 120) ||
    !isStringWithMax(raw.monthlyRequests, 40) ||
    !isStringWithMax(raw.averageInputTokens, 40) ||
    !isStringWithMax(raw.averageOutputTokens, 40) ||
    !isOneOf<TaskType>(raw.taskType, TASK_TYPES) ||
    !isOneOf<QualityRequirement>(raw.qualityRequirement, QUALITY_REQUIREMENTS) ||
    !isStringWithMax(raw.repeatedPrefixPercent, 20) ||
    !isStringWithMax(raw.batchEligiblePercent, 20)
  ) {
    return null;
  }

  let aboveThresholdPercent = '';
  if (raw.aboveThresholdPercent !== undefined) {
    if (!isStringWithMax(raw.aboveThresholdPercent, 20)) {
      return null;
    }
    aboveThresholdPercent = raw.aboveThresholdPercent;
  }

  return {
    id: raw.id,
    name: raw.name,
    provider: raw.provider,
    modelId: raw.modelId,
    monthlyRequests: raw.monthlyRequests,
    averageInputTokens: raw.averageInputTokens,
    averageOutputTokens: raw.averageOutputTokens,
    taskType: raw.taskType,
    qualityRequirement: raw.qualityRequirement,
    repeatedPrefixPercent: raw.repeatedPrefixPercent,
    batchEligiblePercent: raw.batchEligiblePercent,
    aboveThresholdPercent,
  };
}

function parseStoredAssumptions(raw: unknown): OptimizationAssumptionsForm | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (
    !isStringWithMax(raw.pricingAsOf, 20) ||
    !isStringWithMax(raw.routingEasyPercent, 20) ||
    !isStringWithMax(raw.cacheHitPercent, 20) ||
    typeof raw.assumeUniformRequestLengths !== 'boolean'
  ) {
    return null;
  }

  return {
    pricingAsOf: raw.pricingAsOf,
    routingEasyPercent: raw.routingEasyPercent,
    cacheHitPercent: raw.cacheHitPercent,
    assumeUniformRequestLengths: raw.assumeUniformRequestLengths,
  };
}

function parseStoredEnvelope(
  raw: unknown,
): { version: 1; workloads: WorkloadFormRow[]; assumptions: OptimizationAssumptionsForm } | null {
  if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.workloads) || raw.workloads.length > 25) {
    return null;
  }

  const workloads: WorkloadFormRow[] = [];
  for (const item of raw.workloads) {
    const parsedRow = parseStoredRow(item);
    if (!parsedRow) {
      return null;
    }
    workloads.push(parsedRow);
  }

  const assumptions = parseStoredAssumptions(raw.assumptions);
  if (!assumptions) {
    return null;
  }

  return {
    version: 1,
    workloads,
    assumptions,
  };
}

export interface LoadedWorkspaceState {
  workloads: WorkloadFormRow[];
  assumptions: OptimizationAssumptionsForm;
  recoveredFromCorruptStorage: boolean;
}

function sanitizeRestoredRow(row: WorkloadFormRow): WorkloadFormRow {
  const model = getModelById(row.modelId);
  const providerModels = getModelsByProvider(row.provider);
  const isValidModelForProvider =
    Boolean(model) && providerModels.some((m) => m.modelId === model!.modelId);

  return {
    ...row,
    // Never silently substitute another model when a saved model ID is unknown or
    // mismatched with its provider; restore empty so validation prompts user choice.
    modelId: isValidModelForProvider ? row.modelId : '',
    aboveThresholdPercent: row.aboveThresholdPercent ?? '',
  };
}

export function loadWorkspaceState(
  storage: Pick<Storage, 'getItem' | 'removeItem'> | undefined = typeof window !==
  'undefined'
    ? window.localStorage
    : undefined,
): LoadedWorkspaceState {
  if (!storage) {
    return {
      workloads: [createDefaultWorkloadRow(1)],
      assumptions: createDefaultAssumptionsForm(),
      recoveredFromCorruptStorage: false,
    };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(WORKLOAD_STORAGE_KEY);
  } catch {
    return {
      workloads: [createDefaultWorkloadRow(1)],
      assumptions: createDefaultAssumptionsForm(),
      recoveredFromCorruptStorage: false,
    };
  }

  if (!raw) {
    return {
      workloads: [createDefaultWorkloadRow(1)],
      assumptions: createDefaultAssumptionsForm(),
      recoveredFromCorruptStorage: false,
    };
  }

  try {
    const parsedJson: unknown = JSON.parse(raw);
    const parsed = parseStoredEnvelope(parsedJson);
    if (!parsed) {
      try {
        storage.removeItem(WORKLOAD_STORAGE_KEY);
      } catch {
        // ignore storage cleanup errors
      }
      return {
        workloads: [createDefaultWorkloadRow(1)],
        assumptions: createDefaultAssumptionsForm(),
        recoveredFromCorruptStorage: true,
      };
    }

    return {
      workloads: parsed.workloads.map(sanitizeRestoredRow),
      assumptions: parsed.assumptions,
      recoveredFromCorruptStorage: false,
    };
  } catch {
    try {
      storage.removeItem(WORKLOAD_STORAGE_KEY);
    } catch {
      // ignore storage cleanup errors
    }
    return {
      workloads: [createDefaultWorkloadRow(1)],
      assumptions: createDefaultAssumptionsForm(),
      recoveredFromCorruptStorage: true,
    };
  }
}

export function saveWorkspaceState(
  workloads: readonly WorkloadFormRow[],
  assumptions: OptimizationAssumptionsForm,
  storage: Pick<Storage, 'setItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): void {
  if (!storage) {
    return;
  }

  try {
    const payload = parseStoredEnvelope({
      version: 1,
      workloads: workloads.slice(0, 25),
      assumptions,
    });
    if (!payload) {
      return;
    }
    storage.setItem(WORKLOAD_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota / private-browsing storage errors cleanly
  }
}

export function clearWorkspaceState(
  storage: Pick<Storage, 'removeItem'> | undefined = typeof window !==
  'undefined'
    ? window.localStorage
    : undefined,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(WORKLOAD_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors cleanly
  }
}
