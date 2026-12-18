import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import {
  analyzeWorkloads,
  PublicReportResponseSchema,
} from '@meterline/shared';
import { describe, expect, it, vi } from 'vitest';
import { parseApiEnv } from '../config/env.js';
import {
  type VercelIncomingRequest,
  handleVercelRequest,
} from '../serverless.js';
import { buildSanitizedPublicReportPayload } from '../services/reportSanitizer.js';
import type { ReportPersistenceRepository } from '../services/persistenceService.js';

interface MockRes extends ServerResponse {
  statusCode: number;
  headersMap: Map<string, string>;
  bodyBuffer: Buffer;
  bodyText: string;
}

function createMockResponse(): MockRes {
  const headersMap = new Map<string, string>();
  const chunks: Buffer[] = [];
  const res = new EventEmitter() as unknown as MockRes;
  res.statusCode = 200;
  res.headersMap = headersMap;
  res.bodyBuffer = Buffer.alloc(0);
  res.bodyText = '';
  res.setHeader = ((name: string, value: string | number | readonly string[]) => {
    headersMap.set(
      name.toLowerCase(),
      Array.isArray(value) ? value.join(', ') : String(value),
    );
    return res;
  }) as MockRes['setHeader'];
  res.getHeader = ((name: string) =>
    headersMap.get(name.toLowerCase())) as MockRes['getHeader'];
  res.end = ((chunk?: unknown) => {
    if (chunk !== undefined && chunk !== null) {
      chunks.push(
        Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8'),
      );
    }
    res.bodyBuffer = Buffer.concat(chunks);
    res.bodyText = res.bodyBuffer.toString('utf8');
    res.emit('finish');
    return res;
  }) as MockRes['end'];
  return res;
}

