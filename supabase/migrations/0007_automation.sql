-- 0007 — Otomasi (outbox, template, log) & sistem (audit, webhook)

-- ── Template pesan ──────────────────────────────────────────────────────────

create table public.notification_templates (
  id            uuid primary key default gen_random_uuid(),
  key           text not null unique,
  channel       text not null default 'whatsapp' check (channel in ('whatsapp', 'sms', 'email')),
  title         text not null,
  body          text not null,
  description   text,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create trigger notification_templates_set_updated_at
  before update on public.notification_templates
  for each row execute function app.set_updated_at();

-- ── Outbox ──────────────────────────────────────────────────────────────────
-- Fitur menulis ke sini. Worker terpisah yang mengirim.

create table public.notification_outbox (
  id              uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  to_phone        text not null,
  template_key    text,
  body            text not null,
  payload         jsonb not null default '{}'::jsonb,
  ref_type        text,
  ref_id          uuid,
  status          text not null default 'pending'
                    check (status in ('pending', 'processing', 'sent', 'failed', 'dead')),
  attempts        integer not null default 0 check (attempts >= 0),
  max_attempts    integer not null default 5 check (max_attempts > 0),
  scheduled_at    timestamptz not null default now(),
  locked_at       timestamptz,
  locked_by       text,
  last_error      text,
  sent_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Index yang dipakai worker: ambil pesan jatuh tempo, lewati yang sedang dikunci.
create index notification_outbox_pick_idx
  on public.notification_outbox (scheduled_at)
  where status in ('pending', 'failed');

create index notification_outbox_ref_idx
  on public.notification_outbox (ref_type, ref_id);

create trigger notification_outbox_set_updated_at
  before update on public.notification_outbox
  for each row execute function app.set_updated_at();

-- ── Log percobaan kirim (append-only) ───────────────────────────────────────

create table public.notification_logs (
  id                  uuid primary key default gen_random_uuid(),
  outbox_id           uuid references public.notification_outbox (id) on delete set null,
  provider            text not null,
  provider_message_id text,
  status              text not null check (status in ('queued', 'sent', 'delivered', 'read', 'failed')),
  error               text,
  created_at          timestamptz not null default now()
);

create index notification_logs_outbox_idx on public.notification_logs (outbox_id, created_at desc);

create trigger notification_logs_append_only
  before update or delete on public.notification_logs
  for each row execute function app.prevent_mutation();

-- ── Audit log (append-only) ─────────────────────────────────────────────────

create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  actor_role  text,
  action      text not null,
  entity_type text not null,
  entity_id   text,
  before      jsonb,
  after       jsonb,
  ip          inet,
  user_agent  text,
  created_at  timestamptz not null default now()
);

create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create trigger audit_logs_append_only
  before update or delete on public.audit_logs
  for each row execute function app.prevent_mutation();

-- ── Webhook (idempotent) ────────────────────────────────────────────────────

create table public.webhook_events (
  id                uuid primary key default gen_random_uuid(),
  provider          text not null,
  provider_event_id text not null,
  payload           jsonb not null,
  status            text not null default 'received'
                      check (status in ('received', 'processed', 'failed', 'ignored')),
  error             text,
  received_at       timestamptz not null default now(),
  processed_at      timestamptz,

  constraint webhook_events_unique unique (provider, provider_event_id)
);

create index webhook_events_status_idx on public.webhook_events (status, received_at);
