import type { SupabaseClient } from "@supabase/supabase-js";
import {
  base64ToBytes,
  decryptMessagePayload,
  encryptMessagePayload,
  generateRoomKey,
  unwrapRoomKey,
  wrapRoomKeyFor,
} from "@/lib/crypto";
import { compressImage } from "@/lib/media";
import { cacheRoomKey } from "@/lib/room-key-store";
import { canPersistKeys } from "@/lib/secretive";
import type {
  ChatMessage,
  ConversationMember,
  ConversationMemberRow,
  ConversationRow,
  ConversationSummary,
  KeyMaterial,
  MessagePayload,
  MessageRow,
  MessageType,
  Profile,
  PublicProfile,
  ReactionMap,
} from "@/lib/types";

export const PROFILE_COLUMNS =
  "id, username, display_name, avatar_url, public_key, is_hidden, notifications_enabled, approval_status, approved_at, updated_at";

export function assertOk<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

// ---------------------------------------------------------------------------
// Profiles & key material
// ---------------------------------------------------------------------------
export async function fetchProfile(
  supabase: SupabaseClient,
  userId: string,
): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Profile | null) ?? null;
}

export async function searchProfiles(
  supabase: SupabaseClient,
  query: string,
  excludeId: string,
): Promise<PublicProfile[]> {
  const { data, error } = await supabase.rpc("search_public_profiles", {
    p_query: query,
    p_exclude: excludeId,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as PublicProfile[];
}

export async function insertProfile(
  supabase: SupabaseClient,
  values: {
    id: string;
    email: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    public_key?: JsonWebKey;
    encrypted_private_key?: string;
    key_salt?: string;
  },
) {
  const { error } = await supabase.from("profiles").insert(values);
  if (error) throw new Error(error.message);
}

export async function updateProfileKeys(
  supabase: SupabaseClient,
  userId: string,
  values: {
    public_key: JsonWebKey;
    encrypted_private_key: string;
    key_salt: string;
  },
) {
  const { error } = await supabase
    .from("profiles")
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) throw new Error(error.message);
}

export async function updateProfile(
  supabase: SupabaseClient,
  userId: string,
  patch: Partial<
    Pick<
      Profile,
      "username" | "display_name" | "avatar_url" | "is_hidden" | "notifications_enabled"
    >
  >,
) {
  const { error } = await supabase
    .from("profiles")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) throw new Error(error.message);
}

export async function fetchKeyMaterial(
  supabase: SupabaseClient,
): Promise<KeyMaterial | null> {
  const { data, error } = await supabase.rpc("get_my_key_material");
  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : data;
  return (row as KeyMaterial | undefined) ?? null;
}

/** Username reserved for this auth user by the God Mode login-account flow. */
export async function getMyLoginState(
  supabase: SupabaseClient,
): Promise<{ username: string; hasPasscode: boolean } | null> {
  const { data, error } = await supabase.rpc("get_my_login_state");
  if (error || !Array.isArray(data) || data.length === 0) return null;
  const row = data[0] as { username: string; has_passcode: boolean };
  return { username: row.username, hasPasscode: row.has_passcode };
}

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------
export async function decryptMessageRow(
  row: MessageRow,
  roomKey: CryptoKey | null,
): Promise<ChatMessage> {
  if (!roomKey) {
    return { ...row, payload: null, decryptError: true };
  }
  try {
    const payload = await decryptMessagePayload(
      roomKey,
      row.ciphertext,
      row.iv,
    );
    // Only allow real web URLs inside media payloads.
    if (payload.mediaUrl && !/^https?:\/\//i.test(payload.mediaUrl)) {
      payload.mediaUrl = undefined;
    }
    return { ...row, payload };
  } catch {
    return { ...row, payload: null, decryptError: true };
  }
}

