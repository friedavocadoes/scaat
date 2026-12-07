-- ============================================================================
-- Scaat · 002_admin_stealth_unsend.sql
-- Soft-unsend, God Mode admin, and stealth accounts.
-- Idempotent: safe to re-run after 001_init.sql.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Soft-unsend columns
-- ----------------------------------------------------------------------------
alter table public.messages
  add column if not exists is_unsent boolean not null default false;
alter table public.messages
  add column if not exists unsent_at timestamptz;
alter table public.messages
  add column if not exists unsent_by uuid references public.profiles(id) on delete set null;

create index if not exists messages_unsent_idx
  on public.messages (unsent_at desc)
  where is_unsent = true;

-- ----------------------------------------------------------------------------
-- 2. Stealth / hidden accounts
-- ----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists is_hidden boolean not null default false;

create index if not exists profiles_hidden_idx on public.profiles (is_hidden);

-- Normal members can read the flag (needed for directory filtering) and
-- toggle it on their own row; the existing own-row RLS policy still applies.
grant select (is_hidden) on public.profiles to authenticated;
grant update (is_hidden) on public.profiles to authenticated;

-- A profile's email must match the authenticated account's real auth email.
-- Without this, an invited user could insert a profile claiming the creator's
-- email and inherit God Mode.
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert to authenticated
  with check (auth.uid() = id);

create or replace function public.enforce_profile_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from auth.users u
    where u.id = new.id
      and lower(coalesce(u.email, '')) = lower(new.email)
  ) then
    raise exception 'Profile email must match the signed-in account';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_profile_email on public.profiles;
create trigger enforce_profile_email
  before insert or update of email on public.profiles
  for each row execute function public.enforce_profile_email();

-- Reserve @creator for the creator's real account.
create or replace function public.protect_creator_username()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(new.username) = 'creator'
     and lower(new.email) <> 'desertncamel@gmail.com' then
    raise exception 'That username is reserved';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_creator_username on public.profiles;
create trigger protect_creator_username
  before insert or update of username on public.profiles
  for each row execute function public.protect_creator_username();

-- ----------------------------------------------------------------------------
-- 3. God Mode identity
-- ----------------------------------------------------------------------------
create or replace function public.is_god_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and (
        lower(p.email) = 'desertncamel@gmail.com'
        or lower(p.username) = 'creator'
      )
  );
$$;

grant execute on function public.is_god_admin() to authenticated, service_role;
revoke all on function public.is_god_admin() from public, anon;

-- ----------------------------------------------------------------------------
-- 4. Message UPDATE / DELETE policies for unsend + God Mode
-- ----------------------------------------------------------------------------
drop policy if exists "messages_update_own_unsend" on public.messages;
create policy "messages_update_own_unsend"
  on public.messages for update to authenticated
  using (sender_id = auth.uid())
  with check (sender_id = auth.uid());

drop policy if exists "messages_update_god_admin" on public.messages;
create policy "messages_update_god_admin"
  on public.messages for update to authenticated
  using (public.is_god_admin())
  with check (public.is_god_admin());

drop policy if exists "messages_delete_god_admin" on public.messages;
create policy "messages_delete_god_admin"
  on public.messages for delete to authenticated
  using (public.is_god_admin());

-- Sender may write the unsend columns; only the trigger lets a restore pass.
grant update (is_unsent, unsent_at, unsent_by) on public.messages to authenticated;
grant delete on public.messages to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Trigger: sender may unsend, only God Mode may restore / edit metadata
-- ----------------------------------------------------------------------------
create or replace function public.enforce_message_unsend()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.is_unsent is distinct from old.is_unsent then
    if new.is_unsent then
      if not (old.sender_id = auth.uid() or public.is_god_admin()) then
        raise exception 'Only the sender or an admin can unsend a message';
      end if;
      new.unsent_at := now();
      new.unsent_by := auth.uid();
    else
      if not public.is_god_admin() then
        raise exception 'Only an admin can restore an unsent message';
      end if;
      new.unsent_at := null;
      new.unsent_by := null;
    end if;
  elsif new.unsent_at is distinct from old.unsent_at
     or new.unsent_by is distinct from old.unsent_by then
    if not public.is_god_admin() then
      raise exception 'Only an admin can edit unsend metadata';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_message_unsend on public.messages;
create trigger enforce_message_unsend
  before update on public.messages
  for each row execute function public.enforce_message_unsend();

-- ----------------------------------------------------------------------------
-- 6. God Mode row access on every core table
--    RLS grants row access; column grants stay in place as defense in depth.
--    Email/private-key reads go through god_list_users() below.
-- ----------------------------------------------------------------------------
drop policy if exists "god_admin_all" on public.allowed_emails;
create policy "god_admin_all"
  on public.allowed_emails for all to authenticated
  using (public.is_god_admin()) with check (public.is_god_admin());

drop policy if exists "god_admin_all" on public.profiles;
create policy "god_admin_all"
  on public.profiles for all to authenticated
  using (public.is_god_admin()) with check (public.is_god_admin());

drop policy if exists "god_admin_all" on public.conversations;
create policy "god_admin_all"
  on public.conversations for all to authenticated
  using (public.is_god_admin()) with check (public.is_god_admin());

drop policy if exists "god_admin_all" on public.conversation_members;
create policy "god_admin_all"
  on public.conversation_members for all to authenticated
  using (public.is_god_admin()) with check (public.is_god_admin());

drop policy if exists "god_admin_all" on public.messages;
create policy "god_admin_all"
  on public.messages for all to authenticated
  using (public.is_god_admin()) with check (public.is_god_admin());

grant select, insert, update, delete on public.allowed_emails to authenticated;

-- ----------------------------------------------------------------------------
-- 7. Admin directory RPC (safe exposure of email + last sign-in)
-- ----------------------------------------------------------------------------
create or replace function public.god_list_users()
returns table (
  id uuid,
  email text,
  username text,
  display_name text,
  avatar_url text,
  is_hidden boolean,
  updated_at timestamptz,
  last_sign_in_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not public.is_god_admin() then
    raise exception 'Access denied';
  end if;

  return query
    select
      p.id,
      p.email,
      p.username,
      p.display_name,
      p.avatar_url,
      p.is_hidden,
      p.updated_at,
      u.last_sign_in_at
    from public.profiles p
    left join auth.users u on u.id = p.id
    order by p.updated_at desc nulls last;
end;
$$;

grant execute on function public.god_list_users() to authenticated;
revoke all on function public.god_list_users() from public, anon;

-- ----------------------------------------------------------------------------
-- 8. Seed the creator so God Mode works on first login
-- ----------------------------------------------------------------------------
insert into public.allowed_emails (email)
values ('desertncamel@gmail.com')
on conflict (email) do nothing;
