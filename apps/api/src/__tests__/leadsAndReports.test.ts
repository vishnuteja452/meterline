import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import {
  CreateLeadResponseSchema,
  PublicReportResponseSchema,
  RetryLeadEmailResponseSchema,
  analyzeWorkloads,
} from '@meterline/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createApp } from '../app.js';
import { parseApiEnv } from '../config/env.js';
import {
  type ResendEmailSender,
  createResendEmailService,
} from '../services/emailService.js';
import { OgImageCache } from '../services/ogImageService.js';
import {
  type CreateOrReuseLeadReportInput,
  type LeadRetryTarget,
  type MarkLeadEmailResultInput,
  type PersistedEmailDispatchStatus,
  type ReportPersistenceRepository,
  type StoredPublicReport,
  createSupabaseReportRepository,
} from '../services/persistenceService.js';
import {
  buildSanitizedPublicReportPayload,
  generateShareId,
} from '../services/reportSanitizer.js';

const SENSITIVE_WORKLOAD_REQUEST = {
  workloads: [
    {
      id: 'secret-client-workload-uuid-77',
      name: 'Project Obsidian M&A Advisor (CEO Confidential - john@stealth.com)',
      provider: 'openai' as const,
      modelId: 'gpt-6.3-astra',
      monthlyRequests: 150_000,
      averageInputTokens: 1_500,
      averageOutputTokens: 400,
      taskType: 'chat' as const,
      qualityRequirement: 'good_enough' as const,
      repeatedPrefixShare: 0.5,
      batchEligibleShare: 0.4,
    },
    {
      id: 'secret-ehr-pipeline-id-88',
      name: 'Patient Records PII Classifier',
      provider: 'anthropic' as const,
      modelId: 'claude-opus-5-5',
      monthlyRequests: 50_000,
      averageInputTokens: 1_000,
      averageOutputTokens: 200,
      taskType: 'classification_extraction' as const,
      qualityRequirement: 'cheapest_that_works' as const,
      repeatedPrefixShare: 0.6,
      batchEligibleShare: 0.8,
    },
  ],
  assumptions: {
    pricingAsOf: '2026-12-16',
  },
};

interface StoredEntry {
  leadId: string;
  email: string;
  emailNormalized: string;
  company?: string;
  role?: string;
  reportHash: string;
  emailSent: boolean;
  emailDispatchStatus: PersistedEmailDispatchStatus;
  emailDispatchStartedAt: string | null;
  emailMessageId?: string;
  emailError?: string;
  report: StoredPublicReport;
}

/**
 * Simulates PostgreSQL transactional RPC semantics (`create_or_reuse_lead_report`
 * + `claim_lead_email_dispatch`) synchronously in memory without an external DB server.
 */
