import {
  INTAKE_DESCRIPTION_MAX_CHARS,
  QUALITY_REQUIREMENTS,
  SUPPORTED_PROVIDERS,
  TASK_TYPES,
  getModelsByProvider,
  type QualityRequirement,
  type SupportedProvider,
  type TaskType,
} from '@meterline/shared';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { IntakeReviewState } from '../../hooks/useMeterlineApp.js';
import {
  PROVIDER_LABELS,
  QUALITY_REQUIREMENT_LABELS,
  TASK_TYPE_LABELS,
} from '../../lib/formatters.js';
import type {
  EditableIntakeDraft,
  WorkloadFieldErrors,
} from '../../types/workload.js';

interface IntakePanelProps {
  description: string;
  onDescriptionChange: (value: string) => void;
  isExtracting: boolean;
  intakeError: string | null;
  intakeReview: IntakeReviewState | null;
  draftErrors: Record<string, WorkloadFieldErrors>;
  onSubmitIntake: (overrideText?: string) => void;
  onUpdateDraft: (id: string, patch: Partial<EditableIntakeDraft>) => void;
  onAddDraft: (id: string) => void;
  onDiscardDraft: (id: string) => void;
  onClearReview: () => void;
}

const EXAMPLE_DESCRIPTION =
  'I operate a customer support chatbot using GPT-6.3 Astra. We process 200,000 requests per month, averaging 1,500 input tokens and 300 output tokens per request. Around 40% of prompts are repeated. Quality should be good enough, and 50% of requests are eligible for batch processing.';

