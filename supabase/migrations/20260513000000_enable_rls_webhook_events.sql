-- Enable RLS on tables flagged by Supabase advisor (rls_disabled_in_public).
-- processed_webhook_events: service-role only; no policies = anon/authenticated denied.
-- tier_limits: read-only reference data; anon + authenticated get a SELECT policy.

ALTER TABLE public.processed_webhook_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.tier_limits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tier_limits_read ON public.tier_limits;
CREATE POLICY tier_limits_read ON public.tier_limits
  FOR SELECT TO anon, authenticated USING (true);
