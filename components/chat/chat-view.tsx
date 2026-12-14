"use client";

import * as React from "react";
import { ArrowLeft, EyeOff, Lock, PanelRight, Search } from "lucide-react";

import { Composer } from "@/components/chat/composer";
import { ConversationAvatar } from "@/components/chat/conversation-avatar";
import { MessageList } from "@/components/chat/message-list";
import { useChat } from "@/components/chat/chat-provider";
import { StatusBarBackdrop } from "@/components/status-bar-backdrop";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getWallpaperBackground } from "@/lib/wallpapers";
import { PASTE_IMAGE_EVENT } from "@/lib/paste";
import { haptics } from "@/lib/haptics";
import { panicToStocks } from "@/lib/secretive";
import {
  conversationTitle,
  conversationUsernames,
  otherMembers,
} from "@/lib/chat-utils";

export function ChatView({
  onOpenDetails,
  onBack,
  onOpenSearch,
  secretive = false,
  isKeyboardOpen = false,
}: {
  onOpenDetails: () => void;
  onBack: () => void;
  onOpenSearch: () => void;
  secretive?: boolean;
  isKeyboardOpen?: boolean;
}) {
  const { activeConversation, me, onlineUserIds } = useChat();

  if (!activeConversation) return null;

  const title = conversationTitle(activeConversation, me.id);
  const subtitle = conversationUsernames(activeConversation, me.id);
  const wallpaper = getWallpaperBackground(
    activeConversation.wallpaper_url,
  );

  const onlineCount = activeConversation.members.filter(
    (member) => member.user_id !== me.id && onlineUserIds.has(member.user_id),
  ).length;
  const other = otherMembers(activeConversation, me.id)[0];
  const otherOnline = other ? onlineUserIds.has(other.user_id) : false;

  const statusText = activeConversation.is_group
    ? `${activeConversation.members.length} members${onlineCount > 0 ? ` · ${onlineCount} online` : ""}`
    : otherOnline
      ? "Active now"
      : "Offline";

  return (
    <section
      className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden"
      onPaste={(event) => {
        if (event.defaultPrevented) return;
        const items = Array.from(event.clipboardData?.items ?? []);
        const imageItem = items.find((item) => item.type.startsWith("image/"));
        const file =
          imageItem?.getAsFile() ??
          Array.from(event.clipboardData?.files ?? []).find((entry) =>
            entry.type.startsWith("image/"),
          );
        if (!file) return;
        event.preventDefault();
        window.dispatchEvent(
          new CustomEvent(PASTE_IMAGE_EVENT, { detail: file }),
        );
      }}
    >
      <div
        aria-hidden
        className="absolute inset-0"
        style={
          wallpaper
            ? { background: wallpaper }
            : {
                background:
                  "radial-gradient(90% 70% at 50% 0%, rgba(124,58,237,0.10), transparent 60%), #050506",
              }
        }
      />
      <div aria-hidden className="absolute inset-0 bg-black/50" />

      <header className="ios-safe-top relative z-10 flex shrink-0 items-center gap-2.5 border-b border-border/80 bg-black/70 px-3 pb-2.5 backdrop-blur-xl sm:px-4">
        <StatusBarBackdrop className="bg-[#060608]" />
        <button
          type="button"
          onClick={onBack}
          className="flex size-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground md:hidden"
          aria-label="Back to inbox"
        >
          <ArrowLeft className="size-5" />
        </button>

        <button
          type="button"
          onClick={onOpenDetails}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-0.5 py-0.5 text-left transition-opacity hover:opacity-90"
        >
          <ConversationAvatar
            conversation={activeConversation}
            meId={me.id}
            size="md"
            online={
              activeConversation.is_group ? onlineCount > 0 : otherOnline
            }
          />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold">{title}</span>
            </span>
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              {!activeConversation.is_group && otherOnline ? (
                <span className="size-1.5 rounded-full bg-emerald-400" />
              ) : null}
              <span className="truncate">{statusText}</span>
              {!activeConversation.is_group && subtitle && !otherOnline ? (
                <span className="truncate text-white/25">· {subtitle}</span>
              ) : null}
            </span>
          </span>
        </button>

        <Tooltip>
          <TooltipTrigger asChild>
            <span className="hidden size-8 items-center justify-center rounded-full text-emerald-400/70 sm:flex">
              <Lock className="size-3.5" />
            </span>
          </TooltipTrigger>
          <TooltipContent>End-to-end encrypted</TooltipContent>
        </Tooltip>

        {secretive ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => {
                  haptics.heavy();
                  panicToStocks();
                }}
                className="flex size-10 items-center justify-center rounded-full text-amber-200/60 transition-colors hover:bg-amber-400/10 hover:text-amber-100"
                aria-label="Panic and exit to Stocks"
              >
                <EyeOff className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Panic / Exit to Stocks</TooltipContent>
          </Tooltip>
        ) : null}

        <button
          type="button"
          onClick={onOpenSearch}
          className="flex size-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
          aria-label="Search in conversation"
        >
          <Search className="size-5" />
        </button>

        <button
          type="button"
          onClick={onOpenDetails}
          className="flex size-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
          aria-label="Chat details"
        >
          <PanelRight className="size-5" />
        </button>
      </header>

      <MessageList key={activeConversation.id} keyboardOpen={isKeyboardOpen} />
      <Composer
        key={activeConversation.id}
        keyboardOpen={isKeyboardOpen}
      />
    </section>
  );
}
