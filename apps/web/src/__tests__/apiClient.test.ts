import { describe, expect, it } from 'vitest';
import { resolveApiBaseUrl } from '../services/apiClient.js';

describe('apiClient base URL resolution', () => {
  it('uses same-origin relative API paths in production when VITE_API_BASE_URL is unset', () => {
    expect(resolveApiBaseUrl(undefined, false)).toBe('');
    expect(resolveApiBaseUrl('', false)).toBe('');
    expect(resolveApiBaseUrl('   ', false)).toBe('');
  });

  it('uses configured VITE_API_BASE_URL without trailing slashes when explicitly provided', () => {
    expect(
      resolveApiBaseUrl('https://meterline-iota.vercel.app/', false),
    ).toBe('https://meterline-iota.vercel.app');
  });

  it('retains explicit dev fallback only when in local dev mode', () => {
    expect(resolveApiBaseUrl(undefined, true, 'http://localhost:4000')).toBe(
      'http://localhost:4000',
    );
  });
});
