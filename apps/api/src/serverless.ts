import type { IncomingMessage, ServerResponse } from 'node:http';
import { PricingValidationError } from '@meterline/shared';
import { ZodError } from 'zod';
import {
  type ApiEnvConfig,
  isCorsOriginAllowed,
  parseApiEnv,
  parseCorsOrigins,
} from './config/env.js';
import {
  NON_CACHEABLE_HEADERS,
  buildPublicReportMetadataHtml,
  executeCalculate,
  executeCreateLead,
  executeGetPublicReport,
  executeGetPublicReportOgImage,
  executeIntake,
  executeRetryLeadEmail,
  getHealthPayload,
} from './handlers/endpointCore.js';
import { formatZodError } from './middleware/errorHandler.js';
import {
  type ResendEmailSender,
  type TransactionalEmailService,
  createResendEmailService,
} from './services/emailService.js';
import {
  type DailySpendTracker,
  IntakeServiceError,
  type LlmProviderCaller,
  type WorkloadIntakeService,
  createWorkloadIntakeService,
} from './services/llmIntakeService.js';
import { OgImageCache } from './services/ogImageService.js';
import {
  PersistenceError,
  type ReportPersistenceRepository,
  createSupabaseReportRepository,
} from './services/persistenceService.js';

export type VercelApiRoute =
  | 'health'
  | 'calculate'
  | 'intake'
  | 'leads'
  | 'leads-retry-email'
  | 'report'
  | 'report-og';

export type VercelIncomingRequest = IncomingMessage & {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
};

export interface VercelServerlessDeps {
  env?: Partial<ApiEnvConfig>;
  rawEnv?: Record<string, string | undefined>;
  intakeService?: WorkloadIntakeService;
  callLlm?: LlmProviderCaller;
  fetchImpl?: typeof fetch;
  spendTracker?: DailySpendTracker;
  reportRepository?: ReportPersistenceRepository;
  emailService?: TransactionalEmailService;
  resendSender?: ResendEmailSender;
  ogCache?: OgImageCache;
  now?: () => Date;
  disableRateLimiting?: boolean;
}

const MAX_JSON_BODY_BYTES = 64 * 1024;

class HttpRequestError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly allow?: string;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    allow?: string,
  ) {
    super(message);
    this.name = 'HttpRequestError';
    this.statusCode = statusCode;
    this.code = code;
    this.allow = allow;
  }
}

interface RateBucket {
  count: number;
  resetAtMs: number;
}

/**
 * Process-local sliding-window rate limiter used within a warm Fluid Compute
 * Vercel Function instance to stop tight bursts from one client IP. Across
 * cold starts or distinct regional instances, limits do not synchronize globally.
 */
class InMemoryFixedWindowLimiter {
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly code: string;
  private readonly message: string;
  private readonly buckets = new Map<string, RateBucket>();

  constructor(opts: {
    windowMs: number;
    maxRequests: number;
    code: string;
    message: string;
  }) {
    this.windowMs = opts.windowMs;
    this.maxRequests = opts.maxRequests;
    this.code = opts.code;
    this.message = opts.message;
  }

  check(key: string, nowMs: number): {
    allowed: boolean;
    limit: number;
    remaining: number;
    resetSeconds: number;
    retryAfterSeconds: number;
    code: string;
    message: string;
  } {
    if (this.buckets.size > 5_000) {
      for (const [k, b] of this.buckets.entries()) {
        if (b.resetAtMs <= nowMs) {
          this.buckets.delete(k);
        }
      }
    }

    const existing = this.buckets.get(key);
    const active =
      existing && existing.resetAtMs > nowMs
        ? existing
        : { count: 0, resetAtMs: nowMs + this.windowMs };

    active.count += 1;
    this.buckets.set(key, active);

    const remaining = Math.max(0, this.maxRequests - active.count);
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((active.resetAtMs - nowMs) / 1000),
    );

    return {
      allowed: active.count <= this.maxRequests,
      limit: this.maxRequests,
      remaining,
      resetSeconds: retryAfterSeconds,
      retryAfterSeconds,
      code: this.code,
      message: this.message,
    };
  }
}