export async function fetchConversations(
  supabase: SupabaseClient,
  userId: string,
  privateKey: CryptoKey,
  roomKeyCache?: Map<string, CryptoKey>,
): Promise<ConversationSummary[]> {
  const { data: mine, error: mineError } = await supabase
    .from("conversation_members")
    .select("conversation_id, wrapped_room_key, last_read_at, is_muted")
    .eq("user_id", userId);
  if (mineError) throw new Error(mineError.message);
  const myMemberships = (mine ?? []) as Pick<
    ConversationMemberRow,
    "conversation_id" | "wrapped_room_key" | "last_read_at" | "is_muted"
  >[];
  const ids = myMemberships.map((row) => row.conversation_id);
  if (ids.length === 0) return [];

  const [conversationsResult, membersResult, lastMessagesResult, unreadResult] =
    await Promise.all([
      supabase.from("conversations").select("*").in("id", ids),
      supabase
        .from("conversation_members")
        .select(
          "conversation_id, user_id, nickname, role, wrapped_room_key, last_read_at, is_muted",
        )
        .in("conversation_id", ids),
      supabase.rpc("get_last_messages_for_my_conversations"),
      supabase.rpc("get_my_unread_counts"),
    ]);

  const conversations = assertOk(conversationsResult) as ConversationRow[];
  const members = assertOk(membersResult) as ConversationMemberRow[];
  const messageRows = assertOk(lastMessagesResult) as MessageRow[];
  const unreadByConversation = new Map<string, number>();
  if (!unreadResult.error) {
    for (const row of (unreadResult.data ?? []) as Array<{
      conversation_id: string;
      unread_count: number;
    }>) {
      unreadByConversation.set(row.conversation_id, row.unread_count);
    }
  }

  const userIds = Array.from(new Set(members.map((m) => m.user_id)));
  const profilesById = new Map<string, PublicProfile>();
  if (userIds.length > 0) {
    const { data: profiles, error } = await supabase.rpc(
      "get_public_profiles",
      { p_ids: userIds },
    );
    if (error) throw new Error(error.message);
    for (const profile of (profiles ?? []) as PublicProfile[]) {
      profilesById.set(profile.id, profile);
    }
  }

  const membersByConversation = new Map<string, ConversationMember[]>();
  for (const member of members) {
    const list = membersByConversation.get(member.conversation_id) ?? [];
    list.push({ ...member, profile: profilesById.get(member.user_id) ?? null });
    membersByConversation.set(member.conversation_id, list);
  }

  const latestMessageByConversation = new Map<string, MessageRow>();
  for (const row of messageRows) {
    if (!latestMessageByConversation.has(row.conversation_id)) {
      latestMessageByConversation.set(row.conversation_id, row);
    }
  }

  const myMembershipByConversation = new Map(
    myMemberships.map((row) => [row.conversation_id, row]),
  );

  const summaries = await Promise.all(
    conversations.map(async (conversation) => {
      const membership = myMembershipByConversation.get(conversation.id);
      let roomKey: CryptoKey | null =
        roomKeyCache?.get(conversation.id) ?? null;
      if (!roomKey && membership?.wrapped_room_key) {
        try {
          roomKey = await unwrapRoomKey(
            membership.wrapped_room_key,
            privateKey,
          );
          roomKeyCache?.set(conversation.id, roomKey);
        } catch {
          roomKey = null;
        }
      }
      const lastRow = latestMessageByConversation.get(conversation.id);
      const lastMessage = lastRow
        ? await decryptMessageRow(lastRow, roomKey)
        : null;
      const unreadCount = unreadByConversation.get(conversation.id) ?? 0;
      if (roomKey && canPersistKeys()) {
        void cacheRoomKey(conversation.id, roomKey).catch(() => undefined);
      }
      return {
        ...conversation,
        members: membersByConversation.get(conversation.id) ?? [],
        lastMessage,
        roomKey,
        unread: unreadCount > 0,
        unreadCount,
        isMuted: Boolean(membership?.is_muted),
      } satisfies ConversationSummary;
    }),
  );

  return summaries.sort((a, b) => {
    const aTime = a.lastMessage?.created_at ?? a.updated_at;
    const bTime = b.lastMessage?.created_at ?? b.updated_at;
    return new Date(bTime).getTime() - new Date(aTime).getTime();
  });
}

export async function fetchMessages(
  supabase: SupabaseClient,
  conversationId: string,
  roomKey: CryptoKey | null,
  limit = 250,
): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as MessageRow[];
  const hasMore = rows.length >= limit;
  const messages = await Promise.all(
    rows.slice().reverse().map((row) => decryptMessageRow(row, roomKey)),
  );
  return { messages, hasMore };
}

