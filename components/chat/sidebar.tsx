"use client";

import * as React from "react";
import Link from "next/link";
import {
  Crown,
  BellOff,
  LogOut,
  RefreshCw,
  Search,
  SquarePen,
  UserRound,
  Lock,
} from "lucide-react";

import { ScaatLogo } from "@/components/ScaatLogo";
import { InstallApp } from "@/components/pwa/install-app";
import { PullToRefresh } from "@/components/PullToRefresh";
import { StatusBarBackdrop } from "@/components/status-bar-backdrop";
import { ConversationAvatar } from "@/components/chat/conversation-avatar";
import { useChat } from "@/components/chat/chat-provider";
import { UserAvatar } from "@/components/user-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  conversationTitle,
  messagePreview,
  senderDisplayName,
} from "@/lib/chat-utils";
import { cn, formatRelativeTime, truncate } from "@/lib/utils";
import { haptics } from "@/lib/haptics";
import { usePendingApprovals } from "@/hooks/usePendingApprovals";

export function Sidebar({
  onNewChat,
  onOpenProfile,
  onSignOut,
}: {
  onNewChat: () => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
}) {
  const {
    me,
    conversations,
    loadingConversations,
    activeId,
    openConversation,
    onlineUserIds,
    isGodAdmin,
    refreshWorkspace,
  } = useChat();
  const [search, setSearch] = React.useState("");
  const [refreshing, setRefreshing] = React.useState(false);
  const pendingApprovals = usePendingApprovals(isGodAdmin);

  const handleRefresh = async () => {
    if (refreshing) return;
    haptics.light();
    setRefreshing(true);
    try {
      await refreshWorkspace();
      haptics.success();
    } finally {
      setRefreshing(false);
    }
  };

  const filtered = React.useMemo(() => {
    const value = search.trim().toLowerCase();
    if (!value) return conversations;
    return conversations.filter((conversation) => {
      const title = conversationTitle(conversation, me.id).toLowerCase();
      const memberMatch = conversation.members.some(
        (member) =>
          member.profile?.username?.toLowerCase().includes(value) ||
          member.profile?.display_name?.toLowerCase().includes(value) ||
          member.nickname?.toLowerCase().includes(value),
      );
      return title.includes(value) || memberMatch;
    });
  }, [conversations, search, me.id]);

  const onlineFor = (conversation: (typeof conversations)[number]) => {
    if (conversation.is_group) {
      return conversation.members.some(
        (member) =>
          member.user_id !== me.id && onlineUserIds.has(member.user_id),
      );
    }
    const other = conversation.members.find((m) => m.user_id !== me.id);
    return other ? onlineUserIds.has(other.user_id) : false;
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-black">
      <div className="ios-safe-top relative flex items-center justify-between px-4 pb-2">
        <StatusBarBackdrop className="bg-[#060608]" />
        <div className="flex items-center gap-2.5">
          <ScaatLogo size="sm" />
          <span className="text-lg font-semibold tracking-tight">Messages</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            aria-label="Refresh chats"
            className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
          >
            <RefreshCw
              className={cn("size-3.5", refreshing && "animate-spin")}
            />
          </button>
          {isGodAdmin ? (
            <Link
              href="/admin"
              onClick={() => haptics.medium()}
              title="God Mode"
              className="flex items-center gap-1 rounded-full border border-amber-400/20 bg-amber-400/[0.06] px-2 py-1 text-[10px] font-medium text-amber-200/80 transition-colors hover:bg-amber-400/10"
            >
              <Crown className="size-3" />
              God
              {pendingApprovals > 0 ? (
                <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                  {pendingApprovals > 9 ? "9+" : pendingApprovals}
                </span>
              ) : null}
            </Link>
          ) : null}
          <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              onClick={() => haptics.light()}
              className="rounded-full outline-none ring-offset-2 ring-offset-black transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-[#3797F0]/60"
              aria-label="Your profile"
            >
              <UserAvatar
                name={me.display_name}
                username={me.username}
                src={me.avatar_url}
                size="sm"
                online
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-foreground">
                {me.display_name}
              </span>
              <span className="text-[11px] font-normal text-muted-foreground">
                @{me.username}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onOpenProfile}>
              <UserRound />
              Edit profile
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onSignOut}>
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        </div>
      </div>

      <div className="flex items-center gap-2 px-3 pb-3 pt-1">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search messages"
            className="h-9 w-full rounded-full border border-border bg-[#121215] pl-8 pr-3 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-white/15"
            aria-label="Search conversations"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            haptics.light();
            onNewChat();
          }}
          className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-[#121215] text-foreground transition-colors hover:bg-white/[0.06]"
          aria-label="New message"
        >
          <SquarePen className="size-4" />
        </button>
      </div>

      <PullToRefresh onRefresh={refreshWorkspace} className="px-2 pb-2">
        {loadingConversations ? (
          <div className="space-y-1 px-1">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 p-2">
                <Skeleton className="size-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-2.5 w-40" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
            <div className="flex size-14 items-center justify-center rounded-full border border-white/[0.06] bg-white/[0.03]">
              <SquarePen className="size-5 text-white/30" />
            </div>
            <div>
              <p className="text-sm font-medium">
                {search ? "No chats found" : "No messages yet"}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {search
                  ? "Try a different name or @username."
                  : "Start a private conversation with someone you invited."}
              </p>
            </div>
            {!search ? (
              <button
                type="button"
                onClick={onNewChat}
                className="rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-medium transition-colors hover:bg-white/[0.12]"
              >
                New message
              </button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-0.5">
            {filtered.map((conversation) => {
              const title = conversationTitle(conversation, me.id);
              const last = conversation.lastMessage;
              const showUnread =
                conversation.unread &&
                !(last?.is_unsent && !isGodAdmin);
              let preview = messagePreview(last);
              if (last?.is_unsent) {
                if (isGodAdmin) {
                  const original =
                    last.payload?.text ??
                    (last.type === "gif"
                      ? "GIF"
                      : last.type === "sticker"
                        ? "Sticker"
                        : last.type === "image"
                          ? "Photo"
                          : "Unsent message");
                  preview = `👁️ ${original}`;
                }
              } else if (last && last.type !== "system") {
                if (last.sender_id === me.id) {
                  preview = `You: ${preview}`;
                } else if (conversation.is_group) {
                  const name = senderDisplayName(
                    conversation,
                    last.sender_id,
                  ).split(" ")[0];
                  preview = `${name}: ${preview}`;
                }
              }
              return (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => {
                    haptics.light();
                    openConversation(conversation.id);
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04]",
                    activeId === conversation.id && "bg-white/[0.06]",
                  )}
                >
                  <ConversationAvatar
                    conversation={conversation}
                    meId={me.id}
                    size="lg"
                    online={onlineFor(conversation)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-semibold">
                          {title}
                        </span>
                        {conversation.isMuted ? (
                          <BellOff className="size-3 shrink-0 text-white/25" />
                        ) : null}
                      </span>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {formatRelativeTime(
                          last?.created_at ?? conversation.updated_at,
                        )}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "truncate text-xs text-muted-foreground",
                          conversation.unread &&
                            "font-medium text-foreground/90",
                        )}
                      >
                        {truncate(preview, 48)}
                      </span>
                      {showUnread ? (
                        <span className="size-2 shrink-0 rounded-full bg-[#3797F0]" />
                      ) : null}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </PullToRefresh>

      <div className="flex flex-col items-center gap-1 border-t border-border/70 px-4 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-2.5 text-[10px] text-white/20">
        <InstallApp variant="ghost" />
        <span className="flex items-center justify-center gap-1.5">
          <Lock className="size-3" />
          End-to-end encrypted · private by default
        </span>
      </div>
    </div>
  );
}
