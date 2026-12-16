import {
  IntakeResponseSchema,
  LlmIntakeRawResultSchema,
  PRICING_CATALOG,
  REQUIRED_INTAKE_FIELDS,
  buildReadyWorkloadCandidate,
  type IntakeFieldName,
  type IntakeResponse,
  type IntakeWorkloadDraft,
  type LlmExtractedWorkloadItem,
  type ModelPricingEntry,
  type UncertainField,
} from '@meterline/shared';
import {
  DEFAULT_LLM_MODELS,
  type ApiEnvConfig,
  type LlmProviderType,
  resolveLlmConfig,
} from '../config/env.js';
import {
  WORKLOAD_INTAKE_PROMPT_VERSION,
  buildWorkloadIntakeSystemPrompt,
  buildWorkloadIntakeUserPrompt,
} from '../prompts/workloadIntakePrompt.js';

export type IntakeErrorCode =
  | 'LLM_NOT_CONFIGURED'
  | 'DAILY_BUDGET_EXCEEDED'
  | 'LLM_TIMEOUT'
  | 'LLM_RATE_LIMITED'
  | 'LLM_PROVIDER_ERROR'
  | 'LLM_MALFORMED_JSON'
  | 'LLM_INVALID_OUTPUT';

export class IntakeServiceError extends Error {
  readonly code: IntakeErrorCode;
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(
    code: IntakeErrorCode,
    statusCode: number,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'IntakeServiceError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export interface LlmCallRequest {
  provider: LlmProviderType;
  model: string;
  apiKey: string;
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
  maxTokens: number;
}

export interface LlmCallResponse {
  rawText: string;
  inputTokens?: number;
  outputTokens?: number;
}

export type LlmProviderCaller = (req: LlmCallRequest) => Promise<LlmCallResponse>;

export interface ModelRateCeiling {
  inputCostPer1M: number;
  outputCostPer1M: number;
  hasVerifiedCeiling: boolean;
  sourceNote: string;
}

// Conservative fallback estimation rates (USD per 1M tokens) used ONLY for the
// estimated daily LLM budget/admission guard when the configured extraction model
// is outside Meterline's verified PRICING_CATALOG. These fallback rates are planning
// assumptions for admission control, NOT verified provider billing ceilings.
const CONSERVATIVE_FALLBACK_ESTIMATION_RATES: Readonly<{
  inputCostPer1M: number;
  outputCostPer1M: number;
}> = {
  inputCostPer1M: 5.0,
  outputCostPer1M: 25.0,
};

export function resolveModelRateCeiling(
  modelId: string,
  catalogModels: readonly ModelPricingEntry[] = PRICING_CATALOG.models,
): ModelRateCeiling {
  const catalogMatch = catalogModels.find(
    (m) => m.modelId.toLowerCase() === modelId.toLowerCase(),
  );

  if (!catalogMatch) {
    return {
      inputCostPer1M: CONSERVATIVE_FALLBACK_ESTIMATION_RATES.inputCostPer1M,
      outputCostPer1M: CONSERVATIVE_FALLBACK_ESTIMATION_RATES.outputCostPer1M,
      hasVerifiedCeiling: false,
      sourceNote: `Model "${modelId}" is outside PRICING_CATALOG; the estimated daily budget/admission guard uses conservative fallback rates ($${CONSERVATIVE_FALLBACK_ESTIMATION_RATES.inputCostPer1M}/$${CONSERVATIVE_FALLBACK_ESTIMATION_RATES.outputCostPer1M} per 1M, not a verified billing ceiling). Actual provider billing may exceed pre-call estimates.`,
    };
  }

  let maxInput = catalogMatch.inputCostPer1M;
  let maxOutput = catalogMatch.outputCostPer1M;
  let hasVerifiedCeiling = true;

  if (catalogMatch.promotionalPricing) {
    maxInput = Math.max(
      maxInput,
      catalogMatch.promotionalPricing.postExpiryInputCostPer1M,
    );
    maxOutput = Math.max(
      maxOutput,
      catalogMatch.promotionalPricing.postExpiryOutputCostPer1M,
    );
  }

  if (catalogMatch.longContextPolicy?.kind === 'tiered_verified') {
    maxInput = Math.max(
      maxInput,
      catalogMatch.longContextPolicy.longContextRates.inputCostPer1M,
    );
    maxOutput = Math.max(
      maxOutput,
      catalogMatch.longContextPolicy.longContextRates.outputCostPer1M,
    );
  } else if (catalogMatch.longContextPolicy?.kind === 'threshold_unverified') {
    // Unverified long-context tier means we do not have a verified catalog rate above threshold
    maxInput = Math.max(
      maxInput,
      CONSERVATIVE_FALLBACK_ESTIMATION_RATES.inputCostPer1M,
    );
    maxOutput = Math.max(
      maxOutput,
      CONSERVATIVE_FALLBACK_ESTIMATION_RATES.outputCostPer1M,
    );
    hasVerifiedCeiling = false;
  }

  return {
    inputCostPer1M: maxInput,
    outputCostPer1M: maxOutput,
    hasVerifiedCeiling,
    sourceNote: hasVerifiedCeiling
      ? `Using verified PRICING_CATALOG rates ($${maxInput}/$${maxOutput} per 1M) for "${catalogMatch.modelId}" in the estimated daily budget/admission guard.`
      : `Model "${catalogMatch.modelId}" has an unverified long-context tier; the estimated daily budget/admission guard uses conservative fallback rates ($${maxInput}/$${maxOutput} per 1M, not a verified billing ceiling). Actual provider billing may exceed pre-call estimates.`,
  };
}

export interface SpendReservation {
  readonly id: number;
  readonly dateKey: string;
  readonly reservedUsd: number;
  settled: boolean;
}

/**
 * Process-local atomic reservation-based estimated daily LLM budget/admission guard
 * keyed by UTC date. Synchronous pre-dispatch reservations prevent concurrent calls
 * from over-reserving remaining admitted budget, while actual settled costs are
 * retained in full (never clamped) and may exceed pre-call estimates for admitted
 * requests, especially on models outside PRICING_CATALOG.
 */
export class DailySpendTracker {
  private readonly committedByDate = new Map<string, number>();
  private readonly reservedByDate = new Map<string, number>();
  private readonly now: () => Date;
  private nextReservationId = 1;

