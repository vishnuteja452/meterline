import { Router, type Response } from 'express';
import {
  PublicReportResponseSchema,
  ShareIdSchema,
} from '@meterline/shared';
import type { ApiEnvConfig } from '../config/env.js';
import type { OgImageCache } from '../services/ogImageService.js';
import {
  PersistenceError,
  type ReportPersistenceRepository,
  type StoredPublicReport,
} from '../services/persistenceService.js';

export interface CreateReportsRouterOptions {
  env: Pick<ApiEnvConfig, 'PUBLIC_APP_URL' | 'PUBLIC_API_URL'>;
  repository: ReportPersistenceRepository;
  ogCache: OgImageCache;
  now?: () => Date;
}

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

/**
 * Prevent HTTP browsers, proxies, and CDNs from serving a previously cached
 * response after a report has been revoked or has passed its expiration time.
 */
function setNonCacheablePublicHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
}

async function resolveActivePublicReport(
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

  if (stored.expiresAt !== null && Date.parse(stored.expiresAt) <= now().getTime()) {
    ogCache?.invalidateByShareId(stored.shareId);
    throw new PersistenceError(
      'REPORT_EXPIRED',
      410,
      'This shared report link has expired.',
    );
  }

  return stored;
}

export function createReportsApiRouter(
  options: CreateReportsRouterOptions,
): Router {
  const router = Router();
  const now = options.now ?? (() => new Date());

  router.get('/reports/:shareId', async (req, res, next) => {
    try {
      const stored = await resolveActivePublicReport(
        req.params.shareId,
        options.repository,
        now,
        options.ogCache,
      );

      const response = PublicReportResponseSchema.parse({
        shareId: stored.shareId,
        createdAt: stored.createdAt,
        expiresAt: stored.expiresAt,
        report: stored.payload,
      });

      setNonCacheablePublicHeaders(res);
      res.status(200).json(response);
    } catch (err) {
      setNonCacheablePublicHeaders(res);
      next(err);
    }
  });

  router.get('/reports/:shareId/og.png', async (req, res, next) => {
    try {
      const stored = await resolveActivePublicReport(
        req.params.shareId,
        options.repository,
        now,
        options.ogCache,
      );

      const cacheKey = `${stored.shareId}:${stored.payload.summary.pricingAsOf}`;
      const pngBuffer = options.ogCache.getOrRender(cacheKey, stored.payload);

      res.setHeader('Content-Type', 'image/png');
      setNonCacheablePublicHeaders(res);
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.status(200).send(pngBuffer);
    } catch (err) {
      setNonCacheablePublicHeaders(res);
      next(err);
    }
  });

  return router;
}

/**
 * Crawler-friendly Open Graph HTML metadata route served at `/r/:shareId` on the backend.
 * Renders dynamic og:title, og:description, og:image, and Twitter Card metadata without
 * exposing internal DB UUIDs, email addresses, private workload names, or private lead info.
 */
export function createPublicReportMetadataRouter(
  options: Omit<CreateReportsRouterOptions, 'ogCache'> & {
    ogCache?: OgImageCache;
  },
): Router {
  const router = Router();
  const now = options.now ?? (() => new Date());

  router.get('/r/:shareId', async (req, res) => {
    try {
      const stored = await resolveActivePublicReport(
        req.params.shareId,
        options.repository,
        now,
        options.ogCache,
      );
      const { summary, workloads } = stored.payload;

      const monthlySavings = formatUsd(summary.totalMonthlySavingsWithCommitted);
      const annualSavings = formatUsd(summary.totalAnnualSavingsWithCommitted);
      const currentMonthly = formatUsd(summary.currentMonthlyCost);
      const optimizedMonthly = formatUsd(summary.optimizedMonthlyCostAfterCommitted);

      const title = `Meterline Report — Est. ${monthlySavings}/mo LLM Savings`;
      const description = `${workloads.length} workload(s) evaluated on ${summary.pricingAsOf}: reduce spend from ${currentMonthly}/mo to ${optimizedMonthly}/mo (${annualSavings}/yr estimated opportunity).`;
      const ogImageUrl = `${options.env.PUBLIC_API_URL}/api/reports/${encodeURIComponent(stored.shareId)}/og.png`;
      const interactiveUrl = `${options.env.PUBLIC_APP_URL}/r/${encodeURIComponent(stored.shareId)}`;

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      setNonCacheablePublicHeaders(res);
      res.status(200).send(`<!doctype html>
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
</html>`);
    } catch (err) {
      const statusCode =
        err instanceof PersistenceError
          ? err.statusCode
          : err && typeof err === 'object' && 'issues' in err
            ? 400
            : 404;
      const heading =
        statusCode === 410
          ? 'Shared Report Unavailable'
          : statusCode === 400
            ? 'Invalid Report Link'
            : 'Shared Report Not Found';
      const safeMessage =
        err instanceof PersistenceError
          ? err.message
          : 'This shared optimization report could not be found or is no longer available.';

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      setNonCacheablePublicHeaders(res);
      res.status(statusCode).send(`<!doctype html>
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
      <a href="${escapeHtml(options.env.PUBLIC_APP_URL)}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:8px;">Return to Meterline Calculator</a>
    </main>
  </body>
</html>`);
    }
  });

  return router;
}
