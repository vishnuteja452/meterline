import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { HealthResponseSchema, SUPPORTED_PROVIDERS } from '@meterline/shared';
import {
  type ApiEnvConfig,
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
import {
  type DailySpendTracker,
  type LlmProviderCaller,
  type WorkloadIntakeService,
  createWorkloadIntakeService,
} from './services/llmIntakeService.js';

export interface CreateAppOptions {
  env?: Partial<ApiEnvConfig>;
  intakeService?: WorkloadIntakeService;
  callLlm?: LlmProviderCaller;
  fetchImpl?: typeof fetch;
  spendTracker?: DailySpendTracker;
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

  const app = express();
  app.disable('x-powered-by');
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(helmet());
  app.use(
    cors({
      origin: parseCorsOrigins(env.CORS_ORIGIN),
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

  app.use('/api', apiLimiter);
  app.use('/api', createCalculateRouter());
  app.use('/api', createIntakeRouter(intakeService, intakeLimiter));

  app.use(notFoundHandler);
  app.use(apiErrorHandler);

  return app;
}
