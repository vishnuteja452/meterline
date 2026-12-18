import {
  CalculateApiRequestSchema,
  type CostCalculationResult,
  CreateLeadRequestSchema,
  type CreateLeadResponse,
  CreateLeadResponseSchema,
  type EmailDeliveryStatus,
  HealthResponseSchema,
  type HealthResponse,
  IntakeRequestSchema,
  type IntakeResponse,
  PublicReportResponseSchema,
  type PublicReportResponse,
  RetryLeadEmailRequestSchema,
  type RetryLeadEmailResponse,
  RetryLeadEmailResponseSchema,
  type SanitizedPublicReportPayload,
  SUPPORTED_PROVIDERS,
  ShareIdSchema,
  analyzeWorkloads,
  normalizeEmailAddress,
} from '@meterline/shared';
import type { ApiEnvConfig } from '../config/env.js';
import type { TransactionalEmailService } from '../services/emailService.js';
import type { WorkloadIntakeService } from '../services/llmIntakeService.js';
import type { OgImageCache } from '../services/ogImageService.js';
import {
  PersistenceError,
  type ReportPersistenceRepository,
  type StoredPublicReport,
} from '../services/persistenceService.js';
import {
  buildSanitizedPublicReportPayload,
  computeCanonicalReportHash,
  generateShareId,
} from '../services/reportSanitizer.js';

export const EMAIL_DISPATCH_LEASE_MS = 120_000;

export const NON_CACHEABLE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
} as const;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function getHealthPayload(): HealthResponse {
  return HealthResponseSchema.parse({
    status: 'ok',
    service: '@meterline/api',
    providers: [...SUPPORTED_PROVIDERS],
  });
}

export function executeCalculate(rawBody: unknown): CostCalculationResult {
  const parsed = CalculateApiRequestSchema.parse(rawBody);
  const workloads = 'workloads' in parsed ? parsed.workloads : [parsed.workload];
  const assumptions = {
    ...(parsed.assumptions ?? {}),
    ...(parsed.pricingAsOf ? { pricingAsOf: parsed.pricingAsOf } : {}),
  };

  return analyzeWorkloads(workloads, {
    assumptions,
    ...(assumptions.pricingAsOf ? { pricingAsOf: assumptions.pricingAsOf } : {}),
  });
}

export async function executeIntake(
  rawBody: unknown,
  intakeService: WorkloadIntakeService,
): Promise<IntakeResponse> {
  const parsed = IntakeRequestSchema.parse(rawBody);
  return intakeService.extractWorkloads(parsed.description);
}

interface DispatchOutcome {
  emailSent: boolean;
  emailStatus: EmailDeliveryStatus;
  emailMessage: string;
}

export async function coordinateReportEmailDispatch(params: {
  repository: ReportPersistenceRepository;
  emailService: TransactionalEmailService;
  leadId: string;
  toEmail: string;
  shareId: string;
  shareUrl: string;
  report: SanitizedPublicReportPayload;
  nowDate: Date;
}): Promise<DispatchOutcome> {
  const { repository, emailService, leadId, shareId } = params;
  const nowIso = params.nowDate.toISOString();
  const staleBeforeIso = new Date(
    params.nowDate.getTime() - EMAIL_DISPATCH_LEASE_MS,
  ).toISOString();

  if (!emailService.isConfigured()) {
    console.info(
      `[meterline-email] shareId=${shareId.slice(0, 8)} status=not_configured`,
    );
    return {
      emailSent: false,
      emailStatus: 'not_configured',
      emailMessage:
        'Report saved, but email delivery is not configured on this server. Copy your share link above directly.',
    };
  }

  const claim = await repository.claimLeadEmailDispatch({
    leadId,
    nowIso,
    staleBeforeIso,
  });

  if (!claim.claimed) {
    if (claim.reason === 'already_sent') {
      return {
        emailSent: true,
        emailStatus: 'already_sent',
        emailMessage:
          'Your report is already saved and an email with this share link was already delivered.',
      };
    }

    if (claim.reason === 'in_progress') {
      return {
        emailSent: false,
        emailStatus: 'in_progress',
        emailMessage:
          'Your report is saved and email delivery is currently in progress. You can also copy the share link below.',
      };
    }

    throw new PersistenceError(
      'REPORT_NOT_FOUND',
      404,
      'Saved report could not be located for email delivery.',
    );
  }

  const emailResult = await emailService.sendReportEmail({
    toEmail: params.toEmail,
    shareId,
    shareUrl: params.shareUrl,
    report: params.report,
  });

  try {
    await repository.markLeadEmailResult({
      leadId,
      emailSent: emailResult.sent,
      dispatchStatus: emailResult.sent ? 'sent' : 'failed',
      emailMessageId: emailResult.messageId,
      emailSentAt: emailResult.sent ? nowIso : undefined,
      emailError: emailResult.sent ? undefined : emailResult.status,
    });
  } catch {
    console.warn(
      `[meterline-leads] shareId=${shareId.slice(0, 8)} status=email_telemetry_update_failed`,
    );
  }

  return {
    emailSent: emailResult.sent,
    emailStatus: emailResult.status,
    emailMessage: emailResult.message,
  };
}