  constructor(now: () => Date = () => new Date()) {
    this.now = now;
  }

  private getTodayKey(): string {
    return this.now().toISOString().slice(0, 10);
  }

  private getDateTotal(dateKey: string): number {
    return (
      (this.committedByDate.get(dateKey) ?? 0) +
      (this.reservedByDate.get(dateKey) ?? 0)
    );
  }

  getTodaySpendUsd(): number {
    return this.getDateTotal(this.getTodayKey());
  }

  getTodayCommittedUsd(): number {
    return this.committedByDate.get(this.getTodayKey()) ?? 0;
  }

  getTodayReservedUsd(): number {
    return this.reservedByDate.get(this.getTodayKey()) ?? 0;
  }

  canAfford(capUsd: number, estimatedRequestCostUsd: number): boolean {
    if (
      !Number.isFinite(capUsd) ||
      capUsd <= 0 ||
      !Number.isFinite(estimatedRequestCostUsd) ||
      estimatedRequestCostUsd < 0
    ) {
      return false;
    }
    return this.getTodaySpendUsd() + estimatedRequestCostUsd <= capUsd;
  }

  /**
   * Atomically checks remaining daily budget and reserves `estimatedRequestCostUsd`
   * before an LLM call is dispatched. Returns `null` if the reservation would exceed `capUsd`.
   */
  reserve(capUsd: number, estimatedRequestCostUsd: number): SpendReservation | null {
    if (
      !Number.isFinite(capUsd) ||
      capUsd <= 0 ||
      !Number.isFinite(estimatedRequestCostUsd) ||
      estimatedRequestCostUsd < 0
    ) {
      return null;
    }

    const dateKey = this.getTodayKey();
    const committed = this.committedByDate.get(dateKey) ?? 0;
    const reserved = this.reservedByDate.get(dateKey) ?? 0;

    if (committed + reserved + estimatedRequestCostUsd > capUsd) {
      return null;
    }

    const reservation: SpendReservation = {
      id: this.nextReservationId,
      dateKey,
      reservedUsd: estimatedRequestCostUsd,
      settled: false,
    };
    this.nextReservationId += 1;
    this.reservedByDate.set(dateKey, reserved + estimatedRequestCostUsd);
    return reservation;
  }