export function IntakePanel({
  description,
  onDescriptionChange,
  isExtracting,
  intakeError,
  intakeReview,
  draftErrors,
  onSubmitIntake,
  onUpdateDraft,
  onAddDraft,
  onDiscardDraft,
  onClearReview,
}: IntakePanelProps) {
  const charCount = description.length;

  return (
    <section
      aria-labelledby="intake-heading"
      className="cv-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-indigo-600 uppercase">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Plain-English AI Intake</span>
          </div>
          <h2
            id="intake-heading"
            className="mt-1 text-lg font-semibold text-slate-900"
          >
            Describe Your Workloads in Ordinary Language
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            The backend LLM only extracts structured fields—it never invents
            omitted numbers or computes prices. You review and confirm every
            field before adding it to your workload list.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onDescriptionChange(EXAMPLE_DESCRIPTION)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          Fill Example Prompt
        </button>
      </div>

      <form
        className="mt-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmitIntake();
        }}
      >
        <div>
          <label
            htmlFor="intake-description"
            className="block text-xs font-medium text-slate-700"
          >
            Workload description
          </label>
          <textarea
            id="intake-description"
            rows={3}
            maxLength={INTAKE_DESCRIPTION_MAX_CHARS}
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="Example: We run a support bot on GPT-6.3 Astra, about 40k chats a month with 1,200 input tokens, 350 output tokens, and a 50% shared system prompt..."
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Leave LLM intake blank if you prefer entering lines manually below.
            </span>
            <span className="font-mono tabular-nums">
              {charCount} / {INTAKE_DESCRIPTION_MAX_CHARS}
            </span>
          </div>
        </div>

        {intakeError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-medium">Natural-language intake fallback</p>
              <p className="mt-0.5 text-xs text-rose-700">{intakeError}</p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={isExtracting}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            {isExtracting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Extracting Workloads...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Extract Workloads</span>
              </>
            )}
          </button>
        </div>
      </form>

      {intakeReview && (
        <div className="mt-6 space-y-4 border-t border-slate-200 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-indigo-950">
                Review Extracted Drafts Before Calculation
              </p>
              <p className="text-xs text-indigo-800">
                Extracted via <span className="font-mono">{intakeReview.metadata.provider}</span> /{' '}
                <span className="font-mono">{intakeReview.metadata.model}</span> (
                {intakeReview.metadata.promptVersion}). Missing or uncertain fields
                require manual confirmation.
              </p>
            </div>
            <button
              type="button"
              onClick={onClearReview}
              className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-800 hover:bg-indigo-100"
            >
              Dismiss Drafts
            </button>
          </div>

          {intakeReview.metadata.warnings.length > 0 && (
            <div
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
            >
              <p className="font-semibold">Intake Notices &amp; Admission Guards</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {intakeReview.metadata.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {intakeReview.drafts.map((draft, idx) => {
            const errors = draftErrors[draft.id] ?? {};
            const hasUncertainModel = draft.uncertainFields.some(
              (u) => u.field === 'modelId',
            );
            const providerModels = draft.provider
              ? getModelsByProvider(draft.provider)
              : [];

            return (
              <article
                key={draft.id}
                aria-label={`Extracted draft ${idx + 1}`}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Extracted Draft #{idx + 1}
                    </h3>
                    {draft.missingFields.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                        {draft.missingFields.length} missing field(s)
                      </span>
                    )}
                    {draft.uncertainFields.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                        <HelpCircle className="h-3 w-3" aria-hidden="true" />
                        {draft.uncertainFields.length} uncertain field(s)
                      </span>
                    )}
                    {draft.inferredFields.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                        {draft.inferredFields.length} inferred field(s)
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onDiscardDraft(draft.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Discard
                  </button>
                </div>

                {(draft.missingFields.length > 0 ||
                  draft.uncertainFields.length > 0 ||
                  draft.inferredFields.length > 0 ||
                  draft.assumptions.length > 0) && (
                  <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                    {draft.missingFields.length > 0 && (
                      <div className="rounded-lg border border-rose-200 bg-white p-2.5 text-rose-800">
                        <span className="font-semibold">Missing (must fill): </span>
                        {draft.missingFields.join(', ')}
                      </div>
                    )}
                    {draft.inferredFields.length > 0 && (
                      <div className="rounded-lg border border-indigo-200 bg-white p-2.5 text-indigo-800">
                        <span className="font-semibold">Inferred from text: </span>
                        {draft.inferredFields.join(', ')}
                      </div>
                    )}
                    {draft.uncertainFields.length > 0 && (
                      <div className="rounded-lg border border-amber-200 bg-white p-2.5 text-amber-900 sm:col-span-2">
                        <p className="font-semibold">
                          Uncertain values requiring confirmation:
                        </p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {draft.uncertainFields.map((u) => (
                            <li key={`${u.field}-${u.reason}`}>
                              <span className="font-mono font-medium">
                                {u.field}
                              </span>
                              : {u.reason}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {draft.assumptions.length > 0 && (
                      <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-slate-700 sm:col-span-2">
                        <p className="font-semibold">Extraction assumptions:</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {draft.assumptions.map((a) => (
                            <li key={a}>{a}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label
                      htmlFor={`draft-name-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Workload name
                    </label>
                    <input
                      id={`draft-name-${draft.id}`}
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, { name: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {errors.name && (
                      <p className="mt-1 text-xs text-rose-700">{errors.name}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-provider-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Provider
                    </label>
                    <select
                      id={`draft-provider-${draft.id}`}
                      value={draft.provider}
                      onChange={(e) => {
                        const nextProvider = e.target.value as
                          | SupportedProvider
                          | '';
                        const firstModel = nextProvider
                          ? (getModelsByProvider(nextProvider)[0]?.modelId ?? '')
                          : '';
                        onUpdateDraft(draft.id, {
                          provider: nextProvider,
                          modelId: firstModel,
                          modelConfirmed: Boolean(firstModel),
                        });
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="">Select provider...</option>
                      {SUPPORTED_PROVIDERS.map((p) => (
                        <option key={p} value={p}>
                          {PROVIDER_LABELS[p]}
                        </option>
                      ))}
                    </select>
                    {errors.provider && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.provider}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-model-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Model
                    </label>
                    <select
                      id={`draft-model-${draft.id}`}
                      value={draft.modelId}
                      disabled={!draft.provider}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          modelId: e.target.value,
                          modelConfirmed: Boolean(e.target.value),
                        })
                      }
                      className={`mt-1 w-full rounded-lg border bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${
                        hasUncertainModel && !draft.modelConfirmed
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-slate-300'
                      }`}
                    >
                      <option value="">Select catalog model...</option>
                      {providerModels.map((m) => (
                        <option key={m.modelId} value={m.modelId}>
                          {m.displayName} (${m.inputCostPer1M}/${m.outputCostPer1M})
                        </option>
                      ))}
                    </select>
                    {errors.modelId && (
                      <p className="mt-1 text-xs text-rose-700">{errors.modelId}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-requests-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Monthly requests
                    </label>
                    <input
                      id={`draft-requests-${draft.id}`}
                      type="number"
                      min={0}
                      value={draft.monthlyRequests}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          monthlyRequests: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {errors.monthlyRequests && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.monthlyRequests}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-in-tokens-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Avg input tokens
                    </label>
                    <input
                      id={`draft-in-tokens-${draft.id}`}
                      type="number"
                      min={0}
                      value={draft.averageInputTokens}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          averageInputTokens: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {errors.averageInputTokens && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.averageInputTokens}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-out-tokens-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Avg output tokens
                    </label>
                    <input
                      id={`draft-out-tokens-${draft.id}`}
                      type="number"
                      min={0}
                      value={draft.averageOutputTokens}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          averageOutputTokens: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {errors.averageOutputTokens && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.averageOutputTokens}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-task-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Task type
                    </label>
                    <select
                      id={`draft-task-${draft.id}`}
                      value={draft.taskType}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          taskType: e.target.value as TaskType | '',
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="">Select task type...</option>
                      {TASK_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {TASK_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                    {errors.taskType && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.taskType}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-quality-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Quality requirement
                    </label>
                    <select
                      id={`draft-quality-${draft.id}`}
                      value={draft.qualityRequirement}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          qualityRequirement: e.target.value as
                            | QualityRequirement
                            | '',
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="">Select quality tier...</option>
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
                      htmlFor={`draft-prefix-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Repeated prompt prefix (%)
                    </label>
                    <input
                      id={`draft-prefix-${draft.id}`}
                      type="number"
                      min={0}
                      max={100}
                      value={draft.repeatedPrefixPercent}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          repeatedPrefixPercent: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {errors.repeatedPrefixPercent && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.repeatedPrefixPercent}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`draft-batch-${draft.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Batch eligible traffic (%)
                    </label>
                    <input
                      id={`draft-batch-${draft.id}`}
                      type="number"
                      min={0}
                      max={100}
                      value={draft.batchEligiblePercent}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          batchEligiblePercent: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {errors.batchEligiblePercent && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.batchEligiblePercent}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
                  {hasUncertainModel ? (
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-amber-900">
                      <input
                        type="checkbox"
                        checked={draft.modelConfirmed}
                        onChange={(e) =>
                          onUpdateDraft(draft.id, {
                            modelConfirmed: e.target.checked,
                          })
                        }
                        className="h-4 w-4 rounded border-amber-400 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>
                        Confirm selected catalog model matches this workload
                      </span>
                    </label>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Model selection reviewed</span>
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onAddDraft(draft.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add to Workload Builder</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