interface RuntimeContext {
  env: ApiEnvConfig;
  allowedCorsOrigins: string[];
  intakeService: WorkloadIntakeService;
  reportRepository: ReportPersistenceRepository;
  emailService: TransactionalEmailService;
  ogCache: OgImageCache;
  apiLimiter: InMemoryFixedWindowLimiter;
  intakeLimiter: InMemoryFixedWindowLimiter;
  leadLimiter: InMemoryFixedWindowLimiter;
}

function buildRuntimeContext(deps: VercelServerlessDeps = {}): RuntimeContext {
  const baseEnv = parseApiEnv(deps.rawEnv ?? process.env);
  const env: ApiEnvConfig = {
    ...baseEnv,
    ...(deps.env ?? {}),
  };

  const allowedCorsOrigins = parseCorsOrigins(env.CORS_ORIGIN);

  const intakeService =
    deps.intakeService ??
    createWorkloadIntakeService({
      env,
      callLlm: deps.callLlm,
      fetchImpl: deps.fetchImpl,
      spendTracker: deps.spendTracker,
    });

  const reportRepository =
    deps.reportRepository ?? createSupabaseReportRepository(env);

  const emailService =
    deps.emailService ?? createResendEmailService(env, deps.resendSender);

  const ogCache = deps.ogCache ?? new OgImageCache();

  const apiLimiter = new InMemoryFixedWindowLimiter({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    maxRequests: env.RATE_LIMIT_MAX_REQUESTS,
    code: 'RATE_LIMITED',
    message: 'Too many requests from this IP. Please try again later.',
  });

  const intakeLimiter = new InMemoryFixedWindowLimiter({
    windowMs: env.INTAKE_RATE_LIMIT_WINDOW_MS,
    maxRequests: env.INTAKE_RATE_LIMIT_MAX_REQUESTS,
    code: 'INTAKE_RATE_LIMITED',
    message:
      'Too many natural-language intake requests from this IP. Please wait before trying again or use the manual workload form.',
  });

  const leadLimiter = new InMemoryFixedWindowLimiter({
    windowMs: env.LEAD_RATE_LIMIT_WINDOW_MS,
    maxRequests: env.LEAD_RATE_LIMIT_MAX_REQUESTS,
    code: 'LEAD_RATE_LIMITED',
    message: 'Too many report-save requests from this IP. Please try again later.',
  });

  return {
    env,
    allowedCorsOrigins,
    intakeService,
    reportRepository,
    emailService,
    ogCache,
    apiLimiter,
    intakeLimiter,
    leadLimiter,
  };
}

let cachedWarmContext: RuntimeContext | null = null;
let cachedEnvSignature: string | null = null;

function computeEnvSignature(rawEnv: Record<string, string | undefined>): string {
  return JSON.stringify([
    rawEnv.NODE_ENV,
    rawEnv.CORS_ORIGIN,
    rawEnv.PUBLIC_APP_URL,
    rawEnv.PUBLIC_API_URL,
    rawEnv.VERCEL,
    rawEnv.VERCEL_PROJECT_PRODUCTION_URL,
    rawEnv.VERCEL_URL,
    rawEnv.LLM_PROVIDER,
    rawEnv.LLM_MODEL,
    rawEnv.LLM_DAILY_SPEND_CAP_USD,
    rawEnv.REPORT_DEFAULT_TTL_DAYS,
    Boolean(rawEnv.OPENAI_API_KEY),
    Boolean(rawEnv.ANTHROPIC_API_KEY),
    Boolean(rawEnv.GEMINI_API_KEY),
    rawEnv.SUPABASE_URL,
    Boolean(rawEnv.SUPABASE_SERVICE_ROLE_KEY),
    Boolean(rawEnv.RESEND_API_KEY),
    rawEnv.RESEND_FROM_EMAIL,
  ]);
}

function getRuntimeContext(deps: VercelServerlessDeps = {}): RuntimeContext {
  const hasCustomDeps =
    deps.env !== undefined ||
    deps.rawEnv !== undefined ||
    deps.intakeService !== undefined ||
    deps.callLlm !== undefined ||
    deps.fetchImpl !== undefined ||
    deps.spendTracker !== undefined ||
    deps.reportRepository !== undefined ||
    deps.emailService !== undefined ||
    deps.resendSender !== undefined ||
    deps.ogCache !== undefined;

  if (hasCustomDeps) {
    return buildRuntimeContext(deps);
  }

  const sig = computeEnvSignature(process.env);
  if (!cachedWarmContext || cachedEnvSignature !== sig) {
    cachedWarmContext = buildRuntimeContext();
    cachedEnvSignature = sig;
  }
  return cachedWarmContext;
}

