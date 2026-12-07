-- ============================================================================
-- Scaat · 001_init.sql
-- Private, invite-only, end-to-end encrypted chat.
--
-- Idempotent: safe to re-run in the Supabase SQL editor.
-- The server NEVER receives plaintext message content: `messages.ciphertext`
-- is AES-GCM ciphertext produced in the browser.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Invite allowlist
-- ----------------------------------------------------------------------------
create table if not exists public.allowed_emails (
  email text primary key
);

alter table public.allowed_emails enable row level security;
-- Intentionally NO policies: only the service role / SQL editor can read or
-- write the allowlist. Clients never see invited email addresses.

-- Security-definer helpers bypass RLS (owner = postgres) without recursion.
create or replace function public.is_email_allowed(check_email text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.allowed_emails
    where lower(email) = lower(check_email)
  );
$$;

revoke all on function public.is_email_allowed(text) from public, anon, authenticated;

-- Gate account creation at the source: auth.users.
create or replace function public.enforce_invite_only()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_email_allowed(new.email) then
    raise exception 'Access denied: email not invited';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_invite_only() from public, anon, authenticated;

drop trigger if exists enforce_invite_only on auth.users;
create trigger enforce_invite_only
  before insert on auth.users
  for each row execute function public.enforce_invite_only();

-- Lets the app double-check an existing session (e.g. an email removed from
-- the allowlist after the account was created) without exposing the list.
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
  );
$$;

grant execute on function public.is_my_email_allowed() to authenticated;
revoke all on function public.is_my_email_allowed() from public, anon;

-- ----------------------------------------------------------------------------
-- 2. Profiles
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  username text unique not null,
  display_name text not null,
  avatar_url text,
  public_key jsonb,
  encrypted_private_key text,
  key_salt text,
  updated_at timestamptz default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select to authenticated using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

-- Column-level privileges: other members may discover your public key and
-- avatar, but the encrypted private key, PIN salt, and email stay private.
revoke select on public.profiles from anon, authenticated;
grant select (id, username, display_name, avatar_url, public_key, updated_at)
  on public.profiles to authenticated;

revoke update on public.profiles from anon, authenticated;
grant update (username, display_name, avatar_url, public_key,
              encrypted_private_key, key_salt, updated_at)
  on public.profiles to authenticated;

-- The only way to read your own wrapped private key.
create or replace function public.get_my_key_material()
returns table (encrypted_private_key text, key_salt text)
language sql
security definer
set search_path = public
stable
as $$
  select p.encrypted_private_key, p.key_salt
  from public.profiles p
  where p.id = auth.uid();
$$;

grant execute on function public.get_my_key_material() to authenticated;
revoke all on function public.get_my_key_material() from public, anon;

-- ----------------------------------------------------------------------------
-- 3. Conversations & membership
-- ----------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  is_group boolean default false,
  group_name text,
  group_avatar text,
  wallpaper_url text,
  created_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid references public.conversations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  nickname text,
  role text default 'member',
  wrapped_room_key text not null,
  last_read_at timestamptz default now(),
  primary key (conversation_id, user_id)
);

create index if not exists conversation_members_user_idx
  on public.conversation_members (user_id);
create index if not exists conversation_members_conversation_idx
  on public.conversation_members (conversation_id);

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;

-- SECURITY DEFINER: the function owner (postgres) bypasses RLS, so querying
-- conversation_members from a conversation_members policy cannot recurse.
create or replace function public.is_conversation_member(conv_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.conversation_members m
    where m.conversation_id = conv_id and m.user_id = auth.uid()
  );
$$;

grant execute on function public.is_conversation_member(uuid) to authenticated;
revoke all on function public.is_conversation_member(uuid) from public, anon;

create or replace function public.is_conversation_creator(conv_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = conv_id and c.created_by = auth.uid()
  );
$$;

grant execute on function public.is_conversation_creator(uuid) to authenticated;
revoke all on function public.is_conversation_creator(uuid) from public, anon;

-- conversations
drop policy if exists "conversations_select_members" on public.conversations;
create policy "conversations_select_members"
  on public.conversations for select to authenticated
  using (public.is_conversation_member(id) or created_by = auth.uid());

drop policy if exists "conversations_insert_authenticated" on public.conversations;
create policy "conversations_insert_authenticated"
  on public.conversations for insert to authenticated
  with check (created_by = auth.uid());

drop policy if exists "conversations_update_members" on public.conversations;
create policy "conversations_update_members"
  on public.conversations for update to authenticated
  using (public.is_conversation_member(id))
  with check (public.is_conversation_member(id));

drop policy if exists "conversations_delete_creator" on public.conversations;
create policy "conversations_delete_creator"
  on public.conversations for delete to authenticated
  using (created_by = auth.uid());

-- conversation_members
drop policy if exists "members_select_members" on public.conversation_members;
create policy "members_select_members"
  on public.conversation_members for select to authenticated
  using (public.is_conversation_member(conversation_id));

-- A member can add people to a group; the creator can insert the first
-- membership rows right after creating the conversation.
drop policy if exists "members_insert_members_or_creator" on public.conversation_members;
create policy "members_insert_members_or_creator"
  on public.conversation_members for insert to authenticated
  with check (
    public.is_conversation_member(conversation_id)
    or public.is_conversation_creator(conversation_id)
  );

