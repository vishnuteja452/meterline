import { Router, type Response } from 'express';
import type { ApiEnvConfig } from '../config/env.js';
import {
  NON_CACHEABLE_HEADERS,
  buildPublicReportMetadataHtml,
  executeGetPublicReport,
  executeGetPublicReportOgImage,
} from '../handlers/endpointCore.js';
import type { OgImageCache } from '../services/ogImageService.js';
import type { ReportPersistenceRepository } from '../services/persistenceService.js';

export interface CreateReportsRouterOptions {
  env: Pick<ApiEnvConfig, 'PUBLIC_APP_URL' | 'PUBLIC_API_URL'>;
  repository: ReportPersistenceRepository;
  ogCache: OgImageCache;
  now?: () => Date;
}

function setNonCacheablePublicHeaders(res: Response): void {
  res.setHeader('Cache-Control', NON_CACHEABLE_HEADERS['Cache-Control']);
  res.setHeader('Pragma', NON_CACHEABLE_HEADERS.Pragma);
}

export function createReportsApiRouter(
  options: CreateReportsRouterOptions,
): Router {
  const router = Router();

  router.get('/reports/:shareId', async (req, res, next) => {
    try {
      const response = await executeGetPublicReport(req.params.shareId, {
        repository: options.repository,
        ogCache: options.ogCache,
        now: options.now,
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
      const pngBuffer = await executeGetPublicReportOgImage(req.params.shareId, {
        repository: options.repository,
        ogCache: options.ogCache,
        now: options.now,
      });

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
 * Crawler-friendly Open Graph HTML metadata route served at `/r/:shareId`.
 * Renders dynamic og:title, og:description, og:image, and Twitter Card metadata without
 * exposing internal DB UUIDs, email addresses, private workload names, or private lead info.
 */
export function createPublicReportMetadataRouter(
  options: Omit<CreateReportsRouterOptions, 'ogCache'> & {
    ogCache?: OgImageCache;
  },
): Router {
  const router = Router();

  router.get('/r/:shareId', async (req, res) => {
    const rendered = await buildPublicReportMetadataHtml(req.params.shareId, {
      env: options.env,
      repository: options.repository,
      ogCache: options.ogCache,
      now: options.now,
    });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    setNonCacheablePublicHeaders(res);
    res.status(rendered.status).send(rendered.html);
  });

  return router;
}
