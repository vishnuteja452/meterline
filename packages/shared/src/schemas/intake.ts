import { z } from 'zod';
import {
  ProviderSchema,
  QualityRequirementSchema,
  TaskTypeSchema,
} from './pricing.js';
import { WorkloadLineInputSchema } from './workload.js';

export const INTAKE_DESCRIPTION_MAX_CHARS = 2_000 as const;

export const INTAKE_WORKLOAD_FIELDS = [
  'name',
  'provider',
  'modelId',
  'monthlyRequests',
  'averageInputTokens',
  'averageOutputTokens',
  'taskType',
  'qualityRequirement',
  'repeatedPrefixShare',
  'batchEligibleShare',
  'aboveThresholdRequestShare',
] as const;

export const IntakeFieldNameSchema = z.enum(INTAKE_WORKLOAD_FIELDS);
export type IntakeFieldName = z.infer<typeof IntakeFieldNameSchema>;

export const REQUIRED_INTAKE_FIELDS: readonly IntakeFieldName[] = [
  'name',
  'provider',
  'modelId',
  'monthlyRequests',
  'averageInputTokens',
  'averageOutputTokens',
  'taskType',
  'qualityRequirement',
  'repeatedPrefixShare',
  'batchEligibleShare',
];

export const UncertainFieldSchema = z.object({
  field: IntakeFieldNameSchema,
  reason: z.string().trim().min(1).max(300),
});
export type UncertainField = z.infer<typeof UncertainFieldSchema>;

/**
 * Raw structured shape expected from the LLM extraction step.
 * Unspecified fields must be returned as `null` rather than invented.
 */
export const LlmExtractedWorkloadItemSchema = z.object({
  name: z.string().trim().min(1).max(120).nullable(),
  provider: ProviderSchema.nullable(),
  modelId: z.string().trim().min(1).max(120).nullable(),
  monthlyRequests: z.number().finite().min(0).max(1_000_000_000).nullable(),
  averageInputTokens: z.number().finite().min(0).max(2_000_000).nullable(),
  averageOutputTokens: z.number().finite().min(0).max(500_000).nullable(),
  taskType: TaskTypeSchema.nullable(),
  qualityRequirement: QualityRequirementSchema.nullable(),
  repeatedPrefixShare: z.number().finite().min(0).max(1).nullable(),
  batchEligibleShare: z.number().finite().min(0).max(1).nullable(),
  aboveThresholdRequestShare: z.number().finite().min(0).max(1).nullable().optional(),
  missingFields: z.array(IntakeFieldNameSchema).default([]),
  inferredFields: z.array(IntakeFieldNameSchema).default([]),
  uncertainFields: z.array(UncertainFieldSchema).default([]),
  assumptions: z.array(z.string().trim().min(1).max(300)).default([]),
});

export type LlmExtractedWorkloadItem = z.infer<
  typeof LlmExtractedWorkloadItemSchema
>;

export const LlmIntakeRawResultSchema = z.object({
  workloads: z.array(LlmExtractedWorkloadItemSchema).min(1).max(25),
  globalWarnings: z.array(z.string().trim().min(1).max(300)).default([]),
});

export type LlmIntakeRawResult = z.infer<typeof LlmIntakeRawResultSchema>;

export const IntakeRequestSchema = z.object({
  description: z
    .string({
      required_error: 'Workload description is required.',
      invalid_type_error: 'Workload description must be a string.',
    })
    .trim()
    .min(1, 'Workload description is required.')
    .max(
      INTAKE_DESCRIPTION_MAX_CHARS,
      `Workload description must not exceed ${INTAKE_DESCRIPTION_MAX_CHARS} characters.`,
    ),
});

export type IntakeRequest = z.infer<typeof IntakeRequestSchema>;

export const IntakeWorkloadDraftSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(120).nullable(),
  provider: ProviderSchema.nullable(),
  modelId: z.string().trim().min(1).max(120).nullable(),
  monthlyRequests: z.number().finite().min(0).max(1_000_000_000).nullable(),
  averageInputTokens: z.number().finite().min(0).max(2_000_000).nullable(),
  averageOutputTokens: z.number().finite().min(0).max(500_000).nullable(),
  taskType: TaskTypeSchema.nullable(),
  qualityRequirement: QualityRequirementSchema.nullable(),
  repeatedPrefixShare: z.number().finite().min(0).max(1).nullable(),
  batchEligibleShare: z.number().finite().min(0).max(1).nullable(),
  aboveThresholdRequestShare: z.number().finite().min(0).max(1).nullable(),
  missingFields: z.array(IntakeFieldNameSchema),
  inferredFields: z.array(IntakeFieldNameSchema),
  uncertainFields: z.array(UncertainFieldSchema),
  assumptions: z.array(z.string().trim().min(1).max(300)),
  readyForCalculation: z.boolean(),
});

export type IntakeWorkloadDraft = z.infer<typeof IntakeWorkloadDraftSchema>;

export const IntakeResponseSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  promptVersion: z.string().min(1),
  workloads: z.array(IntakeWorkloadDraftSchema).min(1).max(25),
  warnings: z.array(z.string()),
  readyForCalculation: z.boolean(),
  reviewRequired: z.literal(true),
});

export type IntakeResponse = z.infer<typeof IntakeResponseSchema>;

/**
 * API schema for POST /api/calculate accepting either `{ workloads: [...] }`
 * or a single `{ workload: {...} }` plus optional `assumptions` and `pricingAsOf`.
 */
export function buildReadyWorkloadCandidate(draft: IntakeWorkloadDraft) {
  return WorkloadLineInputSchema.safeParse({
    id: draft.id,
    name: draft.name,
    provider: draft.provider,
    modelId: draft.modelId,
    monthlyRequests: draft.monthlyRequests,
    averageInputTokens: draft.averageInputTokens,
    averageOutputTokens: draft.averageOutputTokens,
    taskType: draft.taskType,
    qualityRequirement: draft.qualityRequirement,
    repeatedPrefixShare: draft.repeatedPrefixShare,
    batchEligibleShare: draft.batchEligibleShare,
    ...(draft.aboveThresholdRequestShare !== null
      ? { aboveThresholdRequestShare: draft.aboveThresholdRequestShare }
      : {}),
  });
}
