-- =============================================================================
-- Meterline Phase 5 Schema: Sanitized Public Reports & Lead Capture
-- Target: PostgreSQL 15+ (Supabase)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Sanitized public optimization reports
-- Never stores email addresses, company names, user roles, private workload names,
-- or raw LLM intake prose. Internal UUID primary key `id` is never exposed publicly.
CREATE TABLE IF NOT EXISTS public.public_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  share_id text NOT NULL UNIQUE
    CHECK (char_length(share_id) BETWEEN 16 AND 64 AND share_id ~ '^[A-Za-z0-9_-]+$'),
  report_hash text NOT NULL
    CHECK (char_length(report_hash) = 64 AND report_hash ~ '^[a-f0-9]+$'),
  pricing_as_of date NOT NULL,
  summary_current_monthly_usd numeric(14, 2) NOT NULL CHECK (summary_current_monthly_usd >= 0),
  summary_optimized_monthly_usd numeric(14, 2) NOT NULL CHECK (summary_optimized_monthly_usd >= 0),
  summary_monthly_savings_usd numeric(14, 2) NOT NULL CHECK (summary_monthly_savings_usd >= 0),
  summary_annual_savings_usd numeric(14, 2) NOT NULL CHECK (summary_annual_savings_usd >= 0),
  sanitized_payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  expires_at timestamptz NULL,
  revoked_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_public_reports_share_id
  ON public.public_reports (share_id);

CREATE INDEX IF NOT EXISTS idx_public_reports_status_expires
  ON public.public_reports (status, expires_at);

CREATE INDEX IF NOT EXISTS idx_public_reports_created_at
  ON public.public_reports (created_at DESC);

-- 2. Private lead capture records linked to sanitized public reports
-- Enforces unique (email_normalized, report_hash) to prevent concurrent duplicate
-- report creation for identical submissions from the same email.
CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.public_reports(id) ON DELETE CASCADE,
  report_hash text NOT NULL
    CHECK (char_length(report_hash) = 64 AND report_hash ~ '^[a-f0-9]+$'),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  email_normalized text NOT NULL
    CHECK (email_normalized = lower(trim(email_normalized)) AND char_length(email_normalized) BETWEEN 3 AND 254),
  company text NULL CHECK (company IS NULL OR char_length(company) <= 120),
  role text NULL CHECK (role IS NULL OR char_length(role) <= 80),
  monthly_ai_spend_band text NULL CHECK (
    monthly_ai_spend_band IS NULL OR
    monthly_ai_spend_band IN ('under_500', '500_to_2500', '2500_to_10000', '10000_to_50000', 'over_50000')
  ),
  consent_granted boolean NOT NULL CHECK (consent_granted = true),
  consented_at timestamptz NOT NULL DEFAULT now(),
  email_sent boolean NOT NULL DEFAULT false,
  email_dispatch_status text NOT NULL DEFAULT 'pending'
    CHECK (email_dispatch_status IN ('pending', 'sending', 'sent', 'failed')),
  email_dispatch_started_at timestamptz NULL,
  email_attempt_count integer NOT NULL DEFAULT 0 CHECK (email_attempt_count >= 0),
  email_message_id text NULL,
  email_sent_at timestamptz NULL,
  email_last_error text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_leads_email_report UNIQUE (email_normalized, report_id),
  CONSTRAINT uq_leads_email_report_hash UNIQUE (email_normalized, report_hash)
);

CREATE INDEX IF NOT EXISTS idx_leads_report_id
  ON public.leads (report_id);

CREATE INDEX IF NOT EXISTS idx_leads_email_created_at
  ON public.leads (email_normalized, created_at DESC);

-- Lock down direct client access via Row Level Security; backend uses service_role only.
ALTER TABLE public.public_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

