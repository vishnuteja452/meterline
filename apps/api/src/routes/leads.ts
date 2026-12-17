import { Router, type RequestHandler } from 'express';
import {
  CreateLeadRequestSchema,
  CreateLeadResponseSchema,
  RetryLeadEmailRequestSchema,
  RetryLeadEmailResponseSchema,
  type EmailDeliveryStatus,
  type SanitizedPublicReportPayload,
  analyzeWorkloads,
  normalizeEmailAddress,
} from '@meterline/shared';
import type { ApiEnvConfig } from '../config/env.js';
import type { TransactionalEmailService } from '../services/emailService.js';
import {
  PersistenceError,
  type ReportPersistenceRepository,
} from '../services/persistenceService.js';
import {
  buildSanitizedPublicReportPayload,
  computeCanonicalReportHash,
  generateShareId,
} from '../services/reportSanitizer.js';

const EMAIL_DISPATCH_LEASE_MS = 120_000;

export interface CreateLeadsRouterOptions {
  env: Pick<
    ApiEnvConfig,
    'PUBLIC_APP_URL' | 'PUBLIC_API_URL' | 'REPORT_DEFAULT_TTL_DAYS'
  >;
  repository: ReportPersistenceRepository;
  emailService: TransactionalEmailService;
  leadRateLimiter: RequestHandler;
  now?: () => Date;
}

interface DispatchOutcome {
  emailSent: boolean;
  emailStatus: EmailDeliveryStatus;
  emailMessage: string;
}

async function coordinateReportEmailDispatch(params: {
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

export function createLeadsRouter(options: CreateLeadsRouterOptions): Router {
  const router = Router();
  const now = options.now ?? (() => new Date());

  router.post('/leads', options.leadRateLimiter, async (req, res, next) => {
    try {
      if (!options.repository.isConfigured()) {
        throw new PersistenceError(
          'PERSISTENCE_NOT_CONFIGURED',
          503,
          'Saving reports requires backend database configuration. Cost calculations remain available.',
        );
      }

      const parsed = CreateLeadRequestSchema.parse(req.body);
      const emailNormalized = normalizeEmailAddress(parsed.email);

      const calcReq = parsed.calculationRequest;
      const workloads =
        'workloads' in calcReq ? calcReq.workloads : [calcReq.workload];
      const assumptions = {
        ...(calcReq.assumptions ?? {}),
        ...(calcReq.pricingAsOf ? { pricingAsOf: calcReq.pricingAsOf } : {}),
      };

      // Recompute deterministically on the backend so saved public reports can never
      // contain client-tampered spend or savings figures.
      const calcResult = analyzeWorkloads(workloads, {
        assumptions,
        ...(assumptions.pricingAsOf
          ? { pricingAsOf: assumptions.pricingAsOf }
          : {}),
      });

      const sanitizedPayload = buildSanitizedPublicReportPayload(calcResult);
      const reportHash = computeCanonicalReportHash(sanitizedPayload);
      const currentDate = now();
      const nowIso = currentDate.toISOString();

      const candidateShareId = generateShareId();
      const expiresAt =
        options.env.REPORT_DEFAULT_TTL_DAYS > 0
          ? new Date(
              currentDate.getTime() +
                options.env.REPORT_DEFAULT_TTL_DAYS * 86_400_000,
            ).toISOString()
          : null;

      // Single DB transaction creates or reuses (email_normalized, report_hash) cleanly.
      const record = await options.repository.createOrReuseLeadAndPublicReport({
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

      const shareUrl = `${options.env.PUBLIC_APP_URL}/r/${record.shareId}`;
      const ogImageUrl = `${options.env.PUBLIC_API_URL}/api/reports/${record.shareId}/og.png`;

      const dispatch = await coordinateReportEmailDispatch({
        repository: options.repository,
        emailService: options.emailService,
        leadId: record.leadId,
        toEmail: emailNormalized,
        shareId: record.shareId,
        shareUrl,
        report: record.payload,
        nowDate: currentDate,
      });

      const responsePayload = CreateLeadResponseSchema.parse({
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

      res.status(record.duplicateReportReused ? 200 : 201).json(responsePayload);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/leads/retry-email',
    options.leadRateLimiter,
    async (req, res, next) => {
      try {
        if (!options.repository.isConfigured()) {
          throw new PersistenceError(
            'PERSISTENCE_NOT_CONFIGURED',
            503,
            'Retrying email delivery requires backend database configuration.',
          );
        }

        const parsed = RetryLeadEmailRequestSchema.parse(req.body);
        const emailNormalized = normalizeEmailAddress(parsed.email);
        const currentDate = now();

        const target = await options.repository.findLeadForRetry({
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

        const shareUrl = `${options.env.PUBLIC_APP_URL}/r/${target.shareId}`;
        const dispatch = await coordinateReportEmailDispatch({
          repository: options.repository,
          emailService: options.emailService,
          leadId: target.leadId,
          toEmail: emailNormalized,
          shareId: target.shareId,
          shareUrl,
          report: target.payload,
          nowDate: currentDate,
        });

        const responsePayload = RetryLeadEmailResponseSchema.parse({
          shareId: target.shareId,
          emailSent: dispatch.emailSent,
          emailStatus: dispatch.emailStatus,
          emailMessage: dispatch.emailMessage,
        });

        res.status(200).json(responsePayload);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
