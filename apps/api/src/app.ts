import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { HealthResponseSchema, SUPPORTED_PROVIDERS } from '@meterline/shared';

/**
 * Creates the Express application instance without binding a network port,
 * allowing deterministic HTTP testing with Supertest.
 */
export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
    }),
  );
  app.use(express.json({ limit: '64kb' }));

  app.get('/health', (_req, res) => {
    const payload = HealthResponseSchema.parse({
      status: 'ok',
      service: '@meterline/api',
      providers: [...SUPPORTED_PROVIDERS],
    });
    res.status(200).json(payload);
  });

  return app;
}
