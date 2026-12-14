-- ============================================================================
-- Scaat · 005_push_foreground_state.sql
-- Tracks whether a device currently has the Scaat app in the foreground so
-- the push dispatcher can skip that device. (004 is the existing PWA/push
-- migration in this project.)
-- ============================================================================

alter table public.push_subscriptions
  add column if not exists is_foreground boolean not null default false;

alter table public.push_subscriptions
  add column if not exists last_foreground_at timestamptz;

create index if not exists push_subscriptions_foreground_idx
  on public.push_subscriptions (is_foreground, last_foreground_at desc);
