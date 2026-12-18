import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import {
  isCorsOriginAllowed,
  normalizeCorsOrigin,
  parseApiEnv,
  parseCorsOrigins,
  tryNormalizeCorsOrigin,
} from '../config/env.js';

describe('CORS Origin Normalization & Enforcement', () => {
  it('normalizes valid origins with and without trailing slashes', () => {
    expect(normalizeCorsOrigin('https://meterline.vercel.app')).toBe(
      'https://meterline.vercel.app',
    );
    expect(normalizeCorsOrigin('https://meterline.vercel.app/')).toBe(
      'https://meterline.vercel.app',
    );
    expect(parseCorsOrigins('https://Meterline.vercel.app/')).toEqual([
      'https://meterline.vercel.app',
    ]);
  });

  it('supports multiple origins and trims whitespace cleanly', () => {
    expect(
      parseCorsOrigins(
        '  https://meterline.vercel.app/ ,   http://localhost:5173/ , https://preview.meterline.dev  ',
      ),
    ).toEqual([
      'https://meterline.vercel.app',
      'http://localhost:5173',
      'https://preview.meterline.dev',
    ]);

    const parsedEnv = parseApiEnv({
      CORS_ORIGIN: ' https://app.meterline.dev/ , https://app.meterline.dev ',
    });
    expect(parsedEnv.CORS_ORIGIN).toBe('https://app.meterline.dev');
  });

  it('rejects invalid, non-HTTP(S), path-bearing, and wildcard origins without wildcard fallback', () => {
    const invalidInputs = [
      '*',
      'not-a-url',
      'ftp://meterline.vercel.app',
      'javascript:alert(1)',
      'https://meterline.vercel.app/dashboard',
      'https://meterline.vercel.app?foo=bar',
      'https://user:pass@meterline.vercel.app',
    ];

    for (const invalid of invalidInputs) {
      expect(() => parseCorsOrigins(invalid)).toThrow();
      expect(() => parseApiEnv({ CORS_ORIGIN: invalid })).toThrow();
      expect(tryNormalizeCorsOrigin(invalid)).toBeNull();
    }
  });

  it('handles empty vs omitted CORS_ORIGIN explicitly without falling back to wildcard', () => {
    expect(parseApiEnv({}).CORS_ORIGIN).toBe('http://localhost:5173');

    for (const empty of ['', '   ', ' , , ']) {
      expect(() => parseCorsOrigins(empty)).toThrow();
      expect(() => parseApiEnv({ CORS_ORIGIN: empty })).toThrow();
    }

    expect(isCorsOriginAllowed('https://any.example', [])).toBe(false);
    expect(isCorsOriginAllowed('ftp://meterline.vercel.app', ['http://localhost:5173'])).toBe(
      false,
    );
  });

  it('enforces normalized origin matching in Express HTTP CORS responses', async () => {
    const app = createApp({
      env: {
        CORS_ORIGIN: '  https://meterline.vercel.app/ , http://localhost:5173/  ',
      },
    });

    const allowedExact = await request(app)
      .get('/health')
      .set('Origin', 'https://meterline.vercel.app');
    expect(allowedExact.status).toBe(200);
    expect(allowedExact.headers['access-control-allow-origin']).toBe(
      'https://meterline.vercel.app',
    );

    const allowedCaseAndSlash = await request(app)
      .get('/health')
      .set('Origin', 'https://Meterline.vercel.app/');
    expect(allowedCaseAndSlash.status).toBe(200);
    expect(allowedCaseAndSlash.headers['access-control-allow-origin']).toBe(
      'https://Meterline.vercel.app/',
    );

    const disallowedOrigin = await request(app)
      .get('/health')
      .set('Origin', 'https://evil.example');
    expect(disallowedOrigin.status).toBe(200);
    expect(disallowedOrigin.headers['access-control-allow-origin']).toBeUndefined();

    const malformedOrigin = await request(app)
      .get('/health')
      .set('Origin', 'ftp://bad.example');
    expect(malformedOrigin.status).toBe(200);
    expect(malformedOrigin.headers['access-control-allow-origin']).toBeUndefined();
  });
});
