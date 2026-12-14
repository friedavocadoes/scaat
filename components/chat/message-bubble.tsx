"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  Copy,
  Flame,
  MoreHorizontal,
  Plus,
  Reply,
  RotateCcw,
  SmilePlus,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { useChat } from "@/components/chat/chat-provider";
import { EmojiPicker } from "@/components/chat/emoji-picker";
import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  memberName,
  messagePreview,
  senderDisplayName,
} from "@/lib/chat-utils";
import type { ChatMessage, ConversationSummary } from "@/lib/types";
import { cn, formatClock } from "@/lib/utils";
import { useMediaQuery } from "@/lib/use-media-query";
import { haptics } from "@/lib/haptics";

const QUICK_REACTIONS = ["❤️", "😂", "😮", "😢", "😡", "👍"];

function renderText(text: string) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, index) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={index}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="underline decoration-white/30 underline-offset-2 hover:decoration-white/60"
        onClick={(event) => event.stopPropagation()}
      >
        {part}
      </a>
    ) : (
      <React.Fragment key={index}>{part}</React.Fragment>
    ),
  );
}

export function MessageBubble({
  message,
  conversation,
  isFirstInGroup,
  isLastInGroup,
  repliedMessage,
  onJumpTo,
  onOpenMedia,
  highlighted,
  registerRef,
}: {
  message: ChatMessage;
  conversation: ConversationSummary;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  repliedMessage: ChatMessage | null;
  onJumpTo: (messageId: string) => void;
  onOpenMedia: (url: string) => void;
  highlighted: boolean;
  registerRef: (element: HTMLDivElement | null) => void;
}) {
  const {
    me,
    react,
    setReplyTo,
    isGodAdmin,
    unsendMessage,
    restoreMessage,
    nukeMessage,
    consumeViewOnce,
  } = useChat();
  const mine = message.sender_id === me.id;
  const senderMember = conversation.members.find(
    (member) => member.user_id === message.sender_id,
  );
  const senderName = senderMember
    ? memberName(senderMember)
    : senderDisplayName(conversation, message.sender_id);

  const isCoarsePointer = useMediaQuery("(pointer: coarse)");
  const [reactionOpen, setReactionOpen] = React.useState(false);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [heartKey, setHeartKey] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);
  const [nukeOpen, setNukeOpen] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [viewerOpen, setViewerOpen] = React.useState(false);
  const [viewerHidden, setViewerHidden] = React.useState(false);

  React.useEffect(() => {
    if (!viewerOpen) return;
    const hide = () => setViewerHidden(true);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hide();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", hide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", hide);
    };
  }, [viewerOpen]);
  const pressTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStart = React.useRef<{ x: number; y: number } | null>(null);
  const lastTap = React.useRef(0);
  const dragOccurred = React.useRef(false);
  const replyThresholdFired = React.useRef(false);

  const isSticker = message.type === "sticker";
  const isMedia = message.type === "gif" || message.type === "image";

  React.useEffect(() => {
    return () => {
      if (hoverTimer.current) clearTimeout(hoverTimer.current);
    };
  }, []);

  React.useEffect(() => {
    if (!heartKey) return;
    const timer = setTimeout(() => setHeartKey(0), 700);
    return () => clearTimeout(timer);
  }, [heartKey]);

  const clearPress = React.useCallback(() => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
    pressStart.current = null;
  }, []);

  const triggerHeart = React.useCallback(() => {
    haptics.success();
    setHeartKey((key) => key + 1);
    void react(message, "❤️");
  }, [react, message]);

  const beginReply = React.useCallback(() => {
    if (message.is_unsent) return;
    setReplyTo(message);
    // Focus synchronously inside the gesture; iOS only opens the keyboard
    // from a user-gesture stack, not from a later React effect.
    document
      .querySelector<HTMLElement>("[data-scaat-composer]")
      ?.focus({ preventScroll: true });
  }, [message, setReplyTo]);

  const copyMessage = React.useCallback(async () => {
    haptics.light();
    const text =
      message.payload?.text ?? message.payload?.mediaUrl ?? "";
    if (!text) {
      toast("Nothing to copy.");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Clipboard unavailable");
    }
  }, [message.payload]);

  const unsentByUsername =
    conversation.members.find((m) => m.user_id === message.unsent_by)?.profile
      ?.username ??
    senderMember?.profile?.username ??
    "unknown";

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.pointerType === "mouse") return;
    pressStart.current = { x: event.clientX, y: event.clientY };
    pressTimer.current = setTimeout(() => {
      haptics.medium();
      setReactionOpen(true);
    }, 450);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (!pressStart.current) return;
    const dx = event.clientX - pressStart.current.x;
    const dy = event.clientY - pressStart.current.y;
    if (Math.hypot(dx, dy) > 10) clearPress();
  };

  const onPointerUp = (event: React.PointerEvent) => {
    clearPress();
    if (dragOccurred.current) {
      dragOccurred.current = false;
      lastTap.current = 0;
      return;
    }
    if (event.pointerType === "mouse") return;
    const now = Date.now();
    if (now - lastTap.current < 320) {
      triggerHeart();
      lastTap.current = 0;
    } else {
      lastTap.current = now;
    }
  };

  const reactionEntries = Object.entries(message.reactions ?? {}).filter(
    ([, users]) => users.length > 0,
  );

  const nameForUser = (userId: string) => {
    const member = conversation.members.find((m) => m.user_id === userId);
    return member ? memberName(member) : "Someone";
  };

  const quote = message.reply_to_id ? (
    <button
      type="button"
      onClick={() => {
        haptics.light();
        onJumpTo(message.reply_to_id as string);
      }}
      className="mb-1.5 flex w-full items-start gap-2 overflow-hidden rounded-lg border-l-2 border-white/25 bg-black/25 px-2 py-1 text-left transition-colors hover:bg-black/40"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-[10px] font-semibold text-white/65">
          {repliedMessage
            ? senderDisplayName(conversation, repliedMessage.sender_id)
            : "Original message"}
        </p>
        <p className="truncate text-[11px] text-white/45">
          {repliedMessage ? messagePreview(repliedMessage) : "No longer available"}
        </p>
      </div>
    </button>
  ) : null;

  const moreMenu = (
    trigger: React.ReactNode,
    onOpenChange?: (open: boolean) => void,
  ) => (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent
        align={mine ? "end" : "start"}
        side="top"
        className="w-44"
      >
        <DropdownMenuItem onSelect={() => void copyMessage()}>
          <Copy />
          Copy
        </DropdownMenuItem>
        {mine && !message.is_unsent && !message.pending && !message.failed ? (
          <DropdownMenuItem onSelect={() => void unsendMessage(message)}>
            <Undo2 />
            Unsend
          </DropdownMenuItem>
        ) : null}
        {isGodAdmin && message.is_unsent ? (
          <DropdownMenuItem onSelect={() => void restoreMessage(message)}>
            <RotateCcw />
            Restore
          </DropdownMenuItem>
        ) : null}
        {isGodAdmin ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setNukeOpen(true)}
            >
              <Trash2 />
              Nuke
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  if (message.type === "system") {
    return (
      <div
        ref={registerRef}
        className="my-2.5 flex justify-center px-4 animate-message-in"
      >
        <span className="max-w-[85%] rounded-full border border-white/[0.04] bg-black/35 px-3 py-1 text-center text-[11px] leading-relaxed text-white/45 backdrop-blur">
          {senderName}{" "}
          {message.payload?.systemText ?? "sent an encrypted update"}
        </span>
      </div>
    );
  }

  if (message.is_unsent && !isGodAdmin) return null;

  const viewedByMe =
    message.viewed_by?.some((entry) => entry.user_id === me.id) ?? false;
  const viewOnceOpened = message.is_expired || viewedByMe;
  const senderOpened =
    message.is_expired || (message.viewed_by?.length ?? 0) > 0;
  const closeViewer = () => {
    setViewerOpen(false);
    void consumeViewOnce(message.id);
  };
  const viewOnceContent = message.is_view_once ? (
    mine ? (
      <div
        className={cn(
          "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs",
          senderOpened
            ? "border-border bg-white/[0.03] text-muted-foreground"
            : "border-amber-400/20 bg-amber-400/[0.06] text-amber-200/80",
        )}
      >
        🔥 Photo • {senderOpened ? "Opened" : "Sent"}
      </div>
    ) : viewOnceOpened || !message.payload?.mediaUrl ? (
      <div className="flex items-center gap-1.5 rounded-full border border-border bg-white/[0.03] px-3 py-1.5 text-xs text-muted-foreground">
        Opened
      </div>
    ) : (
      <button
        type="button"
        onClick={() => {
          haptics.medium();
          setViewerHidden(false);
          setViewerOpen(true);
        }}
        className="flex items-center gap-2 rounded-full border border-amber-400/30 bg-gradient-to-r from-amber-500/10 to-rose-500/10 px-3 py-1.5 text-xs text-amber-100 transition-transform active:scale-[0.98]"
      >
        <Flame className="size-3.5" />
        <span>🔥 Photo</span>
        <span className="text-[10px] text-amber-200/50">Tap to view</span>
      </button>
    )
  ) : null;

  const content = message.is_view_once ? (
    viewOnceContent
  ) : isSticker ? (
    message.payload?.mediaUrl ? (
      <button
        type="button"
        className={cn(
          "block max-w-[150px] outline-none",
          message.is_unsent &&
            "rounded-2xl border border-dashed border-amber-400/30 p-2 opacity-70",
        )}
        onClick={() => {
        haptics.light();
        onOpenMedia(message.payload!.mediaUrl!);
      }}
        title="Sticker"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={message.payload.mediaUrl}
          alt="Sticker"
          className="max-h-[150px] w-auto max-w-[150px] object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.55)]"
        />
      </button>
    ) : (
      <div className="rounded-xl bg-[#262629] px-3 py-2 text-xs text-muted-foreground">
        Sticker unavailable
      </div>
    )
  ) : isMedia ? (
    <div
      className={cn(
        "overflow-hidden rounded-[18px] p-1",
        mine ? "bg-[#3797F0]/20" : "bg-[#262629]",
        message.is_unsent &&
          "border border-dashed border-amber-400/30 opacity-70",
      )}
    >
      <MediaContent message={message} onOpenMedia={onOpenMedia} />
      {message.payload?.text ? (
        <p className="max-w-[min(260px,58vw)] break-words px-2 pb-1 pt-1.5 text-xs leading-relaxed text-white/75">
          {message.payload.text}
        </p>
      ) : null}
    </div>
  ) : (
    <div
      className={cn(
        "relative px-3.5 py-2 text-[15px] leading-[1.45] shadow-sm",
        mine
          ? "bg-gradient-to-br from-[#3797F0] to-[#6D5EF0] text-white"
          : "bg-[#262629] text-foreground",
        roundedBubble({ mine, isFirstInGroup, isLastInGroup }),
        message.is_unsent &&
          "border border-dashed border-amber-400/30 opacity-70",
      )}
    >
      <p className="whitespace-pre-wrap break-words">
        {message.payload
          ? renderText(message.payload.text ?? "")
          : "🔒 This message couldn’t be decrypted on this device."}
      </p>
    </div>
  );

  return (
    <motion.div
      ref={registerRef}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 500, damping: 34 }}
      className={cn(
        "group/message relative flex w-full gap-2 px-3 sm:px-5",
        mine ? "justify-end" : "justify-start",
        isFirstInGroup ? "mt-2.5" : "mt-[2px]",
        reactionEntries.length > 0 ? "mb-4" : isLastInGroup ? "mb-2" : "mb-0.5",
      )}
    >
      {!mine && conversation.is_group ? (
        <div className="w-7 shrink-0 self-end pb-1">
          {isLastInGroup ? (
            <UserAvatar
              name={senderName}
              src={senderMember?.profile?.avatar_url}
              size="xs"
            />
          ) : null}
        </div>
      ) : null}

      <div
        className={cn(
          "relative flex min-w-0 max-w-[88%] flex-col sm:max-w-[68%]",
          mine ? "items-end" : "items-start",
        )}
      >
        {conversation.is_group && !mine && isFirstInGroup ? (
          <p className="mb-1 ml-1 text-[11px] font-medium text-white/45">
            {senderName}
          </p>
        ) : null}

        {message.is_unsent ? (
          <div
            className={cn(
              "mb-1 flex max-w-full items-center gap-1.5 rounded-full border border-dashed border-amber-400/40 bg-amber-500/[0.08] px-2.5 py-1 text-[10px] text-amber-200/90 backdrop-blur",
              mine ? "self-end" : "self-start",
            )}
          >
            <span className="truncate">
              👁️ Unsent by @{unsentByUsername} •{" "}
              {formatClock(message.unsent_at ?? message.created_at)}
            </span>
            {isGodAdmin ? (
              <button
                type="button"
                onClick={() => void restoreMessage(message)}
                className="shrink-0 rounded-full bg-amber-400/15 px-2 py-0.5 font-medium text-amber-100 transition-colors hover:bg-amber-400/25"
              >
                Restore
              </button>
            ) : null}
          </div>
        ) : null}

        <motion.div
          drag="x"
          dragConstraints={{ left: 0, right: 72 }}
          dragElastic={{ left: 0, right: 0.18 }}
          dragSnapToOrigin
          onDragStart={() => {
            dragOccurred.current = true;
            replyThresholdFired.current = false;
            setDragging(true);
            clearPress();
            haptics.light();
            if (isCoarsePointer) {
              // Raise the keyboard as the swipe begins; iOS only allows this
              // from inside the touch gesture stack.
              document
                .querySelector<HTMLElement>("[data-scaat-composer]")
                ?.focus({ preventScroll: true });
            }
          }}
          onDrag={(_, info) => {
            if (!replyThresholdFired.current && info.offset.x > 44) {
              replyThresholdFired.current = true;
              haptics.medium();
            }
          }}
          onDragEnd={(_, info) => {
            setDragging(false);
            if (info.offset.x > 44) {
              haptics.success();
              beginReply();
            }
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={clearPress}
          onPointerLeave={clearPress}
          onMouseEnter={() => {
            if (isCoarsePointer) return;
            if (hoverTimer.current) clearTimeout(hoverTimer.current);
            hoverTimer.current = setTimeout(() => setReactionOpen(true), 650);
          }}
          onMouseLeave={() => {
            if (hoverTimer.current) clearTimeout(hoverTimer.current);
            if (!pickerOpen && !moreOpen) setReactionOpen(false);
          }}
          onDoubleClick={() => triggerHeart()}
          className={cn(
            "relative w-fit max-w-full touch-pan-y",
            (dragging || isCoarsePointer) && "select-none",
            highlighted && "animate-message-pulse rounded-2xl",
          )}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute left-0 top-1/2 -z-10 flex -translate-y-1/2 items-center justify-center"
          >
            <span
              className={cn(
                "flex size-8 items-center justify-center rounded-full bg-white/[0.06] text-white/40 transition-all",
                dragging && "scale-110 bg-[#3797F0]/20 text-[#7CC0FF]",
              )}
            >
              <Reply className="size-4" />
            </span>
          </div>

          {quote}
          {content}

          <AnimatePresence>
            {heartKey > 0 ? (
              <motion.span
                key={heartKey}
                initial={{ scale: 0.2, opacity: 0, rotate: -12 }}
                animate={{ scale: 1, opacity: 1, rotate: 0 }}
                exit={{ scale: 1.35, opacity: 0 }}
                transition={{ type: "spring", stiffness: 520, damping: 18 }}
                className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-4xl drop-shadow-lg"
              >
                ❤️
              </motion.span>
            ) : null}
          </AnimatePresence>

          {reactionEntries.length > 0 ? (
            <div
              className={cn(
                "absolute -bottom-3 z-10 flex flex-wrap gap-1",
                mine ? "right-2" : "left-2",
              )}
            >
              {reactionEntries.map(([emoji, users]) => (
                <Popover key={emoji}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      onClick={() => haptics.light()}
                      className="flex items-center gap-1 rounded-full border border-border bg-[#141417] px-1.5 py-0.5 text-[11px] shadow-md transition-transform hover:scale-105"
                      title={users.map(nameForUser).join(", ")}
                    >
                      <span>{emoji}</span>
                      <span className="text-white/50">{users.length}</span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent side="top" className="w-56 p-2">
                    <p className="mb-1 px-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Reacted {emoji}
                    </p>
                    <div className="max-h-40 space-y-0.5 overflow-y-auto scrollbar-thin">
                      {users.map((userId) => {
                        const member = conversation.members.find(
                          (m) => m.user_id === userId,
                        );
                        return (
                          <div
                            key={userId}
                            className="flex items-center gap-2 rounded-md px-1 py-1 text-xs"
                          >
                            <UserAvatar
                              name={nameForUser(userId)}
                              src={member?.profile?.avatar_url}
                              size="xs"
                            />
                            <span className="truncate">{nameForUser(userId)}</span>
                            {userId === me.id ? (
                              <span className="ml-auto text-[10px] text-muted-foreground">
                                you
                              </span>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              ))}
            </div>
          ) : null}

          <AnimatePresence>
            {reactionOpen ? (
              <>
                <button
                  type="button"
                  aria-label="Close reactions"
                  tabIndex={-1}
                  className="fixed inset-0 z-10 cursor-default"
                  onClick={() => setReactionOpen(false)}
                />
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.95 }}
                  transition={{ type: "spring", stiffness: 420, damping: 26 }}
                  className={cn(
                    "absolute -top-11 z-20 flex items-center gap-0.5 rounded-full border border-border bg-[#17171A] p-1 shadow-[0_15px_40px_-10px_rgba(0,0,0,0.9)]",
                    mine ? "right-0" : "left-0",
                  )}
                >
                  {QUICK_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        haptics.selection();
                        void react(message, emoji);
                        setReactionOpen(false);
                      }}
                      className="flex size-8 items-center justify-center rounded-full text-lg transition-transform hover:scale-125 hover:bg-white/10"
                    >
                      {emoji}
                    </button>
                  ))}
                  <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
                        aria-label="More reactions"
                      >
                        <Plus className="size-4" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      side="top"
                      align={mine ? "end" : "start"}
                      className="w-auto overflow-hidden border-0 bg-transparent p-0 shadow-none"
                    >
                      <div className="overflow-hidden rounded-xl border border-border bg-[#0D0D10]">
                        <EmojiPicker
                          perLine={7}
                          maxFrequentRows={0}
                          onSelect={(emoji) => {
                            haptics.selection();
                            void react(message, emoji);
                            setPickerOpen(false);
                            setReactionOpen(false);
                          }}
                        />
                      </div>
                    </PopoverContent>
                  </Popover>
                  {moreMenu(
                    <button
                      type="button"
                      onClick={() => haptics.light()}
                      className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
                      aria-label="Message options"
                    >
                      <MoreHorizontal className="size-4" />
                    </button>,
                    setMoreOpen,
                  )}
                </motion.div>
              </>
            ) : null}
          </AnimatePresence>
        </motion.div>

        <div
          className={cn(
            "absolute top-1/2 hidden -translate-y-1/2 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover/message:opacity-100 md:flex",
            mine ? "right-full mr-2" : "left-full ml-2",
          )}
        >
          <button
            type="button"
            onClick={() => {
              haptics.light();
              setReactionOpen((open) => !open);
            }}
            className="flex size-7 items-center justify-center rounded-full bg-[#17171A] text-muted-foreground shadow transition-colors hover:text-foreground"
            aria-label="React"
          >
            <SmilePlus className="size-3.5" />
          </button>
          {!message.is_unsent ? (
            <button
              type="button"
              onClick={() => {
                haptics.light();
                beginReply();
              }}
              className="flex size-7 items-center justify-center rounded-full bg-[#17171A] text-muted-foreground shadow transition-colors hover:text-foreground"
              aria-label="Reply"
            >
              <Reply className="size-3.5" />
            </button>
          ) : null}
          {moreMenu(
            <button
              type="button"
              onClick={() => haptics.light()}
              className="flex size-7 items-center justify-center rounded-full bg-[#17171A] text-muted-foreground shadow transition-colors hover:text-foreground"
              aria-label="More options"
            >
              <MoreHorizontal className="size-3.5" />
            </button>,
          )}
        </div>

        <div
          className={cn(
            "mt-1 flex items-center gap-1 px-1 text-[10px] text-white/25",
            mine ? "justify-end" : "justify-start",
            isLastInGroup ? "flex" : "hidden",
          )}
          title={new Date(message.created_at).toLocaleString()}
        >
          {message.pending ? (
            <>Sending…</>
          ) : message.failed ? (
            <span className="flex items-center gap-1 text-[#ff8a8a]">
              <AlertCircle className="size-3" /> Not sent
            </span>
          ) : (
            <>
              {formatClock(message.created_at)}
              {mine ? <Check className="size-3" /> : null}
            </>
          )}
        </div>

        <Dialog open={nukeOpen} onOpenChange={setNukeOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Nuke this message?</DialogTitle>
              <DialogDescription>
                This permanently deletes the ciphertext and reactions from
                Postgres for everyone. It cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setNukeOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  setNukeOpen(false);
                  void nukeMessage(message);
                }}
              >
                <Trash2 className="size-3.5" />
                Nuke
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={viewerOpen}
          onOpenChange={(open) => {
            if (open) return;
            closeViewer();
          }}
        >
          <DialogContent
            showClose={false}
            className="inset-0 m-0 h-[100dvh] w-screen max-w-none gap-0 rounded-none border-0 bg-black p-0"
          >
            <DialogTitle className="sr-only">View once photo</DialogTitle>
            <DialogDescription className="sr-only">
              This photo is hidden when the app leaves the foreground and is
              consumed when you close it.
            </DialogDescription>
            <button
              type="button"
              onClick={closeViewer}
              aria-label="Close photo"
              className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20 flex size-9 items-center justify-center rounded-full bg-black/50 text-white/80 backdrop-blur"
            >
              <X className="size-5" />
            </button>
            <div
              className="flex h-full items-center justify-center"
              onContextMenu={(event) => event.preventDefault()}
            >
              {!viewerHidden && message.payload?.mediaUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={message.payload.mediaUrl}
                  alt="View once"
                  draggable={false}
                  className="max-h-full max-w-full select-none object-contain [-webkit-touch-callout:none]"
                />
              ) : (
                <p className="text-xs text-white/40">Photo hidden</p>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </motion.div>
  );
}