  /**
   * Releases the reservation and commits final estimated spend when BOTH reliable input and
   * output token counts are present (retaining full actual cost even if it exceeds the
   * reservation, without clamping). If usage telemetry is incomplete, retains the full
   * conservative reservation so missing usage cannot be treated as zero spend.
   */
  finalizeReservation(
    reservation: SpendReservation,
    inputTokens: number | undefined,
    outputTokens: number | undefined,
    rateCeiling: Pick<ModelRateCeiling, 'inputCostPer1M' | 'outputCostPer1M'>,
  ): number {
    if (reservation.settled) {
      return this.getDateTotal(reservation.dateKey);
    }

    reservation.settled = true;
    const prevReserved = this.reservedByDate.get(reservation.dateKey) ?? 0;
    this.reservedByDate.set(
      reservation.dateKey,
      Math.max(0, prevReserved - reservation.reservedUsd),
    );

    const hasReliableInput =
      typeof inputTokens === 'number' &&
      Number.isFinite(inputTokens) &&
      inputTokens >= 0;
    const hasReliableOutput =
      typeof outputTokens === 'number' &&
      Number.isFinite(outputTokens) &&
      outputTokens >= 0;

    const committedAmount =
      hasReliableInput && hasReliableOutput
        ? Math.max(
            0,
            (inputTokens * rateCeiling.inputCostPer1M) / 1_000_000 +
              (outputTokens * rateCeiling.outputCostPer1M) / 1_000_000,
          )
        : reservation.reservedUsd;

    const prevCommitted = this.committedByDate.get(reservation.dateKey) ?? 0;
    const updatedCommitted = prevCommitted + committedAmount;
    this.committedByDate.set(reservation.dateKey, updatedCommitted);
    return this.getDateTotal(reservation.dateKey);
  }

  /**
   * Commits the full reserved ceiling when an upstream request fails, times out, or
   * aborts after dispatch so failed calls cannot silently bypass budget accounting.
   */
  commitFailedReservation(reservation: SpendReservation): number {
    return this.finalizeReservation(reservation, undefined, undefined, {
      inputCostPer1M: 0,
      outputCostPer1M: 0,
    });
  }