function createTransactionalMockReportRepo(options?: {
  configured?: boolean;
  fixedCreatedAt?: string;
}): {
  repo: ReportPersistenceRepository;
  entriesByShareId: Map<string, StoredEntry>;
} {
  const configured = options?.configured ?? true;
  const fixedCreatedAt = options?.fixedCreatedAt ?? '2026-12-17T10:00:00.000Z';
  const entriesByShareId = new Map<string, StoredEntry>();
  const shareIdByEmailAndHash = new Map<string, string>();
  let seq = 0;

  const repo: ReportPersistenceRepository = {
    isConfigured: () => configured,

    async createOrReuseLeadAndPublicReport(input: CreateOrReuseLeadReportInput) {
      const compositeKey = `${input.emailNormalized}::${input.reportHash}`;
      const existingShareId = shareIdByEmailAndHash.get(compositeKey);
      const nowMs = Date.parse(input.nowIso);

      if (existingShareId) {
        const existing = entriesByShareId.get(existingShareId);
        if (
          existing &&
          existing.report.status === 'active' &&
          (existing.report.expiresAt === null ||
            Date.parse(existing.report.expiresAt) > nowMs)
        ) {
          return {
            leadId: existing.leadId,
            shareId: existing.report.shareId,
            expiresAt: existing.report.expiresAt,
            duplicateReportReused: true,
            emailSent: existing.emailSent,
            emailDispatchStatus: existing.emailDispatchStatus,
            payload: existing.report.payload,
          };
        }

        // Expired or revoked: re-point atomically to fresh active report
        if (existing) {
          entriesByShareId.delete(existingShareId);
          existing.report = {
            shareId: input.shareId,
            status: 'active',
            createdAt: fixedCreatedAt,
            expiresAt: input.expiresAt,
            payload: input.payload,
          };
          existing.emailSent = false;
          existing.emailDispatchStatus = 'pending';
          existing.emailDispatchStartedAt = null;
          entriesByShareId.set(input.shareId, existing);
          shareIdByEmailAndHash.set(compositeKey, input.shareId);
          return {
            leadId: existing.leadId,
            shareId: input.shareId,
            expiresAt: input.expiresAt,
            duplicateReportReused: false,
            emailSent: false,
            emailDispatchStatus: 'pending',
            payload: input.payload,
          };
        }
      }

      seq += 1;
      const leadId = `lead-uuid-${seq}`;
      const entry: StoredEntry = {
        leadId,
        email: input.email,
        emailNormalized: input.emailNormalized,
        company: input.company,
        role: input.role,
        reportHash: input.reportHash,
        emailSent: false,
        emailDispatchStatus: 'pending',
        emailDispatchStartedAt: null,
        report: {
          shareId: input.shareId,
          status: 'active',
          createdAt: fixedCreatedAt,
          expiresAt: input.expiresAt,
          payload: input.payload,
        },
      };
      entriesByShareId.set(input.shareId, entry);
      shareIdByEmailAndHash.set(compositeKey, input.shareId);

      return {
        leadId,
        shareId: input.shareId,
        expiresAt: input.expiresAt,
        duplicateReportReused: false,
        emailSent: false,
        emailDispatchStatus: 'pending',
        payload: input.payload,
      };
    },

    async claimLeadEmailDispatch({ leadId, nowIso, staleBeforeIso }) {
      for (const entry of entriesByShareId.values()) {
        if (entry.leadId !== leadId) {
          continue;
        }
        if (entry.emailSent) {
          return { claimed: false, reason: 'already_sent' };
        }
        if (
          entry.emailDispatchStatus === 'sending' &&
          entry.emailDispatchStartedAt !== null &&
          entry.emailDispatchStartedAt >= staleBeforeIso
        ) {
          return { claimed: false, reason: 'in_progress' };
        }
        entry.emailDispatchStatus = 'sending';
        entry.emailDispatchStartedAt = nowIso;
        return { claimed: true, reason: 'claimed' };
      }
      return { claimed: false, reason: 'not_found' };
    },

    async findLeadForRetry({ shareId, emailNormalized }) {
      const entry = entriesByShareId.get(shareId);
      if (!entry || entry.emailNormalized !== emailNormalized) {
        return null;
      }
      const target: LeadRetryTarget = {
        leadId: entry.leadId,
        shareId: entry.report.shareId,
        status: entry.report.status,
        expiresAt: entry.report.expiresAt,
        emailSent: entry.emailSent,
        emailDispatchStatus: entry.emailDispatchStatus,
        payload: entry.report.payload,
      };
      return target;
    },

    async findPublicReportByShareId(shareId: string) {
      return entriesByShareId.get(shareId)?.report ?? null;
    },

    async markLeadEmailResult(input: MarkLeadEmailResultInput) {
      for (const entry of entriesByShareId.values()) {
        if (entry.leadId === input.leadId) {
          entry.emailSent = input.emailSent;
          entry.emailDispatchStatus =
            input.dispatchStatus ?? (input.emailSent ? 'sent' : 'failed');
          entry.emailDispatchStartedAt = null;
          entry.emailMessageId = input.emailMessageId;
          entry.emailError = input.emailError;
          return;
        }
      }
    },
  };

  return { repo, entriesByShareId };
}

