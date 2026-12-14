-- ============================================================================
-- Scaat · 007_disappearing_media_and_mute.sql
-- View-once media metadata + per-chat mute. Idempotent.
-- ============================================================================

alter table public.messages
  add column if not exists is_view_once boolean not null default false;
alter table public.messages
  add column if not exists storage_path text;
alter table public.messages
  add column if not exists viewed_by jsonb not null default '[]'::jsonb;
alter table public.messages
  add column if not exists is_expired boolean not null default false;

create index if not exists messages_view_once_idx
  on public.messages (conversation_id, is_view_once)
  where is_view_once = true;

alter table public.conversation_members
  add column if not exists is_muted boolean not null default false;

grant update (is_muted) on public.conversation_members to authenticated;

-- The existing member update policy is intentionally broad for nicknames.
-- Restrict the mute flag itself to the member's own row.
create or replace function public.enforce_member_mute_self()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.is_muted is distinct from old.is_muted
     and old.user_id <> auth.uid()
     and not public.is_god_admin() then
    raise exception 'You can only mute your own membership';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_member_mute_self on public.conversation_members;
create trigger enforce_member_mute_self
  before update on public.conversation_members
  for each row execute function public.enforce_member_mute_self();
