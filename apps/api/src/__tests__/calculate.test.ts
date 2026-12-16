import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { WorkloadLineInput } from '@meterline/shared';
import { createApp } from '../app.js';

const SINGLE_WORKLOAD: WorkloadLineInput = {
  id: 'w-support',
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
};

const SECOND_WORKLOAD: WorkloadLineInput = {
  id: 'w-summariser',
  name: 'Daily Summaries',
  provider: 'google',
  modelId: 'gemini-3.8-flash',
  monthlyRequests: 100_000,
  averageInputTokens: 2_000,
  averageOutputTokens: 500,
  taskType: 'summarisation',
  qualityRequirement: 'good_enough',
  repeatedPrefixShare: 0.5,
  batchEligibleShare: 0.5,
};

describe('POST /api/calculate', () => {
  it('calculates a single workload deterministically without any LLM API key configured', async () => {
    const app = createApp({
      env: {
        OPENAI_API_KEY: undefined,
        ANTHROPIC_API_KEY: undefined,
        GEMINI_API_KEY: undefined,
      },
    });

    const res = await request(app)
      .post('/api/calculate')
      .send({ workload: SINGLE_WORKLOAD });

    expect(res.status).toBe(200);
    // Helmet security header present
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();

    // 200k * 1,500 = 300M input @ $8 = $2,400; 200k * 300 = 60M output @ $40 = $2,400 -> $4,800/mo
    expect(res.body.summary.currentMonthlyCost).toBeCloseTo(4800, 6);
    expect(res.body.summary.currentAnnualCost).toBeCloseTo(57600, 6);
    expect(res.body.summary.optimizedMonthlyCostBeforeCommitted).toBeGreaterThanOrEqual(0);
    expect(res.body.summary.optimizedMonthlyCostAfterCommitted).toBeLessThan(
      res.body.summary.currentMonthlyCost,
    );
    expect(res.body.summary.totalMonthlySavingsWithCommitted).toBeGreaterThan(0);
    expect(res.body.summary.totalAnnualSavingsWithCommitted).toBeCloseTo(
      res.body.summary.totalMonthlySavingsWithCommitted * 12,
      6,
    );
    expect(res.body.workloads).toHaveLength(1);
    expect(res.body.workloads[0].waterfall).toHaveLength(5);
    expect(res.body.summary.pricingWarnings.length).toBeGreaterThan(0);
  });

  it('aggregates multiple workloads and applies pricingAsOf and assumptions consistently', async () => {
    const app = createApp();

    const promoRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [SINGLE_WORKLOAD, SECOND_WORKLOAD],
        pricingAsOf: '2026-12-31',
        assumptions: {
          cacheHitRate: 0.9,
          routingEasyShare: 0.4,
          committedCapacityDiscountRate: 0.2,
        },
      });

    expect(promoRes.status).toBe(200);
    expect(promoRes.body.workloads).toHaveLength(2);
    expect(promoRes.body.summary.pricingAsOf).toBe('2026-12-31');
    // Second workload on 2026-12-31 uses promotional $0.75/$3.75 => $150 + $187.50 = $337.50
    expect(promoRes.body.workloads[1].monthlyBaseCost).toBeCloseTo(337.5, 6);
    expect(promoRes.body.summary.currentMonthlyCost).toBeCloseTo(4800 + 337.5, 6);

    const postRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [SINGLE_WORKLOAD, SECOND_WORKLOAD],
        pricingAsOf: '2027-01-01',
      });

    expect(postRes.status).toBe(200);
    expect(postRes.body.summary.pricingAsOf).toBe('2027-01-01');
    // From 2027-01-01 Gemini 3.8 Flash doubles to $675.00
    expect(postRes.body.workloads[1].monthlyBaseCost).toBeCloseTo(675, 6);
    expect(postRes.body.summary.currentMonthlyCost).toBeCloseTo(4800 + 675, 6);
  });

  it('rejects invalid input, missing required workload fields, and invalid calendar dates with 400', async () => {
    const app = createApp();

    // Missing required fields
    const missingFieldsRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [
          {
            id: 'w-incomplete',
            name: 'Partial Workload',
            provider: 'openai',
            modelId: 'gpt-6.3-astra',
          },
        ],
      });
    expect(missingFieldsRes.status).toBe(400);
    expect(missingFieldsRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(missingFieldsRes.body.error.issues)).toBe(true);
    expect(missingFieldsRes.body.error.issues.length).toBeGreaterThan(0);

    // Negative requests / >1 share
    const negativeRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [
          {
            ...SINGLE_WORKLOAD,
            monthlyRequests: -50,
            repeatedPrefixShare: 1.5,
          },
        ],
      });
    expect(negativeRes.status).toBe(400);
    expect(negativeRes.body.error.code).toBe('VALIDATION_ERROR');

    // Invalid calendar date (2027-99-99 and non-leap 2026-02-29)
    const badDateRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [SINGLE_WORKLOAD],
        pricingAsOf: '2027-99-99',
      });
    expect(badDateRes.status).toBe(400);
    expect(badDateRes.body.error.code).toBe('VALIDATION_ERROR');

    const badLeapRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [SINGLE_WORKLOAD],
        assumptions: { pricingAsOf: '2026-02-29' },
      });
    expect(badLeapRes.status).toBe(400);
    expect(badLeapRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unsupported models, unknown providers, and provider/model mismatches with 400', async () => {
    const app = createApp();

    const unknownModelRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [
          {
            ...SINGLE_WORKLOAD,
            modelId: 'made-up-model-x',
          },
        ],
      });
    expect(unknownModelRes.status).toBe(400);
    expect(unknownModelRes.body.error.code).toBe('MODEL_NOT_FOUND');

    const mismatchRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [
          {
            ...SINGLE_WORKLOAD,
            provider: 'anthropic',
            modelId: 'gpt-6.3-astra',
          },
        ],
      });
    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.error.code).toBe('PROVIDER_MISMATCH');

    const unknownProviderRes = await request(app)
      .post('/api/calculate')
      .send({
        workloads: [
          {
            ...SINGLE_WORKLOAD,
            provider: 'xai',
          },
        ],
      });
    expect(unknownProviderRes.status).toBe(400);
    expect(unknownProviderRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('handles malformed JSON payloads safely without exposing stack traces', async () => {
    const app = createApp();

    const res = await request(app)
      .post('/api/calculate')
      .set('Content-Type', 'application/json')
      .send('{"workloads": [broken json}');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
    expect(res.body.stack).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('SyntaxError');
  });
});
