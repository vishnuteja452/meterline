import {
  ProviderSchema,
  QualityRequirementSchema,
  TaskTypeSchema,
  getModelById,
  getModelsByProvider,
} from '@meterline/shared';
import { z } from 'zod';
import type {
  OptimizationAssumptionsForm,
  WorkloadFormRow,
} from '../types/workload.js';
import {
  createDefaultAssumptionsForm,
  createDefaultWorkloadRow,
} from './validation.js';

export const WORKLOAD_STORAGE_KEY = 'meterline.workloads.v1' as const;

const StoredWorkloadRowSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().max(120),
  provider: ProviderSchema,
  modelId: z.string().max(120),
  monthlyRequests: z.string().max(40),
  averageInputTokens: z.string().max(40),
  averageOutputTokens: z.string().max(40),
  taskType: TaskTypeSchema,
  qualityRequirement: QualityRequirementSchema,
  repeatedPrefixPercent: z.string().max(20),
  batchEligiblePercent: z.string().max(20),
  aboveThresholdPercent: z.string().max(20).optional().default(''),
});

const StoredAssumptionsSchema = z.object({
  pricingAsOf: z.string().max(20),
  routingEasyPercent: z.string().max(20),
  cacheHitPercent: z.string().max(20),
  assumeUniformRequestLengths: z.boolean(),
});

const StoredStateEnvelopeSchema = z.object({
  version: z.literal(1),
  workloads: z.array(StoredWorkloadRowSchema).max(25),
  assumptions: StoredAssumptionsSchema,
});

export interface LoadedWorkspaceState {
  workloads: WorkloadFormRow[];
  assumptions: OptimizationAssumptionsForm;
  recoveredFromCorruptStorage: boolean;
}

function sanitizeRestoredRow(row: z.infer<typeof StoredWorkloadRowSchema>): WorkloadFormRow {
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
    const parsed = StoredStateEnvelopeSchema.safeParse(parsedJson);
    if (!parsed.success) {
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
      workloads: parsed.data.workloads.map(sanitizeRestoredRow),
      assumptions: parsed.data.assumptions,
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
    const payload = StoredStateEnvelopeSchema.parse({
      version: 1,
      workloads: workloads.slice(0, 25),
      assumptions,
    });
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
