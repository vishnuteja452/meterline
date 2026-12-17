import { describe, expect, it } from 'vitest';
import { analyzeWorkloads } from '../engine/calculator.js';
import {
  CreateLeadRequestSchema,
  EmailDeliveryStatusSchema,
  LeadEmailSchema,
  RetryLeadEmailRequestSchema,
  SanitizedPublicReportPayloadSchema,
  ShareIdSchema,
  normalizeEmailAddress,
} from '../schemas/report.js';

const BASE_CALC_REQUEST = {
  workloads: [
    {
      id: 'w-lead-1',
      name: 'Confidential Acquisition Bot',
      provider: 'openai' as const,
      modelId: 'gpt-6.3-astra',
      monthlyRequests: 100_000,
      averageInputTokens: 1_200,
      averageOutputTokens: 300,
      taskType: 'chat' as const,
      qualityRequirement: 'good_enough' as const,
      repeatedPrefixShare: 0.4,
      batchEligibleShare: 0.5,
    },
  ],
  assumptions: {
    pricingAsOf: '2026-12-16',
  },
};

describe('Phase 5 shared lead & report schemas', () => {
  it('normalizes email addresses cleanly by trimming and lowercasing', () => {
    expect(normalizeEmailAddress('  Alex.Rivera+AI@Company.COM  ')).toBe(
      'alex.rivera+ai@company.com',
    );
    expect(LeadEmailSchema.safeParse('valid@meterline.dev').success).toBe(true);
    expect(LeadEmailSchema.safeParse('not-an-email').success).toBe(false);
  });

  it('validates cryptographically random URL-safe share IDs and rejects unsafe strings', () => {
    expect(
      ShareIdSchema.safeParse('AbCdEfGhIjKlMnOpQrStUvWx_0123-45').success,
    ).toBe(true);
    expect(ShareIdSchema.safeParse('short').success).toBe(false);
    expect(ShareIdSchema.safeParse('../etc/passwd123456').success).toBe(false);
    expect(ShareIdSchema.safeParse('contains spaces 123456').success).toBe(
      false,
    );
  });

  it('validates lead requests, retry requests, and email statuses cleanly', () => {
    const valid = CreateLeadRequestSchema.safeParse({
      email: '  dev@acme.io ',
      company: '   ',
      role: 'Staff Engineer',
      monthlySpendBand: '2500_to_10000',
      consent: true,
      calculationRequest: BASE_CALC_REQUEST,
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe('dev@acme.io');
      expect(valid.data.company).toBeUndefined();
      expect(valid.data.role).toBe('Staff Engineer');
      expect(valid.data.monthlySpendBand).toBe('2500_to_10000');
    }

    expect(
      CreateLeadRequestSchema.safeParse({
        email: 'dev@acme.io',
        consent: false,
        calculationRequest: BASE_CALC_REQUEST,
      }).success,
    ).toBe(false);

    expect(
      CreateLeadRequestSchema.safeParse({
        email: 'bad-email',
        consent: true,
        calculationRequest: BASE_CALC_REQUEST,
      }).success,
    ).toBe(false);

    expect(
      RetryLeadEmailRequestSchema.safeParse({
        shareId: 'AbCdEfGhIjKlMnOpQrStUvWx_0123-45',
        email: 'dev@acme.io',
      }).success,
    ).toBe(true);
    expect(EmailDeliveryStatusSchema.safeParse('in_progress').success).toBe(
      true,
    );
  });

  it('strictly rejects private PII, internal IDs, or non-neutralized workload names in SanitizedPublicReportPayloadSchema', () => {
    const result = analyzeWorkloads(BASE_CALC_REQUEST.workloads, {
      pricingAsOf: '2026-12-16',
    });

    // Unsanitized raw workloadName/workloadId must fail strict public schema
    const unsanitized = SanitizedPublicReportPayloadSchema.safeParse({
      assumptions: result.assumptions,
      workloads: result.workloads,
      summary: result.summary,
    });
    expect(unsanitized.success).toBe(false);

    // Neutralized workload-1 / Workload 1 passes cleanly
    const clean = SanitizedPublicReportPayloadSchema.safeParse({
      assumptions: result.assumptions,
      workloads: result.workloads.map((w, idx) => ({
        ...w,
        workloadId: `workload-${idx + 1}`,
        workloadName: `Workload ${idx + 1}`,
      })),
      summary: result.summary,
    });
    expect(clean.success).toBe(true);

    // Any injected PII key is rejected by .strict()
    const leaked = SanitizedPublicReportPayloadSchema.safeParse({
      id: 'internal-uuid-1234',
      email: 'secret@company.com',
      company: 'Secret Corp',
      assumptions: result.assumptions,
      workloads: result.workloads.map((w, idx) => ({
        ...w,
        workloadId: `workload-${idx + 1}`,
        workloadName: `Workload ${idx + 1}`,
      })),
      summary: result.summary,
    });
    expect(leaked.success).toBe(false);
  });
});
