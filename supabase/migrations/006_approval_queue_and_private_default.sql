-- ============================================================================
-- Scaat · 006_approval_queue_and_private_default.sql
-- Open signups + God Mode approval queue + private-by-default accounts.
-- Run after 001–005. Idempotent.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Open sign-ups: the invite-only gate on auth.users goes away.
--    allowed_emails is kept as the VIP auto-approve list.
-- ----------------------------------------------------------------------------
drop trigger if exists enforce_invite_only on auth.users;

-- ----------------------------------------------------------------------------
-- 2. Approval status + private-by-default
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'approval_status'
  ) then
    alter table public.profiles
      add column approval_status text not null default 'pending';
    alter table public.profiles add column approved_at timestamptz;

    -- Existing friends stay in. This runs once, when the column is created;
    -- re-running the migration must not approve future pending signups.
    update public.profiles
       set approval_status = 'approved',
           approved_at = coalesce(approved_at, now())
     where approval_status = 'pending';
  else
    alter table public.profiles add column if not exists approved_at timestamptz;
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_approval_status_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_approval_status_check
      check (approval_status in ('pending', 'approved', 'rejected'));
  end if;
end;
$$;

alter table public.profiles alter column is_hidden set default true;

grant select (approval_status, approved_at) on public.profiles to authenticated;
grant update (approval_status, approved_at) on public.profiles to authenticated;

-- ----------------------------------------------------------------------------
-- 3. VIP auto-approve + anti self-approval
-- ----------------------------------------------------------------------------
create or replace function public.profiles_auto_approve()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(new.email) = 'desertncamel@gmail.com'
     or lower(new.username) = 'creator'
     or public.is_email_allowed(new.email) then
    new.approval_status := 'approved';
    new.approved_at := coalesce(new.approved_at, now());
  else
    -- Never let a signup self-approve by supplying the column directly.
    new.approval_status := 'pending';
    new.approved_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_auto_approve on public.profiles;
create trigger profiles_auto_approve
  before insert on public.profiles
  for each row execute function public.profiles_auto_approve();

create or replace function public.profiles_block_self_approval()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (new.approval_status is distinct from old.approval_status
      or new.approved_at is distinct from old.approved_at)
     and auth.uid() is not null
     and not public.is_god_admin() then
    raise exception 'Only the creator can change approval status';
  end if;

  if new.approval_status = 'approved' and new.approved_at is null then
    new.approved_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_block_self_approval on public.profiles;
create trigger profiles_block_self_approval
  before update of approval_status, approved_at on public.profiles
  for each row execute function public.profiles_block_self_approval();

-- ----------------------------------------------------------------------------
-- 4. Approved-user helper + scoped RLS
-- ----------------------------------------------------------------------------
create or replace function public.is_approved_user()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.is_god_admin()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.approval_status = 'approved'
    );
$$;

grant execute on function public.is_approved_user() to authenticated;
revoke all on function public.is_approved_user() from public, anon;

-- Public profile boundary for the chat UI. The profiles table itself stays
-- own-row (plus God Mode), so Realtime can never broadcast private key material.
create or replace function public.get_public_profiles(p_ids uuid[])
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  public_key jsonb,
  is_hidden boolean,
  updated_at timestamptz
)
language sql
security definer
set search_path = public
stable
as $$
  select p.id, p.username, p.display_name, p.avatar_url,
         p.public_key, p.is_hidden, p.updated_at
  from public.profiles p
  where p.id = any(p_ids)
    and public.is_approved_user();
$$;

grant execute on function public.get_public_profiles(uuid[]) to authenticated;
revoke all on function public.get_public_profiles(uuid[]) from public, anon;

create or replace function public.search_public_profiles(
  p_query text default '',
  p_exclude uuid default null
)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  public_key jsonb,
  is_hidden boolean,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  term text := lower(trim(both '@' from coalesce(p_query, '')));
  pattern text;