export async function findExistingDm(
  supabase: SupabaseClient,
  meId: string,
  otherId: string,
): Promise<string | null> {
  const { data: mine, error: mineError } = await supabase
    .from("conversation_members")
    .select("conversation_id")
    .eq("user_id", meId);
  if (mineError) throw new Error(mineError.message);
  const ids = (mine ?? []).map((row) => row.conversation_id as string);
  if (ids.length === 0) return null;

  const { data: conversations, error: convError } = await supabase
    .from("conversations")
    .select("id")
    .in("id", ids)
    .eq("is_group", false);
  if (convError) throw new Error(convError.message);
  const dmIds = (conversations ?? []).map((row) => row.id as string);
  if (dmIds.length === 0) return null;

  const { data: members, error: memberError } = await supabase
    .from("conversation_members")
    .select("conversation_id, user_id")
    .in("conversation_id", dmIds);
  if (memberError) throw new Error(memberError.message);

  const byConversation = new Map<string, Set<string>>();
  for (const row of members ?? []) {
    const set = byConversation.get(row.conversation_id) ?? new Set<string>();
    set.add(row.user_id);
    byConversation.set(row.conversation_id, set);
  }
  for (const [conversationId, userIds] of byConversation) {
    if (userIds.size === 2 && userIds.has(otherId)) return conversationId;
  }
  return null;
}

export async function createDirectConversation(
  supabase: SupabaseClient,
  me: Profile,
  other: PublicProfile,
): Promise<string> {
  if (!other.public_key) {
    throw new Error(`${other.display_name} has not finished setting up encryption yet.`);
  }
  const existing = await findExistingDm(supabase, me.id, other.id);
  if (existing) return existing;

  const roomKey = await generateRoomKey();
  const [myWrapped, theirWrapped] = await Promise.all([
    wrapRoomKeyFor(roomKey, me.public_key as JsonWebKey),
    wrapRoomKeyFor(roomKey, other.public_key),
  ]);

  const { data: conversation, error: conversationError } = await supabase
    .from("conversations")
    .insert({ is_group: false, created_by: me.id })
    .select("id")
    .single();
  if (conversationError) throw new Error(conversationError.message);
  const conversationId = conversation.id as string;

  const { error: memberError } = await supabase
    .from("conversation_members")
    .insert([
      {
        conversation_id: conversationId,
        user_id: me.id,
        role: "admin",
        wrapped_room_key: myWrapped,
      },
      {
        conversation_id: conversationId,
        user_id: other.id,
        role: "member",
        wrapped_room_key: theirWrapped,
      },
    ]);
  if (memberError) throw new Error(memberError.message);
  return conversationId;
}

export async function createGroupConversation(
  supabase: SupabaseClient,
  me: Profile,
  others: PublicProfile[],
  groupName: string,
  groupAvatar: string | null,
): Promise<string> {
  const everyone = [me, ...others];
  const roomKey = await generateRoomKey();
  const wrapped = await Promise.all(
    everyone.map(async (profile) => {
      if (!profile.public_key) {
        throw new Error(`${profile.display_name} has not finished setting up encryption yet.`);
      }
      return wrapRoomKeyFor(roomKey, profile.public_key);
    }),
  );

  const { data: conversation, error: conversationError } = await supabase
    .from("conversations")
    .insert({
      is_group: true,
      group_name: groupName,
      group_avatar: groupAvatar,
      created_by: me.id,
    })
    .select("id")
    .single();
  if (conversationError) throw new Error(conversationError.message);
  const conversationId = conversation.id as string;

  const { error: memberError } = await supabase
    .from("conversation_members")
    .insert(
      everyone.map((profile, index) => ({
        conversation_id: conversationId,
        user_id: profile.id,
        role: index === 0 ? "admin" : "member",
        wrapped_room_key: wrapped[index],
      })),
    );
  if (memberError) throw new Error(memberError.message);

  await sendMessage(supabase, {
    conversationId,
    senderId: me.id,
    roomKey,
    type: "system",
    payload: { systemText: "created the group" },
  });
  return conversationId;
}