export interface LeadExecutionDeps {
  env: Pick<
    ApiEnvConfig,
    'PUBLIC_APP_URL' | 'PUBLIC_API_URL' | 'REPORT_DEFAULT_TTL_DAYS'
  >;
  repository: ReportPersistenceRepository;
  emailService: TransactionalEmailService;
  now?: () => Date;
}

export async function executeCreateLead(
  rawBody: unknown,
  deps: LeadExecutionDeps,
): Promise<{ status: 200 | 201; payload: CreateLeadResponse }> {
  const now = deps.now ?? (() => new Date());

  if (!deps.repository.isConfigured()) {
    throw new PersistenceError(
      'PERSISTENCE_NOT_CONFIGURED',
      503,
      'Saving reports requires backend database configuration. Cost calculations remain available.',
    );
  }

  const parsed = CreateLeadRequestSchema.parse(rawBody);
  const emailNormalized = normalizeEmailAddress(parsed.email);

  const calcReq = parsed.calculationRequest;
  const workloads =
    'workloads' in calcReq ? calcReq.workloads : [calcReq.workload];
  const assumptions = {
    ...(calcReq.assumptions ?? {}),
    ...(calcReq.pricingAsOf ? { pricingAsOf: calcReq.pricingAsOf } : {}),
  };

  // Recompute deterministically server-side so saved public reports can never
  // contain client-tampered spend or savings figures.
  const calcResult = analyzeWorkloads(workloads, {
    assumptions,
    ...(assumptions.pricingAsOf ? { pricingAsOf: assumptions.pricingAsOf } : {}),
  });

  const sanitizedPayload = buildSanitizedPublicReportPayload(calcResult);
  const reportHash = computeCanonicalReportHash(sanitizedPayload);
  const currentDate = now();
  const nowIso = currentDate.toISOString();

  const candidateShareId = generateShareId();
  const expiresAt =
    deps.env.REPORT_DEFAULT_TTL_DAYS > 0
      ? new Date(
          currentDate.getTime() + deps.env.REPORT_DEFAULT_TTL_DAYS * 86_400_000,
        ).toISOString()
      : null;

  const record = await deps.repository.createOrReuseLeadAndPublicReport({
    shareId: candidateShareId,
    reportHash,
    expiresAt,
    payload: sanitizedPayload,
    email: parsed.email.trim(),
    emailNormalized,
    company: parsed.company,
    role: parsed.role,
    monthlySpendBand: parsed.monthlySpendBand,
    consentedAt: nowIso,
    nowIso,
  });

  const shareUrl = `${deps.env.PUBLIC_APP_URL}/r/${record.shareId}`;
  const ogImageUrl = `${deps.env.PUBLIC_API_URL}/api/reports/${record.shareId}/og.png`;

  const dispatch = await coordinateReportEmailDispatch({
    repository: deps.repository,
    emailService: deps.emailService,
    leadId: record.leadId,
    toEmail: emailNormalized,
    shareId: record.shareId,
    shareUrl,
    report: record.payload,
    nowDate: currentDate,
  });

  const payload = CreateLeadResponseSchema.parse({
    shareId: record.shareId,
    shareUrl,
    ogImageUrl,
    expiresAt: record.expiresAt,
    duplicateReportReused: record.duplicateReportReused,
    emailSent: dispatch.emailSent,
    emailStatus: dispatch.emailStatus,
    emailMessage: dispatch.emailMessage,
    report: record.payload,
  });

  return {
    status: record.duplicateReportReused ? 200 : 201,
    payload,
  };
}