-- 3. Transactional RPC: atomically create or reuse (email_normalized, report_hash)
-- Uses a transaction-scoped advisory lock + UNIQUE constraint so concurrent requests
-- never leave orphan public_reports rows or duplicate associations.
CREATE OR REPLACE FUNCTION public.create_or_reuse_lead_report(
  p_share_id text,
  p_report_hash text,
  p_pricing_as_of date,
  p_summary_current_monthly_usd numeric,
  p_summary_optimized_monthly_usd numeric,
  p_summary_monthly_savings_usd numeric,
  p_summary_annual_savings_usd numeric,
  p_sanitized_payload jsonb,
  p_expires_at timestamptz,
  p_email text,
  p_email_normalized text,
  p_company text,
  p_role text,
  p_monthly_ai_spend_band text,
  p_consented_at timestamptz,
  p_now timestamptz
)
RETURNS TABLE (
  lead_id uuid,
  share_id text,
  expires_at timestamptz,
  duplicate_reused boolean,
  email_sent boolean,
  email_dispatch_status text,
  sanitized_payload jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lead public.leads%ROWTYPE;
  v_report public.public_reports%ROWTYPE;
  v_new_report_id uuid;
  v_new_lead_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_email_normalized || ':' || p_report_hash));

  SELECT l.*
  INTO v_lead
  FROM public.leads l
  WHERE l.email_normalized = p_email_normalized
    AND l.report_hash = p_report_hash
  FOR UPDATE;

  IF FOUND THEN
    SELECT r.*
    INTO v_report
    FROM public.public_reports r
    WHERE r.id = v_lead.report_id
    FOR UPDATE;

    IF FOUND
      AND v_report.status = 'active'
      AND (v_report.expires_at IS NULL OR v_report.expires_at > p_now)
    THEN
      RETURN QUERY
      SELECT
        v_lead.id,
        v_report.share_id,
        v_report.expires_at,
        true,
        v_lead.email_sent,
        v_lead.email_dispatch_status,
        v_report.sanitized_payload;
      RETURN;
    END IF;

    -- Previous report expired or was revoked: create a fresh active report and re-point the lead row atomically.
    INSERT INTO public.public_reports (
      share_id,
      report_hash,
      pricing_as_of,
      summary_current_monthly_usd,
      summary_optimized_monthly_usd,
      summary_monthly_savings_usd,
      summary_annual_savings_usd,
      sanitized_payload,
      status,
      expires_at
    )
    VALUES (
      p_share_id,
      p_report_hash,
      p_pricing_as_of,
      p_summary_current_monthly_usd,
      p_summary_optimized_monthly_usd,
      p_summary_monthly_savings_usd,
      p_summary_annual_savings_usd,
      p_sanitized_payload,
      'active',
      p_expires_at
    )
    RETURNING id INTO v_new_report_id;

    UPDATE public.leads
    SET
      report_id = v_new_report_id,
      email = p_email,
      company = COALESCE(p_company, company),
      role = COALESCE(p_role, role),
      monthly_ai_spend_band = COALESCE(p_monthly_ai_spend_band, monthly_ai_spend_band),
      consented_at = p_consented_at,
      email_sent = false,
      email_dispatch_status = 'pending',
      email_dispatch_started_at = NULL,
      email_message_id = NULL,
      email_sent_at = NULL,
      email_last_error = NULL
    WHERE id = v_lead.id;

    RETURN QUERY
    SELECT
      v_lead.id,
      p_share_id,
      p_expires_at,
      false,
      false,
      'pending'::text,
      p_sanitized_payload;
    RETURN;
  END IF;

  INSERT INTO public.public_reports (
    share_id,
    report_hash,
    pricing_as_of,
    summary_current_monthly_usd,
    summary_optimized_monthly_usd,
    summary_monthly_savings_usd,
    summary_annual_savings_usd,
    sanitized_payload,
    status,
    expires_at
  )
  VALUES (
    p_share_id,
    p_report_hash,
    p_pricing_as_of,
    p_summary_current_monthly_usd,
    p_summary_optimized_monthly_usd,
    p_summary_monthly_savings_usd,
    p_summary_annual_savings_usd,
    p_sanitized_payload,
    'active',
    p_expires_at
  )
  RETURNING id INTO v_new_report_id;

  INSERT INTO public.leads (
    report_id,
    report_hash,
    email,
    email_normalized,
    company,
    role,
    monthly_ai_spend_band,
    consent_granted,
    consented_at,
    email_sent,
    email_dispatch_status
  )
  VALUES (
    v_new_report_id,
    p_report_hash,
    p_email,
    p_email_normalized,
    p_company,
    p_role,
    p_monthly_ai_spend_band,
    true,
    p_consented_at,
    false,
    'pending'
  )
  RETURNING id INTO v_new_lead_id;

  RETURN QUERY
  SELECT
    v_new_lead_id,
    p_share_id,
    p_expires_at,
    false,
    false,
    'pending'::text,
    p_sanitized_payload;
END;
$$;

-- 4. Atomic email dispatch lease claim: guarantees at-most-one active dispatch
-- across concurrent submissions or retries.
CREATE OR REPLACE FUNCTION public.claim_lead_email_dispatch(
  p_lead_id uuid,
  p_now timestamptz,
  p_stale_before timestamptz
)
RETURNS TABLE (
  claimed boolean,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lead public.leads%ROWTYPE;
BEGIN
  SELECT l.*
  INTO v_lead
  FROM public.leads l
  WHERE l.id = p_lead_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'not_found'::text;
    RETURN;
  END IF;

  IF v_lead.email_sent THEN
    RETURN QUERY SELECT false, 'already_sent'::text;
    RETURN;
  END IF;

  IF v_lead.email_dispatch_status = 'sending'
     AND v_lead.email_dispatch_started_at IS NOT NULL
     AND v_lead.email_dispatch_started_at >= p_stale_before
  THEN
    RETURN QUERY SELECT false, 'in_progress'::text;
    RETURN;
  END IF;

  UPDATE public.leads
  SET
    email_dispatch_status = 'sending',
    email_dispatch_started_at = p_now,
    email_attempt_count = email_attempt_count + 1
  WHERE id = p_lead_id;

  RETURN QUERY SELECT true, 'claimed'::text;
END;
$$;

REVOKE ALL ON FUNCTION public.create_or_reuse_lead_report(
  text, text, date, numeric, numeric, numeric, numeric, jsonb, timestamptz,
  text, text, text, text, text, timestamptz, timestamptz
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.claim_lead_email_dispatch(
  uuid, timestamptz, timestamptz
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_or_reuse_lead_report(
  text, text, date, numeric, numeric, numeric, numeric, jsonb, timestamptz,
  text, text, text, text, text, timestamptz, timestamptz
) TO service_role;

GRANT EXECUTE ON FUNCTION public.claim_lead_email_dispatch(
  uuid, timestamptz, timestamptz
) TO service_role;
