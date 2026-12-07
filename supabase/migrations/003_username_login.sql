-- ============================================================================
-- Scaat · 003_username_login.sql
-- Username + 6-digit passcode login, admin-created accounts, full user purge.
-- Run after 001 and 002. Idempotent.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Username login accounts
--    auth users are created by the God Mode server route with a synthetic
--    email; this table maps the public username to that auth user.
--    Clients NEVER read this table (no RLS policies, no grants).
-- ----------------------------------------------------------------------------
create table if not exists public.login_accounts (
  username text primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  auth_email text not null unique,
  passcode_hash text,
  created_at timestamptz not null default now()
);

alter table public.login_accounts enable row level security;
revoke all on public.login_accounts from anon, authenticated;
grant all on public.login_accounts to service_role;

-- Username-login users have no real email in the allowlist. Treat a valid
-- login_accounts row as authorized so the app-level check doesn't sign them out.
create or replace function public.is_my_email_allowed()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.allowed_emails a
    join auth.users u on lower(u.email) = lower(a.email)
    where u.id = auth.uid()
  ) or exists (
    select 1 from public.login_accounts la where la.user_id = auth.uid()
  );
$$;

grant execute on function public.is_my_email_allowed() to authenticated;
revoke all on function public.is_my_email_allowed() from public, anon;

-- Keep profiles.username and login_accounts.username in sync when a username
-- user edits their handle later.
create or replace function public.sync_login_username()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.login_accounts
     set username = new.username
   where user_id = new.id;
  return new;
end;
$$;

drop trigger if exists sync_login_username on public.profiles;
create trigger sync_login_username
  after insert or update of username on public.profiles
  for each row execute function public.sync_login_username();

-- Reserve a username for its login account so a Google user cannot claim it
-- before the invited person completes onboarding.
create or replace function public.protect_login_usernames()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.login_accounts la
    where la.username = lower(new.username)
      and la.user_id <> new.id
  ) then
    raise exception 'That username is reserved for a login account';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_login_usernames on public.profiles;
create trigger protect_login_usernames
  before insert or update of username on public.profiles
  for each row execute function public.protect_login_usernames();

-- ----------------------------------------------------------------------------
-- 2. Passcode setup / verification
-- ----------------------------------------------------------------------------
create or replace function public.set_my_login_passcode(p_code text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_code !~ '^\d{6}$' then
    raise exception 'Passcode must be exactly 6 digits';
  end if;

  update public.login_accounts
     set passcode_hash = crypt(p_code, gen_salt('bf', 10))
   where user_id = auth.uid()
     and (
       passcode_hash is null
       or passcode_hash = crypt(p_code, passcode_hash)
     );

  if not found then
    raise exception 'Passcode is already set to a different code';
  end if;
end;
$$;

grant execute on function public.set_my_login_passcode(text) to authenticated;
revoke all on function public.set_my_login_passcode(text) from public, anon;

create or replace function public.verify_login_passcode(
  p_username text,
  p_code text
)
returns boolean
language sql
security definer
set search_path = public, extensions
stable
as $$
  select exists (
    select 1
    from public.login_accounts la
    where la.username = lower(trim(both '@' from p_username))
      and la.passcode_hash is not null
      and la.passcode_hash = crypt(p_code, la.passcode_hash)
  );
$$;

revoke all on function public.verify_login_passcode(text, text)
  from public, anon, authenticated;
grant execute on function public.verify_login_passcode(text, text) to service_role;

create or replace function public.get_my_login_username()
returns text
language sql
security definer
set search_path = public
stable
as $$
  select la.username
  from public.login_accounts la
  where la.user_id = auth.uid();
$$;

grant execute on function public.get_my_login_username() to authenticated;
revoke all on function public.get_my_login_username() from public, anon;

create or replace function public.get_my_login_state()
returns table (username text, has_passcode boolean)
language sql
security definer
set search_path = public
stable
as $$
  select la.username, la.passcode_hash is not null
  from public.login_accounts la
  where la.user_id = auth.uid();
$$;

grant execute on function public.get_my_login_state() to authenticated;
revoke all on function public.get_my_login_state() from public, anon;

-- ----------------------------------------------------------------------------
-- 3. Full user purge (service-role only; the server route verifies God Mode)
--    Removes reactions, DMs, messages, conversations, memberships, login
--    account, allowlist entry, and profile. Storage + auth user are removed by
--    the route afterwards.
-- ----------------------------------------------------------------------------
create or replace function public.purge_user_data(target_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  message_row record;
  reaction_entry record;
  remaining jsonb;
  rebuilt jsonb;
begin
  -- Strip this user from every reaction array.
  for message_row in
    select m.id, m.reactions
    from public.messages m
    where exists (
      select 1
      from jsonb_each(m.reactions) as e(key, value)
      where e.value ? target_user::text
    )
  loop
    rebuilt := '{}'::jsonb;
    for reaction_entry in
      select key, value from jsonb_each(message_row.reactions)
    loop
      select coalesce(jsonb_agg(value), '[]'::jsonb)
        into remaining
      from jsonb_array_elements_text(reaction_entry.value) as t(value)
      where t.value <> target_user::text;

      if jsonb_array_length(remaining) > 0 then
        rebuilt := rebuilt || jsonb_build_object(reaction_entry.key, remaining);
      end if;
    end loop;

    update public.messages
       set reactions = rebuilt
     where id = message_row.id;
  end loop;

  -- Direct-message conversations involving this user go away entirely.
  delete from public.conversations c
  where not c.is_group
    and exists (
      select 1 from public.conversation_members m
      where m.conversation_id = c.id and m.user_id = target_user
    );

  -- Their messages in remaining group chats.
  delete from public.messages where sender_id = target_user;

  -- Conversations they created (cascades members/messages).
  delete from public.conversations where created_by = target_user;

  -- Remaining memberships.
  delete from public.conversation_members where user_id = target_user;

  -- Orphaned conversations.
  delete from public.conversations c
  where not exists (
    select 1 from public.conversation_members m
    where m.conversation_id = c.id
  );

  -- Access entries tied to the account.
  delete from public.allowed_emails a
  where lower(a.email) in (
    select lower(p.email) from public.profiles p where p.id = target_user
    union
    select lower(la.auth_email) from public.login_accounts la
    where la.user_id = target_user
  );

  -- Don't leave broken images behind in surviving groups.
  update public.conversations
     set group_avatar = null
   where group_avatar like '%' || target_user::text || '%';
  update public.conversations
     set wallpaper_url = null
   where wallpaper_url like '%' || target_user::text || '%';

  delete from public.login_accounts where user_id = target_user;
  delete from public.profiles where id = target_user;
end;
$$;

revoke all on function public.purge_user_data(uuid)
  from public, anon, authenticated;
grant execute on function public.purge_user_data(uuid) to service_role;