export async function executeRetryLeadEmail(
  rawBody: unknown,
  deps: LeadExecutionDeps,
): Promise<RetryLeadEmailResponse> {
  const now = deps.now ?? (() => new Date());

  if (!deps.repository.isConfigured()) {
    throw new PersistenceError(
      'PERSISTENCE_NOT_CONFIGURED',
      503,
      'Retrying email delivery requires backend database configuration.',
    );
  }

  const parsed = RetryLeadEmailRequestSchema.parse(rawBody);
  const emailNormalized = normalizeEmailAddress(parsed.email);
  const currentDate = now();

  const target = await deps.repository.findLeadForRetry({
    shareId: parsed.shareId,
    emailNormalized,
  });

  if (!target) {
    throw new PersistenceError(
      'REPORT_NOT_FOUND',
      404,
      'Matching saved report not found for this email and share link.',
    );
  }

  if (target.status === 'revoked') {
    throw new PersistenceError(
      'REPORT_REVOKED',
      410,
      'This shared report has been revoked and is no longer accessible.',
    );
  }

  if (
    target.expiresAt !== null &&
    Date.parse(target.expiresAt) <= currentDate.getTime()
  ) {
    throw new PersistenceError(
      'REPORT_EXPIRED',
      410,
      'This shared report link has expired.',
    );
  }

  const shareUrl = `${deps.env.PUBLIC_APP_URL}/r/${target.shareId}`;
  const dispatch = await coordinateReportEmailDispatch({
    repository: deps.repository,
    emailService: deps.emailService,
    leadId: target.leadId,
    toEmail: emailNormalized,
    shareId: target.shareId,
    shareUrl,
    report: target.payload,
    nowDate: currentDate,
  });

  return RetryLeadEmailResponseSchema.parse({
    shareId: target.shareId,
    emailSent: dispatch.emailSent,
    emailStatus: dispatch.emailStatus,
    emailMessage: dispatch.emailMessage,
  });
}

export async function resolveActivePublicReport(
  rawShareId: string | undefined,
  repository: ReportPersistenceRepository,
  now: () => Date,
  ogCache?: OgImageCache,
): Promise<StoredPublicReport> {
  const shareId = ShareIdSchema.parse(rawShareId ?? '');

  if (!repository.isConfigured()) {
    throw new PersistenceError(
      'PERSISTENCE_NOT_CONFIGURED',
      503,
      'Public report storage is unavailable because Supabase credentials are not configured.',
    );
  }

  const stored = await repository.findPublicReportByShareId(shareId);
  if (!stored) {
    ogCache?.invalidateByShareId(shareId);
    throw new PersistenceError(
      'REPORT_NOT_FOUND',
      404,
      'Shared report not found.',
    );
  }

  if (stored.status === 'revoked') {
    ogCache?.invalidateByShareId(stored.shareId);
    throw new PersistenceError(
      'REPORT_REVOKED',
      410,
      'This shared report has been revoked and is no longer publicly accessible.',
    );
  }

  if (
    stored.expiresAt !== null &&
    Date.parse(stored.expiresAt) <= now().getTime()
  ) {
    ogCache?.invalidateByShareId(stored.shareId);
    throw new PersistenceError(
      'REPORT_EXPIRED',
      410,
      'This shared report link has expired.',
    );
  }

  return stored;
}

export async function executeGetPublicReport(
  rawShareId: string | undefined,
  deps: {
    repository: ReportPersistenceRepository;
    ogCache?: OgImageCache;
    now?: () => Date;
  },
): Promise<PublicReportResponse> {
  const now = deps.now ?? (() => new Date());
  const stored = await resolveActivePublicReport(
    rawShareId,
    deps.repository,
    now,
    deps.ogCache,
  );

  return PublicReportResponseSchema.parse({
    shareId: stored.shareId,
    createdAt: stored.createdAt,
    expiresAt: stored.expiresAt,
    report: stored.payload,
  });
}

