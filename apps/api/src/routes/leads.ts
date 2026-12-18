import { Router, type RequestHandler } from 'express';
import type { ApiEnvConfig } from '../config/env.js';
import {
  executeCreateLead,
  executeRetryLeadEmail,
} from '../handlers/endpointCore.js';
import type { TransactionalEmailService } from '../services/emailService.js';
import type { ReportPersistenceRepository } from '../services/persistenceService.js';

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

export function createLeadsRouter(options: CreateLeadsRouterOptions): Router {
  const router = Router();

  router.post('/leads', options.leadRateLimiter, async (req, res, next) => {
    try {
      const result = await executeCreateLead(req.body, {
        env: options.env,
        repository: options.repository,
        emailService: options.emailService,
        now: options.now,
      });
      res.status(result.status).json(result.payload);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/leads/retry-email',
    options.leadRateLimiter,
    async (req, res, next) => {
      try {
        const result = await executeRetryLeadEmail(req.body, {
          env: options.env,
          repository: options.repository,
          emailService: options.emailService,
          now: options.now,
        });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
