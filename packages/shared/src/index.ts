import { z } from 'zod';
import { ProviderSchema, SUPPORTED_PROVIDERS } from './schemas/pricing.js';

export const APP_NAME = 'Meterline — LLM Cost Optimizer' as const;

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  providers: z.array(ProviderSchema),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export { SUPPORTED_PROVIDERS };
export * from './schemas/index.js';
export * from './pricing/index.js';
export * from './engine/index.js';
