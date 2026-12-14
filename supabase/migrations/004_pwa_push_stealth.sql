-- ============================================================================
-- Scaat · 004_pwa_push_stealth.sql
-- PWA push subscriptions + master notification preference.
-- (003 is already used by username login in this project.)
-- Idempotent: run after 001, 002 and 003.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Master notification toggle
-- ----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists notifications_enabled boolean not null default true;

grant select (notifications_enabled) on public.profiles to authenticated;
grant update (notifications_enabled) on public.profiles to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Push subscriptions
-- ----------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  app_mode text not null default 'normal'
    check (app_mode in ('normal', 'secretive')),
  user_agent text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own"
  on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own"
  on public.push_subscriptions for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own"
  on public.push_subscriptions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own"
  on public.push_subscriptions for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.push_subscriptions to authenticated;

drop trigger if exists push_subscriptions_set_updated_at on public.push_subscriptions;
create trigger push_subscriptions_set_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_updated_at();
