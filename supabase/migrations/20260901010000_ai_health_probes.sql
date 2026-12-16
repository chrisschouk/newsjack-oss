-- What the AI health endpoint actually observed, so it can stop guessing.
--
-- GET /api/health/ai reported `status: "ok"` and `hasFallback: true` throughout
-- 1 Sep 2026 while both providers were failing. Neither field was a lie about
-- the data it had; both were derived from *configuration*. `hasFallback` meant
-- "a second key is present in the environment", not "a second model can answer",
-- and `status` meant "at least one key is set". The endpoint had no memory of
-- any real call, so the only component that ever learned the truth was the
-- 30-minute probe cron, which logged its finding and threw it away.
--
-- One row per probe. History rather than a single mutable row because the
-- question after an outage is "how long was it down", and that is unanswerable
-- from a row that only holds the latest value. At 48 rows a day this stays
-- small; /api/engine/cleanup prunes it.

create table if not exists public.ai_health_probes (
  id uuid primary key default gen_random_uuid(),
  probed_at timestamptz not null default now(),

  -- ok        every model in the chain answered
  -- degraded  at least one answered and at least one did not
  -- down      nothing answered
  --
  -- `degraded` is the state this table exists for. It is what production was in
  -- before 7 Aug and again on 1 Sep: serving fine on the primary with a dead
  -- safety net, invisible until the primary went too.
  status text not null check (status in ('ok', 'degraded', 'down')),

  healthy_count integer not null,
  total_count integer not null,

  -- Per-model detail: [{ model, ok, latencyMs, reason?, detail? }]
  models jsonb not null default '[]'::jsonb
);

create index if not exists ai_health_probes_probed_at_idx
  on public.ai_health_probes (probed_at desc);

comment on table public.ai_health_probes is
  'Result of each /api/health/ai?probe=1 run. Written by the cron under the service role; read by the public health endpoint so it reports what was observed rather than what was configured.';

-- Nobody signed in has any business reading or writing this: the probe cron
-- writes it with the service role, which bypasses RLS, and the public health
-- endpoint reads it the same way. RLS on with no policies is the closed default.
alter table public.ai_health_probes enable row level security;
