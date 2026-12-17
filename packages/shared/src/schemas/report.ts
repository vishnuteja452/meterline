import { z } from 'zod';
import {
  AggregateCostSummarySchema,
  WorkloadCostBreakdownSchema,
} from './calculation.js';
import {
  CalculateApiRequestSchema,
  OptimizationAssumptionsSchema,
} from './workload.js';

export const SHARE_ID_REGEX = /^[A-Za-z0-9_-]{16,64}$/;

export const ShareIdSchema = z
  .string()
  .trim()
  .regex(
    SHARE_ID_REGEX,
    'Invalid share ID format. Expected 16-64 URL-safe characters.',
  );

export const MONTHLY_SPEND_BANDS = [
  'under_500',
  '500_to_2500',
  '2500_to_10000',
  '10000_to_50000',
  'over_50000',
] as const;

export const MonthlySpendBandSchema = z.enum(MONTHLY_SPEND_BANDS);
export type MonthlySpendBand = z.infer<typeof MonthlySpendBandSchema>;

export const MONTHLY_SPEND_BAND_LABELS: Record<MonthlySpendBand, string> = {
  under_500: 'Under $500 / month',
  '500_to_2500': '$500 – $2,500 / month',
  '2500_to_10000': '$2,500 – $10,000 / month',
  '10000_to_50000': '$10,000 – $50,000 / month',
  over_50000: 'Over $50,000 / month',
};

export function normalizeEmailAddress(email: string): string {
  return email.trim().toLowerCase();
}

export const LeadEmailSchema = z
  .string({
    required_error: 'Email address is required.',
    invalid_type_error: 'Email address must be a string.',
  })
  .trim()
  .min(3, 'Enter a valid email address.')
  .max(254, 'Email address must not exceed 254 characters.')
  .email('Enter a valid email address.');

export const CreateLeadRequestSchema = z.object({
  email: LeadEmailSchema,
  company: z
    .string()
    .trim()
    .max(120, 'Company name must not exceed 120 characters.')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  role: z
    .string()
    .trim()
    .max(80, 'Role must not exceed 80 characters.')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  monthlySpendBand: MonthlySpendBandSchema.optional(),
  consent: z.literal(true, {
    errorMap: () => ({
      message:
        'Please confirm consent to save your report and receive the report link.',
    }),
  }),
  calculationRequest: CalculateApiRequestSchema,
});

export type CreateLeadRequest = z.infer<typeof CreateLeadRequestSchema>;

export const SanitizedWorkloadCostBreakdownSchema = WorkloadCostBreakdownSchema.extend({
  workloadId: z
    .string()
    .regex(/^workload-\d+$/, 'Public workloadId must be neutralized.'),
  workloadName: z
    .string()
    .regex(/^Workload \d+$/, 'Public workloadName must be neutralized.'),
});

/**
 * Strictly sanitized public optimization report payload.
 * Never includes email, company, role, consent, internal UUIDs, private workload names, or API keys.
 */
export const SanitizedPublicReportPayloadSchema = z
  .object({
    assumptions: OptimizationAssumptionsSchema,
    workloads: z.array(SanitizedWorkloadCostBreakdownSchema).min(1).max(25),
    summary: AggregateCostSummarySchema,
  })
  .strict()
  .superRefine((val, ctx) => {
    val.workloads.forEach((workload, idx) => {
      const expectedId = `workload-${idx + 1}`;
      const expectedName = `Workload ${idx + 1}`;
      if (workload.workloadId !== expectedId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['workloads', idx, 'workloadId'],
          message: `Expected neutralized public workloadId "${expectedId}".`,
        });
      }
      if (workload.workloadName !== expectedName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['workloads', idx, 'workloadName'],
          message: `Expected neutralized public workloadName "${expectedName}".`,
        });
      }
    });
  });

export type SanitizedPublicReportPayload = z.infer<
  typeof SanitizedPublicReportPayloadSchema
>;

export const PublicReportResponseSchema = z
  .object({
    shareId: ShareIdSchema,
    createdAt: z.string().datetime({ offset: true }),
    expiresAt: z.string().datetime({ offset: true }).nullable(),
    report: SanitizedPublicReportPayloadSchema,
  })
  .strict();

export type PublicReportResponse = z.infer<typeof PublicReportResponseSchema>;

export const EmailDeliveryStatusSchema = z.enum([
  'sent',
  'already_sent',
  'in_progress',
  'failed',
  'not_configured',
]);

export type EmailDeliveryStatus = z.infer<typeof EmailDeliveryStatusSchema>;

export const CreateLeadResponseSchema = z
  .object({
    shareId: ShareIdSchema,
    shareUrl: z.string().url(),
    ogImageUrl: z.string().url(),
    expiresAt: z.string().datetime({ offset: true }).nullable(),
    duplicateReportReused: z.boolean(),
    emailSent: z.boolean(),
    emailStatus: EmailDeliveryStatusSchema,
    emailMessage: z.string(),
    report: SanitizedPublicReportPayloadSchema,
  })
  .strict();

export type CreateLeadResponse = z.infer<typeof CreateLeadResponseSchema>;

export const RetryLeadEmailRequestSchema = z.object({
  shareId: ShareIdSchema,
  email: LeadEmailSchema,
});

export type RetryLeadEmailRequest = z.infer<typeof RetryLeadEmailRequestSchema>;

export const RetryLeadEmailResponseSchema = z
  .object({
    shareId: ShareIdSchema,
    emailSent: z.boolean(),
    emailStatus: EmailDeliveryStatusSchema,
    emailMessage: z.string(),
  })
  .strict();

export type RetryLeadEmailResponse = z.infer<
  typeof RetryLeadEmailResponseSchema
>;
