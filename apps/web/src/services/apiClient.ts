import type {
  CalculateApiRequest,
  CostCalculationResult,
  CreateLeadRequest,
  CreateLeadResponse,
  IntakeResponse,
  PublicReportResponse,
  RetryLeadEmailRequest,
  RetryLeadEmailResponse,
} from '@meterline/shared';

async function loadSharedSchemas() {
  return import('@meterline/shared');
}

export interface ApiValidationIssue {
  path: string;
  message: string;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues: ApiValidationIssue[];

  constructor(
    status: number,
    code: string,
    message: string,
    issues: ApiValidationIssue[] = [],
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

export function resolveApiBaseUrl(
  configured: unknown,
  isDev: boolean,
  devFallbackUrl = '',
): string {
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  return isDev ? devFallbackUrl : '';
}

export function getApiBaseUrl(): string {
  if (import.meta.env.DEV) {
    return resolveApiBaseUrl(
      import.meta.env.VITE_API_BASE_URL,
      true,
      'http://localhost:4000',
    );
  }
  return resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL, false);
}

interface RawApiErrorEnvelope {
  error?: {
    code?: unknown;
    message?: unknown;
    issues?: unknown;
  };
}

async function parseErrorResponse(res: Response): Promise<ApiClientError> {
  try {
    const data = (await res.json()) as RawApiErrorEnvelope;
    const code =
      typeof data.error?.code === 'string'
        ? data.error.code
        : `HTTP_${res.status}`;
    const message =
      typeof data.error?.message === 'string'
        ? data.error.message
        : `Request failed with HTTP ${res.status}.`;
    const issues = Array.isArray(data.error?.issues)
      ? data.error.issues
          .filter(
            (i): i is ApiValidationIssue =>
              typeof i === 'object' &&
              i !== null &&
              typeof (i as ApiValidationIssue).path === 'string' &&
              typeof (i as ApiValidationIssue).message === 'string',
          )
      : [];
    return new ApiClientError(res.status, code, message, issues);
  } catch {
    return new ApiClientError(
      res.status,
      `HTTP_${res.status}`,
      `Request failed with status ${res.status}. Please try again.`,
    );
  }
}

export async function calculateWorkloadCosts(
  payload: CalculateApiRequest,
  options: { baseUrl?: string; signal?: AbortSignal } = {},
): Promise<CostCalculationResult> {
  const { CalculateApiRequestSchema, CostCalculationResultSchema } =
    await loadSharedSchemas();
  const validatedRequest = CalculateApiRequestSchema.parse(payload);
  const baseUrl = (options.baseUrl ?? getApiBaseUrl()).replace(/\/+$/, '');

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validatedRequest),
      signal: options.signal,
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the Meterline calculation API. Ensure the backend server is running and try again.',
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const json: unknown = await response.json();
  const parsed = CostCalculationResultSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiClientError(
      502,
      'INVALID_API_RESPONSE',
      'Received an unexpected calculation payload from the API.',
    );
  }

  return parsed.data;
}

export async function extractWorkloadsFromDescription(
  description: string,
  options: { baseUrl?: string; signal?: AbortSignal } = {},
): Promise<IntakeResponse> {
  const { IntakeRequestSchema, IntakeResponseSchema } = await loadSharedSchemas();
  const validatedRequest = IntakeRequestSchema.parse({ description });
  const baseUrl = (options.baseUrl ?? getApiBaseUrl()).replace(/\/+$/, '');

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/intake`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validatedRequest),
      signal: options.signal,
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the natural-language intake service. You can continue entering workloads manually below.',
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const json: unknown = await response.json();
  const parsed = IntakeResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiClientError(
      502,
      'INVALID_API_RESPONSE',
      'Received an unexpected intake payload from the API. Please enter workloads manually.',
    );
  }

  return parsed.data;
}

export async function submitLeadReport(
  payload: CreateLeadRequest,
  options: { baseUrl?: string; signal?: AbortSignal } = {},
): Promise<CreateLeadResponse> {
  const { CreateLeadRequestSchema, CreateLeadResponseSchema } =
    await loadSharedSchemas();
  const validatedRequest = CreateLeadRequestSchema.parse(payload);
  const baseUrl = (options.baseUrl ?? getApiBaseUrl()).replace(/\/+$/, '');

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validatedRequest),
      signal: options.signal,
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the report-saving service. Check your connection and try again.',
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const json: unknown = await response.json();
  const parsed = CreateLeadResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiClientError(
      502,
      'INVALID_API_RESPONSE',
      'Received an unexpected response while saving your report.',
    );
  }

  return parsed.data;
}

export async function fetchPublicReport(
  shareId: string,
  options: { baseUrl?: string; signal?: AbortSignal } = {},
): Promise<PublicReportResponse> {
  const { PublicReportResponseSchema, ShareIdSchema } =
    await loadSharedSchemas();
  const validId = ShareIdSchema.safeParse(shareId);
  if (!validId.success) {
    throw new ApiClientError(
      400,
      'INVALID_SHARE_ID',
      'This report link format is invalid.',
    );
  }

  const baseUrl = (options.baseUrl ?? getApiBaseUrl()).replace(/\/+$/, '');
  let response: Response;
  try {
    response = await fetch(
      `${baseUrl}/api/reports/${encodeURIComponent(validId.data)}`,
      {
        method: 'GET',
        signal: options.signal,
      },
    );
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the report server. Please try again shortly.',
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const json: unknown = await response.json();
  const parsed = PublicReportResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiClientError(
      502,
      'INVALID_API_RESPONSE',
      'Received an unexpected public report payload.',
    );
  }

  return parsed.data;
}

export async function retryLeadEmail(
  payload: RetryLeadEmailRequest,
  options: { baseUrl?: string; signal?: AbortSignal } = {},
): Promise<RetryLeadEmailResponse> {
  const { RetryLeadEmailRequestSchema, RetryLeadEmailResponseSchema } =
    await loadSharedSchemas();
  const validated = RetryLeadEmailRequestSchema.parse(payload);
  const baseUrl = (options.baseUrl ?? getApiBaseUrl()).replace(/\/+$/, '');

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/leads/retry-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validated),
      signal: options.signal,
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the email delivery service right now.',
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const json: unknown = await response.json();
  const parsed = RetryLeadEmailResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiClientError(
      502,
      'INVALID_API_RESPONSE',
      'Received an unexpected response while retrying email delivery.',
    );
  }

  return parsed.data;
}
