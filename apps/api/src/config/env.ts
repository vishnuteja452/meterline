import { z } from 'zod';

export const LlmProviderTypeSchema = z.enum(['openai', 'anthropic', 'gemini']);
export type LlmProviderType = z.infer<typeof LlmProviderTypeSchema>;

const OptionalSecretSchema = z
  .string()
  .optional()
  .transform((val) => {
    const trimmed = val?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  });

export const ApiEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  LLM_PROVIDER: LlmProviderTypeSchema.default('openai'),
  LLM_MODEL: z
    .string()
    .optional()
    .transform((val) => {
      const trimmed = val?.trim();
      return trimmed && trimmed.length > 0 ? trimmed : undefined;
    }),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(500).max(60_000).default(15_000),
  LLM_MAX_TOKENS: z.coerce.number().int().min(256).max(4096).default(1200),
  LLM_DAILY_SPEND_CAP_USD: z.coerce.number().finite().min(0).max(5).default(5),
  OPENAI_API_KEY: OptionalSecretSchema,
  ANTHROPIC_API_KEY: OptionalSecretSchema,
  GEMINI_API_KEY: OptionalSecretSchema,
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1_000).default(15 * 60 * 1_000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(120),
  INTAKE_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .min(1_000)
    .default(15 * 60 * 1_000),
  INTAKE_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(20),
  LEAD_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .min(1_000)
    .default(15 * 60 * 1_000),
  LEAD_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(15),
  SUPABASE_URL: OptionalSecretSchema,
  SUPABASE_SERVICE_ROLE_KEY: OptionalSecretSchema,
  RESEND_API_KEY: OptionalSecretSchema,
  RESEND_FROM_EMAIL: OptionalSecretSchema,
  PUBLIC_APP_URL: z
    .string()
    .trim()
    .url()
    .default('http://localhost:5173')
    .transform((v) => v.replace(/\/+$/, '')),
  PUBLIC_API_URL: z
    .string()
    .trim()
    .url()
    .default('http://localhost:4000')
    .transform((v) => v.replace(/\/+$/, '')),
  REPORT_DEFAULT_TTL_DAYS: z.coerce.number().int().min(0).max(365).default(90),
});

export type ApiEnvConfig = z.infer<typeof ApiEnvSchema>;

export const DEFAULT_LLM_MODELS: Record<LlmProviderType, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-haiku-4-5',
  gemini: 'gemini-2.5-flash',
};

export interface ResolvedLlmConfig {
  provider: LlmProviderType;
  model: string;
  apiKey: string | undefined;
  timeoutMs: number;
  maxTokens: number;
  dailySpendCapUsd: number;
}

export function parseApiEnv(
  rawEnv: Record<string, string | undefined> = process.env,
): ApiEnvConfig {
  return ApiEnvSchema.parse(rawEnv);
}

export function resolveLlmConfig(env: ApiEnvConfig): ResolvedLlmConfig {
  const apiKey =
    env.LLM_PROVIDER === 'openai'
      ? env.OPENAI_API_KEY
      : env.LLM_PROVIDER === 'anthropic'
        ? env.ANTHROPIC_API_KEY
        : env.GEMINI_API_KEY;

  return {
    provider: env.LLM_PROVIDER,
    model: env.LLM_MODEL ?? DEFAULT_LLM_MODELS[env.LLM_PROVIDER],
    apiKey,
    timeoutMs: env.LLM_TIMEOUT_MS,
    maxTokens: env.LLM_MAX_TOKENS,
    dailySpendCapUsd: env.LLM_DAILY_SPEND_CAP_USD,
  };
}

export function parseCorsOrigins(corsOrigin: string): string | string[] {
  const origins = corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);
  if (origins.length <= 1) {
    return origins[0] ?? 'http://localhost:5173';
  }
  return origins;
}
