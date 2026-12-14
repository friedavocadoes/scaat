"use client";

import * as React from "react";
import { Lock, ArrowDown, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { useChat } from "@/components/chat/chat-provider";
import { MessageBubble } from "@/components/chat/message-bubble";
import { UserAvatar } from "@/components/user-avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  dayKey,
  isSameGroup,
  memberName,
} from "@/lib/chat-utils";
import { cn, formatDayLabel } from "@/lib/utils";
import { haptics } from "@/lib/haptics";

export function MessageList({
  keyboardOpen = false,
}: {
  keyboardOpen?: boolean;
}) {
  const {
    activeConversation,
    messages,
    loadingMessages,
    reloadActiveMessages,
    hasMoreMessages,
    loadingOlder,
    loadOlder,
    me,
    typingUsers,
    isGodAdmin,
  } = useChat();

  const conversationId = activeConversation?.id ?? null;

  const visibleMessages = React.useMemo(
    () =>
      messages.filter(
        (message) =>
          message.conversation_id === conversationId &&
          (isGodAdmin || !message.is_unsent),
      ),
    [messages, conversationId, isGodAdmin],
  );

  const scrollRef = React.useRef<HTMLDivElement>(null);
  const nearBottomRef = React.useRef(true);
  const messageRefs = React.useRef(new Map<string, HTMLDivElement>());
  const previousCountRef = React.useRef(0);
  const previousConversationRef = React.useRef<string | null>(null);

  const [showJump, setShowJump] = React.useState(false);
  const [highlightedId, setHighlightedId] = React.useState<string | null>(null);
  const [lightbox, setLightbox] = React.useState<string | null>(null);
  const autoRetriedRef = React.useRef(false);

  React.useEffect(() => {
    if (!loadingMessages) {
      autoRetriedRef.current = false;
      return;
    }
    if (autoRetriedRef.current) return;
    const timer = setTimeout(() => {
      autoRetriedRef.current = true;
      reloadActiveMessages();
    }, 6000);
    return () => clearTimeout(timer);
  }, [loadingMessages, reloadActiveMessages]);

  const scrollToBottom = React.useCallback((behavior: ScrollBehavior) => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior });
  }, []);

  const wasKeyboardOpen = React.useRef(keyboardOpen);

  // On the false -> true keyboard transition, keep the latest message just
  // above the composer if the reader was already near the bottom.
  React.useEffect(() => {
    const wasOpen = wasKeyboardOpen.current;
    wasKeyboardOpen.current = keyboardOpen;
    if (!keyboardOpen || wasOpen || !nearBottomRef.current) return;
    const frame = requestAnimationFrame(() => scrollToBottom("smooth"));
    return () => cancelAnimationFrame(frame);
  }, [keyboardOpen, scrollToBottom]);

  React.useEffect(() => {
    if (conversationId !== previousConversationRef.current) {
      previousConversationRef.current = conversationId;
      previousCountRef.current = 0;
      nearBottomRef.current = true;
      setShowJump(false);
    }
  }, [conversationId]);

  React.useEffect(() => {
    if (loadingMessages) return;
    if (!nearBottomRef.current) return;
    const delta = visibleMessages.length - previousCountRef.current;
    previousCountRef.current = visibleMessages.length;
    const behavior: ScrollBehavior =
      delta <= 0 || delta > 4 ? "auto" : "smooth";
    scrollToBottom(behavior);
  }, [visibleMessages.length, loadingMessages, typingUsers.length, scrollToBottom]);

  const handleScroll = () => {
    const element = scrollRef.current;
    if (!element) return;
    const distance =
      element.scrollHeight - element.scrollTop - element.clientHeight;
    nearBottomRef.current = distance < 150;
    setShowJump(distance > 400);
  };

  const jumpToMessage = React.useCallback((id: string) => {
    haptics.light();
    const element = messageRefs.current.get(id);
    if (!element) {
      toast("That message is outside the loaded history.");
      return;
    }
    element.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedId(id);
    setTimeout(() => {
      setHighlightedId((current) => (current === id ? null : current));
    }, 2400);
  }, []);

  React.useEffect(() => {
    const handler = (event: Event) => {
      const id = (event as CustomEvent<{ messageId?: string }>).detail
        ?.messageId;
      if (id) jumpToMessage(id);
    };
    window.addEventListener("scaat:jump-to-message", handler);
    return () => window.removeEventListener("scaat:jump-to-message", handler);
  }, [jumpToMessage]);

  const handleLoadOlder = async () => {
    haptics.light();
    const element = scrollRef.current;
    const previousHeight = element?.scrollHeight ?? 0;
    const previousTop = element?.scrollTop ?? 0;
    await loadOlder();
    requestAnimationFrame(() => {
      if (!element) return;
      element.scrollTop = previousTop + (element.scrollHeight - previousHeight);
    });
  };

  const messagesById = React.useMemo(
    () => new Map(visibleMessages.map((message) => [message.id, message])),
    [visibleMessages],
  );

  const rows = React.useMemo(
    () =>
      visibleMessages.map((message, index) => ({
        message,
        isFirstInGroup: !isSameGroup(message, visibleMessages[index - 1]),
        isLastInGroup: !isSameGroup(message, visibleMessages[index + 1]),
      })),
    [visibleMessages],
  );

  const items = React.useMemo(() => {
    const result: Array<
      | { kind: "day"; key: string; label: string }
      | {
          kind: "message";
          row: (typeof rows)[number];
        }
    > = [];
    visibleMessages.forEach((message, index) => {
      const key = dayKey(message.created_at);
      if (
        index === 0 ||
        dayKey(visibleMessages[index - 1]!.created_at) !== key
      ) {
        result.push({
          kind: "day",
          key,
          label: formatDayLabel(message.created_at),
        });
      }
      result.push({ kind: "message", row: rows[index]! });
    });
    return result;
  }, [visibleMessages, rows]);

  const lastOwnMessage = React.useMemo(
    () =>
      [...visibleMessages]
        .reverse()
        .find(
          (message) =>
            message.sender_id === me.id &&
            message.type !== "system" &&
            !message.is_unsent &&
            !message.pending &&
            !message.failed,
        ),
    [visibleMessages, me.id],
  );

  const readers = React.useMemo(() => {
    if (!lastOwnMessage || !activeConversation) return [];
    return activeConversation.members.filter(
      (member) =>
        member.user_id !== me.id &&
        new Date(member.last_read_at).getTime() >=
          new Date(lastOwnMessage.created_at).getTime(),
    );
  }, [activeConversation, lastOwnMessage, me.id]);

  const hasDecryptError = visibleMessages.some(
    (message) => message.decryptError,
  );

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-x-hidden overflow-y-auto overscroll-contain scrollbar-thin"
      >
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-end py-3">
          {loadingMessages ? (
            <div className="space-y-3 px-4 py-2">
              {[0, 1, 2, 3, 4].map((index) => (
                <div
                  key={index}
                  className={cn(
                    "flex",
                    index % 2 === 0 ? "justify-start" : "justify-end",
                  )}
                >
                  <Skeleton
                    className={cn(
                      "h-10 rounded-[18px]",
                      index % 2 === 0 ? "w-48" : "w-60",
                    )}
                  />
                </div>
              ))}
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    haptics.light();
                    reloadActiveMessages();
                  }}
                  className="rounded-full border border-border bg-black/30 px-3 py-1.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  Taking a while? Retry
                </button>
              </div>
            </div>
          ) : visibleMessages.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
              <div className="flex size-14 items-center justify-center rounded-full border border-white/[0.06] bg-white/[0.03]">
                <Lock className="size-5 text-white/40" />
              </div>
              <div>
                <p className="text-sm font-medium">This is the beginning.</p>
                <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-muted-foreground">
                  Messages are end-to-end encrypted. Only the people in this
                  chat can read them.
                </p>
              </div>
            </div>
          ) : (
            <>
              {hasMoreMessages ? (
                <div className="flex justify-center py-2">
                  <button
                    type="button"
                    onClick={() => void handleLoadOlder()}
                    disabled={loadingOlder}
                    className="flex items-center gap-1.5 rounded-full border border-border bg-black/30 px-3 py-1.5 text-[11px] text-muted-foreground backdrop-blur transition-colors hover:text-foreground disabled:opacity-60"
                  >
                    {loadingOlder ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : null}
                    {loadingOlder
                      ? "Loading earlier messages…"
                      : "Load earlier messages"}
                  </button>
                </div>
              ) : null}
              {hasDecryptError ? (
                <div className="mx-auto mb-2 rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-[11px] text-amber-200/80">
                  Some messages couldn&apos;t be decrypted on this device.
                </div>
              ) : null}
              {items.map((item) => {
                if (item.kind === "day") {
                  return (
                    <div
                      key={`day-${item.key}`}
                      className="my-3 flex justify-center"
                    >
                      <span className="rounded-full bg-black/30 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide text-white/35 backdrop-blur">
                        {item.label}
                      </span>
                    </div>
                  );
                }
                const { row } = item;
                return (
                  <React.Fragment key={row.message.id}>
                    <MessageBubble
                      message={row.message}
                      conversation={activeConversation!}
                      isFirstInGroup={row.isFirstInGroup}
                      isLastInGroup={row.isLastInGroup}
                      repliedMessage={
                        row.message.reply_to_id
                          ? (messagesById.get(row.message.reply_to_id) ?? null)
                          : null
                      }
                      onJumpTo={jumpToMessage}
                      onOpenMedia={setLightbox}
                      highlighted={highlightedId === row.message.id}
                      registerRef={(element) => {
                        if (element)
                          messageRefs.current.set(row.message.id, element);
                        else messageRefs.current.delete(row.message.id);
                      }}
                    />
                    {lastOwnMessage?.id === row.message.id &&
                    readers.length > 0 ? (
                      <div className="mb-3 flex items-center justify-end gap-1.5 px-5 text-[10px] text-white/35">
                        {activeConversation?.is_group ? (
                          <div className="flex -space-x-1.5">
                            {readers.slice(0, 3).map((reader) => (
                              <UserAvatar
                                key={reader.user_id}
                                name={memberName(reader)}
                                src={reader.profile?.avatar_url}
                                size="xs"
                                className="ring-2 ring-black"
                              />
                            ))}
                          </div>
                        ) : null}
                        <span>
                          {activeConversation?.is_group
                            ? `Seen by ${readers.length}`
                            : "Seen"}
                        </span>
                      </div>
                    ) : null}
                  </React.Fragment>
                );
              })}
            </>
          )}

          {typingUsers.length > 0 ? (
            <div className="mt-1 flex items-end gap-2 px-3 animate-message-in sm:px-5">
              {activeConversation?.is_group ? (
                <div className="flex -space-x-1.5 pb-1">
                  {typingUsers.slice(0, 3).map((user) => {
                    const member = activeConversation.members.find(
                      (m) => m.user_id === user.userId,
                    );
                    return (
                      <UserAvatar
                        key={user.userId}
                        name={user.name}
                        src={member?.profile?.avatar_url}
                        size="xs"
                        className="ring-2 ring-black"
                      />
                    );
                  })}
                </div>
              ) : null}
              <div className="rounded-[18px] rounded-bl-[6px] bg-[#262629] px-3.5 py-2.5">
                {activeConversation?.is_group ? (
                  <p className="mb-1 text-[10px] text-white/40">
                    {typingUsers.map((user) => user.name).join(", ")}{" "}
                    {typingUsers.length === 1 ? "is" : "are"} typing
                  </p>
                ) : null}
                <span className="flex items-center gap-1">
                  {[0, 1, 2].map((index) => (
                    <span
                      key={index}
                      className="size-1.5 rounded-full bg-white/60 animate-typing-dot"
                      style={{ animationDelay: `${index * 140}ms` }}
                    />
                  ))}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {showJump ? (
        <button
          type="button"
          onClick={() => {
            haptics.light();
            scrollToBottom("smooth");
          }}
          className="absolute bottom-3 right-4 z-10 flex size-9 items-center justify-center rounded-full border border-border bg-[#17171A]/90 text-foreground shadow-xl backdrop-blur transition-transform hover:scale-105"
          aria-label="Jump to latest message"
        >
          <ArrowDown className="size-4" />
        </button>
      ) : null}

      <Dialog
        open={Boolean(lightbox)}
        onOpenChange={(open) => !open && setLightbox(null)}
      >
        <DialogContent className="max-w-3xl border-white/10 bg-[#08080A] p-2">
          <DialogTitle className="sr-only">Media preview</DialogTitle>
          <DialogDescription className="sr-only">
            Full-size preview of the shared media.
          </DialogDescription>
          {lightbox ? (
            <div className="flex flex-col items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightbox}
                alt="Shared media"
                className="max-h-[78vh] w-auto max-w-full rounded-xl object-contain"
              />
              <a
                href={lightbox}
                target="_blank"
                rel="noopener noreferrer"
                className="pb-1 text-[11px] text-muted-foreground hover:text-foreground"
              >
                Open original
              </a>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
