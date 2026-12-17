import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  type MonthlySpendBand,
  SanitizedPublicReportPayloadSchema,
  type SanitizedPublicReportPayload,
} from '@meterline/shared';
import type { ApiEnvConfig } from '../config/env.js';

export type PersistenceErrorCode =
  | 'PERSISTENCE_NOT_CONFIGURED'
  | 'DATABASE_ERROR'
  | 'REPORT_NOT_FOUND'
  | 'REPORT_REVOKED'
  | 'REPORT_EXPIRED';

export class PersistenceError extends Error {
  readonly code: PersistenceErrorCode;
  readonly statusCode: number;

  constructor(
    code: PersistenceErrorCode,
    statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'PersistenceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export type PersistedEmailDispatchStatus =
  | 'pending'
  | 'sending'
  | 'sent'
  | 'failed';

export interface StoredPublicReport {
  shareId: string;
  status: 'active' | 'revoked';
  createdAt: string;
  expiresAt: string | null;
  payload: SanitizedPublicReportPayload;
}

export interface CreateOrReuseLeadReportInput {
  shareId: string;
  reportHash: string;
  expiresAt: string | null;
  payload: SanitizedPublicReportPayload;
  email: string;
  emailNormalized: string;
  company?: string;
  role?: string;
  monthlySpendBand?: MonthlySpendBand;
  consentedAt: string;
  nowIso: string;
}

export interface CreatedOrReusedLeadReport {
  leadId: string;
  shareId: string;
  expiresAt: string | null;
  duplicateReportReused: boolean;
  emailSent: boolean;
  emailDispatchStatus: PersistedEmailDispatchStatus;
  payload: SanitizedPublicReportPayload;
}

export interface ClaimEmailDispatchResult {
  claimed: boolean;
  reason: 'claimed' | 'already_sent' | 'in_progress' | 'not_found';
}

export interface LeadRetryTarget {
  leadId: string;
  shareId: string;
  status: 'active' | 'revoked';
  expiresAt: string | null;
  emailSent: boolean;
  emailDispatchStatus: PersistedEmailDispatchStatus;
  payload: SanitizedPublicReportPayload;
}

export interface MarkLeadEmailResultInput {
  leadId: string;
  emailSent: boolean;
  dispatchStatus?: PersistedEmailDispatchStatus;
  emailMessageId?: string;
  emailSentAt?: string;
  emailError?: string;
}

export interface ReportPersistenceRepository {
  isConfigured(): boolean;
  createOrReuseLeadAndPublicReport(
    input: CreateOrReuseLeadReportInput,
  ): Promise<CreatedOrReusedLeadReport>;
  claimLeadEmailDispatch(params: {
    leadId: string;
    nowIso: string;
    staleBeforeIso: string;
  }): Promise<ClaimEmailDispatchResult>;
  findLeadForRetry(params: {
    shareId: string;
    emailNormalized: string;
  }): Promise<LeadRetryTarget | null>;
  findPublicReportByShareId(shareId: string): Promise<StoredPublicReport | null>;
  markLeadEmailResult(input: MarkLeadEmailResultInput): Promise<void>;
}

interface SupabasePublicReportRow {
  share_id: string;
  status: 'active' | 'revoked';
  expires_at: string | null;
  created_at: string;
  sanitized_payload: unknown;
}

interface RpcCreateOrReuseRow {
  lead_id: string;
  share_id: string;
  expires_at: string | null;
  duplicate_reused: boolean;
  email_sent: boolean;
  email_dispatch_status: PersistedEmailDispatchStatus;
  sanitized_payload: unknown;
}

interface RpcClaimDispatchRow {
  claimed: boolean;
  reason: 'claimed' | 'already_sent' | 'in_progress' | 'not_found';
}

interface SupabaseRetryJoinRow {
  id: string;
  email_sent: boolean;
  email_dispatch_status: PersistedEmailDispatchStatus;
  public_reports:
    | {
        share_id: string;
        status: 'active' | 'revoked';
        expires_at: string | null;
        sanitized_payload: unknown;
      }
    | Array<{
        share_id: string;
        status: 'active' | 'revoked';
        expires_at: string | null;
        sanitized_payload: unknown;
      }>
    | null;
}

export function createSupabaseReportRepository(
  env: Pick<ApiEnvConfig, 'SUPABASE_URL' | 'SUPABASE_SERVICE_ROLE_KEY'>,
  clientOverride?: SupabaseClient,
): ReportPersistenceRepository {
  const configured = Boolean(
    clientOverride || (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
  );

  const client: SupabaseClient | null =
    clientOverride ??
    (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
      ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        })
      : null);

  function requireClient(): SupabaseClient {
    if (!client) {
      throw new PersistenceError(
        'PERSISTENCE_NOT_CONFIGURED',
        503,
        'Report persistence is unavailable because Supabase credentials are not configured on the backend.',
      );
    }
    return client;
  }

  return {
    isConfigured(): boolean {
      return configured;
    },

    async createOrReuseLeadAndPublicReport(input) {
      const db = requireClient();
      const sanitizedPayload = SanitizedPublicReportPayloadSchema.parse(
        input.payload,
      );

      const { data, error } = await db.rpc('create_or_reuse_lead_report', {
        p_share_id: input.shareId,
        p_report_hash: input.reportHash,
        p_pricing_as_of: sanitizedPayload.summary.pricingAsOf,
        p_summary_current_monthly_usd: Number(
          sanitizedPayload.summary.currentMonthlyCost.toFixed(2),
        ),
        p_summary_optimized_monthly_usd: Number(
          sanitizedPayload.summary.optimizedMonthlyCostAfterCommitted.toFixed(
            2,
          ),
        ),
        p_summary_monthly_savings_usd: Number(
          sanitizedPayload.summary.totalMonthlySavingsWithCommitted.toFixed(2),
        ),
        p_summary_annual_savings_usd: Number(
          sanitizedPayload.summary.totalAnnualSavingsWithCommitted.toFixed(2),
        ),
        p_sanitized_payload: sanitizedPayload,
        p_expires_at: input.expiresAt,
        p_email: input.email,
        p_email_normalized: input.emailNormalized,
        p_company: input.company ?? null,
        p_role: input.role ?? null,
        p_monthly_ai_spend_band: input.monthlySpendBand ?? null,
        p_consented_at: input.consentedAt,
        p_now: input.nowIso,
      });

      const rows = (Array.isArray(data) ? data : data ? [data] : []) as RpcCreateOrReuseRow[];
      const row = rows[0];

      if (error || !row?.lead_id || !row?.share_id) {
        throw new PersistenceError(
          'DATABASE_ERROR',
          502,
          'Unable to store or retrieve the shareable optimization report right now.',
        );
      }

      const parsedPayload = SanitizedPublicReportPayloadSchema.safeParse(
        row.sanitized_payload,
      );
      if (!parsedPayload.success) {
        throw new PersistenceError(
          'DATABASE_ERROR',
          502,
          'Stored report payload failed schema verification.',
        );
      }

      return {
        leadId: String(row.lead_id),
        shareId: String(row.share_id),
        expiresAt: row.expires_at ?? null,
        duplicateReportReused: Boolean(row.duplicate_reused),
        emailSent: Boolean(row.email_sent),
        emailDispatchStatus: row.email_dispatch_status,
        payload: parsedPayload.data,
      };
    },

    async claimLeadEmailDispatch({ leadId, nowIso, staleBeforeIso }) {
      const db = requireClient();
      const { data, error } = await db.rpc('claim_lead_email_dispatch', {
        p_lead_id: leadId,
        p_now: nowIso,
        p_stale_before: staleBeforeIso,
      });

      const rows = (Array.isArray(data) ? data : data ? [data] : []) as RpcClaimDispatchRow[];
      const row = rows[0];

      if (error || !row) {
        throw new PersistenceError(
          'DATABASE_ERROR',
          502,
          'Unable to coordinate transactional email dispatch right now.',
        );
      }

      return {
        claimed: Boolean(row.claimed),
        reason: row.reason,
      };
    },

    async findLeadForRetry({ shareId, emailNormalized }) {
      const db = requireClient();
      const { data, error } = await db
        .from('leads')
        .select(
          'id, email_sent, email_dispatch_status, public_reports!inner(share_id, status, expires_at, sanitized_payload)',
        )
        .eq('email_normalized', emailNormalized)
        .eq('public_reports.share_id', shareId)
        .maybeSingle();

      if (error) {
        throw new PersistenceError(
          'DATABASE_ERROR',
          502,
          'Unable to locate the saved report for email retry right now.',
        );
      }

      if (!data) {
        return null;
      }

      const row = data as unknown as SupabaseRetryJoinRow;
      const joined = Array.isArray(row.public_reports)
        ? row.public_reports[0]
        : row.public_reports;
      if (!joined) {
        return null;
      }

      const parsedPayload = SanitizedPublicReportPayloadSchema.safeParse(
        joined.sanitized_payload,
      );
      if (!parsedPayload.success) {
        throw new PersistenceError(
          'DATABASE_ERROR',
          502,
          'Stored report payload failed schema verification.',
        );
      }

      return {
        leadId: String(row.id),
        shareId: String(joined.share_id),
        status: joined.status,
        expiresAt: joined.expires_at ?? null,
        emailSent: Boolean(row.email_sent),
        emailDispatchStatus: row.email_dispatch_status,
        payload: parsedPayload.data,
      };
    },

    async findPublicReportByShareId(shareId) {
      const db = requireClient();
      const { data, error } = await db
        .from('public_reports')
        .select('share_id, status, expires_at, created_at, sanitized_payload')
        .eq('share_id', shareId)
        .maybeSingle();

      if (error) {
        throw new PersistenceError(
          'DATABASE_ERROR',
          502,
          'Unable to load this shared report right now.',
        );
      }

      if (!data) {
        return null;
      }

      const row = data as SupabasePublicReportRow;
      const parsedPayload = SanitizedPublicReportPayloadSchema.safeParse(
        row.sanitized_payload,
      );
      if (!parsedPayload.success) {
        throw new PersistenceError(
          'DATABASE_ERROR',
          502,
          'Stored report payload failed schema verification.',
        );
      }

      return {
        shareId: row.share_id,
        status: row.status,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        payload: parsedPayload.data,
      };
    },

    async markLeadEmailResult(input) {
      const db = requireClient();
      const dispatchStatus: PersistedEmailDispatchStatus =
        input.dispatchStatus ?? (input.emailSent ? 'sent' : 'failed');

      const { error } = await db
        .from('leads')
        .update({
          email_sent: input.emailSent,
          email_dispatch_status: dispatchStatus,
          email_dispatch_started_at: null,
          email_message_id: input.emailMessageId ?? null,
          email_sent_at: input.emailSentAt ?? null,
          email_last_error: input.emailError ? input.emailError.slice(0, 300) : null,
        })
        .eq('id', input.leadId);

      if (error) {
        throw new PersistenceError(
          'DATABASE_ERROR',
          502,
          'Unable to update email delivery status.',
        );
      }
    },
  };
}