function getHeaderString(
  req: VercelIncomingRequest,
  name: string,
): string | undefined {
  const raw = req.headers[name.toLowerCase()];
  if (typeof raw === 'string') {
    return raw;
  }
  if (Array.isArray(raw)) {
    return raw.join(', ');
  }
  return undefined;
}

function getClientIp(req: VercelIncomingRequest): string {
  const vercelForwarded = getHeaderString(req, 'x-vercel-forwarded-for');
  if (vercelForwarded) {
    const first = vercelForwarded.split(',')[0]?.trim();
    if (first) {
      return first;
    }
  }
  const forwarded = getHeaderString(req, 'x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) {
      return first;
    }
  }
  return req.socket?.remoteAddress ?? 'unknown';
}

function applySecurityHeaders(res: ServerResponse, corpPolicy: 'same-origin' | 'cross-origin'): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', corpPolicy);
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains',
  );
}

function applyCorsHeaders(
  req: VercelIncomingRequest,
  res: ServerResponse,
  allowedOrigins: readonly string[],
): boolean {
  const requestOrigin = getHeaderString(req, 'origin');
  res.setHeader('Vary', 'Origin');

  if (!requestOrigin) {
    return true;
  }

  const allowed = isCorsOriginAllowed(requestOrigin, allowedOrigins);
  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  return allowed;
}

function sendJson(
  res: ServerResponse,
  status: number,
  payload: unknown,
  extraHeaders: Record<string, string> = {},
): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: VercelIncomingRequest): Promise<unknown> {
  const contentLengthHeader = getHeaderString(req, 'content-length');
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_JSON_BODY_BYTES) {
      throw new HttpRequestError(
        413,
        'PAYLOAD_TOO_LARGE',
        'Request payload exceeds the maximum allowed size.',
      );
    }
  }

  // Handle pre-parsed body (Vercel Node.js runtime attaches a lazy req.body
  // getter that may throw on malformed JSON).
  let preParsed: unknown;
  let hasPreParsed = false;
  if ('body' in req) {
    try {
      if (req.body !== undefined) {
        preParsed = req.body;
        hasPreParsed = true;
      }
    } catch (err) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'statusCode' in err &&
        (err as { statusCode?: unknown }).statusCode === 413
      ) {
        throw new HttpRequestError(
          413,
          'PAYLOAD_TOO_LARGE',
          'Request payload exceeds the maximum allowed size.',
        );
      }
      throw new HttpRequestError(
        400,
        'INVALID_JSON',
        'Request body contains malformed JSON.',
      );
    }
  }

  if (hasPreParsed) {
    if (typeof preParsed === 'string') {
      if (Buffer.byteLength(preParsed, 'utf8') > MAX_JSON_BODY_BYTES) {
        throw new HttpRequestError(
          413,
          'PAYLOAD_TOO_LARGE',
          'Request payload exceeds the maximum allowed size.',
        );
      }
      try {
        return JSON.parse(preParsed);
      } catch {
        throw new HttpRequestError(
          400,
          'INVALID_JSON',
          'Request body contains malformed JSON.',
        );
      }
    }

    if (Buffer.isBuffer(preParsed)) {
      if (preParsed.length > MAX_JSON_BODY_BYTES) {
        throw new HttpRequestError(
          413,
          'PAYLOAD_TOO_LARGE',
          'Request payload exceeds the maximum allowed size.',
        );
      }
      try {
        return JSON.parse(preParsed.toString('utf8'));
      } catch {
        throw new HttpRequestError(
          400,
          'INVALID_JSON',
          'Request body contains malformed JSON.',
        );
      }
    }

    if (preParsed !== null && typeof preParsed === 'object') {
      if (
        Buffer.byteLength(JSON.stringify(preParsed), 'utf8') >
        MAX_JSON_BODY_BYTES
      ) {
        throw new HttpRequestError(
          413,
          'PAYLOAD_TOO_LARGE',
          'Request payload exceeds the maximum allowed size.',
        );
      }
      return preParsed;
    }

    throw new HttpRequestError(
      400,
      'INVALID_JSON',
      'Request body contains malformed JSON.',
    );
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_JSON_BODY_BYTES) {
      throw new HttpRequestError(
        413,
        'PAYLOAD_TOO_LARGE',
        'Request payload exceeds the maximum allowed size.',
      );
    }
    chunks.push(buf);
  }

  const rawText = Buffer.concat(chunks).toString('utf8').trim();
  if (!rawText) {
    return {};
  }

  try {
    return JSON.parse(rawText);
  } catch {
    throw new HttpRequestError(
      400,
      'INVALID_JSON',
      'Request body contains malformed JSON.',
    );
  }
}

