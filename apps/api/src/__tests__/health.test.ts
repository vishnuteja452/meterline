import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';

describe('GET /health', () => {
  it('returns status ok and supported providers from @meterline/shared', async () => {
    const app = createApp();
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      service: '@meterline/api',
      providers: ['openai', 'anthropic', 'google', 'mistral', 'deepseek', 'together'],
    });
  });
});