drop policy if exists "members_update_members" on public.conversation_members;
create policy "members_update_members"
  on public.conversation_members for update to authenticated
  using (public.is_conversation_member(conversation_id))
  with check (public.is_conversation_member(conversation_id));

drop policy if exists "members_delete_self_or_creator" on public.conversation_members;
create policy "members_delete_self_or_creator"
  on public.conversation_members for delete to authenticated
  using (user_id = auth.uid() or public.is_conversation_creator(conversation_id));

-- Nicknames and read receipts are the only mutable membership columns.
-- wrapped_room_key and role can never be changed through the API.
revoke update on public.conversation_members from anon, authenticated;
grant update (nickname, last_read_at) on public.conversation_members to authenticated;

-- ----------------------------------------------------------------------------
-- 4. Messages
-- ----------------------------------------------------------------------------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  type text not null default 'text',
  ciphertext text not null,
  iv text not null,
  reply_to_id uuid references public.messages(id) on delete set null,
  reactions jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  constraint messages_type_check
    check (type in ('text', 'gif', 'sticker', 'image', 'system')),
  constraint messages_reactions_object check (jsonb_typeof(reactions) = 'object')
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at desc);
create index if not exists messages_sender_idx
  on public.messages (sender_id);

alter table public.messages enable row level security;

drop policy if exists "messages_select_members" on public.messages;
create policy "messages_select_members"
  on public.messages for select to authenticated
  using (public.is_conversation_member(conversation_id));

drop policy if exists "messages_insert_members" on public.messages;
create policy "messages_insert_members"
  on public.messages for insert to authenticated
  with check (
    public.is_conversation_member(conversation_id)
    and sender_id = auth.uid()
  );

drop policy if exists "messages_update_members" on public.messages;
create policy "messages_update_members"
  on public.messages for update to authenticated
  using (public.is_conversation_member(conversation_id))
  with check (public.is_conversation_member(conversation_id));

-- Only reactions are mutable; ciphertext/iv/sender can never be rewritten.
revoke update on public.messages from anon, authenticated;
grant update (reactions) on public.messages to authenticated;

-- Latest message per conversation, for inbox previews. SECURITY INVOKER:
-- RLS still applies, and the membership check is explicit.
create or replace function public.get_last_messages_for_my_conversations()
returns setof public.messages
language sql
stable
security invoker
set search_path = public
as $$
  select distinct on (m.conversation_id) m.*
  from public.messages m
  where public.is_conversation_member(m.conversation_id)
  order by m.conversation_id, m.created_at desc;
$$;

grant execute on function public.get_last_messages_for_my_conversations() to authenticated;
revoke all on function public.get_last_messages_for_my_conversations() from public, anon;

-- ----------------------------------------------------------------------------
-- 5. updated_at bookkeeping
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists conversations_set_updated_at on public.conversations;
create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

-- Bump the conversation when a message arrives so inbox ordering is live.
create or replace function public.touch_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
     set updated_at = now()
   where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
  after insert on public.messages
  for each row execute function public.touch_conversation_on_message();

-- ----------------------------------------------------------------------------
-- 6. Realtime publication
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'messages'
  ) then
    execute 'alter publication supabase_realtime add table public.messages';
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'conversations'
  ) then
    execute 'alter publication supabase_realtime add table public.conversations';
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'conversation_members'
  ) then
    execute 'alter publication supabase_realtime add table public.conversation_members';
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. Storage buckets & policies
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152,
   array['image/webp', 'image/png', 'image/jpeg', 'image/gif']),
  ('chat-wallpapers', 'chat-wallpapers', true, 2097152,
   array['image/webp', 'image/png', 'image/jpeg']),
  ('chat-media', 'chat-media', true, 5242880,
   array['image/webp', 'image/png', 'image/jpeg', 'image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Read access for signed-in members (public buckets still serve CDN reads;
-- object paths contain unguessable UUIDs).
drop policy if exists "avatars_read_authenticated" on storage.objects;
create policy "avatars_read_authenticated"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars');

drop policy if exists "wallpapers_read_authenticated" on storage.objects;
create policy "wallpapers_read_authenticated"
  on storage.objects for select to authenticated
  using (bucket_id = 'chat-wallpapers');

drop policy if exists "chat_media_read_authenticated" on storage.objects;
create policy "chat_media_read_authenticated"
  on storage.objects for select to authenticated
  using (bucket_id = 'chat-media');

-- Upload/update/delete only inside your own `<auth.uid()>/...` folder.
drop policy if exists "avatars_insert_own" on storage.objects;
create policy "avatars_insert_own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_delete_own" on storage.objects;
create policy "avatars_delete_own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "wallpapers_insert_own" on storage.objects;
create policy "wallpapers_insert_own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-wallpapers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "wallpapers_update_own" on storage.objects;
create policy "wallpapers_update_own"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'chat-wallpapers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "wallpapers_delete_own" on storage.objects;
create policy "wallpapers_delete_own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'chat-wallpapers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "chat_media_insert_own" on storage.objects;
create policy "chat_media_insert_own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "chat_media_update_own" on storage.objects;
create policy "chat_media_update_own"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "chat_media_delete_own" on storage.objects;
create policy "chat_media_delete_own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ----------------------------------------------------------------------------
-- 8. Seed the allowlist (run manually, e.g.):
--    insert into public.allowed_emails (email)
--    values ('you@gmail.com')
--    on conflict (email) do nothing;
-- ----------------------------------------------------------------------------