function extractShareId(req: VercelIncomingRequest): string {
  const queryShareId = req.query?.shareId;
  if (typeof queryShareId === 'string' && queryShareId.length > 0) {
    return queryShareId;
  }
  if (Array.isArray(queryShareId) && typeof queryShareId[0] === 'string') {
    return queryShareId[0];
  }

  const parsedUrl = new URL(req.url ?? '/', 'http://localhost');
  const fromSearch = parsedUrl.searchParams.get('shareId');
  if (fromSearch && fromSearch.length > 0) {
    return fromSearch;
  }

  const pathMatch = /^\/api\/reports\/([^/]+?)(?:\/og\.png)?\/?$/.exec(
    parsedUrl.pathname,
  );
  if (!pathMatch?.[1]) {
    return '';
  }

  try {
    return decodeURIComponent(pathMatch[1]);
  } catch {
    throw new HttpRequestError(
      400,
      'INVALID_SHARE_ID',
      'The shared report link contains malformed URL encoding.',
    );
  }
}

function allowedMethodsForRoute(route: VercelApiRoute): readonly string[] {
  switch (route) {
    case 'health':
    case 'report':
    case 'report-og':
      return ['GET', 'HEAD'];
    case 'calculate':
    case 'intake':
    case 'leads':
    case 'leads-retry-email':
      return ['POST'];
  }
}