export async function executeGetPublicReportOgImage(
  rawShareId: string | undefined,
  deps: {
    repository: ReportPersistenceRepository;
    ogCache: OgImageCache;
    now?: () => Date;
  },
): Promise<Buffer> {
  const now = deps.now ?? (() => new Date());
  const stored = await resolveActivePublicReport(
    rawShareId,
    deps.repository,
    now,
    deps.ogCache,
  );

  const cacheKey = `${stored.shareId}:${stored.payload.summary.pricingAsOf}`;
  return deps.ogCache.getOrRender(cacheKey, stored.payload);
}

export async function buildPublicReportMetadataHtml(
  rawShareId: string | undefined,
  deps: {
    env: Pick<ApiEnvConfig, 'PUBLIC_APP_URL' | 'PUBLIC_API_URL'>;
    repository: ReportPersistenceRepository;
    ogCache?: OgImageCache;
    now?: () => Date;
  },
): Promise<{ status: number; html: string }> {
  const now = deps.now ?? (() => new Date());

  try {
    const stored = await resolveActivePublicReport(
      rawShareId,
      deps.repository,
      now,
      deps.ogCache,
    );
    const { summary, workloads } = stored.payload;

    const monthlySavings = formatUsd(summary.totalMonthlySavingsWithCommitted);
    const annualSavings = formatUsd(summary.totalAnnualSavingsWithCommitted);
    const currentMonthly = formatUsd(summary.currentMonthlyCost);
    const optimizedMonthly = formatUsd(summary.optimizedMonthlyCostAfterCommitted);

    const title = `Meterline Report — Est. ${monthlySavings}/mo LLM Savings`;
    const description = `${workloads.length} workload(s) evaluated on ${summary.pricingAsOf}: reduce spend from ${currentMonthly}/mo to ${optimizedMonthly}/mo (${annualSavings}/yr estimated opportunity).`;
    const ogImageUrl = `${deps.env.PUBLIC_API_URL}/api/reports/${encodeURIComponent(stored.shareId)}/og.png`;
    const interactiveUrl = `${deps.env.PUBLIC_APP_URL}/r/${encodeURIComponent(stored.shareId)}`;

    return {
      status: 200,
      html: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${escapeHtml(ogImageUrl)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:url" content="${escapeHtml(interactiveUrl)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImageUrl)}" />
  </head>
  <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:32px;">
    <main style="max-width:720px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;">
      <p style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4f46e5;margin:0;">Meterline Public Sanitized Report</p>
      <h1 style="margin:8px 0 12px;font-size:24px;">Estimated ${escapeHtml(monthlySavings)}/mo Savings Opportunity</h1>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(description)}</p>
      <p style="margin:0 0 22px;font-size:13px;color:#64748b;">Private contact, company, and custom workload labels are stripped from public reports.</p>
      <a href="${escapeHtml(interactiveUrl)}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px;">Open Interactive Report</a>
    </main>
  </body>
</html>`,
    };
  } catch (err) {
    const status =
      err instanceof PersistenceError
        ? err.statusCode
        : err && typeof err === 'object' && 'issues' in err
          ? 400
          : 404;
    const heading =
      status === 410
        ? 'Shared Report Unavailable'
        : status === 400
          ? 'Invalid Report Link'
          : status === 503
            ? 'Metadata Unavailable'
            : 'Shared Report Not Found';
    const safeMessage =
      err instanceof PersistenceError
        ? err.message
        : 'This shared optimization report could not be found or is no longer available.';

    return {
      status,
      html: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(heading)} — Meterline</title>
    <meta name="robots" content="noindex" />
  </head>
  <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:32px;">
    <main style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;">
      <h1 style="margin:0 0 12px;font-size:22px;">${escapeHtml(heading)}</h1>
      <p style="margin:0 0 20px;font-size:14px;color:#475569;">${escapeHtml(safeMessage)}</p>
      <a href="${escapeHtml(deps.env.PUBLIC_APP_URL)}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:8px;">Return to Meterline Calculator</a>
    </main>
  </body>
</html>`,
    };
  }
}
