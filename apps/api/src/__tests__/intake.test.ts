import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { parseApiEnv } from '../config/env.js';
import {
  DailySpendTracker,
  IntakeServiceError,
  createHttpLlmProviderCaller,
  createWorkloadIntakeService,
  estimateMaxCallCostUsd,
  resolveModelRateCeiling,
  validateAndNormalizeIntakeOutput,
} from '../services/llmIntakeService.js';
import {
  buildWorkloadIntakeSystemPrompt,
  buildWorkloadIntakeUserPrompt,
} from '../prompts/workloadIntakePrompt.js';

const UNAMBIGUOUS_INFERRED_LLM_RESPONSE_JSON = JSON.stringify({
  workloads: [
    {
      name: 'Customer Support Chatbot',
      provider: 'openai',
      modelId: 'gpt-6.3-astra',
      monthlyRequests: 200_000,
      averageInputTokens: 1_500,
      averageOutputTokens: 300,
      taskType: 'chat',
      qualityRequirement: 'good_enough',
      repeatedPrefixShare: 0.4,
      batchEligibleShare: 0.5,
      aboveThresholdRequestShare: null,
      missingFields: [],
      inferredFields: ['taskType'],
      uncertainFields: [],
      assumptions: ['Mapped customer support chatbot to taskType "chat".'],
    },
  ],
  globalWarnings: [],
});

const VALID_LLM_RESPONSE_JSON = JSON.stringify({
  workloads: [
    {
      name: 'Customer Support Chatbot',
      provider: 'openai',
      modelId: 'gpt-6.3-astra',
      monthlyRequests: 200_000,
      averageInputTokens: 1_500,
      averageOutputTokens: 300,
      taskType: 'chat',
      qualityRequirement: 'good_enough',
      repeatedPrefixShare: 0.4,
      batchEligibleShare: 0.5,
      aboveThresholdRequestShare: null,
      missingFields: [],
      inferredFields: ['taskType'],
      uncertainFields: [
        {
          field: 'modelId',
          reason:
            'Description said "GPT-6 Astra"; matched closest flagship gpt-6.3-astra for user confirmation.',
        },
      ],
      assumptions: ['Mapped customer support chatbot to taskType "chat".'],
    },
  ],
  globalWarnings: [],
});

const PARTIAL_LLM_RESPONSE_JSON = JSON.stringify({
  workloads: [
    {
      name: 'Support Bot',
      provider: 'openai',
      modelId: null,
      monthlyRequests: 40_000,
      averageInputTokens: null,
      averageOutputTokens: null,
      taskType: 'chat',
      qualityRequirement: null,
      repeatedPrefixShare: null,
      batchEligibleShare: null,
      aboveThresholdRequestShare: null,
      missingFields: ['modelId', 'averageInputTokens', 'averageOutputTokens'],
      inferredFields: ['taskType'],
      uncertainFields: [
        {
          field: 'repeatedPrefixShare',
          reason: '"Long system prompt" indicates caching potential without an exact percentage.',
        },
      ],
      assumptions: ['Did not guess omitted token counts or percentage shares.'],
    },
  ],
  globalWarnings: [],
});