describe('Phase 5 Security & Reliability Audit — Privacy, Concurrency, Retries & Cache Revocation', () => {
  it('strips PII, internal DB UUIDs, AND private user-entered workload names/IDs across JSON, HTML, and OG PNG', async () => {
    const { repo, entriesByShareId } = createTransactionalMockReportRepo();
    const senderSpy = vi.fn<ResendEmailSender>(async () => ({
      data: { id: 're_privacy_1' },
      error: null,
    }));

    const app = createApp({
      env: {
        PUBLIC_APP_URL: 'https://meterline.app',
        PUBLIC_API_URL: 'https://api.meterline.app',
      },
      reportRepository: repo,
      emailService: createResendEmailService(
        {
          RESEND_API_KEY: 're_test_key',
          RESEND_FROM_EMAIL: 'Meterline <reports@meterline.dev>',
        },
        senderSpy,
      ),
    });

    const leadRes = await request(app).post('/api/leads').send({
      email: 'ceo@stealth.com',
      company: 'Stealth Acquisition Corp',
      role: 'Managing Director',
      consent: true,
      calculationRequest: SENSITIVE_WORKLOAD_REQUEST,
    });

    expect(leadRes.status).toBe(201);
    const created = CreateLeadResponseSchema.parse(leadRes.body);
    expect(created.report.workloads[0]?.workloadId).toBe('workload-1');
    expect(created.report.workloads[0]?.workloadName).toBe('Workload 1');
    expect(created.report.workloads[1]?.workloadId).toBe('workload-2');
    expect(created.report.workloads[1]?.workloadName).toBe('Workload 2');

    const forbiddenTerms = [
      'Project Obsidian',
      'CEO Confidential',
      'john@stealth.com',
      'ceo@stealth.com',
      'Stealth Acquisition Corp',
      'Managing Director',
      'secret-client-workload-uuid-77',
      'secret-ehr-pipeline-id-88',
      'Patient Records PII Classifier',
      'lead-uuid-1',
    ];

    // 1) Public JSON endpoint
    const jsonRes = await request(app).get(`/api/reports/${created.shareId}`);
    expect(jsonRes.status).toBe(200);
    const parsedJson = PublicReportResponseSchema.parse(jsonRes.body);
    const serializedJson = JSON.stringify(parsedJson);
    for (const term of forbiddenTerms) {
      expect(serializedJson).not.toContain(term);
    }

    // 2) Public crawler HTML metadata route
    const htmlRes = await request(app).get(`/r/${created.shareId}`);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.text).toContain('<meta property="og:title"');
    for (const term of forbiddenTerms) {
      expect(htmlRes.text).not.toContain(term);
    }

    // 3) Public OG PNG bytes
    const pngRes = await request(app).get(`/api/reports/${created.shareId}/og.png`);
    expect(pngRes.status).toBe(200);
    expect(pngRes.headers['content-type']).toContain('image/png');
    expect(pngRes.body.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    const pngText = Buffer.from(pngRes.body).toString('utf8');
    for (const term of forbiddenTerms) {
      expect(pngText).not.toContain(term);
    }

    // Private DB still stores normalized contact info cleanly
    expect(entriesByShareId.get(created.shareId)?.emailNormalized).toBe(
      'ceo@stealth.com',
    );
  });

  it('prevents concurrent identical submissions from creating duplicate reports or dispatching duplicate emails', async () => {
    const { repo, entriesByShareId } = createTransactionalMockReportRepo();

    let sendCalls = 0;
    let firstSendEntered!: () => void;
    const enteredPromise = new Promise<void>((resolve) => {
      firstSendEntered = resolve;
    });
    let releaseFirstSend!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseFirstSend = resolve;
    });

    const slowEmailSender: ResendEmailSender = async () => {
      sendCalls += 1;
      firstSendEntered();
      await gate;
      return { data: { id: 're_concurrent_msg' }, error: null };
    };

    const app = createApp({
      reportRepository: repo,
      emailService: createResendEmailService(
        {
          RESEND_API_KEY: 're_test_key',
          RESEND_FROM_EMAIL: 'reports@meterline.dev',
        },
        slowEmailSender,
      ),
    });

    const body = {
      email: 'concurrent@company.com',
      consent: true,
      calculationRequest: SENSITIVE_WORKLOAD_REQUEST,
    };

    // Launch first request and wait until Resend dispatch is actively in flight
    const req1Promise = request(app)
      .post('/api/leads')
      .send(body)
      .then((r) => r);
    await enteredPromise;

    // Launch second concurrent identical submission while Resend is still in-flight
    const req2Promise = request(app).post('/api/leads').send(body);
    const res2 = await req2Promise;

    expect(res2.status).toBe(200);
    const parsed2 = CreateLeadResponseSchema.parse(res2.body);
    expect(parsed2.duplicateReportReused).toBe(true);
    expect(parsed2.emailSent).toBe(false);
    expect(parsed2.emailStatus).toBe('in_progress');
    expect(sendCalls).toBe(1);

    // Release first Resend dispatch and inspect first response
    releaseFirstSend();
    const res1 = await req1Promise;
    expect(res1.status).toBe(201);
    const parsed1 = CreateLeadResponseSchema.parse(res1.body);
    expect(parsed1.duplicateReportReused).toBe(false);
    expect(parsed1.emailSent).toBe(true);
    expect(parsed1.emailStatus).toBe('sent');

    // Only ONE report row exists, and both concurrent callers received the same shareId
    expect(entriesByShareId.size).toBe(1);
    expect(parsed2.shareId).toBe(parsed1.shareId);
    expect(sendCalls).toBe(1);
  });

  it('keeps saved report available on email failure, supports safe non-duplicating retry + mismatch protection, and logs zero PII', async () => {
    const { repo, entriesByShareId } = createTransactionalMockReportRepo();
    let shouldFail = true;
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const senderSpy = vi.fn<ResendEmailSender>(async () => {
      if (shouldFail) {
        return { data: null, error: { message: 'Temporary Resend 503' } };
      }
      return { data: { id: 're_retry_ok' }, error: null };
    });

    const app = createApp({
      reportRepository: repo,
      emailService: createResendEmailService(
        {
          RESEND_API_KEY: 're_secret_api_key',
          RESEND_FROM_EMAIL: 'reports@meterline.dev',
        },
        senderSpy,
      ),
    });

    // 1) Initial lead creation where email delivery fails
    const initialRes = await request(app).post('/api/leads').send({
      email: 'retry-target@example.com',
      company: 'Private Retry Co',
      consent: true,
      calculationRequest: SENSITIVE_WORKLOAD_REQUEST,
    });

    expect(initialRes.status).toBe(201);
    const initial = CreateLeadResponseSchema.parse(initialRes.body);
    expect(initial.emailSent).toBe(false);
    expect(initial.emailStatus).toBe('failed');
    expect(entriesByShareId.get(initial.shareId)?.emailSent).toBe(false);

    // Public report works even though email failed
    const publicGet = await request(app).get(`/api/reports/${initial.shareId}`);
    expect(publicGet.status).toBe(200);

    // 2) Wrong email on retry is rejected without revealing PII or sending email
    shouldFail = false;
    const wrongRetry = await request(app).post('/api/leads/retry-email').send({
      shareId: initial.shareId,
      email: 'attacker@example.com',
    });
    expect(wrongRetry.status).toBe(404);
    expect(senderSpy).toHaveBeenCalledTimes(1);

    // 3) Valid retry succeeds without creating any duplicate report or lead
    const goodRetry = await request(app).post('/api/leads/retry-email').send({
      shareId: initial.shareId,
      email: 'RETRY-TARGET@example.com',
    });
    expect(goodRetry.status).toBe(200);
    const parsedRetry = RetryLeadEmailResponseSchema.parse(goodRetry.body);
    expect(parsedRetry.emailSent).toBe(true);
    expect(parsedRetry.emailStatus).toBe('sent');
    expect(entriesByShareId.size).toBe(1);
    expect(senderSpy).toHaveBeenCalledTimes(2);

    // 4) Subsequent retry after delivery does not re-dispatch email
    const repeatRetry = await request(app).post('/api/leads/retry-email').send({
      shareId: initial.shareId,
      email: 'retry-target@example.com',
    });
    expect(repeatRetry.status).toBe(200);
    expect(repeatRetry.body.emailStatus).toBe('already_sent');
    expect(senderSpy).toHaveBeenCalledTimes(2);

    // Verify zero PII or API keys were logged
    const allLogs = [
      ...infoSpy.mock.calls.flat(),
      ...warnSpy.mock.calls.flat(),
    ].join('\n');
    expect(allLogs).not.toContain('retry-target@example.com');
    expect(allLogs).not.toContain('re_secret_api_key');
    expect(allLogs).not.toContain('Private Retry Co');
    expect(allLogs).not.toContain('Project Obsidian');

    infoSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('prevents concurrent retry dispatches from sending duplicate emails', async () => {
    const { repo } = createTransactionalMockReportRepo();
    let mode: 'fail' | 'slow_succeed' = 'fail';
    let retrySendCount = 0;
    let enteredSlowRetry!: () => void;
    const slowRetryEntered = new Promise<void>((resolve) => {
      enteredSlowRetry = resolve;
    });
    let releaseSlowRetry!: () => void;
    const slowRetryGate = new Promise<void>((resolve) => {
      releaseSlowRetry = resolve;
    });

    const sender: ResendEmailSender = async () => {
      if (mode === 'fail') {
        return { data: null, error: { message: 'Initial fail' } };
      }
      retrySendCount += 1;
      enteredSlowRetry();
      await slowRetryGate;
      return { data: { id: 're_concurrent_retry_ok' }, error: null };
    };

    const app = createApp({
      reportRepository: repo,
      emailService: createResendEmailService(
        {
          RESEND_API_KEY: 're_test_key',
          RESEND_FROM_EMAIL: 'reports@meterline.dev',
        },
        sender,
      ),
    });

    const initialRes = await request(app).post('/api/leads').send({
      email: 'concurrent-retry@example.com',
      consent: true,
      calculationRequest: SENSITIVE_WORKLOAD_REQUEST,
    });
    expect(initialRes.status).toBe(201);
    const { shareId } = CreateLeadResponseSchema.parse(initialRes.body);

    mode = 'slow_succeed';
    const retry1Promise = request(app)
      .post('/api/leads/retry-email')
      .send({
        shareId,
        email: 'concurrent-retry@example.com',
      })
      .then((r) => r);
    await slowRetryEntered;

    const retry2Res = await request(app).post('/api/leads/retry-email').send({
      shareId,
      email: 'concurrent-retry@example.com',
    });
    expect(retry2Res.status).toBe(200);
    expect(retry2Res.body.emailSent).toBe(false);
    expect(retry2Res.body.emailStatus).toBe('in_progress');
    expect(retrySendCount).toBe(1);

    releaseSlowRetry();
    const retry1Res = await retry1Promise;
    expect(retry1Res.status).toBe(200);
    expect(retry1Res.body.emailSent).toBe(true);
    expect(retry1Res.body.emailStatus).toBe('sent');
    expect(retrySendCount).toBe(1);
  });

  it('prevents stale HTTP/OG-cache delivery on revoked and expired reports across JSON, HTML, and og.png', async () => {
    const { repo, entriesByShareId } = createTransactionalMockReportRepo();
    const ogCache = new OgImageCache();
    const nowRef = { current: new Date('2026-12-17T10:00:00.000Z') };

    const app = createApp({
      env: {
        PUBLIC_APP_URL: 'https://meterline.app',
        PUBLIC_API_URL: 'https://api.meterline.app',
        REPORT_DEFAULT_TTL_DAYS: 7,
      },
      reportRepository: repo,
      emailService: createResendEmailService({}),
      ogCache,
      now: () => nowRef.current,
    });

    const res = await request(app).post('/api/leads').send({
      email: 'cache-check@example.com',
      consent: true,
      calculationRequest: SENSITIVE_WORKLOAD_REQUEST,
    });
    expect(res.status).toBe(201);
    const { shareId } = CreateLeadResponseSchema.parse(res.body);

    // Warm all 3 public surfaces + ogCache while active
    const jsonActive = await request(app).get(`/api/reports/${shareId}`);
    const htmlActive = await request(app).get(`/r/${shareId}`);
    const pngActive = await request(app).get(`/api/reports/${shareId}/og.png`);
    expect(jsonActive.status).toBe(200);
    expect(htmlActive.status).toBe(200);
    expect(pngActive.status).toBe(200);

    // All 3 surfaces forbid shared HTTP/CDN stale caching
    for (const activeRes of [jsonActive, htmlActive, pngActive]) {
      expect(activeRes.headers['cache-control']).toContain('no-store');
      expect(activeRes.headers['cache-control']).toContain('must-revalidate');
      expect(activeRes.headers['etag']).toBeUndefined();
    }

    // Case A: Revoke the report -> all 3 surfaces (including cached og.png) must reject with 410
    entriesByShareId.get(shareId)!.report.status = 'revoked';

    const jsonRevoked = await request(app).get(`/api/reports/${shareId}`);
    const htmlRevoked = await request(app).get(`/r/${shareId}`);
    const pngRevoked = await request(app).get(`/api/reports/${shareId}/og.png`);
    expect(jsonRevoked.status).toBe(410);
    expect(jsonRevoked.body.error.code).toBe('REPORT_REVOKED');
    expect(htmlRevoked.status).toBe(410);
    expect(pngRevoked.status).toBe(410);

    // Case B: Unrevoke and test clock advancing past expiresAt -> all 3 surfaces must reject with 410
    entriesByShareId.get(shareId)!.report.status = 'active';
    expect((await request(app).get(`/api/reports/${shareId}/og.png`)).status).toBe(
      200,
    );

    nowRef.current = new Date('2026-12-25T00:00:00.000Z'); // past 7-day TTL
    expect((await request(app).get(`/api/reports/${shareId}`)).status).toBe(410);
    expect((await request(app).get(`/r/${shareId}`)).status).toBe(410);
    expect((await request(app).get(`/api/reports/${shareId}/og.png`)).status).toBe(
      410,
    );

    // Invalid (400) & missing (404) checks across public surfaces
    const missingId = generateShareId();
    expect((await request(app).get('/api/reports/too-short')).status).toBe(400);
    expect((await request(app).get(`/api/reports/${missingId}`)).status).toBe(
      404,
    );
    expect((await request(app).get(`/r/${missingId}`)).status).toBe(404);
    expect(
      (await request(app).get(`/api/reports/${missingId}/og.png`)).status,
    ).toBe(404);
  });

  it('returns 503 when persistence is unconfigured and enforces lead rate limits', async () => {
    const { repo: unconfRepo } = createTransactionalMockReportRepo({
      configured: false,
    });
    const unconfApp = createApp({
      reportRepository: unconfRepo,
      emailService: createResendEmailService({}),
    });
    const unconfRes = await request(unconfApp).post('/api/leads').send({
      email: 'dev@example.com',
      consent: true,
      calculationRequest: SENSITIVE_WORKLOAD_REQUEST,
    });
    expect(unconfRes.status).toBe(503);
    expect(unconfRes.body.error.code).toBe('PERSISTENCE_NOT_CONFIGURED');

    const { repo } = createTransactionalMockReportRepo();
    const limitedApp = createApp({
      env: {
        LEAD_RATE_LIMIT_WINDOW_MS: 60_000,
        LEAD_RATE_LIMIT_MAX_REQUESTS: 1,
      },
      reportRepository: repo,
      emailService: createResendEmailService({}),
    });
    expect(
      (
        await request(limitedApp).post('/api/leads').send({
          email: 'one@example.com',
          consent: true,
          calculationRequest: SENSITIVE_WORKLOAD_REQUEST,
        })
      ).status,
    ).toBe(201);
    const second = await request(limitedApp).post('/api/leads').send({
      email: 'two@example.com',
      consent: true,
      calculationRequest: SENSITIVE_WORKLOAD_REQUEST,
    });
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe('LEAD_RATE_LIMITED');
  });

  it('verifies createSupabaseReportRepository transactional RPC calls, DB rollback error handling, and allowlisted public selects', async () => {
    const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
    const selectedColumns: string[] = [];

    const calc = analyzeWorkloads(SENSITIVE_WORKLOAD_REQUEST.workloads, {
      pricingAsOf: '2026-12-16',
    });
    const payload = buildSanitizedPublicReportPayload(calc);
    const shareId = generateShareId();

    let failCreateRpc = true;

    const mockSupabase = {
      async rpc(fn: string, args: Record<string, unknown>) {
        rpcCalls.push({ fn, args });
        if (fn === 'create_or_reuse_lead_report') {
          if (failCreateRpc) {
            return {
              data: null,
              error: { message: 'simulated transaction rollback' },
            };
          }
          return {
            data: [
              {
                lead_id: 'db-lead-uuid-1',
                share_id: shareId,
                expires_at: null,
                duplicate_reused: false,
                email_sent: false,
                email_dispatch_status: 'pending',
                sanitized_payload: payload,
              },
            ],
            error: null,
          };
        }
        if (fn === 'claim_lead_email_dispatch') {
          return {
            data: [{ claimed: true, reason: 'claimed' }],
            error: null,
          };
        }
        return { data: null, error: { message: 'unknown rpc' } };
      },

      from(table: string) {
        if (table === 'public_reports') {
          return {
            select(cols: string) {
              selectedColumns.push(cols);
              return {
                eq() {
                  return {
                    async maybeSingle() {
                      return {
                        data: {
                          share_id: shareId,
                          status: 'active',
                          created_at: '2026-12-17T10:00:00.000Z',
                          expires_at: null,
                          sanitized_payload: payload,
                        },
                        error: null,
                      };
                    },
                  };
                },
              };
            },
          };
        }
        throw new Error(`Unexpected table call: ${table}`);
      },
    } as unknown as SupabaseClient;

    const env = parseApiEnv({});
    const repo = createSupabaseReportRepository(env, mockSupabase);

    // 1. Rolled-back DB RPC transaction surfaces clean 502 DATABASE_ERROR
    await expect(
      repo.createOrReuseLeadAndPublicReport({
        shareId,
        reportHash: 'a'.repeat(64),
        expiresAt: null,
        payload,
        email: 'ops@example.com',
        emailNormalized: 'ops@example.com',
        consentedAt: '2026-12-17T10:00:00.000Z',
        nowIso: '2026-12-17T10:00:00.000Z',
      }),
    ).rejects.toMatchObject({ code: 'DATABASE_ERROR', statusCode: 502 });

    // 2. Successful RPC + claim dispatch + allowlisted public select
    failCreateRpc = false;
    const created = await repo.createOrReuseLeadAndPublicReport({
      shareId,
      reportHash: 'a'.repeat(64),
      expiresAt: null,
      payload,
      email: 'ops@example.com',
      emailNormalized: 'ops@example.com',
      consentedAt: '2026-12-17T10:00:00.000Z',
      nowIso: '2026-12-17T10:00:00.000Z',
    });
    expect(created.leadId).toBe('db-lead-uuid-1');

    const claim = await repo.claimLeadEmailDispatch({
      leadId: created.leadId,
      nowIso: '2026-12-17T10:00:00.000Z',
      staleBeforeIso: '2026-12-17T09:58:00.000Z',
    });
    expect(claim).toEqual({ claimed: true, reason: 'claimed' });

    const loaded = await repo.findPublicReportByShareId(shareId);
    expect(loaded?.shareId).toBe(shareId);
    expect(selectedColumns[0]).toBe(
      'share_id, status, expires_at, created_at, sanitized_payload',
    );
    expect(rpcCalls.map((c) => c.fn)).toEqual([
      'create_or_reuse_lead_report',
      'create_or_reuse_lead_report',
      'claim_lead_email_dispatch',
    ]);
  });
});
