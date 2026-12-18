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

export function normalizeCorsOrigin(rawOrigin: string): string {
  const trimmed = rawOrigin.trim();
  if (trimmed.length === 0) {
    throw new Error('CORS origin entry must not be empty.');
  }
  if (trimmed === '*') {
    throw new Error('Wildcard "*" is not allowed in CORS_ORIGIN.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid CORS origin URL: "${trimmed}".`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `Unsupported CORS origin protocol "${parsed.protocol}" in "${trimmed}". Only http and https are allowed.`,
    );
  }
  if (parsed.username || parsed.password) {
    throw new Error('CORS origin must not contain credentials.');
  }
  if (parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new Error(
      `CORS origin "${trimmed}" must be an origin without path, query, or fragment.`,
    );
  }

  return parsed.origin;
}

export function tryNormalizeCorsOrigin(rawOrigin: string): string | null {
  try {
    return normalizeCorsOrigin(rawOrigin);
  } catch {
    return null;
  }
}

export function parseCorsOrigins(corsOrigin: string): string[] {
  const rawEntries = corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);

  if (rawEntries.length === 0) {
    throw new Error(
      'CORS_ORIGIN must configure at least one valid HTTP(S) origin.',
    );
  }

  return Array.from(new Set(rawEntries.map(normalizeCorsOrigin)));
}

export function isCorsOriginAllowed(
  requestOrigin: string | undefined,
  allowedOrigins: readonly string[],
): boolean {
  if (!requestOrigin) {
    return true;
  }
  const normalizedRequestOrigin = tryNormalizeCorsOrigin(requestOrigin);
  if (!normalizedRequestOrigin) {
    return false;
  }
  return allowedOrigins.includes(normalizedRequestOrigin);
}

export const ApiEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z
    .string()
    .optional()
    .transform((val, ctx) => {
      const effective = val === undefined ? 'http://localhost:5173' : val;
      try {
        return parseCorsOrigins(effective).join(',');
      } catch (err) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            err instanceof Error
              ? err.message
              : 'CORS_ORIGIN contains an invalid origin.',
        });
        return z.NEVER;
      }
    }),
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

function normalizeVercelHostOrigin(rawHost: string | undefined): string | null {
  if (!rawHost || rawHost.trim().length === 0) {
    return null;
  }
  const stripped = rawHost
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  return tryNormalizeCorsOrigin(`https://${stripped}`);
}

export function resolveVercelOriginDefaults(
  rawEnv: Record<string, string | undefined>,
): {
  isVercel: boolean;
  appOrigin: string;
  apiOrigin: string;
  corsOrigins: string;
} {
  const productionOrigin = normalizeVercelHostOrigin(
    rawEnv.VERCEL_PROJECT_PRODUCTION_URL,
  );
  const deploymentOrigin = normalizeVercelHostOrigin(rawEnv.VERCEL_URL);
  const isVercel =
    rawEnv.VERCEL === '1' || Boolean(productionOrigin || deploymentOrigin);

  if (!isVercel) {
    return {
      isVercel: false,
      appOrigin: 'http://localhost:5173',
      apiOrigin: 'http://localhost:4000',
      corsOrigins: 'http://localhost:5173',
    };
  }

  const primaryOrigin =
    productionOrigin ?? deploymentOrigin ?? 'https://localhost.invalid';
  const origins = Array.from(
    new Set(
      [productionOrigin, deploymentOrigin].filter(
        (origin): origin is string => Boolean(origin),
      ),
    ),
  );

  return {
    isVercel: true,
    appOrigin: primaryOrigin,
    apiOrigin: primaryOrigin,
    corsOrigins: origins.length > 0 ? origins.join(',') : primaryOrigin,
  };
}

export function parseApiEnv(
  rawEnv: Record<string, string | undefined> = process.env,
): ApiEnvConfig {
  const defaults = resolveVercelOriginDefaults(rawEnv);
  const effectiveEnv: Record<string, string | undefined> = {
    ...rawEnv,
    ...(rawEnv.CORS_ORIGIN === undefined
      ? { CORS_ORIGIN: defaults.corsOrigins }
      : {}),
    ...(rawEnv.PUBLIC_APP_URL === undefined
      ? { PUBLIC_APP_URL: defaults.appOrigin }
      : {}),
    ...(rawEnv.PUBLIC_API_URL === undefined
      ? { PUBLIC_API_URL: defaults.apiOrigin }
      : {}),
  };
  return ApiEnvSchema.parse(effectiveEnv);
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
