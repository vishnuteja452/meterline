import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { HealthResponseSchema, SUPPORTED_PROVIDERS } from '@meterline/shared';
import {
  type ApiEnvConfig,
  isCorsOriginAllowed,
  parseApiEnv,
  parseCorsOrigins,
} from './config/env.js';
import {
  apiErrorHandler,
  jsonSyntaxErrorHandler,
  notFoundHandler,
} from './middleware/errorHandler.js';
import { createCalculateRouter } from './routes/calculate.js';
import { createIntakeRouter } from './routes/intake.js';
import { createLeadsRouter } from './routes/leads.js';
import {
  createPublicReportMetadataRouter,
  createReportsApiRouter,
} from './routes/reports.js';
import {
  type ResendEmailSender,
  type TransactionalEmailService,
  createResendEmailService,
} from './services/emailService.js';
import {
  type DailySpendTracker,
  type LlmProviderCaller,
  type WorkloadIntakeService,
  createWorkloadIntakeService,
} from './services/llmIntakeService.js';
import { OgImageCache } from './services/ogImageService.js';
import {
  type ReportPersistenceRepository,
  createSupabaseReportRepository,
} from './services/persistenceService.js';

export interface CreateAppOptions {
  env?: Partial<ApiEnvConfig>;
  intakeService?: WorkloadIntakeService;
  callLlm?: LlmProviderCaller;
  fetchImpl?: typeof fetch;
  spendTracker?: DailySpendTracker;
  reportRepository?: ReportPersistenceRepository;
  emailService?: TransactionalEmailService;
  resendSender?: ResendEmailSender;
  ogCache?: OgImageCache;
  now?: () => Date;
}

/**
 * Creates the Express application instance without binding a network port,
 * allowing deterministic HTTP testing with Supertest.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const baseEnv = parseApiEnv();
  const env: ApiEnvConfig = {
    ...baseEnv,
    ...(options.env ?? {}),
  };

  const intakeService =
    options.intakeService ??
    createWorkloadIntakeService({
      env,
      callLlm: options.callLlm,
      fetchImpl: options.fetchImpl,
      spendTracker: options.spendTracker,
    });

  const reportRepository =
    options.reportRepository ?? createSupabaseReportRepository(env);

  const emailService =
    options.emailService ??
    createResendEmailService(env, options.resendSender);

  const ogCache = options.ogCache ?? new OgImageCache();

  const apiLimiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests from this IP. Please try again later.',
      },
    },
  });

  const intakeLimiter = rateLimit({
    windowMs: env.INTAKE_RATE_LIMIT_WINDOW_MS,
    limit: env.INTAKE_RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: {
        code: 'INTAKE_RATE_LIMITED',
        message:
          'Too many natural-language intake requests from this IP. Please wait before trying again or use the manual workload form.',
      },
    },
  });

  const leadLimiter = rateLimit({
    windowMs: env.LEAD_RATE_LIMIT_WINDOW_MS,
    limit: env.LEAD_RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: {
        code: 'LEAD_RATE_LIMITED',
        message:
          'Too many report-save requests from this IP. Please try again later.',
      },
    },
  });

  const allowedCorsOrigins = parseCorsOrigins(env.CORS_ORIGIN);

  const app = express();
  app.disable('x-powered-by');
  app.disable('etag');
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(helmet());
  app.use(
    cors({
      origin: (requestOrigin, callback) => {
        callback(null, isCorsOriginAllowed(requestOrigin, allowedCorsOrigins));
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(express.json({ limit: '64kb' }));
  app.use(jsonSyntaxErrorHandler);

  app.get('/health', (_req, res) => {
    const payload = HealthResponseSchema.parse({
      status: 'ok',
      service: '@meterline/api',
      providers: [...SUPPORTED_PROVIDERS],
    });
    res.status(200).json(payload);
  });

  // Server-rendered crawler metadata route for /r/:shareId
  app.use(
    createPublicReportMetadataRouter({
      env,
      repository: reportRepository,
      ogCache,
      now: options.now,
    }),
  );

  app.use('/api', apiLimiter);
  app.use('/api', createCalculateRouter());
  app.use('/api', createIntakeRouter(intakeService, intakeLimiter));
  app.use(
    '/api',
    createLeadsRouter({
      env,
      repository: reportRepository,
      emailService,
      leadRateLimiter: leadLimiter,
      now: options.now,
    }),
  );
  app.use(
    '/api',
    createReportsApiRouter({
      env,
      repository: reportRepository,
      ogCache,
      now: options.now,
    }),
  );

  app.use(notFoundHandler);
  app.use(apiErrorHandler);

  return app;
}