begin
  if not public.is_approved_user() then
    return;
  end if;

  pattern := replace(replace(replace(term, '\', '\\'), '%', '\%'), '_', '\_');

  if term = '' then
    return query
      select p.id, p.username, p.display_name, p.avatar_url,
             p.public_key, p.is_hidden, p.updated_at
      from public.profiles p
      where p.is_hidden = false
        and p.public_key is not null
        and (p_exclude is null or p.id <> p_exclude)
      order by p.display_name
      limit 30;
  else
    return query
      select p.id, p.username, p.display_name, p.avatar_url,
             p.public_key, p.is_hidden, p.updated_at
      from public.profiles p
      where (p_exclude is null or p.id <> p_exclude)
        and p.public_key is not null
        and (
          (
            p.is_hidden = false
            and (
              p.username ilike '%' || pattern || '%'
              or p.display_name ilike '%' || pattern || '%'
            )
          )
          or lower(p.username) = term
        )
      order by p.display_name
      limit 30;
  end if;
end;
$$;

grant execute on function public.search_public_profiles(text, uuid) to authenticated;
revoke all on function public.search_public_profiles(text, uuid) from public, anon;

-- Own row always; other rows only for God Mode. Approved users get public
-- fields through the RPCs above, never through the base table.
drop policy if exists "profiles_select_authenticated" on public.profiles;
drop policy if exists "profiles_select_scoped" on public.profiles;
create policy "profiles_select_scoped"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_god_admin());

-- conversations
drop policy if exists "conversations_select_members" on public.conversations;
create policy "conversations_select_members"
  on public.conversations for select to authenticated
  using (
    public.is_approved_user()
    and (public.is_conversation_member(id) or created_by = auth.uid())
  );

drop policy if exists "conversations_insert_authenticated" on public.conversations;
create policy "conversations_insert_authenticated"
  on public.conversations for insert to authenticated
  with check (public.is_approved_user() and created_by = auth.uid());

drop policy if exists "conversations_update_members" on public.conversations;
create policy "conversations_update_members"
  on public.conversations for update to authenticated
  using (public.is_approved_user() and public.is_conversation_member(id))
  with check (public.is_approved_user() and public.is_conversation_member(id));

drop policy if exists "conversations_delete_creator" on public.conversations;
create policy "conversations_delete_creator"
  on public.conversations for delete to authenticated
  using (public.is_approved_user() and created_by = auth.uid());

-- conversation_members
drop policy if exists "members_select_members" on public.conversation_members;
create policy "members_select_members"
  on public.conversation_members for select to authenticated
  using (
    public.is_approved_user()
    and public.is_conversation_member(conversation_id)
  );

drop policy if exists "members_insert_members_or_creator" on public.conversation_members;
create policy "members_insert_members_or_creator"
  on public.conversation_members for insert to authenticated
  with check (
    public.is_approved_user()
    and (
      public.is_conversation_member(conversation_id)
      or public.is_conversation_creator(conversation_id)
    )
  );

drop policy if exists "members_update_members" on public.conversation_members;
create policy "members_update_members"
  on public.conversation_members for update to authenticated
  using (
    public.is_approved_user()
    and public.is_conversation_member(conversation_id)
  )
  with check (
    public.is_approved_user()
    and public.is_conversation_member(conversation_id)
  );

drop policy if exists "members_delete_self_or_creator" on public.conversation_members;
create policy "members_delete_self_or_creator"
  on public.conversation_members for delete to authenticated
  using (
    public.is_approved_user()
    and (
      user_id = auth.uid()
      or public.is_conversation_creator(conversation_id)
    )
  );

-- messages
drop policy if exists "messages_select_members" on public.messages;
create policy "messages_select_members"
  on public.messages for select to authenticated
  using (
    public.is_approved_user()
    and public.is_conversation_member(conversation_id)
  );

drop policy if exists "messages_insert_members" on public.messages;
create policy "messages_insert_members"
  on public.messages for insert to authenticated
  with check (
    public.is_approved_user()
    and public.is_conversation_member(conversation_id)
    and sender_id = auth.uid()
  );

drop policy if exists "messages_update_members" on public.messages;
create policy "messages_update_members"
  on public.messages for update to authenticated
  using (
    public.is_approved_user()
    and public.is_conversation_member(conversation_id)
  )
  with check (
    public.is_approved_user()
    and public.is_conversation_member(conversation_id)
  );

drop policy if exists "messages_update_own_unsend" on public.messages;
create policy "messages_update_own_unsend"
  on public.messages for update to authenticated
  using (public.is_approved_user() and sender_id = auth.uid())
  with check (public.is_approved_user() and sender_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 5. God Mode directory gains approval fields
-- ----------------------------------------------------------------------------
drop function if exists public.god_list_users();
create or replace function public.god_list_users()
returns table (
  id uuid,
  email text,
  username text,
  display_name text,
  avatar_url text,
  is_hidden boolean,
  updated_at timestamptz,
  last_sign_in_at timestamptz,
  approval_status text,
  approved_at timestamptz,
  signed_up_at timestamptz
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
      u.last_sign_in_at,
      p.approval_status,
      p.approved_at,
      u.created_at
    from public.profiles p
    left join auth.users u on u.id = p.id
    order by p.updated_at desc nulls last;
end;
$$;

grant execute on function public.god_list_users() to authenticated;
revoke all on function public.god_list_users() from public, anon;

-- ----------------------------------------------------------------------------
-- 7. Unread counts for the desktop tab indicator
-- ----------------------------------------------------------------------------
create or replace function public.get_my_unread_counts()
returns table (conversation_id uuid, unread_count int)
language sql
security invoker
set search_path = public
stable
as $$
  select m.conversation_id, count(*)::int
  from public.messages m
  join public.conversation_members cm
    on cm.conversation_id = m.conversation_id
   and cm.user_id = auth.uid()
  where m.created_at > cm.last_read_at
    and m.sender_id <> auth.uid()
    and m.is_unsent = false
  group by m.conversation_id;
$$;

grant execute on function public.get_my_unread_counts() to authenticated;
revoke all on function public.get_my_unread_counts() from public, anon;

-- ----------------------------------------------------------------------------
-- 8. Realtime on profiles (for pending approval + God Mode badge)
--    RLS still limits normal users to their own row.
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'profiles'
  ) then
    execute 'alter publication supabase_realtime add table public.profiles';
  end if;
end;
$$;
