import { describe, expect, it } from 'vitest';
import { APP_NAME, HealthResponseSchema, SUPPORTED_PROVIDERS } from '../index.js';

describe('@meterline/shared smoke test', () => {
  it('exposes application metadata and supported providers', () => {
    expect(APP_NAME).toBe('Meterline — LLM Cost Optimizer');
    expect(SUPPORTED_PROVIDERS).toEqual([
      'openai',
      'anthropic',
      'google',
      'mistral',
      'deepseek',
      'together',
    ]);
  });

  it('validates a health payload with Zod', () => {
    const parsed = HealthResponseSchema.parse({
      status: 'ok',
      service: '@meterline/api',
      providers: [...SUPPORTED_PROVIDERS],
    });
    expect(parsed.status).toBe('ok');
    expect(parsed.providers).toHaveLength(6);
  });
});