export async function addMembersToConversation(
  supabase: SupabaseClient,
  conversationId: string,
  roomKey: CryptoKey,
  newProfiles: PublicProfile[],
  actorId: string,
) {
  const rows = await Promise.all(
    newProfiles.map(async (profile) => {
      if (!profile.public_key) {
        throw new Error(`${profile.display_name} has not finished setting up encryption yet.`);
      }
      return {
        conversation_id: conversationId,
        user_id: profile.id,
        role: "member",
        wrapped_room_key: await wrapRoomKeyFor(roomKey, profile.public_key),
      };
    }),
  );
  const { error } = await supabase.from("conversation_members").insert(rows);
  if (error) throw new Error(error.message);

  await sendMessage(supabase, {
    conversationId,
    senderId: actorId,
    roomKey,
    type: "system",
    payload: {
      systemText: `added ${newProfiles.map((p) => p.display_name).join(", ")}`,
    },
  });
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------
export async function sendMessage(
  supabase: SupabaseClient,
  input: {
    conversationId: string;
    senderId: string;
    roomKey: CryptoKey;
    type: MessageType;
    payload: MessagePayload;
    replyToId?: string | null;
    /** Client-generated id so optimistic messages match the Realtime echo. */
    id?: string;
    isViewOnce?: boolean;
    storagePath?: string | null;
  },
): Promise<MessageRow> {
  const id = input.id ?? crypto.randomUUID();
  const { ciphertext, iv } = await encryptMessagePayload(
    input.roomKey,
    input.payload,
  );
  const { data, error } = await supabase
    .from("messages")
    .insert({
      id,
      conversation_id: input.conversationId,
      sender_id: input.senderId,
      type: input.type,
      ciphertext,
      iv,
      reply_to_id: input.replyToId ?? null,
      reactions: {},
      is_view_once: input.isViewOnce ?? false,
      storage_path: input.storagePath ?? null,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  // Fire-and-forget: the server routes each recipient to Scaat or Stocks
  // based on their own push subscription mode. Never blocks the message.
  if (typeof window !== "undefined") {
    void fetch("/api/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversationId: input.conversationId,
        messageId: data.id,
      }),
    }).catch(() => undefined);
  }

  return data as MessageRow;
}

export async function toggleReaction(
  supabase: SupabaseClient,
  message: { id: string; reactions: ReactionMap },
  emoji: string,
  userId: string,
): Promise<ReactionMap> {
  const next: ReactionMap = { ...(message.reactions ?? {}) };
  const current = new Set(next[emoji] ?? []);
  if (current.has(userId)) current.delete(userId);
  else current.add(userId);
  if (current.size === 0) delete next[emoji];
  else next[emoji] = Array.from(current);

  const { error } = await supabase
    .from("messages")
    .update({ reactions: next })
    .eq("id", message.id);
  if (error) throw new Error(error.message);
  return next;
}

export async function markConversationRead(
  supabase: SupabaseClient,
  conversationId: string,
  userId: string,
) {
  const { error } = await supabase
    .from("conversation_members")
    .update({ last_read_at: new Date().toISOString() })
    .eq("conversation_id", conversationId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Conversation customisation
// ---------------------------------------------------------------------------
export async function setConversationNickname(
  supabase: SupabaseClient,
  input: {
    conversationId: string;
    targetUserId: string;
    nickname: string | null;
    actorId: string;
    roomKey: CryptoKey;
    targetDisplayName: string;
  },
) {
  const { error } = await supabase
    .from("conversation_members")
    .update({ nickname: input.nickname })
    .eq("conversation_id", input.conversationId)
    .eq("user_id", input.targetUserId);
  if (error) throw new Error(error.message);

  await sendMessage(supabase, {
    conversationId: input.conversationId,
    senderId: input.actorId,
    roomKey: input.roomKey,
    type: "system",
    payload: {
      systemText: input.nickname
        ? `set ${input.targetDisplayName}'s nickname to ${input.nickname}`
        : `cleared ${input.targetDisplayName}'s nickname`,
    },
  });
}

export async function updateConversation(
  supabase: SupabaseClient,
  conversationId: string,
  patch: Partial<
    Pick<
      ConversationRow,
      "group_name" | "group_avatar" | "wallpaper_url"
    >
  >,
) {
  const { error } = await supabase
    .from("conversations")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", conversationId);
  if (error) throw new Error(error.message);
}

export async function leaveConversation(
  supabase: SupabaseClient,
  conversationId: string,
  userId: string,
) {
  const { error } = await supabase
    .from("conversation_members")
    .delete()
    .eq("conversation_id", conversationId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------
export async function uploadCompressedImage(
  supabase: SupabaseClient,
  bucket: "avatars" | "chat-wallpapers" | "chat-media",
  path: string,
  file: File,
  options?: {
    maxSizeMB?: number;
    maxWidthOrHeight?: number;
    initialQuality?: number;
  },
): Promise<string> {
  const compressed = await compressImage(file, options);
  const { error } = await supabase.storage.from(bucket).upload(path, compressed, {
    contentType: compressed.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw new Error(error.message);
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/** Rough AES key byte length check used to guard malformed wrapped keys. */
export function isPlausibleWrappedKey(value: string) {
  try {
    return base64ToBytes(value).length === 256; // RSA-OAEP 2048-bit output
  } catch {
    return false;
  }
}