  recordSpend(costUsd: number): number {
    if (!Number.isFinite(costUsd) || costUsd <= 0) {
      return this.getTodaySpendUsd();
    }
    const key = this.getTodayKey();
    const updated = (this.committedByDate.get(key) ?? 0) + costUsd;
    this.committedByDate.set(key, updated);
    return this.getDateTotal(key);
  }
}

/**
 * Computes an approximate pre-call cost estimate for admission control using:
 * - Both `systemPrompt` and `userPrompt` character lengths.
 * - A heuristic of ~2 characters per token plus 64 framing tokens.
 * - Configured `maxTokens` output limit.
 * - The selected estimated input/output rates (`rateCeiling`).
 *
 * Note: This is an admission-control estimate, not a guaranteed upper bound on provider billing.
 */
export function estimateMaxCallCostUsd(
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number,
  rateCeiling: Pick<ModelRateCeiling, 'inputCostPer1M' | 'outputCostPer1M'>,
): number {
  const conservativeInputTokens =
    Math.ceil((systemPrompt.length + userPrompt.length) / 2) + 64;
  return Math.max(
    0,
    (conservativeInputTokens * rateCeiling.inputCostPer1M) / 1_000_000 +
      (maxTokens * rateCeiling.outputCostPer1M) / 1_000_000,
  );
}

function dedupeFields(fields: readonly IntakeFieldName[]): IntakeFieldName[] {
  return [...new Set(fields)];
}

function dedupeUncertain(items: readonly UncertainField[]): UncertainField[] {
  const seen = new Set<string>();
  const out: UncertainField[] = [];
  for (const item of items) {
    const key = `${item.field}::${item.reason}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

function reconcileExtractedItem(
  item: LlmExtractedWorkloadItem,
  index: number,
  catalogModels: readonly ModelPricingEntry[],
): IntakeWorkloadDraft {
  let provider = item.provider;
  let modelId = item.modelId;
  const missingSet = new Set<IntakeFieldName>(item.missingFields);
  const inferredSet = new Set<IntakeFieldName>(item.inferredFields);
  const uncertainList: UncertainField[] = [...item.uncertainFields];
  const assumptions = [...item.assumptions];

  if (modelId !== null) {
    const exactMatch = catalogModels.find(
      (m) => m.modelId.toLowerCase() === modelId!.toLowerCase(),
    );
    if (!exactMatch) {
      uncertainList.push({
        field: 'modelId',
        reason: `Extracted model identifier "${modelId}" does not match an exact verified catalog modelId; select the exact model before calculation.`,
      });
      assumptions.push(
        `Cleared unverified model identifier "${modelId}" so no model pricing is assumed.`,
      );
      modelId = null;
      missingSet.add('modelId');
    } else {
      modelId = exactMatch.modelId;
      if (provider === null) {
        provider = exactMatch.provider;
        inferredSet.add('provider');
      } else if (provider !== exactMatch.provider) {
        uncertainList.push({
          field: 'modelId',
          reason: `Extracted provider "${provider}" conflicts with catalog provider "${exactMatch.provider}" for "${exactMatch.modelId}".`,
        });
        assumptions.push(
          `Cleared conflicting model identifier "${exactMatch.modelId}" (belongs to "${exactMatch.provider}", not "${provider}") for manual selection.`,
        );
        modelId = null;
        missingSet.add('modelId');
      }
    }
  }

  const draftValues: Record<IntakeFieldName, unknown> = {
    name: item.name,
    provider,
    modelId,
    monthlyRequests: item.monthlyRequests,
    averageInputTokens: item.averageInputTokens,
    averageOutputTokens: item.averageOutputTokens,
    taskType: item.taskType,
    qualityRequirement: item.qualityRequirement,
    repeatedPrefixShare: item.repeatedPrefixShare,
    batchEligibleShare: item.batchEligibleShare,
    aboveThresholdRequestShare: item.aboveThresholdRequestShare ?? null,
  };

  for (const requiredField of REQUIRED_INTAKE_FIELDS) {
    if (draftValues[requiredField] === null || draftValues[requiredField] === undefined) {
      missingSet.add(requiredField);
    }
  }

  const baseDraft: IntakeWorkloadDraft = {
    id: `intake-${index + 1}`,
    name: item.name,
    provider,
    modelId,
    monthlyRequests: item.monthlyRequests,
    averageInputTokens: item.averageInputTokens,
    averageOutputTokens: item.averageOutputTokens,
    taskType: item.taskType,
    qualityRequirement: item.qualityRequirement,
    repeatedPrefixShare: item.repeatedPrefixShare,
    batchEligibleShare: item.batchEligibleShare,
    aboveThresholdRequestShare: item.aboveThresholdRequestShare ?? null,
    missingFields: dedupeFields([...missingSet]),
    inferredFields: dedupeFields([...inferredSet]),
    uncertainFields: dedupeUncertain(uncertainList),
    assumptions: [...new Set(assumptions)],
    readyForCalculation: false,
  };

  const validatedCandidate = buildReadyWorkloadCandidate(baseDraft);
  const hasUncertainModelId = baseDraft.uncertainFields.some(
    (u) => u.field === 'modelId',
  );
  return {
    ...baseDraft,
    readyForCalculation:
      validatedCandidate.success &&
      baseDraft.missingFields.length === 0 &&
      !hasUncertainModelId,
  };
}

/**
 * Pure parser and Zod validator for raw LLM extraction JSON responses.
 * Rejects malformed JSON or schema violations cleanly without guessing missing values.
 */
export function validateAndNormalizeIntakeOutput(
  rawText: string,
  meta: { provider: string; model: string; promptVersion?: string } = {
    provider: 'openai',
    model: DEFAULT_LLM_MODELS.openai,
  },
  catalogModels: readonly ModelPricingEntry[] = PRICING_CATALOG.models,
): IntakeResponse {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new IntakeServiceError(
      'LLM_MALFORMED_JSON',
      502,
      'LLM returned an empty response instead of valid JSON workload data.',
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(trimmed);
  } catch {
    throw new IntakeServiceError(
      'LLM_MALFORMED_JSON',
      502,
      'LLM returned malformed JSON. Please review and enter workloads manually.',
    );
  }

  const parsedSchema = LlmIntakeRawResultSchema.safeParse(parsedJson);
  if (!parsedSchema.success) {
    throw new IntakeServiceError(
      'LLM_INVALID_OUTPUT',
      502,
      'LLM extraction output failed structured schema validation.',
      parsedSchema.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }

  const drafts = parsedSchema.data.workloads.map((item, idx) =>
    reconcileExtractedItem(item, idx, catalogModels),
  );

  const warnings = [...parsedSchema.data.globalWarnings];
  const anyMissing = drafts.some((d) => d.missingFields.length > 0);
  if (anyMissing) {
    warnings.push(
      'One or more required workload fields were not stated and are marked as missing. Fill or confirm them before running cost calculations.',
    );
  }

  return IntakeResponseSchema.parse({
    provider: meta.provider,
    model: meta.model,
    promptVersion: meta.promptVersion ?? WORKLOAD_INTAKE_PROMPT_VERSION,
    workloads: drafts,
    warnings: [...new Set(warnings)],
    readyForCalculation: drafts.every((d) => d.readyForCalculation),
    reviewRequired: true,
  });
}

function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  return err.name === 'AbortError' || err.name === 'TimeoutError';
}

export function createHttpLlmProviderCaller(
  fetchImpl: typeof fetch = fetch,
): LlmProviderCaller {
  return async (req: LlmCallRequest): Promise<LlmCallResponse> => {
    const signal = AbortSignal.timeout(req.timeoutMs);

    try {
      if (req.provider === 'openai') {
        const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${req.apiKey}`,
          },
          body: JSON.stringify({
            model: req.model,
            temperature: 0,
            max_tokens: req.maxTokens,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: req.systemPrompt },
              { role: 'user', content: req.userPrompt },
            ],
          }),
          signal,
        });

        if (res.status === 429) {
          throw new IntakeServiceError(
            'LLM_RATE_LIMITED',
            429,
            'Upstream LLM provider rate limit reached. Please try again shortly or use manual input.',
          );
        }
        if (!res.ok) {
          throw new IntakeServiceError(
            'LLM_PROVIDER_ERROR',
            502,
            `Upstream OpenAI extraction request failed with status ${res.status}.`,
          );
        }

        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string | null } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        return {
          rawText: data.choices?.[0]?.message?.content ?? '',
          inputTokens: data.usage?.prompt_tokens,
          outputTokens: data.usage?.completion_tokens,
        };
      }

      if (req.provider === 'anthropic') {
        const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': req.apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: req.model,
            temperature: 0,
            max_tokens: req.maxTokens,
            system: req.systemPrompt,
            messages: [{ role: 'user', content: req.userPrompt }],
          }),
          signal,
        });

        if (res.status === 429) {
          throw new IntakeServiceError(
            'LLM_RATE_LIMITED',
            429,
            'Upstream LLM provider rate limit reached. Please try again shortly or use manual input.',
          );
        }
        if (!res.ok) {
          throw new IntakeServiceError(
            'LLM_PROVIDER_ERROR',
            502,
            `Upstream Anthropic extraction request failed with status ${res.status}.`,
          );
        }

        const data = (await res.json()) as {
          content?: Array<{ type?: string; text?: string }>;
          usage?: { input_tokens?: number; output_tokens?: number };
        };
        const textBlock = data.content?.find((b) => b.type === 'text');
        return {
          rawText: textBlock?.text ?? '',
          inputTokens: data.usage?.input_tokens,
          outputTokens: data.usage?.output_tokens,
        };
      }

      // Gemini Developer API — key supplied strictly in x-goog-api-key header (never query string)
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(req.model)}:generateContent`;
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': req.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: req.userPrompt }] }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: req.maxTokens,
            responseMimeType: 'application/json',
          },
        }),
        signal,
      });

      if (res.status === 429) {
        throw new IntakeServiceError(
          'LLM_RATE_LIMITED',
          429,
          'Upstream LLM provider rate limit reached. Please try again shortly or use manual input.',
        );
      }
      if (!res.ok) {
        throw new IntakeServiceError(
          'LLM_PROVIDER_ERROR',
          502,
          `Upstream Gemini extraction request failed with status ${res.status}.`,
        );
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
        };
      };
      return {
        rawText: data.candidates?.[0]?.content?.parts?.[0]?.text ?? '',
        inputTokens: data.usageMetadata?.promptTokenCount,
        outputTokens: data.usageMetadata?.candidatesTokenCount,
      };
    } catch (err) {
      if (err instanceof IntakeServiceError) {
        throw err;
      }
      if (isTimeoutError(err)) {
        throw new IntakeServiceError(
          'LLM_TIMEOUT',
          504,
          `LLM extraction request timed out after ${req.timeoutMs}ms. Please try again or enter your workload manually.`,
        );
      }
      throw new IntakeServiceError(
        'LLM_PROVIDER_ERROR',
        502,
        'Unable to reach the configured LLM provider. Please enter your workload manually.',
      );
    }
  };
}

export interface WorkloadIntakeService {
  extractWorkloads(description: string): Promise<IntakeResponse>;
  isConfigured(): boolean;
}

export interface CreateWorkloadIntakeServiceOptions {
  env: ApiEnvConfig;
  callLlm?: LlmProviderCaller;
  fetchImpl?: typeof fetch;
  spendTracker?: DailySpendTracker;
}

export function createWorkloadIntakeService(
  options: CreateWorkloadIntakeServiceOptions,
): WorkloadIntakeService {
  const llmConfig = resolveLlmConfig(options.env);
  const caller =
    options.callLlm ?? createHttpLlmProviderCaller(options.fetchImpl ?? fetch);
  const spendTracker = options.spendTracker ?? new DailySpendTracker();

  return {
    isConfigured(): boolean {
      return Boolean(llmConfig.apiKey);
    },

    async extractWorkloads(description: string): Promise<IntakeResponse> {
      if (!llmConfig.apiKey) {
        throw new IntakeServiceError(
          'LLM_NOT_CONFIGURED',
          503,
          `Natural-language workload intake requires a configured API key for provider "${llmConfig.provider}". Manual calculation via POST /api/calculate remains available.`,
        );
      }

      const systemPrompt = buildWorkloadIntakeSystemPrompt();
      const userPrompt = buildWorkloadIntakeUserPrompt(description);
      const rateCeiling = resolveModelRateCeiling(llmConfig.model);
      const estimatedMaxUsd = estimateMaxCallCostUsd(
        systemPrompt,
        userPrompt,
        llmConfig.maxTokens,
        rateCeiling,
      );

      const reservation = spendTracker.reserve(
        llmConfig.dailySpendCapUsd,
        estimatedMaxUsd,
      );
      if (!reservation) {
        throw new IntakeServiceError(
          'DAILY_BUDGET_EXCEEDED',
          429,
          'Estimated daily LLM intake budget/admission limit reached. Natural-language intake is temporarily paused; please use the manual workload form.',
        );
      }

      let llmResponse: LlmCallResponse;
      try {
        llmResponse = await caller({
          provider: llmConfig.provider,
          model: llmConfig.model,
          apiKey: llmConfig.apiKey,
          systemPrompt,
          userPrompt,
          timeoutMs: llmConfig.timeoutMs,
          maxTokens: llmConfig.maxTokens,
        });
      } catch (err) {
        // Retain the conservative reservation on failure/timeout so failed calls
        // cannot silently bypass budget accounting if the provider processed tokens.
        spendTracker.commitFailedReservation(reservation);
        throw err;
      }

      spendTracker.finalizeReservation(
        reservation,
        llmResponse.inputTokens,
        llmResponse.outputTokens,
        rateCeiling,
      );

      const normalized = validateAndNormalizeIntakeOutput(llmResponse.rawText, {
        provider: llmConfig.provider,
        model: llmConfig.model,
        promptVersion: WORKLOAD_INTAKE_PROMPT_VERSION,
      });

      if (!rateCeiling.hasVerifiedCeiling) {
        return {
          ...normalized,
          warnings: [
            ...new Set([
              ...normalized.warnings,
              rateCeiling.sourceNote,
            ]),
          ],
        };
      }

      return normalized;
    },
  };
}
