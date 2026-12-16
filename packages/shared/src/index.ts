import { z } from 'zod';

export const APP_NAME = 'Meterline — LLM Cost Optimizer' as const;

export const SUPPORTED_PROVIDERS = ['openai', 'anthropic', 'google'] as const;

export type SupportedProvider = (typeof SUPPORTED_PROVIDERS)[number];

export const ProviderSchema = z.enum(SUPPORTED_PROVIDERS);

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  providers: z.array(ProviderSchema),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
