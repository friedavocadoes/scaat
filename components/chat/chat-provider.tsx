"use client";

import * as React from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";

import {
  addMembersToConversation,
  createDirectConversation,
  createGroupConversation,
  decryptMessageRow,
  fetchConversations,
  fetchMessages,
  leaveConversation,
  markConversationRead,
  searchProfiles,
  sendMessage,
  setConversationNickname,
  toggleReaction,
  updateConversation,
} from "@/lib/chat-api";
import { unwrapRoomKey } from "@/lib/crypto";
import { haptics } from "@/lib/haptics";
import { isSecretiveMode } from "@/lib/secretive";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  ChatMessage,
  ConversationSummary,
  InAppNotification,
  MessageRow,
  Profile,
  PublicProfile,
  ReactionMap,
  SendInput,
} from "@/lib/types";

export type TypingUser = { userId: string; name: string };

type ChatContextValue = {
  me: Profile;
  supabase: SupabaseClient;
  conversations: ConversationSummary[];
  loadingConversations: boolean;
  activeId: string | null;
  activeConversation: ConversationSummary | null;
  openConversation: (id: string | null) => void;
  messages: ChatMessage[];
  loadingMessages: boolean;
  reloadActiveMessages: () => void;
  hasMoreMessages: boolean;
  loadingOlder: boolean;
  loadOlder: () => Promise<void>;
  send: (input: SendInput) => Promise<boolean>;
  react: (message: ChatMessage, emoji: string) => Promise<void>;
  unsendMessage: (message: ChatMessage) => Promise<void>;
  restoreMessage: (message: ChatMessage) => Promise<void>;
  nukeMessage: (message: ChatMessage) => Promise<void>;
  isGodAdmin: boolean;
  replyTo: ChatMessage | null;
  setReplyTo: (message: ChatMessage | null) => void;
  replyFocusToken: number;
  onlineUserIds: Set<string>;
  typingUsers: TypingUser[];
  notification: InAppNotification | null;
  dismissNotification: () => void;
  notifyTyping: () => void;
  refreshConversations: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  createDm: (profile: PublicProfile) => Promise<string>;
  createGroup: (
    profiles: PublicProfile[],
    groupName: string,
    groupAvatar: string | null,
  ) => Promise<string>;
  updateNickname: (targetUserId: string, nickname: string | null) => Promise<void>;
  setWallpaper: (value: string | null) => Promise<void>;
  updateGroupInfo: (patch: {
    group_name?: string;
    group_avatar?: string | null;
  }) => Promise<void>;
  addMembers: (profiles: PublicProfile[]) => Promise<void>;
  leaveChat: () => Promise<void>;
  muteConversation: (muted: boolean) => Promise<void>;
  consumeViewOnce: (messageId: string) => Promise<void>;
  revealMessage: (message: ChatMessage) => void;
  searchUsers: (query: string) => Promise<PublicProfile[]>;
};

const ChatContext = React.createContext<ChatContextValue | null>(null);

export function useChat() {
  const context = React.useContext(ChatContext);
  if (!context) throw new Error("useChat must be used inside <ChatProvider>");
  return context;
}