function handleErrorResponse(res: ServerResponse, err: unknown): void {
  if (err instanceof HttpRequestError) {
    sendJson(
      res,
      err.statusCode,
      {
        error: {
          code: err.code,
          message: err.message,
        },
      },
      err.allow ? { Allow: err.allow } : {},
    );
    return;
  }

  if (err instanceof ZodError) {
    sendJson(res, 400, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed.',
        issues: formatZodError(err),
      },
    });
    return;
  }

  if (err instanceof PricingValidationError) {
    sendJson(res, 400, {
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  if (err instanceof IntakeServiceError) {
    sendJson(res, err.statusCode, {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof PersistenceError) {
    sendJson(res, err.statusCode, {
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  sendJson(res, 500, {
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred.',
    },
  });
}

function applyNonCacheableHeaders(res: ServerResponse): void {
  res.setHeader('Cache-Control', NON_CACHEABLE_HEADERS['Cache-Control']);
  res.setHeader('Pragma', NON_CACHEABLE_HEADERS.Pragma);
}

function enforceRateLimit(
  limiter: InMemoryFixedWindowLimiter,
  clientIp: string,
  nowMs: number,
  res: ServerResponse,
): boolean {
  const result = limiter.check(clientIp, nowMs);
  res.setHeader(
    'RateLimit',
    `limit=${result.limit}, remaining=${result.remaining}, reset=${result.resetSeconds}`,
  );
  if (!result.allowed) {
    res.setHeader('Retry-After', String(result.retryAfterSeconds));
    sendJson(res, 429, {
      error: {
        code: result.code,
        message: result.message,
      },
    });
    return false;
  }
  return true;
}

export async function handleVercelRequest(
  route: VercelApiRoute,
  req: VercelIncomingRequest,
  res: ServerResponse,
  deps: VercelServerlessDeps = {},
): Promise<void> {
  const ctx = getRuntimeContext(deps);
  const now = deps.now ?? (() => new Date());
  const method = (req.method ?? 'GET').toUpperCase();

  applySecurityHeaders(
    res,
    route === 'report-og' ? 'cross-origin' : 'same-origin',
  );
  applyCorsHeaders(req, res, ctx.allowedCorsOrigins);

  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (route === 'report' || route === 'report-og') {
    applyNonCacheableHeaders(res);
  }

  const allowedMethods = allowedMethodsForRoute(route);
  if (!allowedMethods.includes(method)) {
    handleErrorResponse(
      res,
      new HttpRequestError(
        405,
        'METHOD_NOT_ALLOWED',
        `Method ${method} is not allowed on this endpoint.`,
        allowedMethods.join(', '),
      ),
    );
    return;
  }

  if (route !== 'health' && !deps.disableRateLimiting) {
    const clientIp = getClientIp(req);
    const nowMs = now().getTime();

    if (!enforceRateLimit(ctx.apiLimiter, clientIp, nowMs, res)) {
      return;
    }
    if (
      route === 'intake' &&
      !enforceRateLimit(ctx.intakeLimiter, clientIp, nowMs, res)
    ) {
      return;
    }
    if (
      (route === 'leads' || route === 'leads-retry-email') &&
      !enforceRateLimit(ctx.leadLimiter, clientIp, nowMs, res)
    ) {
      return;
    }
  }

  try {
    switch (route) {
      case 'health': {
        const payload = getHealthPayload();
        if (method === 'HEAD') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end();
          return;
        }
        sendJson(res, 200, payload);
        return;
      }

      case 'calculate': {
        const body = await readJsonBody(req);
        const result = executeCalculate(body);
        sendJson(res, 200, result);
        return;
      }

      case 'intake': {
        const body = await readJsonBody(req);
        const result = await executeIntake(body, ctx.intakeService);
        sendJson(res, 200, result);
        return;
      }

      case 'leads': {
        const body = await readJsonBody(req);
        const result = await executeCreateLead(body, {
          env: ctx.env,
          repository: ctx.reportRepository,
          emailService: ctx.emailService,
          now: deps.now,
        });
        sendJson(res, result.status, result.payload);
        return;
      }

      case 'leads-retry-email': {
        const body = await readJsonBody(req);
        const result = await executeRetryLeadEmail(body, {
          env: ctx.env,
          repository: ctx.reportRepository,
          emailService: ctx.emailService,
          now: deps.now,
        });
        sendJson(res, 200, result);
        return;
      }

      case 'report': {
        const shareId = extractShareId(req);
        const result = await executeGetPublicReport(shareId, {
          repository: ctx.reportRepository,
          ogCache: ctx.ogCache,
          now: deps.now,
        });
        if (method === 'HEAD') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end();
          return;
        }
        sendJson(res, 200, result);
        return;
      }

      case 'report-og': {
        const shareId = extractShareId(req);
        const pngBuffer = await executeGetPublicReportOgImage(shareId, {
          repository: ctx.reportRepository,
          ogCache: ctx.ogCache,
          now: deps.now,
        });
        res.statusCode = 200;
        res.setHeader('Content-Type', 'image/png');
        if (method === 'HEAD') {
          res.end();
          return;
        }
        res.end(pngBuffer);
        return;
      }
    }
  } catch (err) {
    if (route === 'report' || route === 'report-og') {
      applyNonCacheableHeaders(res);
    }
    handleErrorResponse(res, err);
  }
}

export function createVercelEndpointHandler(
  route: VercelApiRoute,
  deps: VercelServerlessDeps = {},
): (req: VercelIncomingRequest, res: ServerResponse) => Promise<void> {
  return async (req, res) => handleVercelRequest(route, req, res, deps);
}

/**
 * Resolves social/chat crawler Open Graph metadata directly in-process when
 * Supabase persistence is configured on Vercel, avoiding an external HTTP self-hop.
 */
export async function renderCrawlerMetadataDirectly(
  shareId: string,
  requestOrigin: string,
  deps: VercelServerlessDeps = {},
): Promise<{ handled: true; status: number; html: string } | { handled: false }> {
  const ctx = getRuntimeContext(deps);
  if (!ctx.reportRepository.isConfigured()) {
    return { handled: false };
  }

  const normalizedRequestOrigin = requestOrigin.replace(/\/+$/, '');
  const appUrl = deps.env?.PUBLIC_APP_URL ?? normalizedRequestOrigin;
  const apiUrl = deps.env?.PUBLIC_API_URL ?? normalizedRequestOrigin;

  const rendered = await buildPublicReportMetadataHtml(shareId, {
    env: {
      PUBLIC_APP_URL: appUrl || ctx.env.PUBLIC_APP_URL,
      PUBLIC_API_URL: apiUrl || ctx.env.PUBLIC_API_URL,
    },
    repository: ctx.reportRepository,
    ogCache: ctx.ogCache,
    now: deps.now,
  });

  return {
    handled: true,
    status: rendered.status,
    html: rendered.html,
  };
}