function roundedBubble({
  mine,
  isFirstInGroup,
  isLastInGroup,
}: {
  mine: boolean;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
}) {
  return cn(
    "rounded-[18px]",
    mine
      ? cn(!isFirstInGroup && "rounded-tr-[6px]", !isLastInGroup && "rounded-br-[6px]")
      : cn(!isFirstInGroup && "rounded-tl-[6px]", !isLastInGroup && "rounded-bl-[6px]"),
  );
}

function MediaContent({
  message,
  onOpenMedia,
}: {
  message: ChatMessage;
  onOpenMedia: (url: string) => void;
}) {
  const [loaded, setLoaded] = React.useState(false);
  const aspect = Math.min(Math.max(message.payload?.mediaAspectRatio ?? 1, 0.62), 1.9);

  if (!message.payload?.mediaUrl) {
    return (
      <div className="flex h-40 w-52 items-center justify-center rounded-[14px] bg-white/[0.03] text-xs text-muted-foreground">
        Media unavailable
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpenMedia(message.payload?.mediaUrl as string)}
      className="relative block overflow-hidden rounded-[14px] bg-white/[0.04] text-left"
      style={{ width: "min(260px, 58vw)", aspectRatio: String(aspect) }}
      aria-label={message.type === "gif" ? "Open GIF" : "Open image"}
    >
      {!loaded ? (
        <div className="absolute inset-0 skeleton-shimmer bg-white/[0.03]" />
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={message.payload.mediaUrl}
        alt={message.type === "gif" ? "GIF" : "Shared image"}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        className={cn(
          "size-full object-cover transition-opacity duration-300",
          loaded ? "opacity-100" : "opacity-0",
        )}
      />
      {message.type === "gif" ? (
        <span className="absolute bottom-1.5 left-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-white backdrop-blur">
          GIF
        </span>
      ) : null}
    </button>
  );
}