function sortMessages(list: ChatMessage[]) {
  return [...list].sort(
    (a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
}

function localToggleReaction(
  reactions: ReactionMap,
  emoji: string,
  userId: string,
): ReactionMap {
  const next: ReactionMap = { ...(reactions ?? {}) };
  const current = new Set(next[emoji] ?? []);
  if (current.has(userId)) current.delete(userId);
  else current.add(userId);
  if (current.size === 0) delete next[emoji];
  else next[emoji] = Array.from(current);
  return next;
}

export function ChatProvider({
  me,
  privateKey,
  children,
}: {
  me: Profile;
  privateKey: CryptoKey;
  children: React.ReactNode;
}) {
  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);
  const [conversations, setConversations] = React.useState<
    ConversationSummary[]
  >([]);
  const [loadingConversations, setLoadingConversations] = React.useState(true);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = React.useState(false);
  const [messageReloadNonce, setMessageReloadNonce] = React.useState(0);
  const [hasMoreMessages, setHasMoreMessages] = React.useState(false);
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const [replyTo, setReplyTo] = React.useState<ChatMessage | null>(null);
  const [replyFocusToken, setReplyFocusToken] = React.useState(0);
  const [isGodAdmin, setIsGodAdmin] = React.useState(
    () => me.username.toLowerCase() === "creator",
  );
  const [onlineUserIds, setOnlineUserIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const [typingMap, setTypingMap] = React.useState<Record<string, number>>({});
  const [notification, setNotification] =
    React.useState<InAppNotification | null>(null);

  const conversationsRef = React.useRef(conversations);
  const messagesRef = React.useRef(messages);
  const activeIdRef = React.useRef<string | null>(activeId);
  const typingChannelRef = React.useRef<RealtimeChannel | null>(null);
  const typingTimeoutsRef = React.useRef<
    Map<string, ReturnType<typeof setTimeout>>
  >(new Map());
  const lastTypingSentRef = React.useRef(0);
  const lastReadRef = React.useRef(0);
  const mountedRef = React.useRef(true);
  const roomKeyCacheRef = React.useRef(new Map<string, CryptoKey>());

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Panic wipe: drop every in-memory room key reference immediately.
  React.useEffect(() => {
    const wipe = () => {
      roomKeyCacheRef.current.clear();
      setConversations([]);
      setMessages([]);
    };
    window.addEventListener("scaat:wipe", wipe);
    return () => window.removeEventListener("scaat:wipe", wipe);
  }, []);

  React.useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);
  React.useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  React.useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  // -------------------------------------------------------------------------
  // Conversation loading
  // -------------------------------------------------------------------------
  const refreshConversations = React.useCallback(async () => {
    try {
      const list = await fetchConversations(
        supabase,
        me.id,
        privateKey,
        roomKeyCacheRef.current,
      );
      if (mountedRef.current) setConversations(list);
    } catch (cause) {
      console.error("[chat] refresh conversations failed", cause);
      toast.error(
        cause instanceof Error
          ? cause.message
          : "Could not refresh your conversations.",
      );
    } finally {
      if (mountedRef.current) setLoadingConversations(false);
    }
  }, [supabase, me.id, privateKey]);

  React.useEffect(() => {
    // Initial client-side data load; the state updates happen in the async
    // callback, not synchronously in the effect body.
    void refreshConversations();
  }, [refreshConversations]);

  const syncActiveMessages = React.useCallback(async () => {
    const conversationId = activeIdRef.current;
    if (!conversationId) return;
    const roomKey =
      conversationsRef.current.find((c) => c.id === conversationId)?.roomKey ??
      null;
    if (!roomKey) return;
    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(120);
    if (error || !data) return;
    const rows = (data as MessageRow[]).slice().reverse();
    const decrypted = await Promise.all(
      rows.map((row) => decryptMessageRow(row, roomKey)),
    );
    setMessages((prev) => {
      const map = new Map(prev.map((message) => [message.id, message]));
      for (const message of decrypted) {
        const existing = map.get(message.id);
        map.set(
          message.id,
          existing
            ? {
                ...message,
                payload: message.is_expired
                  ? null
                  : (message.payload ?? existing.payload),
              }
            : message,
        );
      }
      return sortMessages(Array.from(map.values()));
    });
  }, [supabase]);

  const resubscribeDroppedChannels = React.useCallback(() => {
    for (const channel of supabase.getChannels()) {
      const state = channel.state;
      if (state === "closed" || state === "errored") {
        try {
          channel.subscribe();
        } catch {
          /* the owning effect will recreate it if this fails */
        }
      }
    }
  }, [supabase]);

  const refreshWorkspace = React.useCallback(async () => {
    await Promise.allSettled([
      refreshConversations(),
      syncActiveMessages(),
    ]);
    resubscribeDroppedChannels();
    window.dispatchEvent(new Event("scaat:refresh-approvals"));
  }, [refreshConversations, syncActiveMessages, resubscribeDroppedChannels]);

  const hiddenAtRef = React.useRef<number | null>(null);

  // Mobile PWAs suspend sockets in the background; resync on return/reconnect.
  React.useEffect(() => {
    const shouldSkip = () =>
      isSecretiveMode() ||
      window.location.pathname.startsWith("/markets");

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAtRef.current = Date.now();
        return;
      }
      const hiddenAt = hiddenAtRef.current;
      hiddenAtRef.current = null;
      if (shouldSkip()) return;
      if (hiddenAt && Date.now() - hiddenAt > 5000) {
        void refreshWorkspace();
      }
    };

    const onOnline = () => {
      if (shouldSkip()) return;
      void refreshWorkspace();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
  }, [refreshWorkspace]);

  const applyMessageUpdate = React.useCallback((row: MessageRow) => {
    setMessages((prev) =>
      prev.map((message) =>
        message.id === row.id
          ? {
              ...message,
              reactions: row.reactions,
              reply_to_id: row.reply_to_id,
              is_unsent: row.is_unsent,
              unsent_at: row.unsent_at,
              unsent_by: row.unsent_by,
              is_view_once: row.is_view_once,
              viewed_by: row.viewed_by,
              is_expired: row.is_expired,
              storage_path: row.storage_path,
              ciphertext: row.ciphertext,
              iv: row.iv,
              ...(row.is_expired ? { payload: null } : {}),
            }
          : message,
      ),
    );
    setConversations((prev) =>
      prev.map((conversation) =>
        conversation.lastMessage?.id === row.id &&
        conversation.lastMessage
          ? {
              ...conversation,
              lastMessage: {
                ...conversation.lastMessage,
                reactions: row.reactions,
              },
            }
          : conversation,
      ),
    );
  }, []);

  // Inbox channel: live previews, unread dots, membership changes.
  React.useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        void refreshConversations();
      }, 450);
    };

    const handleIncomingMessage = async (row: MessageRow) => {
      if (row.sender_id === me.id || row.is_unsent) return;
      if (
        row.conversation_id === activeIdRef.current &&
        document.visibilityState === "visible"
      ) {
        return;
      }
      const conversation = conversationsRef.current.find(
        (c) => c.id === row.conversation_id,
      );
      if (!conversation || conversation.isMuted) return;
      const sender = conversation.members.find(
        (member) => member.user_id === row.sender_id,
      );
      const decrypted = await decryptMessageRow(row, conversation.roomKey);
      if (!mountedRef.current) return;

      let preview = "sent a message";
      if (decrypted.payload) {
        if (row.type === "gif") preview = "sent a GIF";
        else if (row.type === "sticker") preview = "sent a sticker";
        else if (row.type === "image") preview = "sent a photo";
        else if (row.type === "system")
          preview = decrypted.payload.systemText ?? "updated the chat";
        else preview = decrypted.payload.text?.trim().slice(0, 90) || "sent a message";
      }

      setNotification({
        id: row.id,
        conversationId: row.conversation_id,
        senderName:
          sender?.nickname || sender?.profile?.display_name || "Someone",
        senderAvatar: sender?.profile?.avatar_url ?? null,
        groupName: conversation.is_group
          ? conversation.group_name ?? "Group chat"
          : null,
        preview,
        createdAt: row.created_at,
      });
      haptics.notification();
    };

    const channel = supabase
      .channel(`inbox:${me.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: "is_unsent=eq.false",
        },
        (payload) => {
          scheduleRefresh();
          void handleIncomingMessage(payload.new as MessageRow);
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages" },
        (payload) => applyMessageUpdate(payload.new as MessageRow),
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "messages" },
        (payload) => {
          const id = (payload.old as { id?: string } | null)?.id;
          if (!id) return;
          setMessages((prev) => prev.filter((message) => message.id !== id));
          setConversations((prev) =>
            prev.map((conversation) =>
              conversation.lastMessage?.id === id
                ? { ...conversation, lastMessage: null }
                : conversation,
            ),
          );
          scheduleRefresh();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations" },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversation_members" },
        scheduleRefresh,
      )
      .subscribe();

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, me.id, refreshConversations, applyMessageUpdate]);

  // Presence: who is online right now.
  React.useEffect(() => {
    const channel = supabase.channel("presence:global", {
      config: { presence: { key: me.id } },
    });
    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState();
      setOnlineUserIds(new Set(Object.keys(state)));
    });
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        void channel.track({
          user_id: me.id,
          online_at: new Date().toISOString(),
        });
      }
    });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, me.id]);

  // Typing indicators via Broadcast (never touches Postgres).
  React.useEffect(() => {
    const channel = supabase.channel("typing", {
      config: { broadcast: { self: false } },
    });
    channel.on("broadcast", { event: "typing" }, ({ payload }) => {
      const data = payload as { conversationId?: string; userId?: string };
      if (!data.conversationId || !data.userId) return;
      if (data.userId === me.id) return;
      if (data.conversationId !== activeIdRef.current) return;
      const userId = data.userId;
      setTypingMap((prev) => ({ ...prev, [userId]: Date.now() }));
      const timeouts = typingTimeoutsRef.current;
      const existing = timeouts.get(userId);
      if (existing) clearTimeout(existing);
      timeouts.set(
        userId,
        setTimeout(() => {
          setTypingMap((prev) => {
            const next = { ...prev };
            delete next[userId];
            return next;
          });
          timeouts.delete(userId);
        }, 3500),
      );
    });
    channel.subscribe();
    typingChannelRef.current = channel;
    const timeouts = typingTimeoutsRef.current;
    return () => {
      typingChannelRef.current = null;
      timeouts.forEach(clearTimeout);
      timeouts.clear();
      void supabase.removeChannel(channel);
    };
  }, [supabase, me.id]);

  const notifyTyping = React.useCallback(() => {
    const conversationId = activeIdRef.current;
    const channel = typingChannelRef.current;
    if (!conversationId || !channel) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current < 1200) return;
    lastTypingSentRef.current = now;
    void channel.send({
      type: "broadcast",
      event: "typing",
      payload: { conversationId, userId: me.id },
    });
  }, [me.id]);

  const dismissNotification = React.useCallback(() => {
    setNotification(null);
  }, []);

  const markReadNow = React.useCallback(async () => {
    const conversationId = activeIdRef.current;
    if (!conversationId) return;
    const now = Date.now();
    if (now - lastReadRef.current < 3000) return;
    lastReadRef.current = now;
    try {
      await markConversationRead(supabase, conversationId, me.id);
      const stamp = new Date().toISOString();
      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === conversationId
            ? {
                ...conversation,
                unread: false,
                unreadCount: 0,
                members: conversation.members.map((member) =>
                  member.user_id === me.id
                    ? { ...member, last_read_at: stamp }
                    : member,
                ),
              }
            : conversation,
        ),
      );
    } catch {
      // Read receipts are best-effort.
    }
  }, [supabase, me.id]);

  // Active conversation: load history + subscribe to its message stream.
  React.useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    let channel: RealtimeChannel | null = null;

    const open = async () => {
      let roomKey: CryptoKey | null =
        conversationsRef.current.find((c) => c.id === activeId)?.roomKey ??
        null;
      if (!roomKey) {
        const { data } = await supabase
          .from("conversation_members")
          .select("wrapped_room_key")
          .eq("conversation_id", activeId)
          .eq("user_id", me.id)
          .maybeSingle();
        if (data?.wrapped_room_key) {
          try {
            roomKey = await unwrapRoomKey(data.wrapped_room_key, privateKey);
          } catch {
            roomKey = null;
          }
        }
      }
      if (cancelled) return;

      try {
        const { messages: rows, hasMore } = await fetchMessages(
          supabase,
          activeId,
          roomKey,
        );
        if (!cancelled) {
          setMessages(rows);
          setHasMoreMessages(hasMore);
        }
      } catch (cause) {
        if (!cancelled) {
          toast.error(
            cause instanceof Error ? cause.message : "Could not load messages.",
          );
        }
      } finally {
        if (!cancelled) setLoadingMessages(false);
      }
      if (cancelled) return;

      channel = supabase
        .channel(`messages:${activeId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "messages",
            filter: `conversation_id=eq.${activeId}`,
          },
          async (payload) => {
            const row = payload.new as MessageRow;
            const decrypted = await decryptMessageRow(row, roomKey);
            if (cancelled) return;
            setMessages((prev) => {
              const existing = prev.findIndex((m) => m.id === row.id);
              if (existing >= 0) {
                const next = [...prev];
                next[existing] = {
                  ...decrypted,
                  payload:
                    next[existing].payload ?? decrypted.payload,
                  pending: false,
                  failed: false,
                };
                return next;
              }
              return sortMessages([...prev, decrypted]);
            });
            void markReadNow();
          },
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "messages",
            filter: `conversation_id=eq.${activeId}`,
          },
          (payload) => applyMessageUpdate(payload.new as MessageRow),
        )
        .subscribe();

      void markReadNow();
    };

    void open();

    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [
    activeId,
    supabase,
    me.id,
    privateKey,
    applyMessageUpdate,
    markReadNow,
    messageReloadNonce,
  ]);

  const openConversation = React.useCallback((id: string | null) => {
    // Clicking the already-open chat must not wipe the loaded messages:
    // activeId would not change, so the load effect would never re-run.
    if (id === activeIdRef.current) return;
    activeIdRef.current = id;
    setActiveId(id);
    if (id) {
      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === id
            ? { ...conversation, unread: false, unreadCount: 0 }
            : conversation,
        ),
      );
    }
    setReplyTo(null);
    setMessages([]);
    setLoadingMessages(Boolean(id));
    setHasMoreMessages(false);
    setLoadingOlder(false);
    lastReadRef.current = 0;
    setTypingMap({});
    typingTimeoutsRef.current.forEach(clearTimeout);
    typingTimeoutsRef.current.clear();
  }, []);

  const reloadActiveMessages = React.useCallback(() => {
    if (!activeIdRef.current) return;
    setMessages([]);
    setLoadingMessages(true);
    setMessageReloadNonce((nonce) => nonce + 1);
  }, []);

  const loadingOlderRef = React.useRef(false);

  const loadOlder = React.useCallback(async () => {
    const conversationId = activeIdRef.current;
    const oldest = messagesRef.current.find(
      (message) => message.conversation_id === conversationId,
    );
    if (!conversationId || !oldest || loadingOlderRef.current) return;
    const roomKey =
      conversationsRef.current.find((c) => c.id === conversationId)?.roomKey ??
      null;
    if (!roomKey) {
      toast.error("This chat's encryption key isn't available.");
      return;
    }
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .lt("created_at", oldest.created_at)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw new Error(error.message);
      const rows = ((data ?? []) as MessageRow[]).slice().reverse();
      const decrypted = await Promise.all(
        rows.map((row) => decryptMessageRow(row, roomKey)),
      );
      if (activeIdRef.current !== conversationId) return;
      setMessages((prev) => sortMessages([...decrypted, ...prev]));
      setHasMoreMessages(rows.length === 100);
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not load older messages.",
      );
    } finally {
      loadingOlderRef.current = false;
      if (activeIdRef.current === conversationId) setLoadingOlder(false);
    }
  }, [supabase]);

  const send = React.useCallback(
    async (input: SendInput) => {
      const conversation = conversationsRef.current.find(
        (c) => c.id === activeIdRef.current,
      );
      if (!conversation?.roomKey) {
        toast.error("This chat's encryption key isn't available.");
        return false;
      }
      const optimisticId = crypto.randomUUID();
      const optimistic: ChatMessage = {
        id: optimisticId,
        conversation_id: conversation.id,
        sender_id: me.id,
        type: input.type,
        ciphertext: "",
        iv: "",
        reply_to_id: input.replyToId ?? null,
        reactions: {},
        is_unsent: false,
        unsent_at: null,
        unsent_by: null,
        is_view_once: input.isViewOnce ?? false,
        storage_path: input.storagePath ?? null,
        viewed_by: [],
        is_expired: false,
        created_at: new Date().toISOString(),
        payload: input.payload,
        pending: true,
      };
      setMessages((prev) => [...prev, optimistic]);
      setReplyTo(null);
      try {
        const row = await sendMessage(supabase, {
          id: optimisticId,
          conversationId: conversation.id,
          senderId: me.id,
          roomKey: conversation.roomKey,
          type: input.type,
          payload: input.payload,
          replyToId: input.replyToId,
          isViewOnce: input.isViewOnce,
          storagePath: input.storagePath,
        });
        setMessages((prev) =>
          prev.map((message) =>
            message.id === optimisticId
              ? { ...row, payload: input.payload, pending: false }
              : message,
          ),
        );
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conversation.id
              ? {
                  ...c,
                  lastMessage: { ...row, payload: input.payload },
                  updated_at: row.created_at,
                  unread: false,
                  unreadCount: 0,
                }
              : c,
          ),
        );
        return true;
      } catch (cause) {
        setMessages((prev) =>
          prev.map((message) =>
            message.id === optimisticId
              ? { ...message, pending: false, failed: true }
              : message,
          ),
        );
        toast.error(
          cause instanceof Error ? cause.message : "Message failed to send.",
        );
        return false;
      }
    },
    [supabase, me.id],
  );

  const react = React.useCallback(
    async (message: ChatMessage, emoji: string) => {
      const current =
        messagesRef.current.find((m) => m.id === message.id) ?? message;
      const optimistic = localToggleReaction(
        current.reactions,
        emoji,
        me.id,
      );
      setMessages((prev) =>
        prev.map((m) =>
          m.id === current.id ? { ...m, reactions: optimistic } : m,
        ),
      );
      try {
        const next = await toggleReaction(supabase, current, emoji, me.id);
        setMessages((prev) =>
          prev.map((m) => (m.id === current.id ? { ...m, reactions: next } : m)),
        );
      } catch (cause) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === current.id ? { ...m, reactions: current.reactions } : m,
          ),
        );
        toast.error(
          cause instanceof Error ? cause.message : "Reaction failed.",
        );
      }
    },
    [supabase, me.id],
  );

  const setReplyTarget = React.useCallback((message: ChatMessage | null) => {
    setReplyTo(message);
    if (message) setReplyFocusToken((token) => token + 1);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void supabase.rpc("is_god_admin").then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        setIsGodAdmin(false);
        return;
      }
      if (typeof data === "boolean") setIsGodAdmin(data);
    });
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const unsendMessage = React.useCallback(
    async (message: ChatMessage) => {
      haptics.medium();
      const stamp = new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === message.id
            ? {
                ...m,
                is_unsent: true,
                unsent_at: stamp,
                unsent_by: me.id,
              }
            : m,
        ),
      );
      const { error } = await supabase
        .from("messages")
        .update({
          is_unsent: true,
          unsent_at: stamp,
          unsent_by: me.id,
        })
        .eq("id", message.id);
      if (error) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === message.id
              ? {
                  ...m,
                  is_unsent: message.is_unsent,
                  unsent_at: message.unsent_at,
                  unsent_by: message.unsent_by,
                }
              : m,
          ),
        );
        toast.error(error.message);
        return;
      }
      setReplyTo((current) =>
        current?.id === message.id ? null : current,
      );
      void refreshConversations();
    },
    [supabase, me.id, refreshConversations],
  );

  const restoreMessage = React.useCallback(
    async (message: ChatMessage) => {
      haptics.success();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === message.id
            ? { ...m, is_unsent: false, unsent_at: null, unsent_by: null }
            : m,
        ),
      );
      const { error } = await supabase
        .from("messages")
        .update({ is_unsent: false, unsent_at: null, unsent_by: null })
        .eq("id", message.id);
      if (error) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === message.id
              ? {
                  ...m,
                  is_unsent: message.is_unsent,
                  unsent_at: message.unsent_at,
                  unsent_by: message.unsent_by,
                }
              : m,
          ),
        );
        toast.error(error.message);
        return;
      }
      toast.success("Message restored");
      void refreshConversations();
    },
    [supabase, refreshConversations],
  );

  const nukeMessage = React.useCallback(
    async (message: ChatMessage) => {
      haptics.error();
      const { error } = await supabase
        .from("messages")
        .delete()
        .eq("id", message.id);
      if (error) {
        toast.error(error.message);
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== message.id));
      setReplyTo((current) =>
        current?.id === message.id ? null : current,
      );
      toast.success("Message permanently deleted");
      void refreshConversations();
    },
    [supabase, refreshConversations],
  );

  const createDm = React.useCallback(
    async (profile: PublicProfile) => {
      const id = await createDirectConversation(supabase, me, profile);
      haptics.success();
      await refreshConversations();
      return id;
    },
    [supabase, me, refreshConversations],
  );

  const createGroup = React.useCallback(
    async (profiles: PublicProfile[], groupName: string, groupAvatar: string | null) => {
      const id = await createGroupConversation(
        supabase,
        me,
        profiles,
        groupName,
        groupAvatar,
      );
      haptics.success();
      await refreshConversations();
      return id;
    },
    [supabase, me, refreshConversations],
  );

  const updateNickname = React.useCallback(
    async (targetUserId: string, nickname: string | null) => {
      const conversation = conversationsRef.current.find(
        (c) => c.id === activeIdRef.current,
      );
      if (!conversation?.roomKey) throw new Error("Encryption key unavailable.");
      const target = conversation.members.find(
        (m) => m.user_id === targetUserId,
      );
      await setConversationNickname(supabase, {
        conversationId: conversation.id,
        targetUserId,
        nickname,
        actorId: me.id,
        roomKey: conversation.roomKey,
        targetDisplayName:
          target?.nickname ?? target?.profile?.display_name ?? "member",
      });
      haptics.success();
      await refreshConversations();
    },
    [supabase, me.id, refreshConversations],
  );

  const setWallpaper = React.useCallback(
    async (value: string | null) => {
      const conversation = conversationsRef.current.find(
        (c) => c.id === activeIdRef.current,
      );
      if (!conversation) return;
      await updateConversation(supabase, conversation.id, {
        wallpaper_url: value,
      });
      if (conversation.roomKey) {
        try {
          await sendMessage(supabase, {
            conversationId: conversation.id,
            senderId: me.id,
            roomKey: conversation.roomKey,
            type: "system",
            payload: { systemText: "changed the chat theme" },
          });
        } catch {
          // The wallpaper itself was saved; the event message is optional.
        }
      }
      haptics.light();
      await refreshConversations();
    },
    [supabase, me.id, refreshConversations],
  );

  const updateGroupInfo = React.useCallback(
    async (patch: { group_name?: string; group_avatar?: string | null }) => {
      const conversation = conversationsRef.current.find(
        (c) => c.id === activeIdRef.current,
      );
      if (!conversation) return;
      await updateConversation(supabase, conversation.id, patch);
      if (conversation.roomKey) {
        try {
          await sendMessage(supabase, {
            conversationId: conversation.id,
            senderId: me.id,
            roomKey: conversation.roomKey,
            type: "system",
            payload: { systemText: "updated the group" },
          });
        } catch {
          // Optional event message.
        }
      }
      haptics.success();
      await refreshConversations();
    },
    [supabase, me.id, refreshConversations],
  );

  const addMembers = React.useCallback(
    async (profiles: PublicProfile[]) => {
      const conversation = conversationsRef.current.find(
        (c) => c.id === activeIdRef.current,
      );
      if (!conversation?.roomKey) throw new Error("Encryption key unavailable.");
      await addMembersToConversation(
        supabase,
        conversation.id,
        conversation.roomKey,
        profiles,
        me.id,
      );
      haptics.success();
      await refreshConversations();
    },
    [supabase, me.id, refreshConversations],
  );

  const muteConversation = React.useCallback(
    async (muted: boolean) => {
      const conversationId = activeIdRef.current;
      if (!conversationId) return;
      haptics.light();
      const { error } = await supabase
        .from("conversation_members")
        .update({ is_muted: muted })
        .eq("conversation_id", conversationId)
        .eq("user_id", me.id);
      if (error) {
        toast.error(error.message);
        return;
      }
      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === conversationId
            ? {
                ...conversation,
                isMuted: muted,
                members: conversation.members.map((member) =>
                  member.user_id === me.id
                    ? { ...member, is_muted: muted }
                    : member,
                ),
              }
            : conversation,
        ),
      );
    },
    [supabase, me.id],
  );

  const consumeViewOnce = React.useCallback(
    async (messageId: string) => {
      setMessages((prev) =>
        prev.map((message) =>
          message.id === messageId &&
          !message.viewed_by?.some((entry) => entry.user_id === me.id)
            ? {
                ...message,
                viewed_by: [
                  ...(message.viewed_by ?? []),
                  { user_id: me.id, viewed_at: new Date().toISOString() },
                ],
              }
            : message,
        ),
      );
      try {
        const response = await fetch("/api/media/consume-view-once", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messageId }),
        });
        const json = (await response.json()) as {
          viewedBy?: Array<{ user_id: string; viewed_at: string }>;
          isExpired?: boolean;
          error?: string;
        };
        if (!response.ok) throw new Error(json.error ?? "Could not open photo.");
        setMessages((prev) =>
          prev.map((message) =>
            message.id === messageId
              ? {
                  ...message,
                  viewed_by: json.viewedBy ?? message.viewed_by,
                  is_expired: Boolean(json.isExpired) || message.is_expired,
                  storage_path: json.isExpired ? null : message.storage_path,
                  ciphertext: json.isExpired ? "expired" : message.ciphertext,
                  iv: json.isExpired ? "" : message.iv,
                  payload: json.isExpired ? null : message.payload,
                }
              : message,
          ),
        );
        if (json.isExpired) void refreshConversations();
      } catch (cause) {
        toast.error(
          cause instanceof Error ? cause.message : "Could not open photo.",
        );
      }
    },
    [refreshConversations, me.id],
  );

  const revealMessage = React.useCallback((message: ChatMessage) => {
    setMessages((prev) =>
      prev.some((entry) => entry.id === message.id)
        ? prev
        : sortMessages([...prev, message]),
    );
  }, []);

  const leaveChat = React.useCallback(async () => {
    const conversationId = activeIdRef.current;
    if (!conversationId) return;
    haptics.heavy();
    const conversation = conversationsRef.current.find(
      (c) => c.id === conversationId,
    );
    const others =
      conversation?.members.filter((member) => member.user_id !== me.id) ?? [];

    if (conversation?.roomKey) {
      try {
        await sendMessage(supabase, {
          conversationId,
          senderId: me.id,
          roomKey: conversation.roomKey,
          type: "system",
          payload: { systemText: "left the chat" },
        });
      } catch {
        // Leaving must not depend on the farewell message.
      }
    }

    if (conversation?.created_by === me.id && others.length > 0) {
      // Hand the conversation to another member so admin powers don't linger
      // with someone who has left.
      await supabase
        .from("conversations")
        .update({ created_by: others[0]!.user_id })
        .eq("id", conversationId);
    }

    await leaveConversation(supabase, conversationId, me.id);
    if (others.length === 0) {
      // Best-effort cleanup of an empty conversation (allowed for creator).
      await supabase.from("conversations").delete().eq("id", conversationId);
    }

    setConversations((prev) => prev.filter((c) => c.id !== conversationId));
    setActiveId(null);
    activeIdRef.current = null;
    setMessages([]);
  }, [supabase, me.id]);

  const searchUsers = React.useCallback(
    (query: string) => searchProfiles(supabase, query, me.id),
    [supabase, me.id],
  );

  const typingUsers = React.useMemo<TypingUser[]>(() => {
    if (!activeId) return [];
    const members =
      conversations.find((c) => c.id === activeId)?.members ?? [];
    return Object.keys(typingMap)
      .filter((userId) => userId !== me.id)
      .map((userId) => ({
        userId,
        name:
          members.find((m) => m.user_id === userId)?.profile?.display_name ??
          "Someone",
      }));
  }, [typingMap, activeId, conversations, me.id]);

  const activeConversation =
    conversations.find((c) => c.id === activeId) ?? null;

  const value = React.useMemo<ChatContextValue>(
    () => ({
      me,
      supabase,
      conversations,
      loadingConversations,
      activeId,
      activeConversation,
      openConversation,
      messages,
      loadingMessages,
      reloadActiveMessages,
      hasMoreMessages,
      loadingOlder,
      loadOlder,
      send,
      react,
      unsendMessage,
      restoreMessage,
      nukeMessage,
      isGodAdmin,
      replyTo,
      setReplyTo: setReplyTarget,
      replyFocusToken,
      onlineUserIds,
      typingUsers,
      notification,
      dismissNotification,
      notifyTyping,
      refreshConversations,
      refreshWorkspace,
      createDm,
      createGroup,
      updateNickname,
      setWallpaper,
      updateGroupInfo,
      addMembers,
      leaveChat,
      muteConversation,
      consumeViewOnce,
      revealMessage,
      searchUsers,
    }),
    [
      me,
      supabase,
      conversations,
      loadingConversations,
      activeId,
      activeConversation,
      openConversation,
      messages,
      loadingMessages,
      reloadActiveMessages,
      hasMoreMessages,
      loadingOlder,
      loadOlder,
      send,
      react,
      unsendMessage,
      restoreMessage,
      nukeMessage,
      isGodAdmin,
      replyTo,
      setReplyTarget,
      replyFocusToken,
      onlineUserIds,
      typingUsers,
      notification,
      dismissNotification,
      notifyTyping,
      refreshConversations,
      refreshWorkspace,
      createDm,
      createGroup,
      updateNickname,
      setWallpaper,
      updateGroupInfo,
      addMembers,
      leaveChat,
      muteConversation,
      consumeViewOnce,
      revealMessage,
      searchUsers,
    ],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}