describe('LLM output Zod validation (unit tests)', () => {
  it('accepts valid structured LLM JSON and preserves missing or uncertain modelId readiness checks', () => {
    // Non-critical inferred field with unambiguous modelId IS ready for calculation
    const unambiguous = validateAndNormalizeIntakeOutput(
      UNAMBIGUOUS_INFERRED_LLM_RESPONSE_JSON,
      {
        provider: 'openai',
        model: 'gpt-4o-mini',
      },
    );
    expect(unambiguous.reviewRequired).toBe(true);
    expect(unambiguous.readyForCalculation).toBe(true);
    expect(unambiguous.workloads).toHaveLength(1);
    expect(unambiguous.workloads[0]!.modelId).toBe('gpt-6.3-astra');
    expect(unambiguous.workloads[0]!.monthlyRequests).toBe(200_000);
    expect(unambiguous.workloads[0]!.inferredFields).toContain('taskType');
    expect(unambiguous.workloads[0]!.uncertainFields).toHaveLength(0);

    // Catalog-matching modelId with unresolved uncertainFields entry for modelId must stay NOT ready
    const uncertainModel = validateAndNormalizeIntakeOutput(VALID_LLM_RESPONSE_JSON, {
      provider: 'openai',
      model: 'gpt-4o-mini',
    });
    expect(uncertainModel.reviewRequired).toBe(true);
    expect(uncertainModel.readyForCalculation).toBe(false);
    expect(uncertainModel.workloads[0]!.readyForCalculation).toBe(false);
    expect(uncertainModel.workloads[0]!.modelId).toBe('gpt-6.3-astra');
    expect(uncertainModel.workloads[0]!.uncertainFields).toEqual([
      {
        field: 'modelId',
        reason:
          'Description said "GPT-6 Astra"; matched closest flagship gpt-6.3-astra for user confirmation.',
      },
    ]);

    // Partial output with omitted required fields stays incomplete and preserves nulls
    const partial = validateAndNormalizeIntakeOutput(PARTIAL_LLM_RESPONSE_JSON, {
      provider: 'openai',
      model: 'gpt-4o-mini',
    });

    expect(partial.readyForCalculation).toBe(false);
    expect(partial.workloads[0]!.averageInputTokens).toBeNull();
    expect(partial.workloads[0]!.averageOutputTokens).toBeNull();
    expect(partial.workloads[0]!.qualityRequirement).toBeNull();
    // Even if LLM omitted some missing fields from missingFields[], backend enforces all null required fields
    expect(partial.workloads[0]!.missingFields).toEqual(
      expect.arrayContaining([
        'modelId',
        'averageInputTokens',
        'averageOutputTokens',
        'qualityRequirement',
        'repeatedPrefixShare',
        'batchEligibleShare',
      ]),
    );
  });

  it('clears unknown hallucinated modelId instead of passing unverified pricing IDs through', () => {
    const withHallucinatedModel = JSON.stringify({
      workloads: [
        {
          name: 'Support Bot',
          provider: 'openai',
          modelId: 'gpt-99-ultra-imaginary',
          monthlyRequests: 10_000,
          averageInputTokens: 1_000,
          averageOutputTokens: 200,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixShare: 0.2,
          batchEligibleShare: 0,
          aboveThresholdRequestShare: null,
          missingFields: [],
          inferredFields: [],
          uncertainFields: [],
          assumptions: [],
        },
      ],
      globalWarnings: [],
    });

    const normalized = validateAndNormalizeIntakeOutput(withHallucinatedModel);
    expect(normalized.workloads[0]!.modelId).toBeNull();
    expect(normalized.workloads[0]!.readyForCalculation).toBe(false);
    expect(normalized.workloads[0]!.missingFields).toContain('modelId');
    expect(normalized.workloads[0]!.uncertainFields[0]!.field).toBe('modelId');
  });

  it('clears conflicting provider/model pairs and keeps valid workloads with inferred fields ready', () => {
    const mismatched = JSON.stringify({
      workloads: [
        {
          name: 'Conflicting Model Spec',
          provider: 'anthropic',
          modelId: 'gpt-6.3-astra',
          monthlyRequests: 10_000,
          averageInputTokens: 1_000,
          averageOutputTokens: 200,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixShare: 0.2,
          batchEligibleShare: 0,
          aboveThresholdRequestShare: null,
          missingFields: [],
          inferredFields: ['taskType'],
          uncertainFields: [],
          assumptions: [],
        },
      ],
      globalWarnings: [],
    });

    const mismatchResult = validateAndNormalizeIntakeOutput(mismatched);
    expect(mismatchResult.reviewRequired).toBe(true);
    expect(mismatchResult.workloads[0]!.modelId).toBeNull();
    expect(mismatchResult.workloads[0]!.readyForCalculation).toBe(false);
    expect(mismatchResult.workloads[0]!.missingFields).toContain('modelId');
    expect(mismatchResult.workloads[0]!.uncertainFields[0]!.field).toBe('modelId');

    // Non-critical inferred field does not block a valid complete workload
    const inferredButValid = validateAndNormalizeIntakeOutput(
      UNAMBIGUOUS_INFERRED_LLM_RESPONSE_JSON,
    );
    expect(inferredButValid.reviewRequired).toBe(true);
    expect(inferredButValid.readyForCalculation).toBe(true);
    expect(inferredButValid.workloads[0]!.inferredFields).toContain('taskType');
  });

  it('rejects malformed JSON and schema-invalid structured LLM output cleanly', () => {
    expect(() => validateAndNormalizeIntakeOutput('{bad json')).toThrowError(
      IntakeServiceError,
    );
    expect(() => validateAndNormalizeIntakeOutput('')).toThrowError(
      IntakeServiceError,
    );

    try {
      validateAndNormalizeIntakeOutput('{bad json');
    } catch (err) {
      expect(err).toBeInstanceOf(IntakeServiceError);
      expect((err as IntakeServiceError).code).toBe('LLM_MALFORMED_JSON');
      expect((err as IntakeServiceError).statusCode).toBe(502);
    }

    // Invalid types, negative token counts, invalid taskType enum
    const invalidSchemaJson = JSON.stringify({
      workloads: [
        {
          name: 'Broken Output',
          provider: 'openai',
          modelId: 'gpt-6.3-astra',
          monthlyRequests: -100,
          averageInputTokens: 500,
          averageOutputTokens: 100,
          taskType: 'unsupported_task',
          qualityRequirement: 'good_enough',
          repeatedPrefixShare: 2.5,
          batchEligibleShare: 0,
        },
      ],
    });

    try {
      validateAndNormalizeIntakeOutput(invalidSchemaJson);
      expect.unreachable('Expected schema-invalid LLM JSON to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(IntakeServiceError);
      expect((err as IntakeServiceError).code).toBe('LLM_INVALID_OUTPUT');
      expect((err as IntakeServiceError).statusCode).toBe(502);
    }
  });
});

describe('POST /api/intake', () => {
  it('extracts structured workload fields via mocked LLM and marks inferred/missing/uncertain values', async () => {
    const app = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        OPENAI_API_KEY: 'sk-test-never-exposed',
      },
      callLlm: async () => ({
        rawText: VALID_LLM_RESPONSE_JSON,
        inputTokens: 450,
        outputTokens: 180,
      }),
    });

    const res = await request(app)
      .post('/api/intake')
      .send({
        description:
          'I operate a customer support chatbot using GPT-6 Astra. We process 200,000 requests per month, averaging 1,500 input tokens and 300 output tokens per request. Around 40% of prompts are repeated. Quality should be good enough, and 50% of requests are eligible for batch processing.',
      });

    expect(res.status).toBe(200);
    expect(res.body.reviewRequired).toBe(true);
    expect(res.body.readyForCalculation).toBe(false);
    expect(res.body.workloads[0].uncertainFields).toHaveLength(1);
    expect(res.body.workloads[0]).toMatchObject({
      provider: 'openai',
      modelId: 'gpt-6.3-astra',
      monthlyRequests: 200_000,
      averageInputTokens: 1_500,
      averageOutputTokens: 300,
      taskType: 'chat',
      qualityRequirement: 'good_enough',
      repeatedPrefixShare: 0.4,
      batchEligibleShare: 0.5,
    });
    expect(JSON.stringify(res.body)).not.toContain('sk-test-never-exposed');
  });

  it('rejects missing, blank, or oversized descriptions with 400 validation errors', async () => {
    const app = createApp({
      env: { OPENAI_API_KEY: 'sk-test-key' },
      callLlm: async () => ({ rawText: VALID_LLM_RESPONSE_JSON }),
    });

    const missingRes = await request(app).post('/api/intake').send({});
    expect(missingRes.status).toBe(400);
    expect(missingRes.body.error.code).toBe('VALIDATION_ERROR');

    const blankRes = await request(app)
      .post('/api/intake')
      .send({ description: '    ' });
    expect(blankRes.status).toBe(400);
    expect(blankRes.body.error.code).toBe('VALIDATION_ERROR');

    const oversizedRes = await request(app)
      .post('/api/intake')
      .send({ description: 'a'.repeat(2_001) });
    expect(oversizedRes.status).toBe(400);
    expect(oversizedRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 502 cleanly when mocked LLM outputs malformed JSON or invalid schema', async () => {
    const malformedApp = createApp({
      env: { OPENAI_API_KEY: 'sk-test-key' },
      callLlm: async () => ({ rawText: 'Not valid JSON at all' }),
    });
    const malformedRes = await request(malformedApp)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k/mo on gpt-6.3-astra' });
    expect(malformedRes.status).toBe(502);
    expect(malformedRes.body.error.code).toBe('LLM_MALFORMED_JSON');

    const invalidSchemaApp = createApp({
      env: { OPENAI_API_KEY: 'sk-test-key' },
      callLlm: async () => ({ rawText: JSON.stringify({ workloads: [] }) }),
    });
    const invalidRes = await request(invalidSchemaApp)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k/mo on gpt-6.3-astra' });
    expect(invalidRes.status).toBe(502);
    expect(invalidRes.body.error.code).toBe('LLM_INVALID_OUTPUT');
  });

  it('returns 503 configuration error when API key is missing without breaking server startup', async () => {
    const app = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        OPENAI_API_KEY: undefined,
      },
    });

    const intakeRes = await request(app)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k requests monthly.' });

    expect(intakeRes.status).toBe(503);
    expect(intakeRes.body.error.code).toBe('LLM_NOT_CONFIGURED');

    const healthRes = await request(app).get('/health');
    expect(healthRes.status).toBe(200);
  });

  it('handles LLM timeout and upstream provider errors safely without leaking secrets', async () => {
    const timeoutFetch = (async () => {
      const err = new Error('The operation was aborted due to timeout');
      err.name = 'TimeoutError';
      throw err;
    }) as unknown as typeof fetch;

    const timeoutApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        OPENAI_API_KEY: 'sk-secret-timeout-test',
        LLM_TIMEOUT_MS: 500,
      },
      fetchImpl: timeoutFetch,
    });

    const timeoutRes = await request(timeoutApp)
      .post('/api/intake')
      .send({ description: 'Nightly job tagging 200k support tickets.' });

    expect(timeoutRes.status).toBe(504);
    expect(timeoutRes.body.error.code).toBe('LLM_TIMEOUT');
    expect(JSON.stringify(timeoutRes.body)).not.toContain('sk-secret-timeout-test');

    const failureFetch = (async () =>
      new Response('upstream error', { status: 500 })) as unknown as typeof fetch;

    const failureApp = createApp({
      env: {
        LLM_PROVIDER: 'anthropic',
        ANTHROPIC_API_KEY: 'sk-ant-secret-failure',
      },
      fetchImpl: failureFetch,
    });

    const failureRes = await request(failureApp)
      .post('/api/intake')
      .send({ description: 'Nightly job tagging 200k support tickets.' });

    expect(failureRes.status).toBe(502);
    expect(failureRes.body.error.code).toBe('LLM_PROVIDER_ERROR');
    expect(JSON.stringify(failureRes.body)).not.toContain('sk-ant-secret-failure');
  });

  it('enforces the daily LLM spend cap and per-IP intake rate limiting', async () => {
    const spendTracker = new DailySpendTracker(() => new Date('2026-12-16T10:00:00Z'));
    spendTracker.recordSpend(5.0);

    const budgetApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        OPENAI_API_KEY: 'sk-test-budget',
        LLM_DAILY_SPEND_CAP_USD: 5,
      },
      spendTracker,
      callLlm: async () => ({ rawText: VALID_LLM_RESPONSE_JSON }),
    });

    const budgetRes = await request(budgetApp)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k/mo on gpt-6.3-astra.' });
    expect(budgetRes.status).toBe(429);
    expect(budgetRes.body.error.code).toBe('DAILY_BUDGET_EXCEEDED');

    const rateLimitedApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        OPENAI_API_KEY: 'sk-test-ratelimit',
        INTAKE_RATE_LIMIT_MAX_REQUESTS: 2,
        INTAKE_RATE_LIMIT_WINDOW_MS: 60_000,
      },
      callLlm: async () => ({ rawText: VALID_LLM_RESPONSE_JSON }),
    });

    const r1 = await request(rateLimitedApp)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k/mo.' });
    const r2 = await request(rateLimitedApp)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k/mo.' });
    const r3 = await request(rateLimitedApp)
      .post('/api/intake')
      .send({ description: 'Support chatbot 40k/mo.' });

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('INTAKE_RATE_LIMITED');
  });

  it('prevents concurrent over-spending via atomic reservations and retains spend on incomplete usage or failures', async () => {
    const description = 'Customer support chatbot running 40k chats/mo on GPT-6.3 Astra.';
    const systemPrompt = buildWorkloadIntakeSystemPrompt();
    const userPrompt = buildWorkloadIntakeUserPrompt(description);

    // Configured catalog model ceiling is resolved deterministically; models outside catalog or
    // with unverified long-context tiers fall back to the conservative ceiling (hasVerifiedCeiling: false)
    const verifiedCeiling = resolveModelRateCeiling('claude-haiku-5-5');
    expect(verifiedCeiling.hasVerifiedCeiling).toBe(true);
    expect(verifiedCeiling.inputCostPer1M).toBe(0.5);
    expect(verifiedCeiling.outputCostPer1M).toBe(2.5);

    const unverifiedThresholdCeiling = resolveModelRateCeiling('gpt-6-luna');
    expect(unverifiedThresholdCeiling.hasVerifiedCeiling).toBe(false);

    const fallbackCeiling = resolveModelRateCeiling('gpt-4o-mini');
    expect(fallbackCeiling.hasVerifiedCeiling).toBe(false);

    // Reservation estimate must incorporate both systemPrompt and userPrompt
    const estimatedForFull = estimateMaxCallCostUsd(
      systemPrompt,
      userPrompt,
      1200,
      fallbackCeiling,
    );
    const estimatedWithoutSystem = estimateMaxCallCostUsd(
      '',
      userPrompt,
      1200,
      fallbackCeiling,
    );
    expect(estimatedForFull).toBeGreaterThan(estimatedWithoutSystem);

    // Give exact room for 1 reservation (plus small epsilon), not 2 simultaneous calls
    const capUsd = Number((estimatedForFull * 1.1).toFixed(6));
    const concurrentTracker = new DailySpendTracker(
      () => new Date('2026-12-16T12:00:00Z'),
    );

    // 1) Service-level simultaneous Promise.all execution proves synchronous atomic reservation
    let serviceCallCount = 0;
    let releaseServiceCall!: () => void;
    const serviceGate = new Promise<void>((resolve) => {
      releaseServiceCall = resolve;
    });
    const serviceTracker = new DailySpendTracker(
      () => new Date('2026-12-16T12:00:00Z'),
    );
    const service = createWorkloadIntakeService({
      env: parseApiEnv({
        NODE_ENV: 'test',
        PORT: '4000',
        CORS_ORIGIN: 'http://localhost:5173',
        LLM_PROVIDER: 'openai',
        LLM_MODEL: 'gpt-4o-mini',
        OPENAI_API_KEY: 'sk-concurrent-service',
        LLM_TIMEOUT_MS: '5000',
        LLM_MAX_TOKENS: '1200',
        LLM_DAILY_SPEND_CAP_USD: String(capUsd),
        RATE_LIMIT_WINDOW_MS: '60000',
        RATE_LIMIT_MAX_REQUESTS: '100',
        INTAKE_RATE_LIMIT_WINDOW_MS: '60000',
        INTAKE_RATE_LIMIT_MAX_REQUESTS: '100',
      }),
      spendTracker: serviceTracker,
      callLlm: async () => {
        serviceCallCount += 1;
        await serviceGate;
        return {
          rawText: VALID_LLM_RESPONSE_JSON,
          inputTokens: 900,
          outputTokens: 200,
        };
      },
    });

    const p1 = service.extractWorkloads(description);
    const p2 = service.extractWorkloads(description).catch((err) => err);
    const secondOutcome = await p2;
    expect(secondOutcome).toBeInstanceOf(IntakeServiceError);
    expect((secondOutcome as IntakeServiceError).code).toBe('DAILY_BUDGET_EXCEEDED');
    expect(serviceCallCount).toBe(1);
    expect(serviceTracker.getTodayReservedUsd()).toBeCloseTo(estimatedForFull, 6);

    releaseServiceCall();
    const firstOutcome = await p1;
    expect(firstOutcome.workloads).toHaveLength(1);

    // 2) HTTP POST /api/intake concurrency check: second request arrives while first is in-flight
    let callCount = 0;
    let firstCallEntered!: () => void;
    const enteredPromise = new Promise<void>((resolve) => {
      firstCallEntered = resolve;
    });
    let releaseFirstCall!: () => void;
    const firstCallGate = new Promise<void>((resolve) => {
      releaseFirstCall = resolve;
    });

    const concurrentApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        LLM_MODEL: 'gpt-4o-mini',
        OPENAI_API_KEY: 'sk-concurrent-test',
        LLM_MAX_TOKENS: 1200,
        LLM_DAILY_SPEND_CAP_USD: capUsd,
      },
      spendTracker: concurrentTracker,
      callLlm: async () => {
        callCount += 1;
        firstCallEntered();
        await firstCallGate;
        return {
          rawText: VALID_LLM_RESPONSE_JSON,
          inputTokens: 900,
          outputTokens: 200,
        };
      },
    });

    const res1Promise = request(concurrentApp)
      .post('/api/intake')
      .send({ description })
      .then((r) => r);

    await enteredPromise;
    expect(callCount).toBe(1);
    expect(concurrentTracker.getTodayReservedUsd()).toBeCloseTo(
      estimatedForFull,
      6,
    );

    const res2 = await request(concurrentApp)
      .post('/api/intake')
      .send({ description });
    expect(res2.status).toBe(429);
    expect(res2.body.error.code).toBe('DAILY_BUDGET_EXCEEDED');
    expect(callCount).toBe(1);

    releaseFirstCall();
    const res1 = await res1Promise;
    expect(res1.status).toBe(200);
    expect(callCount).toBe(1);

    // Reliable usage released unused reservation down to actual cost
    const expectedActual =
      (900 * fallbackCeiling.inputCostPer1M + 200 * fallbackCeiling.outputCostPer1M) /
      1_000_000;
    expect(concurrentTracker.getTodayReservedUsd()).toBe(0);
    expect(concurrentTracker.getTodayCommittedUsd()).toBeCloseTo(expectedActual, 6);

    // Missing outputTokens (or inputTokens) must retain full conservative reservation, never treat missing as 0
    const partialUsageTracker = new DailySpendTracker(
      () => new Date('2026-12-16T12:00:00Z'),
    );
    const partialApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        LLM_MODEL: 'gpt-4o-mini',
        OPENAI_API_KEY: 'sk-partial-usage',
        LLM_MAX_TOKENS: 1200,
        LLM_DAILY_SPEND_CAP_USD: 5,
      },
      spendTracker: partialUsageTracker,
      callLlm: async () => ({
        rawText: VALID_LLM_RESPONSE_JSON,
        inputTokens: 900,
        // outputTokens intentionally omitted
      }),
    });
    const partialRes = await request(partialApp)
      .post('/api/intake')
      .send({ description });
    expect(partialRes.status).toBe(200);
    expect(partialUsageTracker.getTodaySpendUsd()).toBeCloseTo(estimatedForFull, 6);

    // Failed / timed-out requests must retain the conservative reservation rather than releasing to 0
    const failedCallTracker = new DailySpendTracker(
      () => new Date('2026-12-16T12:00:00Z'),
    );
    const failedApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        LLM_MODEL: 'gpt-4o-mini',
        OPENAI_API_KEY: 'sk-fail-usage',
        LLM_MAX_TOKENS: 1200,
        LLM_DAILY_SPEND_CAP_USD: 5,
      },
      spendTracker: failedCallTracker,
      fetchImpl: (async () => {
        const err = new Error('Timed out');
        err.name = 'TimeoutError';
        throw err;
      }) as unknown as typeof fetch,
    });
    const failedRes = await request(failedApp)
      .post('/api/intake')
      .send({ description });
    expect(failedRes.status).toBe(504);
    expect(failedCallTracker.getTodayReservedUsd()).toBe(0);
    expect(failedCallTracker.getTodayCommittedUsd()).toBeCloseTo(
      estimatedForFull,
      6,
    );

    // If actual settled usage exceeds the pre-call reservation and configured budget,
    // retain the full actual cost (never clamp) and reject subsequent requests
    const overrunTracker = new DailySpendTracker(
      () => new Date('2026-12-16T12:00:00Z'),
    );
    let overrunCallCount = 0;
    const overrunApp = createApp({
      env: {
        LLM_PROVIDER: 'openai',
        LLM_MODEL: 'gpt-4o-mini',
        OPENAI_API_KEY: 'sk-overrun-test',
        LLM_MAX_TOKENS: 1200,
        LLM_DAILY_SPEND_CAP_USD: 1.0,
      },
      spendTracker: overrunTracker,
      callLlm: async () => {
        overrunCallCount += 1;
        return {
          rawText: UNAMBIGUOUS_INFERRED_LLM_RESPONSE_JSON,
          // Deliberately large usage whose settled cost ($5.00 + $0.03 = $5.03) exceeds both
          // the pre-call reservation (~$0.04) and the $1.00 budget guard
          inputTokens: 1_000_000,
          outputTokens: 1_200,
        };
      },
    });

    const firstOverrunRes = await request(overrunApp)
      .post('/api/intake')
      .send({ description });
    expect(firstOverrunRes.status).toBe(200);
    expect(overrunCallCount).toBe(1);

    const expectedOverrunUsd =
      (1_000_000 * fallbackCeiling.inputCostPer1M +
        1_200 * fallbackCeiling.outputCostPer1M) /
      1_000_000;
    expect(expectedOverrunUsd).toBeGreaterThan(estimatedForFull);
    expect(expectedOverrunUsd).toBeGreaterThan(1.0);
    expect(overrunTracker.getTodayReservedUsd()).toBe(0);
    expect(overrunTracker.getTodayCommittedUsd()).toBeCloseTo(
      expectedOverrunUsd,
      6,
    );
    expect(overrunTracker.getTodaySpendUsd()).toBeCloseTo(expectedOverrunUsd, 6);

    const blockedSubsequentRes = await request(overrunApp)
      .post('/api/intake')
      .send({ description });
    expect(blockedSubsequentRes.status).toBe(429);
    expect(blockedSubsequentRes.body.error.code).toBe('DAILY_BUDGET_EXCEEDED');
    expect(overrunCallCount).toBe(1);
  });
});

