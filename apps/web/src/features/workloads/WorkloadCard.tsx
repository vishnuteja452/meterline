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
import { Info, Trash2 } from 'lucide-react';
import {
  PROVIDER_LABELS,
  QUALITY_REQUIREMENT_LABELS,
  TASK_TYPE_LABELS,
} from '../../lib/formatters.js';
import type {
  WorkloadFieldErrors,
  WorkloadFormRow,
} from '../../types/workload.js';

interface WorkloadCardProps {
  row: WorkloadFormRow;
  index: number;
  errors: WorkloadFieldErrors;
  onUpdate: (id: string, patch: Partial<WorkloadFormRow>) => void;
  onRemove: (id: string) => void;
}

export function WorkloadCard({
  row,
  index,
  errors,
  onUpdate,
  onRemove,
}: WorkloadCardProps) {
  const providerModels = getModelsByProvider(row.provider);
  const selectedModel = getModelById(row.modelId);

  return (
    <article
      aria-label={`Workload line ${index + 1}: ${row.name || 'Untitled'}`}
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
            {index + 1}
          </span>
          <h3 className="text-sm font-semibold text-slate-900">
            {row.name.trim() || `Workload #${index + 1}`}
          </h3>
        </div>

        <button
          type="button"
          onClick={() => onRemove(row.id)}
          aria-label={`Remove workload ${index + 1}`}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Remove</span>
        </button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label
            htmlFor={`workload-name-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Workload Name
          </label>
          <input
            id={`workload-name-${row.id}`}
            type="text"
            value={row.name}
            onChange={(e) => onUpdate(row.id, { name: e.target.value })}
            aria-invalid={Boolean(errors.name)}
            placeholder="e.g., Support Chatbot"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {errors.name && (
            <p className="mt-1 text-xs text-rose-700">{errors.name}</p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-provider-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Provider
          </label>
          <select
            id={`workload-provider-${row.id}`}
            value={row.provider}
            onChange={(e) => {
              const nextProvider = e.target.value as SupportedProvider;
              const nextModels = getModelsByProvider(nextProvider);
              onUpdate(row.id, {
                provider: nextProvider,
                modelId: nextModels[0]?.modelId ?? '',
                aboveThresholdPercent: '',
              });
            }}
            aria-invalid={Boolean(errors.provider)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {SUPPORTED_PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {PROVIDER_LABELS[p]}
              </option>
            ))}
          </select>
          {errors.provider && (
            <p className="mt-1 text-xs text-rose-700">{errors.provider}</p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-model-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Current Model
          </label>
          <select
            id={`workload-model-${row.id}`}
            value={row.modelId}
            onChange={(e) =>
              onUpdate(row.id, {
                modelId: e.target.value,
                aboveThresholdPercent: '',
              })
            }
            aria-invalid={Boolean(errors.modelId)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">Select a verified catalog model</option>
            {providerModels.map((m) => (
              <option key={m.modelId} value={m.modelId}>
                {m.displayName} (${m.inputCostPer1M} in / ${m.outputCostPer1M} out)
              </option>
            ))}
          </select>
          {errors.modelId && (
            <p className="mt-1 text-xs text-rose-700">{errors.modelId}</p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-requests-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Monthly Requests
          </label>
          <input
            id={`workload-requests-${row.id}`}
            type="number"
            min={0}
            value={row.monthlyRequests}
            onChange={(e) =>
              onUpdate(row.id, { monthlyRequests: e.target.value })
            }
            aria-invalid={Boolean(errors.monthlyRequests)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {errors.monthlyRequests && (
            <p className="mt-1 text-xs text-rose-700">
              {errors.monthlyRequests}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-input-tokens-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Avg Input Tokens / Request
          </label>
          <input
            id={`workload-input-tokens-${row.id}`}
            type="number"
            min={0}
            value={row.averageInputTokens}
            onChange={(e) =>
              onUpdate(row.id, { averageInputTokens: e.target.value })
            }
            aria-invalid={Boolean(errors.averageInputTokens)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {errors.averageInputTokens && (
            <p className="mt-1 text-xs text-rose-700">
              {errors.averageInputTokens}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-output-tokens-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Avg Output Tokens / Request
          </label>
          <input
            id={`workload-output-tokens-${row.id}`}
            type="number"
            min={0}
            value={row.averageOutputTokens}
            onChange={(e) =>
              onUpdate(row.id, { averageOutputTokens: e.target.value })
            }
            aria-invalid={Boolean(errors.averageOutputTokens)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {errors.averageOutputTokens && (
            <p className="mt-1 text-xs text-rose-700">
              {errors.averageOutputTokens}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-task-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Task Type
          </label>
          <select
            id={`workload-task-${row.id}`}
            value={row.taskType}
            onChange={(e) =>
              onUpdate(row.id, { taskType: e.target.value as TaskType })
            }
            aria-invalid={Boolean(errors.taskType)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {TASK_TYPES.map((t) => (
              <option key={t} value={t}>
                {TASK_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          {errors.taskType && (
            <p className="mt-1 text-xs text-rose-700">{errors.taskType}</p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-quality-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Quality Requirement
          </label>
          <select
            id={`workload-quality-${row.id}`}
            value={row.qualityRequirement}
            onChange={(e) =>
              onUpdate(row.id, {
                qualityRequirement: e.target.value as QualityRequirement,
              })
            }
            aria-invalid={Boolean(errors.qualityRequirement)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {QUALITY_REQUIREMENTS.map((q) => (
              <option key={q} value={q}>
                {QUALITY_REQUIREMENT_LABELS[q]}
              </option>
            ))}
          </select>
          {errors.qualityRequirement && (
            <p className="mt-1 text-xs text-rose-700">
              {errors.qualityRequirement}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-prefix-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Repeated Prompt Prefix (%)
          </label>
          <input
            id={`workload-prefix-${row.id}`}
            type="number"
            min={0}
            max={100}
            value={row.repeatedPrefixPercent}
            onChange={(e) =>
              onUpdate(row.id, { repeatedPrefixPercent: e.target.value })
            }
            aria-invalid={Boolean(errors.repeatedPrefixPercent)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {errors.repeatedPrefixPercent && (
            <p className="mt-1 text-xs text-rose-700">
              {errors.repeatedPrefixPercent}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`workload-batch-${row.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Batch-Eligible Traffic (%)
          </label>
          <input
            id={`workload-batch-${row.id}`}
            type="number"
            min={0}
            max={100}
            value={row.batchEligiblePercent}
            onChange={(e) =>
              onUpdate(row.id, { batchEligiblePercent: e.target.value })
            }
            aria-invalid={Boolean(errors.batchEligiblePercent)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {errors.batchEligiblePercent && (
            <p className="mt-1 text-xs text-rose-700">
              {errors.batchEligiblePercent}
            </p>
          )}
        </div>

        {selectedModel?.longContextPolicy && (
          <div className="sm:col-span-2">
            <label
              htmlFor={`workload-above-threshold-${row.id}`}
              className="block text-xs font-medium text-slate-700"
            >
              Requests Exceeding{' '}
              {selectedModel.longContextPolicy.thresholdInputTokens.toLocaleString(
                'en-US',
              )}{' '}
              Input Tokens (%, optional)
            </label>
            <input
              id={`workload-above-threshold-${row.id}`}
              type="number"
              min={0}
              max={100}
              placeholder="Leave blank to use uniform-length estimate"
              value={row.aboveThresholdPercent}
              onChange={(e) =>
                onUpdate(row.id, { aboveThresholdPercent: e.target.value })
              }
              aria-invalid={Boolean(errors.aboveThresholdPercent)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {errors.aboveThresholdPercent && (
              <p className="mt-1 text-xs text-rose-700">
                {errors.aboveThresholdPercent}
              </p>
            )}
          </div>
        )}
      </div>

      {selectedModel && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
            <Info className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            Catalog Snapshot:
          </span>
          <span>
            Context {selectedModel.contextWindow.toLocaleString('en-US')} tokens
          </span>
          <span>
            Cache read:{' '}
            {selectedModel.cachedInputCostPer1M !== null
              ? `$${selectedModel.cachedInputCostPer1M}/1M`
              : 'Unavailable'}
          </span>
          <span>
            Batch:{' '}
            {selectedModel.batchInputCostPer1M !== null &&
            selectedModel.batchOutputCostPer1M !== null
              ? `$${selectedModel.batchInputCostPer1M}/$${selectedModel.batchOutputCostPer1M} per 1M`
              : 'Unavailable'}
          </span>
          <span>Verified {selectedModel.verifiedAt}</span>
        </div>
      )}
    </article>
  );
}
