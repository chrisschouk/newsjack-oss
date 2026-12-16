-- Webhook idempotency table
-- Stores processed Stripe event IDs to prevent duplicate processing

CREATE TABLE public.processed_webhook_events (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ DEFAULT now()
);

-- Index for fast lookups
CREATE INDEX idx_processed_events_event_id ON public.processed_webhook_events(event_id);

-- Auto-cleanup of old events (keep 30 days)
CREATE OR REPLACE FUNCTION cleanup_old_webhook_events()
RETURNS void AS $$
BEGIN
  DELETE FROM public.processed_webhook_events
  WHERE processed_at < now() - interval '30 days';
END;
$$ LANGUAGE plpgsql;

-- Grant permissions to service_role
GRANT ALL ON public.processed_webhook_events TO service_role;