describe('HTTP LLM provider adapters (mocked fetch)', () => {
  it('parses successful OpenAI, Anthropic, and Gemini responses with expected endpoints, headers, and usage', async () => {
    // 1. OpenAI
    let capturedOpenAiUrl = '';
    let capturedOpenAiInit: RequestInit | undefined;
    const openAiCaller = createHttpLlmProviderCaller((async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      capturedOpenAiUrl = String(url);
      capturedOpenAiInit = init;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: VALID_LLM_RESPONSE_JSON } }],
          usage: { prompt_tokens: 512, completion_tokens: 140 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch);

    const openAiRes = await openAiCaller({
      provider: 'openai',
      model: 'gpt-4o-mini',
      apiKey: 'sk-openai-adapter-test',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 5_000,
      maxTokens: 1200,
    });
    expect(capturedOpenAiUrl).toBe('https://api.openai.com/v1/chat/completions');
    expect((capturedOpenAiInit?.headers as Record<string, string>).Authorization).toBe(
      'Bearer sk-openai-adapter-test',
    );
    const openAiBody = JSON.parse(String(capturedOpenAiInit?.body));
    expect(openAiBody).toMatchObject({
      model: 'gpt-4o-mini',
      temperature: 0,
      max_tokens: 1200,
      response_format: { type: 'json_object' },
    });
    expect(openAiRes).toEqual({
      rawText: VALID_LLM_RESPONSE_JSON,
      inputTokens: 512,
      outputTokens: 140,
    });

    // 2. Anthropic
    let capturedAnthropicUrl = '';
    let capturedAnthropicInit: RequestInit | undefined;
    const anthropicCaller = createHttpLlmProviderCaller((async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      capturedAnthropicUrl = String(url);
      capturedAnthropicInit = init;
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: VALID_LLM_RESPONSE_JSON }],
          usage: { input_tokens: 610, output_tokens: 155 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch);

    const anthropicRes = await anthropicCaller({
      provider: 'anthropic',
      model: 'claude-haiku-4-5',
      apiKey: 'sk-ant-adapter-test',
      systemPrompt: 'sys-ant',
      userPrompt: 'usr-ant',
      timeoutMs: 5_000,
      maxTokens: 1000,
    });
    expect(capturedAnthropicUrl).toBe('https://api.anthropic.com/v1/messages');
    const antHeaders = capturedAnthropicInit?.headers as Record<string, string>;
    expect(antHeaders['x-api-key']).toBe('sk-ant-adapter-test');
    expect(antHeaders['anthropic-version']).toBe('2023-06-01');
    const antBody = JSON.parse(String(capturedAnthropicInit?.body));
    expect(antBody).toMatchObject({
      model: 'claude-haiku-4-5',
      temperature: 0,
      max_tokens: 1000,
      system: 'sys-ant',
    });
    expect(anthropicRes).toEqual({
      rawText: VALID_LLM_RESPONSE_JSON,
      inputTokens: 610,
      outputTokens: 155,
    });

    // 3. Gemini
    let capturedGeminiUrl = '';
    let capturedGeminiInit: RequestInit | undefined;
    const geminiCaller = createHttpLlmProviderCaller((async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      capturedGeminiUrl = String(url);
      capturedGeminiInit = init;
      return new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: VALID_LLM_RESPONSE_JSON }] } },
          ],
          usageMetadata: { promptTokenCount: 480, candidatesTokenCount: 125 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch);

    const geminiRes = await geminiCaller({
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      apiKey: 'sk-gem-adapter-test',
      systemPrompt: 'sys-gem',
      userPrompt: 'usr-gem',
      timeoutMs: 5_000,
      maxTokens: 900,
    });
    expect(capturedGeminiUrl).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    );
    expect(capturedGeminiUrl).not.toContain('sk-gem-adapter-test');
    const gemHeaders = capturedGeminiInit?.headers as Record<string, string>;
    expect(gemHeaders['x-goog-api-key']).toBe('sk-gem-adapter-test');
    const gemBody = JSON.parse(String(capturedGeminiInit?.body));
    expect(gemBody).toMatchObject({
      systemInstruction: { parts: [{ text: 'sys-gem' }] },
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 900,
        responseMimeType: 'application/json',
      },
    });
    expect(geminiRes).toEqual({
      rawText: VALID_LLM_RESPONSE_JSON,
      inputTokens: 480,
      outputTokens: 125,
    });
  });
});