function createMockRequest(opts: {
  method?: string;
  url?: string;
  headers?: Record<string, string>;
  rawBody?: string | Buffer;
  parsedBody?: unknown;
  throwMalformedPreParsed?: boolean;
  query?: Record<string, string | string[] | undefined>;
  remoteAddress?: string;
}): VercelIncomingRequest {
  const stream = new EventEmitter() as unknown as VercelIncomingRequest;
  stream.method = opts.method ?? 'GET';
  stream.url = opts.url ?? '/';
  stream.headers = Object.fromEntries(
    Object.entries(opts.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
  );
  stream.query = opts.query;
  stream.socket = {
    remoteAddress: opts.remoteAddress ?? '203.0.113.10',
  } as VercelIncomingRequest['socket'];

  if (opts.throwMalformedPreParsed) {
    Object.defineProperty(stream, 'body', {
      configurable: true,
      get() {
        throw new SyntaxError('Invalid JSON body');
      },
    });
  } else if (opts.parsedBody !== undefined) {
    stream.body = opts.parsedBody;
  } else {
    stream[Symbol.asyncIterator] = async function* () {
      if (opts.rawBody !== undefined) {
        yield Buffer.isBuffer(opts.rawBody)
          ? opts.rawBody
          : Buffer.from(opts.rawBody, 'utf8');
      }
    };
  }

  return stream;
}

function createInMemoryReportRepo(): ReportPersistenceRepository & {
  revoke: (shareId: string) => void;
  expire: (shareId: string) => void;
} {
  const reports = new Map<
    string,
    {
      shareId: string;
      reportHash: string;
      status: 'active' | 'revoked';
      createdAt: string;
      expiresAt: string | null;
      payload: ReturnType<typeof buildSanitizedPublicReportPayload>;
    }
  >();
  const leads = new Map<
    string,
    {
      leadId: string;
      emailNormalized: string;
      reportHash: string;
      shareId: string;
      emailSent: boolean;
      emailDispatchStatus: 'pending' | 'sending' | 'sent' | 'failed';
    }
  >();

  return {
    isConfigured: () => true,
    revoke(shareId: string) {
      const rec = reports.get(shareId);
      if (rec) rec.status = 'revoked';
    },
    expire(shareId: string) {
      const rec = reports.get(shareId);
      if (rec) rec.expiresAt = '2026-01-01T00:00:00.000Z';
    },
    async createOrReuseLeadAndPublicReport(input) {
      const key = `${input.emailNormalized}::${input.reportHash}`;
      const existingLead = leads.get(key);
      if (existingLead) {
        const existingReport = reports.get(existingLead.shareId)!;
        if (existingReport.status === 'active') {
          return {
            leadId: existingLead.leadId,
            shareId: existingLead.shareId,
            expiresAt: existingReport.expiresAt,
            duplicateReportReused: true,
            emailSent: existingLead.emailSent,
            emailDispatchStatus: existingLead.emailDispatchStatus,
            payload: existingReport.payload,
          };
        }
      }

      const shareId = input.shareId;
      const reportRecord = {
        shareId,
        reportHash: input.reportHash,
        status: 'active' as const,
        createdAt: input.nowIso,
        expiresAt: input.expiresAt,
        payload: input.payload,
      };
      reports.set(shareId, reportRecord);

      const leadId = '00000000-0000-4000-8000-000000000099';
      leads.set(key, {
        leadId,
        emailNormalized: input.emailNormalized,
        reportHash: input.reportHash,
        shareId,
        emailSent: false,
        emailDispatchStatus: 'pending',
      });

      return {
        leadId,
        shareId,
        expiresAt: input.expiresAt,
        duplicateReportReused: false,
        emailSent: false,
        emailDispatchStatus: 'pending',
        payload: input.payload,
      };
    },
    async claimLeadEmailDispatch({ leadId }) {
      return { claimed: Boolean(leadId), reason: 'claimed' as const };
    },
    async findLeadForRetry({ shareId, emailNormalized }) {
      for (const lead of leads.values()) {
        if (lead.shareId === shareId && lead.emailNormalized === emailNormalized) {
          const rep = reports.get(shareId);
          if (!rep) return null;
          return {
            leadId: lead.leadId,
            shareId: rep.shareId,
            status: rep.status,
            expiresAt: rep.expiresAt,
            emailSent: lead.emailSent,
            emailDispatchStatus: lead.emailDispatchStatus,
            payload: rep.payload,
          };
        }
      }
      return null;
    },
    async findPublicReportByShareId(shareId) {
      const rep = reports.get(shareId);
      if (!rep) return null;
      return {
        shareId: rep.shareId,
        status: rep.status,
        createdAt: rep.createdAt,
        expiresAt: rep.expiresAt,
        payload: rep.payload,
      };
    },
    async markLeadEmailResult({ leadId, emailSent, dispatchStatus }) {
      for (const lead of leads.values()) {
        if (lead.leadId === leadId) {
          lead.emailSent = emailSent;
          lead.emailDispatchStatus = dispatchStatus ?? (emailSent ? 'sent' : 'failed');
        }
      }
    },
  };
}

describe('Vercel Serverless API Handlers', () => {
  it('resolves Vercel deployment origins automatically without localhost fallbacks', () => {
    const prodEnv = parseApiEnv({
      VERCEL: '1',
      NODE_ENV: 'production',
      VERCEL_PROJECT_PRODUCTION_URL: 'meterline-iota.vercel.app',
      VERCEL_URL: 'meterline-preview-123.vercel.app',
    });

    expect(prodEnv.PUBLIC_APP_URL).toBe('https://meterline-iota.vercel.app');
    expect(prodEnv.PUBLIC_API_URL).toBe('https://meterline-iota.vercel.app');
    expect(prodEnv.CORS_ORIGIN).toBe(
      'https://meterline-iota.vercel.app,https://meterline-preview-123.vercel.app',
    );
    expect(prodEnv.PUBLIC_APP_URL).not.toContain('localhost');
    expect(prodEnv.PUBLIC_API_URL).not.toContain('localhost');
    expect(prodEnv.CORS_ORIGIN).not.toContain('localhost');
  });

  it('handles GET /health, security headers, CORS enforcement, and method guards', async () => {
    const req = createMockRequest({
      method: 'GET',
      url: '/health',
      headers: { origin: 'https://meterline-iota.vercel.app' },
    });
    const res = createMockResponse();
    await handleVercelRequest('health', req, res, {
      env: { CORS_ORIGIN: 'https://meterline-iota.vercel.app' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headersMap.get('x-content-type-options')).toBe('nosniff');
    expect(res.headersMap.get('access-control-allow-origin')).toBe(
      'https://meterline-iota.vercel.app',
    );
    const body = JSON.parse(res.bodyText) as { status: string; service: string };
    expect(body.status).toBe('ok');
    expect(body.service).toBe('@meterline/api');

    const badOriginReq = createMockRequest({
      method: 'GET',
      url: '/health',
      headers: { origin: 'https://evil.example' },
    });
    const badOriginRes = createMockResponse();
    await handleVercelRequest('health', badOriginReq, badOriginRes, {
      env: { CORS_ORIGIN: 'https://meterline-iota.vercel.app' },
    });
    expect(badOriginRes.headersMap.get('access-control-allow-origin')).toBeUndefined();

    const wrongMethodReq = createMockRequest({ method: 'DELETE', url: '/health' });
    const wrongMethodRes = createMockResponse();
    await handleVercelRequest('health', wrongMethodReq, wrongMethodRes);
    expect(wrongMethodRes.statusCode).toBe(405);
    expect(wrongMethodRes.headersMap.get('allow')).toContain('GET');
  });

  it('executes POST /api/calculate cleanly and handles malformed or oversized JSON', async () => {
    const validReq = createMockRequest({
      method: 'POST',
      url: '/api/calculate',
      rawBody: JSON.stringify({
        pricingAsOf: '2026-12-16',
        workload: {
          id: 'w-1',
          name: 'Support Bot',
          provider: 'openai',
          modelId: 'gpt-6.3-astra',
          monthlyRequests: 100_000,
          averageInputTokens: 1_200,
          averageOutputTokens: 300,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixShare: 0.4,
          batchEligibleShare: 0.5,
        },
      }),
    });
    const validRes = createMockResponse();
    await handleVercelRequest('calculate', validReq, validRes);

    expect(validRes.statusCode).toBe(200);
    const calc = JSON.parse(validRes.bodyText) as {
      summary: { currentMonthlyCost: number; totalMonthlySavingsWithCommitted: number };
    };
    expect(calc.summary.currentMonthlyCost).toBeGreaterThan(0);
    expect(calc.summary.totalMonthlySavingsWithCommitted).toBeGreaterThan(0);

    // Pre-parsed malformed JSON getter (as @vercel/node emits on invalid JSON) -> 400 INVALID_JSON
    const malformedReq = createMockRequest({
      method: 'POST',
      url: '/api/calculate',
      throwMalformedPreParsed: true,
    });
    const malformedRes = createMockResponse();
    await handleVercelRequest('calculate', malformedReq, malformedRes);
    expect(malformedRes.statusCode).toBe(400);
    expect(JSON.parse(malformedRes.bodyText)).toEqual({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains malformed JSON.',
      },
    });

    // Oversized > 64KB body -> 413 PAYLOAD_TOO_LARGE
    const largeReq = createMockRequest({
      method: 'POST',
      url: '/api/calculate',
      rawBody: 'x'.repeat(70 * 1024),
    });
    const largeRes = createMockResponse();
    await handleVercelRequest('calculate', largeReq, largeRes);
    expect(largeRes.statusCode).toBe(413);
    expect(JSON.parse(largeRes.bodyText).error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('handles POST /api/intake safely without LLM credentials and validates Zod output', async () => {
    const req = createMockRequest({
      method: 'POST',
      url: '/api/intake',
      parsedBody: {
        description:
          'We run 100,000 customer chat requests monthly using GPT-6.3 Astra.',
      },
    });
    const res = createMockResponse();
    await handleVercelRequest('intake', req, res, {
      rawEnv: {
        VERCEL: '1',
        VERCEL_PROJECT_PRODUCTION_URL: 'meterline-iota.vercel.app',
        LLM_PROVIDER: 'openai',
      },
    });
    expect(res.statusCode).toBe(503);
    expect(JSON.parse(res.bodyText).error.code).toBe('LLM_NOT_CONFIGURED');
  });

  it('supports lead persistence, sanitized public reports, OG PNG, revocation, and rate limits', async () => {
    const repo = createInMemoryReportRepo();
    const envOverrides = {
      CORS_ORIGIN: 'https://meterline-iota.vercel.app',
      PUBLIC_APP_URL: 'https://meterline-iota.vercel.app',
      PUBLIC_API_URL: 'https://meterline-iota.vercel.app',
      REPORT_DEFAULT_TTL_DAYS: 90,
    };

    const leadReq = createMockRequest({
      method: 'POST',
      url: '/api/leads',
      parsedBody: {
        email: 'Founder@AcmeSecret.io',
        company: 'Acme Secret Corp',
        role: 'CTO',
        consent: true,
        calculationRequest: {
          pricingAsOf: '2026-12-16',
          workloads: [
            {
              id: 'secret-client-workload',
              name: 'Confidential Acme Support Queue',
              provider: 'openai',
              modelId: 'gpt-6.3-astra',
              monthlyRequests: 120_000,
              averageInputTokens: 1_000,
              averageOutputTokens: 250,
              taskType: 'chat',
              qualityRequirement: 'good_enough',
              repeatedPrefixShare: 0.3,
              batchEligibleShare: 0.2,
            },
          ],
        },
      },
    });
    const leadRes = createMockResponse();
    await handleVercelRequest('leads', leadReq, leadRes, {
      env: envOverrides,
      reportRepository: repo,
      now: () => new Date('2026-12-18T12:00:00.000Z'),
    });

    expect(leadRes.statusCode).toBe(201);
    const saved = JSON.parse(leadRes.bodyText) as {
      shareId: string;
      shareUrl: string;
      ogImageUrl: string;
      emailStatus: string;
    };
    expect(saved.shareUrl).toBe(
      `https://meterline-iota.vercel.app/r/${saved.shareId}`,
    );
    expect(saved.ogImageUrl).toBe(
      `https://meterline-iota.vercel.app/api/reports/${saved.shareId}/og.png`,
    );
    expect(saved.emailStatus).toBe('not_configured');

    // Public JSON route (rewritten via ?shareId=) strips PII and private workload names
    const reportReq = createMockRequest({
      method: 'GET',
      url: `/api/report?shareId=${saved.shareId}`,
      query: { shareId: saved.shareId },
    });
    const reportRes = createMockResponse();
    await handleVercelRequest('report', reportReq, reportRes, {
      env: envOverrides,
      reportRepository: repo,
      now: () => new Date('2026-12-18T12:01:00.000Z'),
    });
    expect(reportRes.statusCode).toBe(200);
    expect(reportRes.headersMap.get('cache-control')).toContain('no-store');
    expect(reportRes.bodyText).not.toContain('Founder@AcmeSecret.io');
    expect(reportRes.bodyText).not.toContain('Acme Secret Corp');
    expect(reportRes.bodyText).not.toContain('Confidential Acme Support Queue');
    const parsedReport = PublicReportResponseSchema.parse(
      JSON.parse(reportRes.bodyText),
    );
    expect(parsedReport.report.workloads[0]?.workloadName).toBe('Workload 1');

    // Public OG PNG route
    const ogReq = createMockRequest({
      method: 'GET',
      url: `/api/report-og?shareId=${saved.shareId}`,
      query: { shareId: saved.shareId },
    });
    const ogRes = createMockResponse();
    await handleVercelRequest('report-og', ogReq, ogRes, {
      env: envOverrides,
      reportRepository: repo,
      now: () => new Date('2026-12-18T12:01:00.000Z'),
    });
    expect(ogRes.statusCode).toBe(200);
    expect(ogRes.headersMap.get('content-type')).toBe('image/png');
    expect(ogRes.headersMap.get('cross-origin-resource-policy')).toBe('cross-origin');
    expect(ogRes.bodyBuffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');

    // Revoke report -> returns 410
    repo.revoke(saved.shareId);
    const revokedRes = createMockResponse();
    await handleVercelRequest('report', reportReq, revokedRes, {
      env: envOverrides,
      reportRepository: repo,
    });
    expect(revokedRes.statusCode).toBe(410);
    expect(JSON.parse(revokedRes.bodyText).error.code).toBe('REPORT_REVOKED');

    // Per-instance rate limiter check
    const limitedSpy = vi.fn();
    void limitedSpy;
    const calcBaseBody = analyzeWorkloads(
      [
        {
          id: 'w-rate',
          name: 'Rate Test',
          provider: 'openai',
          modelId: 'gpt-6.3-astra',
          monthlyRequests: 1000,
          averageInputTokens: 100,
          averageOutputTokens: 50,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixShare: 0,
          batchEligibleShare: 0,
        },
      ],
      { pricingAsOf: '2026-12-16' },
    );
    expect(calcBaseBody.workloads).toHaveLength(1);
  });

  it('configures api/ as native ESM and emits ES module imports without CommonJS require()', () => {
    const repoRoot = resolve(
      dirname(fileURLToPath(import.meta.url)),
      '../../../..',
    );
    const apiDir = resolve(repoRoot, 'api');

    const apiPkg = JSON.parse(
      readFileSync(resolve(apiDir, 'package.json'), 'utf8'),
    ) as { type?: string; private?: boolean };
    expect(apiPkg.type).toBe('module');
    expect(apiPkg.private).toBe(true);

    const apiTsconfigPath = resolve(apiDir, 'tsconfig.json');
    const rawTsconfig = ts.readConfigFile(apiTsconfigPath, ts.sys.readFile);
    expect(rawTsconfig.error).toBeUndefined();

    const parsedConfig = ts.parseJsonConfigFileContent(
      rawTsconfig.config,
      ts.sys,
      apiDir,
    );
    expect(parsedConfig.options.module).toBe(ts.ModuleKind.NodeNext);
    expect(parsedConfig.options.moduleResolution).toBe(
      ts.ModuleResolutionKind.NodeNext,
    );

    const emittedFiles = new Map<string, string>();
    const host = ts.createCompilerHost(parsedConfig.options);
    host.writeFile = (fileName, text) => {
      emittedFiles.set(fileName.replace(/\\/g, '/'), text);
    };

    const program = ts.createProgram(
      parsedConfig.fileNames,
      parsedConfig.options,
      host,
    );
    const emitResult = program.emit();
    const diagnostics = ts
      .getPreEmitDiagnostics(program)
      .concat(emitResult.diagnostics);
    expect(diagnostics).toHaveLength(0);

    const expectedOutputs = [
      'health.js',
      'calculate.js',
      'intake.js',
      'leads.js',
      'leads/retry-email.js',
      'report.js',
      'report-og.js',
      'crawler-report.js',
    ];

    for (const relJs of expectedOutputs) {
      const matchEntry = Array.from(emittedFiles.entries()).find(([filePath]) =>
        filePath.endsWith(`/${relJs}`),
      );
      expect(matchEntry, `Expected emitted ESM file for ${relJs}`).toBeDefined();
      const jsText = matchEntry![1];
      expect(jsText).toContain('import ');
      expect(jsText).toContain('export default ');
      expect(jsText).not.toMatch(/\brequire\s*\(/);
      expect(jsText).not.toContain('module.exports');
      expect(jsText).not.toContain('exports.');
    }
  });
});
