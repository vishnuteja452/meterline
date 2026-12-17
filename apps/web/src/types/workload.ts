import type {
  IntakeFieldName,
  QualityRequirement,
  SupportedProvider,
  TaskType,
  UncertainField,
} from '@meterline/shared';

export interface WorkloadFormRow {
  id: string;
  name: string;
  provider: SupportedProvider;
  modelId: string;
  monthlyRequests: string;
  averageInputTokens: string;
  averageOutputTokens: string;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  repeatedPrefixPercent: string;
  batchEligiblePercent: string;
  aboveThresholdPercent: string;
}

export interface EditableIntakeDraft {
  id: string;
  name: string;
  provider: SupportedProvider | '';
  modelId: string;
  monthlyRequests: string;
  averageInputTokens: string;
  averageOutputTokens: string;
  taskType: TaskType | '';
  qualityRequirement: QualityRequirement | '';
  repeatedPrefixPercent: string;
  batchEligiblePercent: string;
  aboveThresholdPercent: string;
  missingFields: IntakeFieldName[];
  inferredFields: IntakeFieldName[];
  uncertainFields: UncertainField[];
  assumptions: string[];
  modelConfirmed: boolean;
}

export interface OptimizationAssumptionsForm {
  pricingAsOf: string;
  routingEasyPercent: string;
  cacheHitPercent: string;
  assumeUniformRequestLengths: boolean;
}

export type WorkloadFieldKey =
  | 'name'
  | 'provider'
  | 'modelId'
  | 'monthlyRequests'
  | 'averageInputTokens'
  | 'averageOutputTokens'
  | 'taskType'
  | 'qualityRequirement'
  | 'repeatedPrefixPercent'
  | 'batchEligiblePercent'
  | 'aboveThresholdPercent';

export type WorkloadFieldErrors = Partial<Record<WorkloadFieldKey, string>>;

export type AssumptionsFieldKey =
  | 'pricingAsOf'
  | 'routingEasyPercent'
  | 'cacheHitPercent';

export type AssumptionsFieldErrors = Partial<
  Record<AssumptionsFieldKey, string>
>;
