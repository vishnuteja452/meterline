-- Revoke default Supabase schema-level EXECUTE grants to anon and authenticated roles
-- on SECURITY DEFINER backend-only RPCs (fixes Supabase lints 0028 and 0029).

REVOKE ALL ON FUNCTION public.create_or_reuse_lead_report(
  text, text, date, numeric, numeric, numeric, numeric, jsonb, timestamptz,
  text, text, text, text, text, timestamptz, timestamptz
) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.claim_lead_email_dispatch(
  uuid, timestamptz, timestamptz
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_or_reuse_lead_report(
  text, text, date, numeric, numeric, numeric, numeric, jsonb, timestamptz,
  text, text, text, text, text, timestamptz, timestamptz
) TO service_role;

GRANT EXECUTE ON FUNCTION public.claim_lead_email_dispatch(
  uuid, timestamptz, timestamptz
) TO service_role;
